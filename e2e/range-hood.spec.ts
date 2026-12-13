import { expect, test } from "@playwright/test";
import { boxed, cutRows, drawRoom, drawRunA, fld, openRoomSection, roomAction, roomPanel, solidsNow, start } from "./kitchen";

test("size a range hood, move the range and remove just the hood", async ({ page }) => {
  test.setTimeout(150_000);
  await start(page, true);
  await drawRoom(page, 96, 30);
  await drawRunA(page, "90");
  await page.keyboard.press("Escape");
  await openRoomSection(page, "appliances");
  const press = (id: string) => roomAction(page, id).click();
  async function enter(id: string, value: number) {
    const field = fld(page, roomPanel, id);
    await field.fill(String(value));
    await field.press("Enter");
  }
  await press("appAdd");
  await enter("appAt", 30);
  const before = await cutRows(page);
  await press("appHoodStart");
  await enter("appHoodWidth", 36);
  await enter("appHoodDepth", 22);
  await enter("appHoodHeight", 40);
  await expect(roomAction(page, "appHoodApply")).toBeDisabled();
  await enter("appHoodHeight", 20);
  await enter("appHoodGap", 32);
  await press("appHoodApply");
  const lip = async (x: number) => boxed(await solidsNow(page), [x, 0, 68, x + 36, 22, null]).length;
  await expect.poll(() => lip(27)).toBe(1);
  expect(await cutRows(page)).toEqual(before);
  await enter("appAt", 36);
  await expect.poll(() => lip(21)).toBe(1);
  await press("appHoodRemove");
  await expect.poll(() => lip(21)).toBe(0);
  expect(boxed(await solidsNow(page), [24, 0, 35.5, 54, 25, 36])).toHaveLength(1);
});

test("store above a turn or beside a riser, keeping the range and cut list", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, true);
  await drawRoom(page, 96, 30);
  await drawRunA(page, "90");
  await page.keyboard.press("Escape");
  await openRoomSection(page, "appliances");
  const press = (id: string) => roomAction(page, "appHood" + id).click();
  const field = (id: string) => fld(page, roomPanel, "appHood" + id);
  const enter = async (id: string, value: number) => {
    await field(id).fill(String(value));
    await field(id).press("Enter");
  };
  await roomAction(page, "appAdd").click();
  const cuts = await cutRows(page);
  await press("Start");
  await press("Under");
  await enter("Top",93);
  await enter("Stock",0.75);
  const clear = page.locator('[data-note="appHoodClear"]');
  await expect(clear).toContainText("28.5 in wide");
  await field("Route").selectOption("turn");
  await enter("Shelves",0);
  await enter("Zone",30);
  await expect(roomAction(page,"appHoodApply")).toBeDisabled();
  await enter("Zone",8);
  await expect(clear).toContainText("11.4 in high");
  await press("Apply");
  await expect(roomAction(page,"appHoodApply")).toHaveCount(0);
  await expect.poll(async () => boxed(await solidsNow(page), [null, 0, 72.1, null, 12, 80.1]).length).toBe(1);
  await field("Route").selectOption("rise");
  await expect(clear).toContainText("2 openings · 9.5 in wide");
  await field("Open").click();
  await press("Apply");
  await expect.poll(async () => boxed(await solidsNow(page), [null, 12, 72.1, null, 12.75, 93]).length).toBe(2);
  await press("Chimney");
  await press("Cancel");
  await expect(field("Route")).toHaveValue("rise");
  expect(await cutRows(page)).toEqual(cuts);
});
