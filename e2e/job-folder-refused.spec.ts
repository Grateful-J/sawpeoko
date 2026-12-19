import { unzipSync } from "fflate";
import { expect, test } from "@playwright/test";
import { drawRoom, drawRunA, fld, generate, panel, placeAt, start, topNames, type } from "./kitchen";

// Chrome will not write straight into Desktop, Documents or Downloads: picking one is refused,
// and closing the refusal ends the folder pick like Cancel (an AbortError). The pickers are
// stubbed: the folder picker always ends that way, the save dialog keeps what it is given.

test("build plans: a folder pick that ends with no folder says why, and Save as .zip saves the job's .zip through the save dialog", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__picks = 0;
    w.showDirectoryPicker = async () => {
      w.__picks = (w.__picks as number) + 1;
      throw new DOMException("The user aborted a request.", "AbortError");
    };
    w.showOpenFilePicker = async () => {
      throw new DOMException("no", "AbortError");
    };
    w.showSaveFilePicker = async (o: { suggestedName: string }) => ({
      name: o.suggestedName,
      createWritable: async () => ({
        write: async (b: Uint8Array) => void (w.__saved = { name: o.suggestedName, bytes: Array.from(b) }),
        close: async () => undefined,
      }),
    });
  });
  await start(page, true, "/?autosave=0"); // the browser's pickers (stubbed above), not downloads
  await drawRoom(page);
  await drawRunA(page, "36");
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "12");
  await generate(page, "Base 1");
  await placeAt(page, 30, 12);
  await expect.poll(async () => await topNames(page)).toEqual(["A1 · Base 1"]);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).hover();
  await page.getByRole("menuitem", { name: "Build plans (PDF)…", exact: true }).click();
  await expect(page.getByText("Chrome will not save straight into Desktop, Documents or Downloads", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __picks: number }).__picks)).toBe(1);

  // Pick a folder opens the folder picker again (and it ends the same way here).
  await page.getByRole("button", { name: "Pick a folder", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __picks: number }).__picks)).toBe(2);
  await expect(page.getByRole("button", { name: "Save as .zip", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Save as .zip", exact: true }).click();
  await expect(page.getByText("The install plan, the assembly sheets and the parts checklist are in Plans.", { exact: false })).toBeVisible();
  const saved = await page.evaluate(() => (window as unknown as { __saved: { name: string; bytes: number[] } }).__saved);
  expect(saved.name).toMatch(/ \d{4}-\d{2}-\d{2}\.zip$/);
  const names = Object.keys(unzipSync(new Uint8Array(saved.bytes)));
  expect(names.some((n) => n.endsWith("/Plans/Install plan.pdf"))).toBe(true);
  expect(names.some((n) => n.endsWith("/Plans/Assembly sheets.pdf"))).toBe(true);
  // Only the two picks: Save as .zip did not open the folder picker.
  expect(await page.evaluate(() => (window as unknown as { __picks: number }).__picks)).toBe(2);
});
