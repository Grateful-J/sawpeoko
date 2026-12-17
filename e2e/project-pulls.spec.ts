import { expect, test, type Page } from "@playwright/test";
import { action, empty, fld, generate, graph, openSection, panel, pick, rows, selectCabinet, start } from "./kitchen";
import { cutRowsM, openProjectSetup } from "./project";

// Project setup > Hardware: one style, spacing and finish for upper and lower doors and drawers. Every cabinet is made with them,
// drawn; one cabinet may have its own; and a change of mind is one button for the rest.

const HANDLE = "Cabinet pull";
/** How many pulls the model shows. */
const shown = async (page: Page) => (await graph(page)).nodes.filter((n) => n.kind === "instance" && (n.name ?? n.label).startsWith(HANDLE)).length;

async function setPulls(page: Page, picks: Record<string, string>, carcass?: string) {
  const dlg = await openProjectSetup(page);
  await dlg.locator('[data-field="pulls-on"]').check();
  for (const [field, v] of Object.entries(picks)) await dlg.locator(`[data-field="${field}"]`).selectOption(v);
  await dlg.screenshot({ path: test.info().outputPath("setup.png") });
  if (carcass) {
    await dlg.getByRole("tab", { name: /Stock/ }).click();
    const t = dlg.locator('[data-field="t-carcass"]');
    await t.fill(carcass);
    await t.press("Enter");
  }
  await dlg.getByRole("tab", { name: /Check/ }).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await expect(dlg).toHaveCount(0);
  await page.getByRole("tab", { name: "Kitchen" }).click();
}

test("the project's pulls are drawn on every new cabinet, one cabinet has its own, and a new pick goes on the rest with one button", async ({ page }) => {
  test.setTimeout(150_000);
  await start(page);
  // One made before the project says: drilled for, nothing drawn.
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  expect(await shown(page)).toBe(0);
  await empty(page);
  await setPulls(page, { "pull-upperDoor": "knob", "pull-lowerDrawer": "cup", "pull-finish": "black" }, "0.752");
  await selectCabinet(page, "Base 1");
  await action(page, panel, "projectEdge").click();
  await expect.poll(() => shown(page)).toBe(1);
  await empty(page);

  // A drawer over two doors: a cup and two bars. The panel asks one thing about them.
  await fld(page, panel, "preset").selectOption("mixed");
  await openSection(page, "secFronts");
  await expect(fld(page, panel, "pullsFrom")).toHaveValue("project");
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("Doors: bar, 3 in · Drawers: cup, 3 in · matte black.");
  await expect(fld(page, panel, "doorPull")).toHaveCount(0);
  await generate(page, "Base 2");
  await expect.poll(() => shown(page)).toBe(4);
  await empty(page);
  await page.locator("#cv").screenshot({ path: test.info().outputPath("base.png") });
  // Bought: in the model, never in the cut list.
  expect((await cutRowsM(page)).some((r) => r.name.includes(HANDLE))).toBe(false);
  await page.getByRole("tab", { name: "Kitchen" }).click();

  // A wall cabinet takes the upper ones: two knobs. On its own: beside a base it needs the project's heights to hang at.
  await fld(page, panel, "preset").selectOption("wall");
  await pick(page, "place", "apart");
  await openSection(page, "secFronts");
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("Doors: knob · matte black.");
  await generate(page, "Wall 3");
  await expect.poll(() => shown(page)).toBe(6);

  // Its own: no pull on its doors, and no line or button asks for the project's.
  await openSection(page, "secFronts");
  await fld(page, panel, "pullsFrom").selectOption("own");
  await fld(page, panel, "doorPull").selectOption("none");
  await expect.poll(() => shown(page)).toBe(4);
  await expect(page.locator(`[data-panel="${rows}"] [data-action$="_pulls"]`)).toHaveCount(0);

  // The project changes its mind: one button does both bases in one undo, and the one with its own is left as it is.
  await empty(page);
  await setPulls(page, { "pull-lowerDrawer": "arch", "pull-finish": "champagne" });
  // Base 1 was made before the project and took only its pulls, so its hinge screws are still to be marked: "settings", not "pulls".
  await expect(action(page, panel, "edgeAll")).toHaveText("Use the project's settings on 2 cabinets");
  await action(page, panel, "edgeAll").click();
  await expect(page.locator("#hint")).toContainText("The project's settings are on 2 cabinets. Undo restores them together.");
  await expect(action(page, panel, "edgeAll")).toHaveCount(0);
  expect(await shown(page)).toBe(4);
  await selectCabinet(page, "Base 2");
  await openSection(page, "secFronts");
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("Doors: bar, 3 in · Drawers: arch, 3 in · champagne bronze.");
  await empty(page);
  await page.locator("#cv").screenshot({ path: test.info().outputPath("after.png") });
});
