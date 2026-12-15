import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { solids } from "./helpers";
import { action, drawRoom, drawRunA, empty, fld, generate, openRoomSection, openSection, panel, placeAt, roomPanel, rows, selectCabinet, start, topNames, type } from "./kitchen";
import { applyProject, clearModel, cutRowsM, generateAny } from "./project";

// Laminate bought as 4 x 10 ft sheets and glued on by hand (docs/LAMINATE.md), in the running app as a person does it: said once in
// Project setup, on the cabinets made after, counted in the shopping list, drawn on the cut plan, put on a cabinet drawn before
// with one click, and measured by Room layout with it on. The numbers are worked by hand here, in millimetres.

const IN = 25.4;
const L = 0.9;
const U = 1.2;
const BLUE = "Test blue";
const OAK = "Test oak";
const SHEETS = { thickness: "0.9 mm", name: BLUE, sheets: { under: { name: OAK, thickness: "1.2 mm" } } };

type Bom = { item: string; qty: number; unit: string };
/** Every piece of laminate on the parts' shopping lists, with how many the whole model takes. */
const pieces = async (page: Page) => (await cutRowsM(page)).flatMap((r) => ((r as unknown as { bom?: Bom[] }).bom ?? []).filter((b) => b.item.startsWith("Laminate, ")).map((b) => ({ on: r.name, text: b.item, qty: b.qty * r.qty })));
const mm = (inches: number) => inches * IN;
const part = async (page: Page, name: string) => {
  const r = (await cutRowsM(page)).filter((x) => x.name === name);
  expect(r.length, name).toBe(1);
  return r[0];
};

test("said once in Project setup: a new upper is cut a layer under its size, its pieces counted, two laminates to buy, a cut plan saved", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.752", facing: SHEETS });
  await clearModel(page);

  await fld(page, panel, "preset").selectOption("wall");
  await openSection(page, "secSize");
  const typed = { width: await fld(page, panel, "width").inputValue(), height: await fld(page, panel, "height").inputValue() };
  await openSection(page, "secBand");
  await expect(fld(page, panel, "lamPickEdges")).toBeVisible();
  await expect(fld(page, panel, "lamPickUnder")).toHaveValue("other");
  const table = page.locator(`[data-panel="${panel}"] [data-table="lamRows"] tbody tr`);
  await expect(table.filter({ hasText: /underside/i })).toHaveCount(1);
  await generateAny(page);

  // The box is the typed height less the 1.2 mm under it, and stands that far up.
  const height = parseFloat(typed.height);
  const side = await part(page, "Left side");
  expect(mm(side.size[2])).toBeCloseTo(mm(height) - U, 1);
  const box = await solids(page);
  expect(mm(Math.min(...box.map((s) => s.min[2])))).toBeCloseTo(U, 1);
  expect(mm(Math.max(...box.map((s) => s.max[2])))).toBeCloseTo(mm(height), 1);

  // Two faces to every door, each the door's finished size: its wood and a strip on each edge.
  const list = await pieces(page);
  const doors = (await cutRowsM(page)).filter((r) => /door$/i.test(r.name));
  const faces = list.filter((p) => / door face /.test(p.text));
  expect(faces.reduce((n, p) => n + p.qty, 0)).toBe(2 * doors.reduce((n, d) => n + d.qty, 0));
  const door = doors.find((d) => d.name === faces[0].on)!;
  const [, a, b] = /face ([\d.]+) x ([\d.]+) mm$/.exec(faces[0].text)!;
  expect(Number(a)).toBeCloseTo(mm(door.size[2]) + 2 * L, 0);
  expect(Number(b)).toBeCloseTo(mm(door.size[1]) + 2 * L, 0);
  expect(faces[0].text).toContain(`Laminate, ${BLUE}, 0.9 mm: `);
  expect(list.filter((p) => p.text.startsWith(`Laminate, ${OAK}, 1.2 mm: underside `)).map((p) => p.qty)).toEqual([1]);

  // What to buy: one sheet of each, spares rounded up to a second.
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.locator(".cutlist .btnrow").getByRole("button", { name: "Shopping list ›" }).click();
  const group = page.locator('[data-testid=shopping] [data-category="laminate"]');
  const row = (name: string) => group.locator("li[data-shop-row]", { hasText: name });
  await expect(row(BLUE)).toContainText("Needs 1 sheet");
  await expect(row(OAK)).toContainText("Needs 1 sheet");
  await expect(row(BLUE)).toContainText(/4 x 10 ft/);
  await expect(row(BLUE)).toContainText(/Pieces: \d+ × door face, \d+ × edge strip/);
  await expect(page.locator("[data-testid=shopping] li[data-shop-row]", { hasText: "Laminate, " })).toHaveCount(0);
  await row(BLUE).getByRole("spinbutton").or(row(BLUE).getByRole("textbox")).first().fill("100");
  await expect(row(BLUE).getByTestId("shop-cost")).toContainText("$200.00");

  // The cut plan: both laminates, every piece; saved as a PDF.
  await group.getByRole("button", { name: "Laminate cut plan" }).click();
  const plan = page.getByRole("dialog", { name: "Laminate cut plan" });
  await expect(plan.locator("h5")).toHaveCount(2);
  await expect(plan.locator("h5").first()).toContainText(BLUE);
  await expect(plan.locator("svg")).toHaveCount(2);
  await expect(plan.locator("tbody tr", { hasText: /underside/i })).toContainText("Bottom");
  await expect(plan.getByRole("alert")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("plan.png") });
  const saving = page.waitForEvent("download");
  await plan.getByRole("button", { name: "Save as PDF" }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toMatch(/laminate.*\.pdf$/i);
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
  await plan.getByRole("button", { name: "Close" }).click();
  await expect(plan).toHaveCount(0);
});

