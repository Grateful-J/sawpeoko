import { expect, test, type Page } from "@playwright/test";
import type { Nesting } from "../src/kernel/types";
import { CABINET, fld, markHinges, panel, start } from "./kitchen";
import { savedFiles } from "./saved-files";
import { applyProject, clearModel, generateAny, nestNow, openProjectSetup } from "./project";

// A blank file, one cabinet, Carbide Create files: what a person does first (the owner's demo, 2026-12-16, was refused three
// ways). Nothing is set in the file: the sheets, the nesting and the bits are what the app starts with.

const IN = 0.0254;
/** A person's own device: not the bare shop and file a test driver is given. */
const asPerson = (page: Page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
/** Every refusal or question in the dialog, as its own line. */
const asks = (page: Page) => page.getByRole("dialog", { name: "The nesting has problems" }).locator("li").allInnerTexts();

/** The Carbide Create files button, with the Nesting section open. */
async function c2dButton(page: Page) {
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  const button = page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" });
  await expect(button).toBeEnabled();
  return button;
}

/** Save Carbide Create files: the thickness question answered once when it is asked, and nothing else in the way. */
async function cut(page: Page, asked: boolean) {
  const button = await c2dButton(page);
  const n = (await page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never)) as { pieces: { saw?: boolean; kind: string }[]; unplaced: unknown[] };
  expect(n.unplaced).toEqual([]);
  const sheets = n.pieces.filter((p) => !p.saw && p.kind === "sheet").length;
  const files = await savedFiles(page, sheets + 1, async () => {
    await button.click();
    const dlg = page.getByRole("dialog", { name: "The nesting has problems" });
    if (asked) {
      await expect(dlg).toBeVisible();
      expect((await asks(page)).filter((t) => !t.startsWith("Cut from"))).toEqual([]);
      await dlg.getByRole("button", { name: "Yes, cut" }).click();
    }
    else await page.waitForTimeout(1500).then(async () => expect(await asks(page)).toEqual([]));
  });
  expect(files.filter((f) => f.name.endsWith(".c2d"))).toHaveLength(sheets);
}

for (const preset of ["base", "drawers"]) {
  test(`a blank file with ${preset} checks attachment drilling before cutting`, async ({ page }) => {
    test.setTimeout(120_000);
    await asPerson(page);
    await start(page);
    await fld(page, panel, "preset").selectOption(preset);
    if (preset === "base") await markHinges(page);
    await generateAny(page);
    if (preset === "drawers") {
      await (await c2dButton(page)).click();
      const dialog = page.getByRole("dialog", { name: "The nesting has problems" });
      await expect(dialog).toContainText("Match drawer faces");
      await expect(dialog.getByRole("button", { name: /anyway|Yes, cut/ })).toHaveCount(0);
    } else await cut(page, true);
  });
}

test("Project setup once, then File > New: the new file is on its sheets, and cuts with no question", async ({ page }) => {
  test.setTimeout(90_000);
  await asPerson(page);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.780", box: "0.500", back: "0.220", base: "frame" });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "New", exact: true }).click();
  await page.locator("dialog.unsaved-dialog button", { hasText: "Discard" }).click();
  await expect(page.locator("#hint")).toContainText("New model.");
  const { library } = await nestNow(page);
  const thick = library.stocks.filter((s) => /^47 X by 48 Y in/.test(s.name)).map((s) => Number((s.thickness / IN).toFixed(3)));
  expect(thick).toEqual([0.78, 0.5, 0.22]);
  // Nothing was done yet, so there is nothing to undo.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await expect(page.locator(`.plugin-row[data-plugin="${CABINET}"]`)).toHaveAttribute("data-status", "running");
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generateAny(page);
  await cut(page, false);
});

test("a file that never got its sheets: one button puts Project setup's in, and one a bit that was never measured right", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.780", box: "0.500", back: "0.220", base: "toekick" });
  // The sheets taken back out, and the cabinet: a file as it was, on 4 x 8 sheets at 23/32 in, by a person whose Project setup is done.
  for (let k = 0; k < 2; k++) await page.keyboard.press("Control+z");
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects", "0");
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generateAny(page);
  const dlg = page.getByRole("dialog", { name: "The nesting has problems" });
  await (await c2dButton(page)).click();
  await expect(dlg).toContainText("is 23/32 in");
  await expect(dlg).not.toContainText("as drawn");
  // One button puts it all right, the spacing and the bits too: nothing else is offered as a fix.
  await expect(dlg.locator(".btnrow button")).toHaveText(["CNC setup…", "Use my Project setup sheets", "Stock…", "Cancel"]);
  await dlg.getByRole("button", { name: "Use my Project setup sheets" }).click();
  await expect(page.locator("#hint")).toContainText("Project sheets and spacing updated");
  // The dado bit of the demo: in the library, its flutes and shank never typed.
  await page.evaluate(() => {
    const shop = JSON.parse(localStorage.getItem("sawhorse.cam.shop")!);
    shop.jobs.tools.pocket = "seed-downcut";
    localStorage.setItem("sawhorse.cam.shop", JSON.stringify(shop));
  });
  await (await c2dButton(page)).click();
  await expect(dlg.locator("header")).toHaveText("Check your bits");
  await dlg.getByRole("button", { name: /^Use Sharpro 1\/4 in compression/ }).click();
  await cut(page, false);
});

