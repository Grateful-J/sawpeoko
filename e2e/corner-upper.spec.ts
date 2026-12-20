import { expect, test, type Page } from "@playwright/test";
import { clickPt, cutRows, drawRoom, drawRunA, fld, hint, note, q, roomAction, roomPanel, selectCabinet, solidsNow, start, topNames } from "./kitchen";

// The whole flow of a corner upper in the app: a corner clicked with the Void tool, made from the block at the top of the Room panel, changed from
// it, taken away and its place freed, and one opened from a wall's own button. Its shape is held in src/plugins/cabinet-void.test.ts, its
// door and the room round it in room-cornerfit.test.ts and room-cornerblock.test.ts.

const tool = (page: Page, id: string) => page.locator(`button.tool[data-tool$="${id}"]`);
const inPanel = (page: Page, text: string | RegExp) => page.locator(`[data-panel="${roomPanel}"]`).getByText(text);

test("click a corner, hang one cabinet across it, change it, take it away and free its place", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 72, 60);
  await page.keyboard.press("Escape");
  const before = await cutRows(page);

  // The floor of the corner is open on a side, so it is no space to fill: overhead it is.
  await tool(page, "void").click();
  await clickPt(page, [10, 10, 0]);
  await expect(note(page, roomPanel, "cornerHead")).toContainText("Corner upper · 24 in along walls");
  // The panel was scrolled to the walls: what was clicked is brought into view.
  await expect(note(page, roomPanel, "cornerHead")).toBeInViewport();
  await expect(note(page, roomPanel, "cornerSays")).toContainText("door, hinged on the");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  // Every level starts with a turntable, as wide as fits: the middle one is made a slide-out tray, the top one a plain shelf.
  await expect(fld(page, roomPanel, "cornerLevel_0")).toHaveValue("turntable");
  await expect(fld(page, roomPanel, "cornerLevel_1").locator("option", { hasText: "Slide-out tray" })).toHaveCount(1);
  await fld(page, roomPanel, "cornerLevel_1").selectOption("tray");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  await fld(page, roomPanel, "cornerLevel_2").selectOption("shelf");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath("block.png") });
  await roomAction(page, "cornerMake").click();
  await expect(hint(page)).toContainText("Made Corner upper 1.");
  expect(await topNames(page)).toContain("Corner upper 1");
  const made = await cutRows(page);
  for (const [name, n] of [["Void bottom", 1], ["Void top", 1], ["Void shelf", 2], ["Void turntable", 1], ["Tray side", 2], ["Tray front", 1], ["Tray back", 1], ["Tray bottom", 1], ["Runner strip", 2], ["Door", 1]] as const) expect(q(made, name), name).toBe(n);
  // It hangs: nothing of it is under its bottom, and it ends 24 in out along both walls (its doors turn in from there).
  const thick = (x: { min: number[]; max: number[] }) => x.max[2] - x.min[2];
  const flat = (await solidsNow(page)).filter((x) => x.min[2] > 40 && thick(x) > 0.5 && thick(x) < 1 && x.max[0] < 30 && x.max[1] < 30 && x.max[0] - x.min[0] > 13);
  const its = flat.filter((x) => x.max[0] - x.min[0] > 20);
  expect(its).toHaveLength(4);
  // The turntable: 15 in across, a bearing's 5/16 in over its own level, the bottom.
  const turns = flat.filter((x) => !its.includes(x)).sort((a, b) => a.min[2] - b.min[2]);
  const decks = [...its].sort((a, b) => a.min[2] - b.min[2]);
  expect(turns).toHaveLength(1);
  turns.forEach((x, i) => {
    for (const k of [0, 1]) expect(x.max[k] - x.min[k]).toBeLessThan(15.01);
    expect(x.volume).toBeCloseTo(Math.PI * 7.5 ** 2 * (x.max[2] - x.min[2]), 0);
    expect(x.min[2] - decks[i].max[2]).toBeCloseTo(5 / 16, 4);
  });
  // The tray's strips stand on the level over it, 2 13/16 in or so tall: on it exactly, and under the next.
  const strips = (await solidsNow(page)).filter((x) => Math.abs(x.min[2] - decks[1].max[2]) < 1e-4 && thick(x) > 2 && thick(x) < 4 && x.max[0] < 30 && x.max[1] < 30);
  expect(strips).toHaveLength(2);
  for (const x of its) for (const k of [0, 1]) {
    expect(x.min[k]).toBeGreaterThan(0.1);
    expect(x.max[k]).toBeLessThan(24);
  }
  await page.screenshot({ path: test.info().outputPath("made.png") });

  // Selected as it is made, the same block changes it in place.
  await expect(roomAction(page, "cornerMake")).toHaveText("Update it");
  await expect(fld(page, roomPanel, "cornerReach")).toHaveValue(/^24$/);
  await expect(fld(page, roomPanel, "cornerDepth")).toHaveValue(/^12$/);
  await fld(page, roomPanel, "cornerFront").selectOption("open");
  await expect(note(page, roomPanel, "cornerSays")).toContainText("Open shelves across the corner");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  await roomAction(page, "cornerMake").click();
  await expect(hint(page)).toContainText("Updated Corner upper 1.");
  const open = await cutRows(page);
  expect(q(open, "Door")).toBe(0);
  expect(q(open, "Runner strip")).toBe(2);
  expect((await topNames(page)).filter((n) => n.startsWith("Corner"))).toEqual(["Corner upper 1"]);

  // A pull-out under its door: a height that cannot be made offers the nearest that can, and one press makes it.
  await fld(page, roomPanel, "cornerFront").selectOption("pull");
  await expect(note(page, roomPanel, "cornerSays")).toContainText("over a pull-out");
  await expect(fld(page, roomPanel, "cornerLevel_0")).toHaveCount(0);
  await fld(page, roomPanel, "cornerPull").fill("4");
  await fld(page, roomPanel, "cornerPull").press("Enter");
  await expect(note(page, roomPanel, "cornerWhy")).toContainText("The pull-out is too short");
  await expect(roomAction(page, "cornerMake")).toBeDisabled();
  await roomAction(page, "cornerLineFix").click();
  await expect(note(page, roomPanel, "cornerWhy")).toHaveCount(0);
  await fld(page, roomPanel, "cornerPull").fill("15");
  await fld(page, roomPanel, "cornerPull").press("Enter");
  await expect(note(page, roomPanel, "cornerSays")).toContainText("over a pull-out");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath("pull-out-block.png") });
  await roomAction(page, "cornerMake").click();
  // The line at the bottom already says Updated, from the time before: the cut list tells.
  await expect.poll(async () => q(await cutRows(page), "Drawer front")).toBe(1);
  const pulls = await cutRows(page);
  for (const [name, n] of [["Door", 1], ["Drawer front", 1], ["Drawer side", 2], ["Drawer sub-front", 1], ["Drawer back", 1], ["Drawer bottom", 1], ["Drawer shelf", 1], ["Drawer rail", 2], ["Void shelf", 2]] as const) expect(q(pulls, name), name).toBe(n);
  // It is kept: selected again, the block still has it, as typed.
  await expect(fld(page, roomPanel, "cornerFront")).toHaveValue("pull");
  await expect(fld(page, roomPanel, "cornerPull")).toHaveValue(/^15$/);
  await page.screenshot({ path: test.info().outputPath("pull-out.png") });

  // Taken away, the room still keeps its place: said, with the button that frees it.
  await selectCabinet(page, "Corner upper 1");
  await page.keyboard.press("Delete");
  await expect(inPanel(page, /for an upper that is gone/)).toBeVisible();
  await page.locator(`[data-panel="${roomPanel}"]`).getByRole("button", { name: "Free the corner" }).click();
  await expect(inPanel(page, /for an upper that is gone/)).toHaveCount(0);
  expect(await cutRows(page)).toEqual(before);
});

