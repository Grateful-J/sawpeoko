// Test helper: the six-cabinet L-shaped kitchen the plans' tests and sample PDFs use. Wall 0 holds
// base run A (a blind corner base at the corner end, a base, a drawer base, then a dishwasher
// opening) and wall run C above it (two wall cabinets); wall 1 holds base run B with one base that
// stands round the corner in front of the blind base, its right side a filler strip. Not imported by the app.
import { applyPreset, defaults, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { base, drawers, IN, kitchen, room12x10, run, wallCab } from "../review/kitchen.testkit";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { ReviewInput } from "../review/packet";
import { factsOf } from "./facts";

export const blindPreset = () => applyPreset(defaults(false), "blind", false);

/** `each`: settings every cabinet gets, banded edges say. */
export function lKitchen(extra: Partial<ReviewInput> = {}, each: Partial<Sizes> = {}): ReviewInput {
  const A = run("A", 0, 24, 144);
  const B = run("B", 1, 0, 120);
  const C = run("C", 0, 24, 144, "wall");
  const rm = room12x10();
  rm.runs = [A, B, C];
  const blind = { ...blindPreset(), name: "Blind base 1", blind: "left" as const };
  const preset = blindPreset();
  return kitchen(
    rm,
    [
      { sizes: blind, run: A, t: 0 },
      { sizes: base({ name: "Base 2" }), run: A, t: 42 * IN },
      { sizes: drawers({ name: "Drawer base 3", openRight: "dw-ge", openRightWidth: 24 * IN }), run: A, t: 66 * IN },
      { sizes: base({ name: "Corner base 4", endRight: "filler", fillerRight: 3 * IN - preset.thickness }), run: B, t: (120 - 24 - 26.25) * IN },
      { sizes: wallCab({ name: "Wall 5" }), run: C, t: 0 },
      { sizes: wallCab({ name: "Wall 6" }), run: C, t: 30 * IN },
    ].map((c) => ({ ...c, sizes: { ...c.sizes, ...each } })),
    extra,
  );
}

/** A placement, for a nesting fixture, the way the kernel makes one: named by its PART, in cut-list row `row`
 * (0-based), as piece `copy` (1-based) of that row. */
export const placement = (tag: string, name: string, object: number, size: [number, number, number] = [0.019, 0.1, 0.5], at = { row: 0, copy: 1 }) =>
  ({ row: at.row, copy: at.copy, tag, name, item: { object }, x: 0, y: 0, dx: 0, dy: 0, turned: false, grain: "length", size }) as unknown as Placement;
export const piece = (index: number, kind: "sheet" | "board", placements: Placement[]) => ({ index, seq: index, count: 1, group: 0, stock: "4 x 4 sheet", kind, material: "Birch", placements }) as unknown as StockPiece;
export const nestingOf = (pieces: StockPiece[]) => ({ pieces, unplaced: [], totals: { sheets: 0, boards: 0, parts_in: 0, placed: 0, unplaced: 0, parts_area: 0, stock_area: 0, efficiency: 0, groups: [], by_nominal: [] } }) as unknown as Nesting;
export const frameNode = { id: 50, kind: "group" as const, name: "Base frame 1", label: "Base frame 1", definition: null, parent: null, tag: null, visible: true, xform: IDENTITY };

/** The L kitchen with every copy of every cabinet's plan placed (two sheets and a board), a base frame with two
 * sides, and one solid nobody holds (other parts). */
export function nestedKitchen(each: Partial<Sizes> = {}): ReviewInput {
  const input = lKitchen({}, each);
  const f = factsOf(input);
  const objects: { id: number; parent: number | null }[] = [];
  const sheet: Placement[] = [];
  const board: Placement[] = [];
  let id = 10000;
  // One cut-list row per planner part (the kernel's rows are per part), its copies as pieces 1, 2 ... of it.
  let row = 0;
  for (const fact of f.facts)
    for (const part of fact.plan && !fact.plan.error ? fact.plan.parts : []) {
      row++;
      part.copies.forEach((_, j) => {
        objects.push({ id, parent: fact.id });
        (row % 2 ? sheet : board).push(placement(`${row}${String.fromCharCode(97 + j)}`, part.name, id, part.blank, { row: row - 1, copy: j + 1 }));
        id++;
      });
    }
  objects.push({ id: 20000, parent: 50 }, { id: 20001, parent: 50 }, { id: 30000, parent: null });
  const frame = [placement("F1", "Frame side", 20000), placement("F2", "Frame side", 20001)];
  const nesting = nestingOf([piece(1, "sheet", sheet), piece(2, "board", board), piece(3, "board", [...frame, placement("X1", "Loose strip", 30000, [0.019, 0.05, 0.3])])]);
  return { ...input, nodes: [...input.nodes, frameNode], objects, nesting };
}
