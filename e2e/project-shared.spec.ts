import { expect, test, type Page } from "@playwright/test";
import { action, empty, fld, generate, openSection, panel, rows, selectCabinet, solidsNow, start } from "./kitchen";
import { openProjectSetup } from "./project";

// Project setup > Cabinets > Every cabinet: fronts, gap, hinges and shelves said once. Cabinets made before are offered them with one
// button, the next one starts with them, and one changed by hand is left alone.

test("inset fronts for the whole project: two made before change with one button, one changed back by hand stays", async ({ page }) => {
  test.setTimeout(150_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await empty(page);
  await fld(page, panel, "preset").selectOption("mixed");
  // The inset face leaves 554 mm. Pick the shorter runner explicitly for this shared-front test.
  await openSection(page, "secHardware");
  const runner = fld(page, panel, "runner");
  await expect(runner).toHaveValue("533");
  await runner.selectOption("457");
  await expect(runner).toHaveValue("457");
  await generate(page, "Base 2");
  await empty(page);

  const dlg = await openProjectSetup(page);
  await dlg.getByRole("tab", { name: /Stock/ }).click();
  await dlg.locator('[data-field="t-carcass"]').fill("0.71875");
  await dlg.locator('[data-field="t-carcass"]').press("Enter");
  await dlg.getByRole("tab", { name: /Cabinets/ }).click();
  await dlg.locator('[data-field="shared-front"]').selectOption("inset");
  await dlg.screenshot({ path: test.info().outputPath("setup.png") });
  await dlg.getByRole("tab", { name: /Check/ }).click();
  await expect(dlg.getByRole("list", { name: "Cabinet defaults" })).toContainText("Every cabinet: inset fronts");
  await dlg.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab", { name: "Kitchen" }).click();

  // Nothing changes until it is asked for. The doors stand in front of the boxes: 23/32 in proud.
  const front = async () => Math.min(...(await solidsNow(page)).map((s) => s.min[1]));
  expect(await front()).toBeCloseTo(-0.71875, 2);
  await expect(action(page, panel, "edgeAll")).toHaveText("Use the project's settings on 2 cabinets");
  await action(page, panel, "edgeAll").click();
  await expect(page.locator("#hint")).toContainText("The project's settings are on 2 cabinets. Undo restores them together.");
  expect(await front()).toBeCloseTo(0, 2);
  // The hinge screws are marked by the same button: a project marks them unless it says not to.
  await selectCabinet(page, "Base 1");
  await openSection(page, "secHardware");
  await expect(fld(page, panel, "hingeMarks")).toBeChecked();
  await page.locator("#cv").screenshot({ path: test.info().outputPath("inset.png") });

  // One back to full overlay by hand: it is its own, and nothing nags.
  await selectCabinet(page, "Base 1");
  await openSection(page, "secFronts");
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("Project: inset.");
  await fld(page, panel, "front").selectOption("overlay");
  await expect.poll(front).toBeCloseTo(-0.71875, 2);
  await expect(page.locator(`[data-panel="${rows}"] [data-action$="_shared"]`)).toHaveCount(0);
  await expect(action(page, panel, "edgeAll")).toHaveCount(0);

  // The next cabinet has the project's again.
  await action(page, panel, "newCabinet").click();
  await fld(page, panel, "preset").selectOption("base");
  await openSection(page, "secFronts");
  await expect(fld(page, panel, "front")).toHaveValue("inset");
});

/** One cabinet made before the project, then a Project setup with only its sheet: the cabinet is selected, and its row offers the project's. */
async function madeBefore(page: Page, preset: string, name: string) {
  await start(page);
  await fld(page, panel, "preset").selectOption(preset);
  await generate(page, name);
  await empty(page);
  const dlg = await openProjectSetup(page);
  await dlg.getByRole("tab", { name: /Stock/ }).click();
  await dlg.locator('[data-field="t-carcass"]').fill("0.71875");
  await dlg.locator('[data-field="t-carcass"]').press("Enter");
  await dlg.getByRole("tab", { name: /Cabinets/ }).click();
  await expect(dlg.locator('[data-field="shared-hingeMarks"]')).toHaveValue("on");
  await dlg.screenshot({ path: test.info().outputPath("setup.png") });
  await dlg.getByRole("tab", { name: /Check/ }).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await selectCabinet(page, name);
  return page.locator(`[data-panel="${rows}"] [data-action$="_shared"]`);
}
const width = async (page: Page) => {
  const all = await solidsNow(page);
  return Math.max(...all.map((x) => x.max[0])) - Math.min(...all.map((x) => x.min[0]));
};

test("what a row's button changed on the selected cabinet stays when the panel changes it next", async ({ page }) => {
  test.setTimeout(120_000);
  const offer = await madeBefore(page, "base", "Base 1");
  await openSection(page, "secHardware");
  const marks = fld(page, panel, "hingeMarks");
  await expect(marks).not.toBeChecked();
  await offer.click();
  // The panel has what was built, not what it had before the press.
  await expect(marks).toBeChecked();
  await page.locator(`[data-panel="${rows}"] button`, { hasText: "Remove its toe kick" }).click();
  await openSection(page, "secSize");
  await expect(fld(page, panel, "base")).toHaveValue("none");
  const before = await width(page);
  await fld(page, panel, "width").fill("20");
  await fld(page, panel, "width").press("Enter");
  await expect.poll(() => width(page)).toBeCloseTo(20, 2);
  expect(before).not.toBeCloseTo(20, 1);
  await expect(offer).toHaveCount(0);
  await expect(page.locator(`[data-panel="${rows}"] button`, { hasText: "Remove its toe kick" })).toHaveCount(0);
});

test("a bought trash pull-out made before takes its screw marks with one button, and one box turns them off", async ({ page }) => {
  test.setTimeout(120_000);
  const offer = await madeBefore(page, "trash-kit", "Trash 1");
  await openSection(page, "secLayout");
  const marks = fld(page, panel, "hingeMarks");
  await expect(marks).not.toBeChecked();
  await offer.click();
  await expect(marks).toBeChecked();
  await page.screenshot({ path: test.info().outputPath("trash.png") });
  await marks.click();
  await expect(marks).not.toBeChecked();
  // Off in the cabinet too, as its own choice: selected again it is still off, and nothing offers them.
  await empty(page);
  await selectCabinet(page, "Trash 1");
  await expect(marks).not.toBeChecked();
  await expect(offer).toHaveCount(0);
});