test("from a wall's own button, over one that was only planned", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 72, 60);
  await page.keyboard.press("Escape");
  await fld(page, roomPanel, "editWall").selectOption("0");
  await roomAction(page, "diagonalLeft").click();
  await fld(page, roomPanel, "cornerFront").selectOption("plan");
  await roomAction(page, "diagonalApply").click();
  await expect(roomAction(page, "diagonalApply")).toHaveCount(0);
  const planned = (await solidsNow(page)).length;
  await roomAction(page, "diagonalLeft").click();
  await roomAction(page, "diagonalCut").click();
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
  await roomAction(page, "cornerMake").click();
  await expect(hint(page)).toContainText("Made Corner upper 1.");
  // The plan's drawing is gone: the cabinet stands in its place.
  await expect.poll(async () => (await solidsNow(page)).length).toBeGreaterThan(planned);
  expect((await topNames(page)).filter((n) => n.startsWith("Corner"))).toEqual(["Corner upper 1"]);
  await expect(inPanel(page, /does not fit|is gone|clear of/)).toHaveCount(0);
  // The wall's button finds it again.
  await page.keyboard.press("Escape");
  await roomAction(page, "diagonalLeft").click();
  await expect(roomAction(page, "cornerMake")).toHaveText("Update it");
});

test("in place of an upper that hangs in the corner, in one step: one undo brings it back", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 72, 60);
  await drawRunA(page, "20");
  await page.keyboard.press("Escape");
  await roomAction(page, "addUppers").click();
  // Until they stand the block is still about the run below, whose first button is Lowers: no fill.
  await expect(hint(page)).toContainText("Uppers B 20 in");
  await expect(roomAction(page, "fillRun_mode_base")).toHaveCount(0);
  await roomAction(page, "fillRun_1").click();
  await expect(hint(page)).toContainText(/Run B: 1 cabinet/);
  const upper = (await topNames(page)).find((n) => n.startsWith("B1"))!;
  expect(upper).toBeTruthy();
  const before = await cutRows(page);

  await tool(page, "void").click();
  await clickPt(page, [10, 10, 0]);
  await expect(roomAction(page, "cornerMake")).toHaveText("Make it in place of B1");
  await roomAction(page, "cornerMake").click();
  await expect(hint(page)).toContainText("Made Corner upper 1.");
  const names = await topNames(page);
  expect(names).toContain("Corner upper 1");
  expect(names.filter((n) => n.startsWith("B1"))).toEqual([]);
  await page.screenshot({ path: test.info().outputPath("in-place.png") });
  // The room keeps its place in a step of its own, after the one that made it.
  await page.keyboard.press("Escape");
  await expect(async () => {
    await page.keyboard.press("Control+z");
    expect(await topNames(page)).toContain(upper);
  }).toPass({ timeout: 10_000 });
  expect(await topNames(page)).not.toContain("Corner upper 1");
  expect(await cutRows(page)).toEqual(before);

  // It stops short of the wall's other corner: with the tips on that is said, once, and the button opens the block there.
  await fld(page, roomPanel, "tips").click();
  await expect(inPanel(page, /the uppers stop short of it. One upper fits there, 24 in along both walls/)).toBeVisible();
  await page.locator(`[data-panel="${roomPanel}"]`).getByRole("button", { name: "Hang an upper in this corner" }).click();
  await expect(note(page, roomPanel, "cornerHead")).toContainText("Corner upper · 24 in along walls");
  await expect(roomAction(page, "cornerMake")).toHaveText("Make it");
  await expect(roomAction(page, "cornerMake")).toBeEnabled();
});
