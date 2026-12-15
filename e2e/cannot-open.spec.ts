import { expect, test } from "@playwright/test";
import { at } from "./helpers";
import { drawRoom, drawRunA, empty, fld, generate, note, openRoomSection, panel, pick, placeAt, roomAction, roomPanel, rows, selectCabinet, start, type } from "./kitchen";

// Rows and base frames' Cannot open list (plugins/cabinet-generator/clearance.js), driven as a person does.
// A blind base with the app's 3 in corner filler: nothing listed. A plain 42 in base with a cabinet round
// its corner: its doors are named. The numbers are worked in src/plugins/cabinet-clearance.test.ts.

const list = (page: import("@playwright/test").Page) => page.locator(`[data-panel="${rows}"] [data-note^="clash_"]`);

test("a blind base with its corner filler lists nothing; a plain base with a cabinet round its corner lists its doors", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("blind");
  await generate(page, "Blind base 1");
  await empty(page);
  await pick(page, "place", "cornerRight");
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 2");
  await selectCabinet(page, "Base 2");
  await expect(note(page, rows, "row")).toContainText("Row of 1: Base 2");
  await expect(list(page)).toHaveCount(0);
});

test("a plain 42 in base with a cabinet round its corner: Cannot open names its door, and the panel still shows its row", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "42");
  await generate(page, "Base 1");
  await empty(page);
  await pick(page, "place", "cornerRight");
  await generate(page, "Base 2");
  await selectCabinet(page, "Base 1");
  await expect(note(page, rows, "row")).toContainText("Row of 1: Base 1");
  await expect(list(page).first()).toContainText("Base 1: Left door hits Base 2 when opened");
});

test("a cabinet that cannot be checked against the room says so: the room moved, then put back", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 120, 60);
  await drawRunA(page, "100");
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await placeAt(page, 14, 3);
  await empty(page);
  // A new range has its handle 30 in out: nothing is left out of the check.
  await openRoomSection(page, "appliances");
  await fld(page, roomPanel, "appKind").selectOption("range");
  await roomAction(page, "appAdd").click();
  await expect(fld(page, roomPanel, "appReach")).toHaveValue(/^30\b/);
  const left = page.locator(`[data-panel="${rows}"] [data-note^="unchecked_"]`);
  await selectCabinet(page, "Base 1");
  await expect(note(page, rows, "row")).toContainText("Row of 1");
  await expect(left).toHaveCount(0);

  // The Room group unlocked and moved by hand: its walls and appliances are not where the check reads them.
  await page.getByRole("tab", { name: "Outliner" }).click();
  await page.locator('.outline li[data-kind="group"]', { hasText: "Room" }).first().locator(".label").first().click();
  await page.getByRole("button", { name: "Unlock Room", exact: true }).click();
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await page.keyboard.press("m");
  const [x, y] = await at(page, [0, 0, 0]);
  await page.mouse.move(x, y, { steps: 3 });
  await page.mouse.click(x, y);
  const [x2, y2] = await at(page, [20, 0, 0]);
  await page.mouse.move(x2, y2, { steps: 6 });
  await page.keyboard.type("6");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(left).toHaveText(/Walls and appliances were not checked: the Room was moved/);
  // The cabinets are still checked, and one undo has the walls back in the check.
  await page.keyboard.press("Control+z");
  await expect(left).toHaveCount(0);
});
