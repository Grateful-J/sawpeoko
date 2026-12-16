import { describe, expect, it } from "vitest";
import type { KernelOp, Nesting, NestSettings, StockDef, Unplaced } from "../kernel/types";
import { smallNesting } from "./fixture";
import { measuredAsDrawn, missingSheets } from "./missingSheet";

const IN = 0.0254;
const sheet = (name: string, t: number, w = 48, l = 48): StockDef => ({ name, kind: "sheet", thickness: t * IN, width: w * IN, length: l * IN, nominal: null, grain: "none" }) as StockDef;
const part = (tag: string, t: number, over: Partial<Unplaced> = {}): Unplaced => ({ row: 1, copy: 1, tag, name: "Drawer side", item: { node: Number(tag) }, size: [t * IN, 4 * IN, 20 * IN], material: "Drawer box plywood", stock: null, sheet: true, reason: "no_stock", asked: [48 * IN, 48 * IN], ...over });
/** The kitchen as it is: drawers drawn 0.52 in, and the 1/2 in sheets, the CNC's and the saw's, set to 0.45. */
const STOCK = [sheet("4 x 8 sheet, 1/2", 0.45, 48, 96), sheet("5 x 5 Baltic birch, 1/2", 0.4724, 60, 60), sheet("4 x 4 sheet, 3/4", 0.78), sheet("4 x 4 sheet, 1/2", 0.45), sheet("4 x 4 sheet, 1/4", 0.21)];
function job(unplaced: Unplaced[], stocks = STOCK, settings: Partial<NestSettings> = {}): Nesting {
  const n = smallNesting();
  const all = { ...n.settings, sheetSize: { width: 48 * IN, length: 48 * IN }, overflow: { sheetSize: { width: 48 * IN, length: 96 * IN }, kerf: IN / 8, trim: IN / 4 }, ...settings };
  return { ...n, pieces: [], unplaced, settings: all, library: { ...n.library, stocks, settings: all } };
}

describe("a sheet set to another thickness than its parts are drawn at", () => {
  it("is one question for all of them, about the CNC's sheet and the saw's together", () => {
    const n = job([part("1", 0.52), part("2", 0.52, { name: "Tray back" })]);
    const [m, ...more] = missingSheets(n);
    expect(more).toEqual([]);
    expect([m.drawn / IN, m.set / IN, m.parts.length]).toEqual([0.52, 0.45, 2]);
    expect([m.stock, m.stocks]).toEqual(["4 x 4 sheet, 1/2", ["4 x 4 sheet, 1/2", "4 x 8 sheet, 1/2"]]);
    // The 5 x 5 sheet is nearer and not one the job cuts from.
    expect(m.stocks).not.toContain("5 x 5 Baltic birch, 1/2");
    const op = measuredAsDrawn(n.library, m) as Extract<KernelOp, { op: "batch" }>;
    expect(op.ops).toHaveLength(2);
    for (const o of op.ops as Extract<KernelOp, { op: "define_stock" }>[]) {
      const was = STOCK.find((s) => s.name === o.replace)!;
      // Nothing but the thickness.
      expect(o.stock).toEqual({ ...was, thickness: 0.52 * IN });
    }
  });

  it("is never a sheet other parts are cut from, nor one of another nominal thickness", () => {
    const n = job([part("1", 0.52)]);
    n.pieces = [{ ...smallNesting().pieces[1], stock: "4 x 4 sheet, 1/2" }];
    expect(missingSheets(n)).toEqual([]);
    expect(missingSheets(job([part("1", 0.52)], [sheet("4 x 4 sheet, 3/4", 0.72), sheet("4 x 4 sheet, 1/4", 0.25)]))).toEqual([]);
    expect(missingSheets(job([part("1", 0.52)], []))).toEqual([]);
  });

  it("has no answer when parts are drawn at two thicknesses near one sheet", () => {
    expect(missingSheets(job([part("1", 0.52), part("2", 0.53)]))).toEqual([]);
    // Two sheets, two answers.
    expect(missingSheets(job([part("1", 0.52), part("2", 0.3)])).map((m) => m.stock)).toEqual(["4 x 4 sheet, 1/2", "4 x 4 sheet, 1/4"]);
    // No size set for the job: any sheet may be the one.
    expect(missingSheets(job([part("1", 0.52)], STOCK, { sheetSize: null })).map((m) => m.stock)).toEqual(["5 x 5 Baltic birch, 1/2"]);
  });

  it("is not asked for parts left off for another reason, or boards", () => {
    expect(missingSheets(job([part("1", 0.52, { reason: "too_large" }), part("2", 0.52, { sheet: false })]))).toEqual([]);
    // That thickness is there: it is not the thickness.
    expect(missingSheets(job([part("1", 0.45)]))).toEqual([]);
  });

  it("changes nothing when the sheet was changed since it was asked", () => {
    const n = job([part("1", 0.52)]);
    const [m] = missingSheets(n);
    expect(() => measuredAsDrawn({ ...n.library, stocks: STOCK.map((s) => ({ ...s, thickness: 0.5 * IN })) }, m)).toThrow(/has changed/);
    expect(() => measuredAsDrawn({ ...n.library, stocks: [] }, m)).toThrow(/has changed/);
  });
});
