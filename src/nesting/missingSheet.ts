// Parts drawn for a sheet the stock does not have, where the sheet is there at another thickness:
// drawers drawn for 0.52 in, and a "4 x 4 sheet, 1/2" set to 0.45 in. One question answers it for
// all of them (what does that sheet measure?), so they are one group, not a line a part.
import type { KernelOp, Nesting, StockDef, StockLibrary, Unplaced } from "../kernel/types";
import { same } from "./sheetset";

/** The sheet meant, set to another thickness, is at most this far from the drawn one: half the step
 * between the nominal sheets (1/4, 1/2, 3/4 in), so a 1/2 in part is never asked about a 3/4 in sheet. */
export const NEAR = 0.0254 / 8;
const SAME = 1e-6;

export interface MissingSheet {
  /** The thickness the parts are drawn at (metres). */
  drawn: number;
  parts: Unplaced[];
  /** The sheet that must be meant, and what its thickness is set to. */
  stock: string;
  set: number;
  /** Every sheet to change with it: the same plywood in the track saw's size is the same sheet. */
  stocks: string[];
}

/** The sheets the job cuts from, the CNC's size first, then the track saw's; or every sheet when no size is set. */
function jobSheets(n: Nesting): StockDef[] {
  const { sheetSize, overflow } = n.settings;
  const sheets = n.library.stocks.filter((s) => s.kind === "sheet");
  if (!sheetSize) return sheets;
  const of = (z: { width: number; length: number }) => sheets.filter((s) => (same(s.width, z.width) && same(s.length, z.length)) || (same(s.width, z.length) && same(s.length, z.width)));
  return [...new Set([...of(sheetSize), ...(overflow ? of(overflow.sheetSize) : [])])];
}

/** One group per drawn thickness that no sheet of the job has, where exactly one sheet near it has
 * no part on it. A sheet other parts are cut from is right for them, and is never offered. */
export function missingSheets(n: Nesting): MissingSheet[] {
  const by: { drawn: number; parts: Unplaced[] }[] = [];
  for (const u of n.unplaced) {
    if (!u.sheet || u.reason !== "no_stock") continue;
    const g = by.find((x) => Math.abs(x.drawn - u.size[0]) <= SAME);
    if (g) g.parts.push(u);
    else by.push({ drawn: u.size[0], parts: [u] });
  }
  if (!by.length) return [];
  const sheets = jobSheets(n);
  const used = new Set(n.pieces.map((p) => p.stock));
  const off = (s: StockDef, t: number) => Math.abs(s.thickness - t);
  return by.flatMap(({ drawn, parts }) => {
    const near = sheets.filter((s) => off(s, drawn) <= NEAR).sort((a, b) => off(a, drawn) - off(b, drawn))[0];
    // The thickness is there already: another reason, and another answer.
    if (!near || off(near, drawn) <= SAME) return [];
    const twins = sheets.filter((s) => Math.abs(s.thickness - near.thickness) <= SAME);
    // Two groups after one sheet (parts drawn at two thicknesses): no one answer.
    if (twins.some((s) => used.has(s.name)) || by.some((o) => o.drawn !== drawn && off(near, o.drawn) <= NEAR)) return [];
    return [{ drawn, parts, stock: near.name, set: near.thickness, stocks: twins.map((s) => s.name) }];
  });
}

/** The stock edit for "it measures what the parts are drawn at": the named sheets as the library has
 * them now, at that thickness. Nothing when one of them has changed since it was asked. */
export function measuredAsDrawn(lib: StockLibrary, m: MissingSheet): KernelOp {
  const now = m.stocks.map((name) => lib.stocks.find((s) => s.name === name));
  if (now.some((s) => !s || Math.abs(s.thickness - m.set) > SAME)) throw new Error(`${m.stock} has changed. Look at Stock.`);
  return { op: "batch", ops: now.map((s) => ({ op: "define_stock" as const, stock: { ...s!, thickness: m.drawn }, replace: s!.name })) };
}
