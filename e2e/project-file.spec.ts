import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CABINET, empty, fld, openSection, panel, start } from "./kitchen";
import { applyProject, cutRowsM, generateAny, openProjectSetup } from "./project";

// A file opened on a computer whose last project was another one (found 2026-12-15 on the owner's template): Project setup
// showed that other project's sheets and heights, its Apply wrote them into the file, and the first cabinet was cut from
// them. Now the file's own answers are shown, Apply leaves them as they are, and the first cabinet is on the file's sheet.

type Stored = { stocks: unknown; heights: unknown; facing: unknown; box: unknown; back: unknown };
/** The project in a saved file, as the next open reads it: through the app, since the .shz is its own format. */
const inFile = (page: import("@playwright/test").Page) =>
  page.evaluate((id) => JSON.parse(localStorage.getItem(`sawhorse.plugin.${id}`) ?? "{}").project as Stored, CABINET);

test("a file's own sheets and heights: shown in Project setup, kept by Apply, and cut from by the first cabinet", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.780", name: "Laminated birch", more: [{ name: "Baltic birch", thickness: "0.709" }], base: "frame", heights: true, facing: { thickness: "0.035", sheets: { under: "same" } } });
  const mine = await inFile(page);
  expect(mine.heights).not.toBeNull();
  const [d] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const saved = readFileSync((await d.path())!);

  // Another job on this computer: a thin sheet, toe kicks, no heights and no laminate.
  await page.goto("/?autosave=0&io=basic");
  await expect(page.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await generateAny(page);
  const other = await openProjectSetup(page);
  await other.getByRole("tab", { name: /Cabinets/ }).click();
  await other.locator('[data-field="base-toekick"]').check();
  await other.locator('[data-field="heights-on"]').uncheck();
  await other.locator('[data-field="facing-none"]').check();
  await other.getByRole("tab", { name: /Stock/ }).click();
  await other.locator('[data-action="carcass-remove-2"]').click();
  await other.locator('[data-field="carcass-name"]').fill("Other job");
  await other.locator('[data-field="t-carcass"]').fill("0.5");
  await other.locator('[data-field="t-carcass"]').press("Enter");
  await other.getByRole("tab", { name: /Check/ }).click();
  await other.locator('[data-action="project-apply"]').click();
  await expect(other).toHaveCount(0);
  expect((await inFile(page)).heights).toBeNull();

  // The first file again.
  await page.getByTestId("file-input").setInputFiles({ name: "Mine.shz", mimeType: "application/vnd.sawhorse.shz", buffer: saved });
  const discard = page.locator("dialog.unsaved-dialog button", { hasText: "Discard" });
  if (await discard.isVisible({ timeout: 3000 }).catch(() => false)) await discard.click();
  await expect(page.locator("#hint")).toContainText("Opened Mine.shz", { timeout: 15_000 });

  // The cabinet not made yet is on the file's main sheet already.
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await empty(page);
  await openSection(page, "secMaterials");
  await expect(fld(page, panel, "sheet").locator("option:checked")).toHaveText("Laminated birch · 0.780 in");
  await generateAny(page);
  // The file's first cabinet was made before its project was set: its sides name no sheet. The new one's are on the file's.
  const sides = (await cutRowsM(page)).filter((r) => /side$/i.test(r.name) && /Laminated birch/.test(r.material ?? ""));
  expect(sides.map((r) => Number(r.size[0].toFixed(3)))).toEqual([0.78, 0.78]);

  const dlg = await openProjectSetup(page);
  await expect(dlg).toContainText("This file's sheets and heights");
  await dlg.getByRole("tab", { name: /Stock/ }).click();
  await expect(dlg.locator('[data-field="carcass-name"]')).toHaveValue("Laminated birch");
  await expect(dlg.locator('[data-field="t-carcass"]')).toHaveValue("0.78 in");
  await expect(dlg.locator('[data-field="t-carcass-2"]')).toHaveValue("0.709 in");
  await dlg.getByRole("tab", { name: /Cabinets/ }).click();
  await expect(dlg.locator('[data-field="base-frame"]')).toBeChecked();
  await expect(dlg.locator('[data-field="heights-on"]')).toBeChecked();
  await expect(dlg.locator('[data-field="facing-on"]')).toBeChecked();
  await dlg.getByRole("tab", { name: /Check/ }).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await expect(dlg).toHaveCount(0);
  expect(await inFile(page)).toEqual(mine);
});

test("a thickness with its decimal point slipped is asked about as it is typed, and one press puts it right", async ({ page }) => {
  await start(page);
  await generateAny(page);
  const dlg = await openProjectSetup(page);
  await dlg.getByRole("tab", { name: /Stock/ }).click();
  const field = dlg.locator('[data-field="t-carcass"]');
  await field.fill("7.8");
  await field.press("Enter");
  const note = dlg.locator('[data-note="t-carcass"]');
  await expect(note).toContainText("7.800 in? Check the decimal point.");
  await note.getByRole("button", { name: "Use 0.780 in" }).click();
  await expect(field).toHaveValue("0.78 in");
  await expect(note).toHaveCount(0);
  // The drawer and back sheets the wrong way round.
  for (const [id, v] of [["t-box", "0.23"], ["t-back", "0.47"]]) {
    await dlg.locator(`[data-field="${id}"]`).fill(v);
    await dlg.locator(`[data-field="${id}"]`).press("Enter");
  }
  await dlg.getByRole("button", { name: "Swap them" }).click();
  await expect(dlg.locator('[data-field="t-box"]')).toHaveValue("0.47 in");
  await expect(dlg.locator('[data-field="t-back"]')).toHaveValue("0.23 in");
  await expect(dlg.locator(".stock-notes")).toHaveCount(0);
});
