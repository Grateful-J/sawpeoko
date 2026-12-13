import { expect, test } from "@playwright/test";
import { boxed, cutRows, drawRoom, fld, roomAction, roomPanel, solidsNow, start } from "./kitchen";

test("place a diagonal upper and edit it from the return wall", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 72, 60);
  await page.keyboard.press("Escape");
  const field = (id: string) => fld(page, roomPanel, id);
  const button = (id: string) => roomAction(page, "diagonal" + id);
  const before = await cutRows(page);
  await field("editWall").selectOption("0");
  await button("Left").click();
  const reach = field("diagonalReach");
  await reach.fill("65");
  await reach.press("Enter");
  await expect(button("Apply")).toBeDisabled();
  await reach.fill("27");
  await reach.press("Enter");
  await button("Apply").click();
  const base = async () => boxed(await solidsNow(page), [45, 0, 54, 72, 27, null]).length;
  await expect.poll(base).toBe(1);
  expect(await cutRows(page)).toEqual(before);
  await field("editWall").selectOption("1");
  await expect(button("Right")).toContainText("Edit");
  await button("Right").click();
  await field("diagonalOpen").click();
  await expect(field("diagonalOpen")).toBeChecked();
  const count = (await solidsNow(page)).length;
  await button("Apply").click();
  await expect.poll(async () => (await solidsNow(page)).length).toBe(count - 1);
  await button("Right").click();
  await button("Remove").click();
  await expect.poll(base).toBe(0);
  expect(await cutRows(page)).toEqual(before);
});

test("wrap a corner, mix storage levels and edit from either end without adding cuts", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 72, 60);
  await page.keyboard.press("Escape");
  const field = (id: string) => fld(page, roomPanel, id);
  const press = (id: string) => roomAction(page, "diagonal" + id).click();
  const before = await cutRows(page);
  await field("editWall").selectOption("0");
  await press("Left");
  await field("diagonalShape").selectOption("wrap");
  await field("diagonalReturn").fill("46.75");
  await field("diagonalReturn").press("Enter");
  await field("diagonalOpen").click();
  for (const [i, style] of ["susan", "glasses", "tray"].entries()) {
    await field("diagonalLevel"+i).selectOption(style);
  }
  await field("diagonalSizeTray").click();
  await field("diagonalRails1").click();
  for (const [id, value] of [["Rows1_1","3"],["Start1_1","36"],["Start1_1","10"]]) {
    await field("diagonal"+id).fill(value);
    await field("diagonal"+id).press("Enter");
    if (value === "36") await expect(roomAction(page,"diagonalApply")).toBeDisabled();
  }
  await press("Apply");
  await expect.poll(async () => boxed(await solidsNow(page), [48,0,54,72,46.75,null]).length).toBe(1);
  await field("editWall").selectOption("1");
  await press("Right");
  await expect(field("diagonalReach")).toHaveValue(/46(\.75| 3\/4)/);
  await expect(field("diagonalReturn")).toHaveValue(/^24\b/);
  await expect(field("diagonalLevel1")).toHaveValue("glasses");
  await expect(field("diagonalRows1_0")).toHaveValue("3");
  await expect(field("diagonalStart1_0")).toHaveValue(/^10\b/);
  await expect(field("diagonalDiameter")).toHaveValue(/^18\b/);
  await field("diagonalRails1").click();
  await field("diagonalLevel1").selectOption("shelf");
  await press("Cancel");
  await press("Right");
  await expect(field("diagonalLevel1")).toHaveValue("glasses");
  await expect(field("diagonalRows1_0")).toHaveValue("3");
  await field("diagonalOpen").click();
  await press("Apply");
  await expect(roomAction(page,"diagonalApply")).toHaveCount(0);
  expect(await cutRows(page)).toEqual(before);
});