test("a base drawn before the project said sheets: one button laminates it at the size it has, one undo takes it off", async ({ page }) => {
  test.setTimeout(150_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generateAny(page);
  const bare = await part(page, "Door");
  await applyProject(page, { carcass: "0.752", facing: SHEETS });
  await selectCabinet(page, "Base");
  const fix = page.locator(`[data-panel="${rows}"] [data-action^="fix_"][data-action$="_facing"]`);
  await expect(fix).toHaveText("Use the project's laminate");
  expect(await pieces(page)).toEqual([]);
  await fix.click();
  await expect.poll(async () => (await pieces(page)).length).toBeGreaterThan(0);
  const door = await part(page, "Door");
  // A strip off each edge. The thickness is the door's own sheet: its layers go on over it.
  for (const k of [1, 2]) expect(mm(bare.size[k]) - mm(door.size[k])).toBeCloseTo(2 * L, 1);
  expect(door.size[0]).toBeCloseTo(bare.size[0], 4);
  // A base on a toe kick or the floor takes none underneath.
  expect((await pieces(page)).filter((p) => / underside /.test(p.text))).toEqual([]);
  await expect(fix).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await pieces(page)).length).toBe(0);
  expect((await part(page, "Door")).size).toEqual(bare.size);
});

test("uppers laminated underneath hang with the laminate's face at the project's height, level for the lights", async ({ page }) => {
  test.setTimeout(600_000);
  await start(page, true);
  await drawRoom(page, 96, 30);
  await drawRunA(page, "48");
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "24");
  await generate(page, "Base 1");
  await placeAt(page, 60, 12);
  await applyProject(page, { carcass: "0.752", heights: true, facing: SHEETS });
  await empty(page);
  await selectCabinet(page, "Base 1");
  await action(page, rows, "overGo_uppers").click();
  await expect.poll(async () => (await topNames(page)).filter((n) => /^B\d · Wall \d$/.test(n)).length).toBe(1);

  // 54 to 93 in finished: the sides start 1.2 mm up and end at 93 in. (The run's own outline in the room is 54 to 93.)
  const high = (await solids(page)).filter((s) => s.min[2] > 50 && s.max[0] - s.min[0] < 1 && s.max[2] - s.min[2] > 30);
  expect(high.length).toBe(2);
  expect(mm(Math.min(...high.map((s) => s.min[2])))).toBeCloseTo(54 * IN + U, 1);
  expect(mm(Math.max(...high.map((s) => s.max[2])))).toBeCloseTo(93 * IN, 1);
  const room = page.locator(`[data-panel="${roomPanel}"]`);
  await expect(room).toContainText("2 cabinets on 2 runs");
  await openRoomSection(page, "lights");
  await expect(room.locator('[data-note="lightLam"]')).toContainText("Glue the laminate under the uppers first");
  await expect(room.locator('[data-table="lightTable"] tbody tr')).toHaveCount(1);
  // 54 in to the laminate, over a 36 in counter.
  await expect(room.locator('[data-note="lightGaps"]')).toContainText(/B: 18 in over the counter/);
  await page.screenshot({ path: test.info().outputPath("lights.png") });
});

