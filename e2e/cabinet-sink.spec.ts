import { expect, test } from "@playwright/test";
import { solids } from "./helpers";
import { openSection, panel, start } from "./kitchen";

// A farmhouse sink's base, picked and built as a person would; a sink the cabinet is too narrow for is refused.

test("a farmhouse sink base: the apron's place is open over the doors, and rails carry the sink", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  const field = (id: string) => page.locator(`[data-panel="${panel}"] [data-field="${id}"]`);
  await field("preset").selectOption("farmhouse");
  await openSection(page, "secLayout");
  await expect(field("apron")).toHaveValue("k6489");
  await field("apron").selectOption("k6488");
  await page.locator(`[data-panel="${panel}"] [data-action="generate"]`).click();
  await expect.poll(async () => (await solids(page)).length, { timeout: 30_000 }).toBeGreaterThan(10);
  const top = Math.max(...(await solids(page)).map((x) => x.max[2]));
  expect(top).toBeCloseTo(34.5, 3);
  // The sink is shown, and is nothing to cut.
  await page.getByRole("tab", { name: "Cut list" }).click();
  await expect(page.locator("tr", { hasText: "Farmhouse sink" }).first()).toBeVisible();
  if (process.env.SKETCH_SHOTS) {
    await page.keyboard.press("Shift+Z");
    await page.waitForTimeout(1500);
  }
  if (process.env.SKETCH_SHOTS) await page.screenshot({ path: `${process.env.SKETCH_SHOTS}/sink.png` });
});

test("an undermount sink: a base too narrow for it offers the width, and it hangs between narrower stretchers", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  const field = (id: string) => page.locator(`[data-panel="${panel}"] [data-field="${id}"]`);
  const press = (id: string) => page.locator(`[data-panel="${panel}"] [data-action="${id}"]`);
  await field("preset").selectOption("sink");
  await openSection(page, "secLayout");
  await field("bowl").selectOption("kwu110-36");
  // The sink's sheet asks for 39 in and the base is 36: refused, with the one button that mends it.
  await expect(press("generate")).toBeDisabled();
  await expect(press("bowlFit")).toContainText("39 in wide");
  await press("bowlFit").click();
  await expect(press("bowlFit")).toHaveCount(0);
  await expect(press("generate")).toBeEnabled();
  await press("generate").click();
  await expect.poll(async () => (await solids(page)).length, { timeout: 30_000 }).toBeGreaterThan(8);
  const all = await solids(page);
  const high = Math.max(...all.map((x) => x.max[2]));
  const wide = Math.max(...all.map((x) => x.max[0])) - Math.min(...all.map((x) => x.min[0]));
  expect(high).toBeCloseTo(34.5, 3);
  expect(wide).toBeCloseTo(39, 3);
  // The bowl is a solid of its own, 34 in wide inside and 17 in over its ledges; its rim is the whole sink, 36 x 19 in.
  for (const [w, d] of [[34.25, 17.25], [36, 19]]) expect(all.filter((x) => Math.abs(x.max[0] - x.min[0] - w) < 1e-3 && Math.abs(x.max[1] - x.min[1] - d) < 1e-3), `${w}`).toHaveLength(1);
  await page.getByRole("tab", { name: "Cut list" }).click();
  await expect(page.locator("tr", { hasText: "Undermount sink" }).first()).toBeVisible();
});

test("the Bellucci workstation is available on the 36 inch sink base", async ({page}) => {
  await start(page);
  const cabinet = page.locator(`[data-panel="${panel}"]`);
  await cabinet.locator('[data-field="preset"]').selectOption("sink");
  await openSection(page,"secLayout");
  await cabinet.locator('[data-field="bowl"]').selectOption("kguw2-33mbl");
  await expect(cabinet.locator('[data-action="generate"]')).toBeDisabled();
  await openSection(page,"secSize");
  const depth = cabinet.locator('[data-field="depth"]');
  await depth.fill("24");
  await depth.press("Enter");
  await openSection(page,"secLayout");
  await expect(cabinet.locator('[data-action="generate"]')).toBeEnabled();
  await expect(cabinet.locator('[data-field="bowl"] option:checked')).toContainText("KGUW2-33MBL");
});
