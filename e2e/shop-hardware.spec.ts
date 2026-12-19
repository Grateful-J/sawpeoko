import { expect, test } from "@playwright/test";
import { setUnits } from "./helpers";
import { applyProject } from "./project";
import { action, empty, fld, generate, openSection, panel, start } from "./kitchen";

test("first inch cabinet uses the ordered runner and offers the planned 50 qt waste unit before the other kits", async ({ page }) => {
  await start(page);
  const presets = fld(page, panel, "preset");
  await presets.selectOption("drawers");
  await openSection(page, "secHardware");
  await expect(fld(page, panel, "runner")).toHaveValue("533");
  await expect(fld(page, panel, "slides")).toHaveValue("tandem");
  expect(await presets.locator('option[value^="trash"]').evaluateAll(opts => opts.map(o => o.getAttribute("value")))).toEqual(["trash-value", "trash-kit", "trash"]);
  await presets.selectOption("trash-value");
  await openSection(page, "secLayout");
  await expect(fld(page, panel, "trashUnit")).toHaveValue("rv-4vlwcsc");
  const marks = fld(page, panel, "valueLineMarks");
  await expect(marks).toHaveValue("off");
  await expect(page.getByText(/310 mm bracket spacing is a shop choice/)).toBeVisible();
  await marks.selectOption("checked");
  await expect(marks).toHaveValue("checked");
  await presets.selectOption("trash-kit");
  await expect(marks).toHaveCount(0);
  await expect(fld(page, panel, "trashUnit")).toHaveValue("rv-4wcsc");
});

test("applying Project setup keeps Automatic when the user selected it", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("drawers");
  await openSection(page, "secHardware");
  const runner = fld(page, panel, "runner");
  await expect(runner).toHaveValue("533");
  await runner.selectOption("0");
  await expect(runner).toHaveValue("0");
  await generate(page, "Drawer base 1");
  await empty(page);
  await applyProject(page, { carcass: "0.71875" });
  await fld(page, panel, "preset").selectOption("drawers");
  await openSection(page, "secHardware");
  await expect(runner).toHaveValue("0");
});

for (const preset of ["drawers", "mixed", "trash", "pantry", "tall"]) {
  test(`switching to mm keeps the ordered runner and blocks the shallow ${preset} cabinet`, async ({ page }) => {
    await start(page);
    await setUnits(page, "mm");
    await fld(page, panel, "preset").selectOption(preset);
    if (preset === "tall") {
      await openSection(page, "secLayout");
      await fld(page, panel, "layout").selectOption("sections");
    }
    await openSection(page, "secHardware");
    await expect(fld(page, panel, "runner")).toHaveValue("533");
    await expect(action(page, panel, "generate")).toBeDisabled();
    await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("runner needs 557 mm");
    const offer = action(page, panel, "way_0");
    if (preset === "tall") await expect(offer).toContainText(/590.*door pulls.*745/);
    await offer.click();
    await expect(action(page, panel, "generate")).toBeEnabled();
    await expect(fld(page, panel, "runner")).toHaveValue("533");
  });
}