test("sheet order previews assigned stocks and leaves the cut list alone",async({page})=>{
  await start(page);
  await generateAny(page);
  const before = await cutRowsM(page);
  await page.getByRole("tab",{name:"Cut list"}).click();
  await page.locator(".cutlist .btnrow").getByRole("button",{name:"Shopping list ›"}).click();
  await page.getByRole("button",{name:"4 × 8 sheet order"}).click();
  const order=page.getByRole("dialog",{name:"Sheet order"});
  await expect(order.locator("article").first()).toContainText("Baltic birch");
  await order.locator("summary").first().click();
  await order.locator("details details summary").first().click();
  await expect(order.locator("svg").first()).toBeVisible();
  await order.getByRole("button",{name:"Close"}).click();
  expect(await cutRowsM(page)).toEqual(before);
});

test("dealer faces and a painted left end use separate sheets and no loose door faces",async({page})=>{
  await start(page);
  await generateAny(page);
  await applyProject(page,{carcass:"18 mm",dealer:"19.1 mm",name:"Baltic birch",facing:{thickness:"0.9 mm",name:BLUE,sheets:{under:"same"}}});
  await clearModel(page);
  await fld(page,panel,"preset").selectOption("wall");
  await openSection(page,"secBand");
  await fld(page,panel,"lamPaintLeft").click();
  await expect(fld(page,panel,"lamPaintLeft")).toBeChecked();
  await generateAny(page);
  const left=await part(page,"Left side");
  expect(left.material).toBe("Cabinet plywood · Baltic birch");
  expect(mm(left.size[0])).toBeCloseTo(18,5);
  const doors=(await cutRowsM(page)).filter(x=>/door$/i.test(x.name));
  expect(doors.length).toBeGreaterThan(0);
  for (const d of doors) {
    expect(d.material).toBe("Door plywood · Double-faced");
    expect(mm(d.size[0])).toBeCloseTo(19.1,5);
  }
  const rows=await pieces(page);
  expect(rows.filter(x=>x.text.includes("door face"))).toHaveLength(0);
  expect(rows.filter(x=>x.text.includes(": side "))).toHaveLength(1);
  expect(rows.filter(x=>x.text.includes(": underside "))).toHaveLength(1);
  await page.getByRole("tab",{name:"Cut list"}).click();
  await page.locator(".cutlist .btnrow").getByRole("button",{name:"Shopping list ›"}).click();
  await page.getByRole("button",{name:"4 × 8 sheet order"}).click();
  const order=page.getByRole("dialog",{name:"Sheet order"});
  await expect(order.getByRole("button",{name:"Left side"})).toHaveCount(0);
  const right=order.getByRole("button",{name:"Right side"});
  await right.click();
  await expect(right).toHaveAttribute("aria-pressed","true");
  // Read as a person would: one sheet, and the laminate's thickness without its float's tail.
  await expect(order.locator("article h3").last()).toHaveText("1 sheet");
  await expect(order.locator("summary").filter({hasText:`${BLUE} 0.9 mm · sheet 1`})).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("order.png") });
});

test("move an existing cabinet onto two equal thickness stocks and undo it",async({page})=>{
  await start(page);
  await fld(page,panel,"preset").selectOption("base");
  await generateAny(page);
  const before=await part(page,"Door");
  await applyProject(page,{carcass:"0.752",dealer:"0.752",name:"Baltic birch"});
  await selectCabinet(page,"Base");
  const fix=page.locator(`[data-panel="${rows}"] [data-action="fixall_stock"]`);
  await fix.click();
  await expect.poll(async()=>(await part(page,"Door")).material).toBe("Door plywood · Double-faced");
  expect((await part(page,"Left side")).material).toBe("Cabinet plywood · Baltic birch");
  await expect(fix).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async()=>(await part(page,"Door")).material).toBe(before.material);
});
