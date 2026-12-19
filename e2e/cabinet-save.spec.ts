import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { action, hint, rows, cutRows, fld, generate, panel, pick, q, selectCabinet, start, topNames } from "./kitchen";

test("Save immediately after changing a spice door keeps the new parts and settings together", async ({ page }) => {
  await start(page);
  await pick(page, "preset", "spice");
  await pick(page, "spice", "angled");
  await pick(page, "sec1Front", "door");
  const name = "Spice rack 1";
  await generate(page, name);
  await expect.poll(async () => q(await cutRows(page), "Door")).toBe(2);
  // No wait for the cabinet's live update timer or for the model to redraw.
  await pick(page, "sec1Front", "open");
  await saveAndReopen(page);
  await expect.poll(() => topNames(page)).toContain(name);
  await selectCabinet(page, name);
  await expect(fld(page, panel, "spice")).toHaveValue("angled");
  await expect(fld(page, panel, "sec1Front")).toHaveValue("open");
  expect(q(await cutRows(page), "Door")).toBe(1);
});

async function saveAndReopen(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const saved = readFileSync((await download.path())!);
  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await start(page);
  await page.getByTestId("file-input").setInputFiles({ name: "Kitchen.shz", mimeType: "application/vnd.sawhorse.shz", buffer: saved });
}

test("an immediate save includes the last base frame height", async ({ page }) => {
  await start(page);
  await generate(page, "Cabinet 1");
  await action(page, rows, "makeBase").click();
  await expect(hint(page)).toContainText("Made Base frame 1");
  const height = fld(page, rows, "height");
  await height.fill("5");
  await height.press("Enter");
  await page.locator("main.vp").focus();
  await saveAndReopen(page);
  await expect.poll(() => topNames(page)).toContain("Base frame 1");
  await selectCabinet(page, "Base frame 1");
  await expect(height).toHaveValue("5");
});

test("Ctrl+S the moment Generate says it made the cabinet saves it, instead of asking to finish the edit", async ({ page }) => {
  await start(page);
  // Pressed in the page as the line appears: the button is still finishing then (the panels are read again after it).
  await page.evaluate(() => {
    const line = document.querySelector("#hint")!;
    const seen = new MutationObserver(() => {
      if (!/Made Cabinet 1/.test(line.textContent ?? "")) return;
      seen.disconnect();
      document.querySelector("main.vp")!.dispatchEvent(new KeyboardEvent("keydown", { key: "s", code: "KeyS", ctrlKey: true, bubbles: true, cancelable: true }));
    });
    seen.observe(line, { childList: true, characterData: true, subtree: true });
  });
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), action(page, panel, "generate").click()]);
  const saved = readFileSync((await download.path())!);
  await expect(hint(page)).not.toContainText("Could not save");
  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await start(page);
  await page.getByTestId("file-input").setInputFiles({ name: "Kitchen.shz", mimeType: "application/vnd.sawhorse.shz", buffer: saved });
  await expect.poll(() => topNames(page)).toContain("Cabinet 1");
  // Its settings came with it: the panel edits it.
  await selectCabinet(page, "Cabinet 1");
  await expect(action(page, panel, "generate")).toBeVisible();
  await expect(page.locator(`[data-panel="${panel}"] [data-note="status"]`)).toContainText("is selected: this panel edits it");
});
