import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// "Try for fewer sheets" (Nesting), driven as a person would: four base cabinets on 4 x 4 plywood
// with CNC spacing and shared sheets take thirteen sheets; the button finds twelve, the fewest they
// could take. It is kept in the file, opens with it, and Go back is the usual thirteen again.

const CABINET = "com.sawhorse3d.cabinet-generator";
const panel = `[data-panel="${CABINET}/cabinet"]`;
const requireKernel = !!process.env.REQUIRE_KERNEL;

async function ready(page: Page) {
  await page.goto("/?autosave=0&io=basic");
  const vp = page.locator("main.vp");
  await expect(vp).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  if (!requireKernel && (await vp.getAttribute("data-kernel")) === "missing") test.skip(true, "kernel WASM not built");
  await expect(vp).toHaveAttribute("data-kernel", "ready");
}
interface Nest {
  hash: string;
  pieces: { kind: string; kerf: number; placements: { tag: string; x: number; y: number; dx: number; dy: number }[] }[];
}
const nest = (page: Page): Promise<Nest> => page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never);
const tags = (n: Nest) => n.pieces.flatMap((p) => p.placements.map((q) => q.tag)).sort();

test("thirteen sheets become twelve, stay twelve in the saved file, and go back to the same thirteen", async ({ page }) => {
  test.setTimeout(150_000);
  // The 13 → 12 benchmark uses full squares. Ripped blanks have a different optimum.
  await page.addInitScript(() => localStorage.setItem("sawhorse.project-setup", JSON.stringify({ version: 1, cnc: true, rip48X: false })));
  await ready(page);
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const row = page.locator(`.plugin-row[data-plugin="${CABINET}"]`);
  await row.locator('[data-do="enable"]').click();
  await page.getByRole("dialog", { name: "Enable Cabinet generator" }).getByRole("button", { name: "Enable" }).click();
  await expect(row).toHaveAttribute("data-status", "running", { timeout: 10_000 });
  const section = page.getByTestId("nesting");
  for (const [i, preset] of ["base", "open", "mixed", "farmhouse"].entries()) {
    await page.getByRole("tab", { name: "Kitchen" }).click();
    // What was just made is selected, and another type would change it.
    if (i) await page.locator(panel).getByRole("button", { name: "New cabinet" }).click();
    await page.locator(`${panel} [data-field="preset"]`).selectOption(preset);
    await page.locator(`${panel} [data-action="generate"]`).click();
    await expect(page.locator("#hint")).toContainText("It is selected, so changes now apply to it", { timeout: 20_000 });
    await page.getByRole("tab", { name: "Cut list" }).click();
    if (i) continue;
    // With one cabinet the settings are open; with many sheets they fold away.
    await page.getByRole("button", { name: "Nesting ›" }).click();
    await section.getByRole("button", { name: "Stock…" }).click();
    const dlg = page.getByRole("dialog", { name: "Stock" });
    await dlg.getByRole("button", { name: /Use 4 × 4 plywood/ }).click();
    await dlg.getByRole("button", { name: "Done" }).click();
    await section.getByRole("button", { name: "CNC spacing" }).click();
    await section.locator('[data-field="share"]').click();
    await expect(section.locator('[data-field="share"]')).toBeChecked();
  }
  const tile = page.getByTestId("tile-nest-sheets");
  await expect(tile.locator("b")).toHaveText("13");
  const usual = await nest(page);

  await section.getByRole("button", { name: "Try for fewer sheets" }).click();
  await expect(page.getByTestId("nest-fewer")).toContainText("12 sheets, not 13.");
  await expect(tile.locator("b")).toHaveText("12");
  const fewer = await nest(page);
  expect(fewer.pieces.filter((p) => p.kind === "sheet")).toHaveLength(12);
  expect(tags(fewer)).toEqual(tags(usual));
  expect(fewer.hash).not.toBe(usual.hash);

  // Kept in the file, and a file that has it opens with it.
  const [saved] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const file = readFileSync((await saved.path())!);
  await expect(page.locator("#hint")).toContainText("Saved ");
  await expect(page).not.toHaveTitle(/^•/);
  await ready(page);
  expect((await nest(page)).pieces).toEqual([]);
  await page.getByTestId("file-input").setInputFiles({ name: "Fewer.shz", mimeType: "application/vnd.sawhorse.shz", buffer: file });
  await expect(page.locator("#hint")).toContainText("Opened Fewer.shz", { timeout: 15_000 });
  await page.getByRole("tab", { name: "Cut list" }).click();
  // Nesting is still open, as it was left.
  await expect(page.getByTestId("nest-fewer")).toContainText("12 sheets, not 13.", { timeout: 15_000 });
  expect((await nest(page)).hash).toBe(fewer.hash);

  await page.getByRole("button", { name: "Go back" }).click();
  await expect(tile.locator("b")).toHaveText("13");
  expect(await nest(page)).toEqual(usual);
});
