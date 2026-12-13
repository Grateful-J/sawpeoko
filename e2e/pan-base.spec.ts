import {expect,test} from "@playwright/test";
import {action,openSection,cutRows,generate,pick,start,type,panel,q,fld,note,topNames,rows,selectCabinet} from "./kitchen";

test("change rack slots, reject tall dividers and see the cuts",async({page})=>{
  await start(page);
  await pick(page,"preset","pan");
  await type(page,"panSlots","3");
  await type(page,"panHeight","20");
  await expect(note(page,panel,"status")).toContainText("Lower the dividers");
  await type(page,"panHeight","12");
  await pick(page,"sec1Front","open");
  await generate(page,"Pan base 1");
  const cuts=await cutRows(page);
  expect(q(cuts,"Pan divider")).toBe(4);
  expect(q(cuts,"Door")).toBe(0);
  expect(q(cuts,"Pan rack bottom")).toBe(1);
});

test("convert the blind neighbor without resizing the sink",async({page})=>{
  await start(page);
  await pick(page,"preset","sink");
  await type(page,"width","40");
  await generate(page,"Sink base 1");
  const button=page.locator(`[data-panel="${rows}"] [data-action^="panFromBlind_"]`);
  await expect(button).toHaveCount(0);
  await action(page,panel,"newCabinet").click();
  await expect(action(page,panel,"newCabinet")).toHaveCount(0);
  await pick(page,"preset","blind");
  await type(page,"name","Blind base 42");
  await type(page,"width","50");
  await generate(page,"Blind base 42");
  await button.click();
  await expect(fld(page,panel,"panSide")).toHaveValue("right");
  await expect.poll(()=>topNames(page)).toEqual(["Pan base 42","Sink base 1"]);
  await selectCabinet(page,"Sink base 1");
  await openSection(page,"secSize");
  await expect(fld(page,panel,"width")).toHaveValue(/^40\b/);
});

test("check cookware and turn a pan without changing the rack",async({page})=>{
  await start(page);
  await pick(page,"preset","pan");
  await fld(page,panel,"measurePans").click();
  const result=note(page,panel,"cookwareResult");
  await type(page,"fitPanHigh","19");
  await type(page,"fitPanDeep","13");
  await expect(result).toContainText("Pan height needs");
  await action(page,panel,"swapPan").click();
  await expect(result).toContainText("2/6 checked");
  await expect(fld(page,panel,"fitPanHigh")).toHaveValue(/^13\b/);
  await type(page,"fitHandles","23");
  await expect(result).toContainText("Pot width needs");
  await action(page,panel,"clearCookware").click();
  await expect(result).toContainText("Zero skips");
  await expect(fld(page,panel,"panSlots")).toHaveValue("2");
  await expect(fld(page,panel,"panDepth")).toHaveValue(/^20\b/);
});
