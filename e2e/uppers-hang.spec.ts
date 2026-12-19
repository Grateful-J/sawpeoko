import { expect, test, type Page } from "@playwright/test";
import { applyProject } from "./project";
import { action, drawRoom, empty, fld, generate, hint, near, note, panel, pick, roomPanel, rows, selectCabinet, start, topNames, type } from "./kitchen";
import { solids } from "./helpers";

// Uppers hang, bases stand: an upper made beside a base goes to the project's upper bottom (54 in, the starting heights), one left
// on the floor has a button to hang it, and uppers can be made over some of a row only.

/** The lowest point of what stands from `x0` to `x1` in and over `above`, in inches. */
const bottom = async (page: Page, x0: number, x1: number, above = -1) => Math.min(...(await solids(page)).filter((s) => s.min[0] > x0 - 0.1 && s.max[0] < x1 + 0.1 && s.min[2] > above).map((s) => s.min[2]));
const both = async (page: Page, a: string, b: string) => {
  await selectCabinet(page, a);
  await page.getByRole("tab", { name: "Outliner" }).click();
  await page.locator('.outline li[data-kind="instance"]', { hasText: b }).first().locator(".label").first().click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("tab", { name: "Kitchen" }).click();
};

test("an upper beside a base is refused with no heights and hangs at 54 in with them; uppers go over two of a row of three", async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "24");
  await generate(page, "Base 1");
  for (const n of [2, 3]) {
    await empty(page);
    await pick(page, "place", "right");
    await generate(page, `Base ${n}`);
  }

  // No heights: there is nothing to hang it at, and it is not made on the floor.
  await empty(page);
  await fld(page, panel, "preset").selectOption("wall");
  await action(page, panel, "generate").click();
  await expect(page.getByText("How high your uppers hang is not set yet. Set it once for the kitchen: Shop > Project setup > Cabinets > Set the heights.").first()).toBeVisible();
  expect(await topNames(page)).toEqual(["Base 1", "Base 2", "Base 3"]);

  await applyProject(page, { carcass: "0.752", heights: true });

  // Two of the three: one button for those, beside the one for the whole row.
  await both(page, "Base 1", "Base 2");
  await expect(action(page, rows, "overGo_uppers")).toBeVisible();
  await expect(action(page, rows, "overGo_selected")).toHaveText("Uppers over these 2");
  await action(page, rows, "overGo_selected").click();
  await expect.poll(async () => (await topNames(page)).length).toBe(5);
  near(await bottom(page, 0, 24, 50), 54, 0.01);
  near(await bottom(page, 24, 48, 50), 54, 0.01);
  expect(await bottom(page, 48, 72, 50), "nothing over Base 3").toBe(Infinity);

  // One undo takes both. Then an upper to the right of Base 3 hangs at the same height, on no floor.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await topNames(page)).length).toBe(3);
  await selectCabinet(page, "Base 3");
  await empty(page);
  await fld(page, panel, "preset").selectOption("wall");
  await type(page, "width", "24");
  await pick(page, "place", "right");
  await action(page, panel, "generate").click();
  await expect(hint(page)).toContainText("Made Wall");
  near(await bottom(page, 72, 96), 54, 0.01);
});

test("a part of a row that has no uppers gets them when the rest has some already", async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "24");
  await generate(page, "Base 1");
  for (const n of [2, 3, 4]) {
    await empty(page);
    await pick(page, "place", "right");
    await generate(page, `Base ${n}`);
  }
  await applyProject(page, { carcass: "0.752", heights: true });
  await both(page, "Base 1", "Base 2");
  await action(page, rows, "overGo_selected").click();
  await expect.poll(async () => (await topNames(page)).length).toBe(6);
  // The whole row is refused: two uppers stand there. The other two are still offered theirs.
  await both(page, "Base 3", "Base 4");
  await expect(note(page, rows, "overRow")).toContainText("already stands where");
  await expect(action(page, rows, "overGo_uppers")).toHaveCount(0);
  await action(page, rows, "overGo_selected").click();
  await expect.poll(async () => (await topNames(page)).length).toBe(8);
  near(await bottom(page, 48, 72, 50), 54, 0.01);
  near(await bottom(page, 72, 96, 50), 54, 0.01);
});

test("an upper on the floor: the room says so, and one button hangs it at 54 in, in one undo step", async ({ page }) => {
  test.setTimeout(240_000);
  await start(page, true);
  await drawRoom(page, 96, 60);
  await fld(page, panel, "preset").selectOption("wall");
  await type(page, "width", "24");
  await generate(page, "Wall 1");
  await applyProject(page, { carcass: "0.752", heights: true });
  const room = page.locator(`[data-panel="${roomPanel}"]`);
  await expect(room).toContainText("Wall 1 stands on the floor: an upper hangs at 54 in.");
  // Its sides: tall, thin and no deeper than an upper (a room's wall is thicker).
  const cabinet = async () => Math.min(...(await solids(page)).filter((s) => s.max[2] - s.min[2] > 25 && s.max[0] - s.min[0] < 1 && s.max[1] - s.min[1] < 13).map((s) => s.min[2]));
  near(await cabinet(), 0, 0.01);
  await room.getByRole("button", { name: "Hang it at 54 in" }).click();
  await expect.poll(async () => Math.round((await cabinet()) * 100) / 100).toBe(54);
  await expect(room).not.toContainText("stands on the floor");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => Math.round((await cabinet()) * 100) / 100).toBe(0);
});
