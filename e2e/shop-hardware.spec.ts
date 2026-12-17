import { expect, test } from "@playwright/test";
import { fld, openSection, panel, start } from "./kitchen";

test("first inch cabinet uses the ordered runner and offers the planned 50 qt waste unit before the other kits", async ({ page }) => {
  await start(page);
  const presets = fld(page, panel, "preset");
  await presets.selectOption("drawers");
  await openSection(page, "secHardware");
  await expect(fld(page, panel, "runner")).toHaveValue("533");
  await expect(fld(page, panel, "slides")).toHaveValue("tandem");
  expect(await presets.locator('option[value^="trash"]').evaluateAll(opts => opts.map(o => o.getAttribute("value")))).toEqual(["trash-kit", "trash"]);
  await presets.selectOption("trash-kit");
  await openSection(page, "secLayout");
  await expect(fld(page, panel, "trashUnit")).toHaveValue("rv-4wcsc");
});