test("repair keeps this file's hold-down space and asks before using another computer's thickness", async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await generateAny(page);
  const setup = await openProjectSetup(page);
  await setup.getByRole("tab", { name: /Stock/ }).click();
  await setup.getByLabel("Prefer shorter CNC blanks").check();
  for (const [selector, value] of [
    ['[data-field="t-carcass"]', "0.71875"], ['[data-field="t-back"]', "0.220"],
    ['[data-field="sheet-width"]', "47"], ['[aria-label="Hold-down band per edge"]', "0.5"],
    ['[aria-label="Placement error per edge"]', "0.25"],
  ]) {
    const field = setup.locator(selector);
    await field.fill(value);
    await field.press("Enter");
  }
  await setup.getByRole("tab", { name: /Check/ }).click();
  await setup.locator('[data-action="project-apply"]').click();
  await expect(setup).toBeHidden();
  await applyProject(page, { carcass: "0.780", back: "0.220", base: "toekick" });
  // Undo only the stock edit. The cabinet panel still draws for the project's 0.780 in sheet.
  await page.keyboard.press("Control+z");
  await clearModel(page);
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generateAny(page);
  // The receiving device has different stock and has never measured the file's sheets.
  const device = await page.evaluate(() => {
    const key = "sawhorse.project-setup";
    const local = JSON.parse(localStorage.getItem(key)!);
    local.thickness.carcass = 0.720 * 0.0254;
    local.sheet.width = 48 * 0.0254;
    localStorage.setItem(key, JSON.stringify(local));
    localStorage.removeItem("sawhorse.caliper-ok");
    return localStorage.getItem(key);
  });
  const dlg = page.getByRole("dialog", { name: "The nesting has problems" });
  await (await c2dButton(page)).click();
  await expect(dlg).toContainText("is 23/32 in");
  await dlg.getByRole("button", { name: "Use my Project setup sheets" }).click();
  await expect(dlg).toBeHidden();
  const library = () => page.evaluate(async () => {
    const { __sawhorse } = window as unknown as { __sawhorse: { nest(): Promise<Nesting> } };
    return (await __sawhorse.nest()).library;
  });
  await expect.poll(async () => (await library()).stocks.some(s => Math.abs(s.thickness / IN - 0.780) < 1e-6)).toBe(true);
  const { settings } = await library();
  expect(settings.sheetSize?.width).toBeCloseTo(47 * IN, 8);
  expect(settings.blank).toMatchObject({ x: false, size: 45 * IN, band: 0.5 * IN, error: 0.25 * IN });
  expect(await page.evaluate(() => localStorage.getItem("sawhorse.project-setup"))).toBe(device);
  expect(await page.evaluate(() => localStorage.getItem("sawhorse.caliper-ok"))).toBeNull();
  await cut(page, true);
  await cut(page, false);
});

test("parts held by a skin: refused, and one button holds them with tabs instead", async ({ page }) => {
  test.setTimeout(90_000);
  await asPerson(page);
  await start(page);
  await page.getByRole("button", { name: "Set up the project" }).click();
  const setup = page.getByRole("dialog", { name: "Project setup" });
  await setup.locator('[data-tab="stock"]').click();
  await setup.getByRole("button", { name: /^Use measured sizes of/ }).click();
  await setup.locator('[data-tab="head"]').click();
  await setup.locator('[data-field="project-hold"]').selectOption("skin");
  await setup.locator('[data-tab="check"]').click();
  await setup.locator('[data-action="project-apply"]').click();
  await expect(setup).toHaveCount(0);
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generateAny(page);
  await (await c2dButton(page)).click();
  const dlg = page.getByRole("dialog", { name: "The nesting has problems" });
  await expect(dlg).toContainText("you hold the parts with a skin");
  await dlg.getByRole("button", { name: "Hold them with tabs" }).click();
  await expect(page.locator("#hint")).toContainText("Parts are held by tabs");
  await cut(page, false);
});

test("a short hole bit cannot substitute a hand drill for a through pull hole", async ({ page }) => {
  await asPerson(page);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page, true);
  await generateAny(page);
  await (await c2dButton(page)).click();
  const dialog = page.getByRole("dialog", { name: "The nesting has problems" });
  await expect(dialog).toContainText("through hole would stop at 14 mm");
  await expect(dialog.getByRole("button", { name: /anyway|Yes, cut/ })).toHaveCount(0);
});
