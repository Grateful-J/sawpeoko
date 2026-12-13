import {expect,test} from "@playwright/test";
import {openRoomSection,drawRoom,drawRunA,fld,generate,placeAt,roomPanel,start,topNames,cutRows} from "./kitchen";

test("check leftover space on an occupied run without changing the cabinets",async({page})=>{
  await start(page,true);
  await drawRoom(page,60,30);
  await drawRunA(page,"30");
  await generate(page,"Cabinet 1");
  await placeAt(page,12,3);
  await expect.poll(()=>topNames(page)).toContain("A1 · Cabinet 1");
  await page.keyboard.press("Escape");
  const before=await cutRows(page);
  await openRoomSection(page,"runs");
  const toggle=fld(page,roomPanel,"showSpaces");
  const table=page.locator('[data-table="spaceRows"]');
  await toggle.click();
  await expect(table).toContainText("Check filler");
  await toggle.click();
  await expect(table).toHaveCount(0);
  expect(await cutRows(page)).toEqual(before);
});
