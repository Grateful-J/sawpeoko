import { expect, test, type Page } from "@playwright/test";
import { CABINET, fld, panel, start } from "./kitchen";
import { savedFiles } from "./saved-files";
import { applyProject, generateAny, nestNow } from "./project";

// A blank file, one cabinet, Carbide Create files: what a person does first (the owner's demo, 2026-12-16, was refused three
// ways). Nothing is set in the file: the sheets, the nesting and the bits are what the app starts with.

const IN = 0.0254;
/** A person's own device: not the bare shop and file a test driver is given. */
const asPerson = (page: Page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
/** Every refusal or question in the dialog, as its own line. */
const asks = (page: Page) => page.getByRole("dialog", { name: "The nesting has problems" }).locator("li").allInnerTexts();

/** Save Carbide Create files: the thickness question answered once when it is asked, and nothing else in the way. */
async function cut(page: Page, asked: boolean) {
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  const button = page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" });
  await expect(button).toBeEnabled();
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
  test(`nothing set up: a blank file and one ${preset} cabinet is cut files, after one question`, async ({ page }) => {
    test.setTimeout(120_000);
    await asPerson(page);
    await start(page);
    await fld(page, panel, "preset").selectOption(preset);
    await generateAny(page);
    await cut(page, true);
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
  const thick = library.stocks.filter((s) => /^4 x 4/.test(s.name)).map((s) => Number((s.thickness / IN).toFixed(3)));
  expect(thick).toEqual([0.78, 0.5, 0.22]);
  // Nothing was done yet, so there is nothing to undo.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await expect(page.locator(`.plugin-row[data-plugin="${CABINET}"]`)).toHaveAttribute("data-status", "running");
  await fld(page, panel, "preset").selectOption("base");
  await generateAny(page);
  await cut(page, false);
});
