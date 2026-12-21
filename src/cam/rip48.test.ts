import { describe, expect, it } from "vitest";
import { readSetup, setupProblem, shopSetup, stockPlan, withProjectBits } from "./project";
import { defaultShop } from "./store";
import { v24Stock } from "./v20Stock";
import type { StockLibrary } from "../kernel/types";

const inch = 0.0254;
const size = (x: number, y: number) => ({ length: x * inch, width: y * inch });
const s = { ...shopSetup(), ...v24Stock(shopSetup()) };
const lib: StockLibrary = { stocks: [], defaults: {}, settings: { kerf: 0.003, trim: 0, algorithm: "guillotine" } };
const stock = (setup = s) => {
  const { op } = stockPlan(lib, setup, false, inch / 4);
  if (op.op !== "batch") throw Error();
  const last = op.ops.at(-1);
  if (last?.op !== "set_nest_settings") throw Error();
  return { settings: last.settings, sheets: op.ops.flatMap(o => o.op === "define_stock" && o.stock.kind === "sheet" ? [o.stock] : []) };
};

describe("48 inch CNC blanks", () => {
  it.each([[48,48,47],[48,30,47],[24,24,24],[24,48,24],[47,48,47],[47.99,48,47.99]])("X %s Y %s nests at X %s", (x, y, target) => {
    const { settings, sheets } = stock({ ...s, sheet: size(x,y) });
    expect(settings.sheetSize).toEqual(size(target,y));
    expect(settings.overflow?.sheetSize).toEqual(size(96,48));
    expect(sheets.slice(0,4)).toMatchObject(Array(4).fill(size(target,y)));
    expect(sheets.slice(4)).toMatchObject(Array(4).fill(size(96,48)));
  });
  it("can keep the full sheet and saves that choice", () => {
    expect(stock(readSetup({ ...s, rip48X: false })).settings.sheetSize).toEqual(size(48,48));
    expect(stock({ ...s, cnc: false }).settings.sheetSize).toEqual(size(48,48));
    expect(stock(readSetup({ ...s, rip48X: 'false' })).settings.sheetSize).toEqual(size(47,48));
  });
  it("refuses a shorter-blank target that exceeds the ripped X", () => {
    const tools = withProjectBits(defaultShop().tools);
    const blank = { x:true, size:47.5*inch, band:inch/2, error:inch/4 };
    expect(setupProblem({ ...s, blank }, tools)).toMatch(/maximum/);
    expect(setupProblem({ ...s, blank: { ...blank, x:false } }, tools)).toBeNull();
  });
});
