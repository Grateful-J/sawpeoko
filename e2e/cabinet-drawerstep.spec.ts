import { expect, test, type Page } from "@playwright/test";

// Drawer box corners (plugins/cabinet-generator/cabinet.js drawerStep), driven as a person would: a drawer base starts with butt
// joints; Step in the sides says what is cut in a line, names it in the group's summary and lists it under Cuts and holes; back on
// Butt joint all three are gone. A cabinet with no drawer box, and a trash pull-out, are not offered it.

const CABINET = "com.sawhorse3d.cabinet-generator";
const panel = `${CABINET}/cabinet`;
const requireKernel = !!process.env.REQUIRE_KERNEL;

async function start(page: Page) {
  await page.goto("/?autosave=0&io=basic");
  const vp = page.locator("main.vp");
  await expect(vp).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  if (!requireKernel && (await vp.getAttribute("data-kernel")) === "missing") test.skip(true, "kernel WASM not built");
  await expect(vp).toHaveAttribute("data-kernel", "ready");
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const row = page.locator(`.plugin-row[data-plugin="${CABINET}"]`);
  await row.locator('[data-do="enable"]').click();
  await page.getByRole("dialog", { name: "Enable Cabinet generator" }).getByRole("button", { name: "Enable" }).click();
  await expect(row).toHaveAttribute("data-status", "running", { timeout: 10_000 });
}

const root = (page: Page) => page.locator(`[data-panel="${panel}"]`);
const fld = (page: Page, id: string) => page.locator(`[data-panel="${panel}"] [data-field="${id}"]`);
const table = (page: Page, id: string) => page.locator(`[data-panel="${panel}"] [data-table="${id}"] tbody tr`);
const section = (page: Page, id: string) => page.locator(`[data-panel="${panel}"] [data-section="${id}"]`);
async function openSection(page: Page, id: string) {
  const head = section(page, id);
  if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
  await expect(head).toHaveAttribute("aria-expanded", "true");
}

test("drawer box corners: butt joints to start; Step in the sides says what is cut, in the summary and the cut list; not offered without a drawer box or on a trash pull-out", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, "preset").selectOption("drawers");
  await expect(section(page, "secBuild")).not.toContainText("stepped drawer corners");
  await openSection(page, "secBuild");
  await expect(fld(page, "drawerCorner")).toHaveValue("butt");
  await expect(fld(page, "drawerCorner").locator("option")).toHaveText(["Butt joint", "Step in the sides"]);
  await expect(root(page)).toContainText("The box's front and back walls butt between its sides. Glue and brads.");

  await fld(page, "drawerCorner").selectOption("step");
  await expect(fld(page, "drawerCorner")).toHaveValue("step");
  await expect(root(page)).toContainText("Each side is stepped at both ends; the box's front and back walls sit in the steps. Glue and brads.");
  await expect(root(page)).not.toContainText("butt between its sides");
  await expect(section(page, "secBuild")).toContainText("stepped drawer corners");
  await openSection(page, "secCuts");
  const stepRows = table(page, "holes").filter({ hasText: "Sides stepped" });
  await expect(stepRows).toHaveCount(1);
  await expect(stepRows).toContainText("Glue and brads, 2 or more a joint, at most 76.2 mm (3.000 in) apart");
  await expect(stepRows).toContainText("CNC");

  await openSection(page, "secBuild");
  await fld(page, "drawerCorner").selectOption("butt");
  await expect(root(page)).toContainText("butt between its sides");
  await expect(section(page, "secBuild")).not.toContainText("stepped drawer corners");
  await openSection(page, "secCuts");
  await expect(table(page, "holes").filter({ hasText: "Sides stepped" })).toHaveCount(0);

  // No drawer box: a wall cabinet. A trash pull-out keeps its butt joints.
  for (const preset of ["wall", "trash"]) {
    await fld(page, "preset").selectOption(preset);
    await openSection(page, "secBuild");
    await expect(fld(page, "joinery")).toHaveCount(1);
    await expect(fld(page, "drawerCorner")).toHaveCount(0);
  }
});
