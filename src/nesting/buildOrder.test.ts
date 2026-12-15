import { describe, expect, it } from "vitest";
import type { Item, Nesting } from "../kernel/types";
import { buildChoices, buildOrder, orderText } from "./buildOrder";
import { boardPiece, sheetPiece, smallNesting } from "./fixture";
import { jobSheetsText } from "./jobsheet";
import { runSheetsText } from "./runsheet";

const names = ["", "A1 · Sink base 1", "A2 · Drawer base 2", "AA1 · Wall 1", "Pantry 1"];
const owner = (item: Item) => "node" in item ? { id: item.node, name: names[item.node] } : null;

function kitchen(): Nesting {
  const sheet = (index: number, ...parts: [number, string][]) => {
    const p = sheetPiece();
    return { ...p, index, placements: parts.map(([node, name], i) => ({ ...p.placements[0], item: { node }, name, tag: index + "-" + i })) };
  };
  const pieces = [
    { ...boardPiece(), placements: [] },
    sheet(2, [1, "Door"], [2, "Drawer front"], [2, "Drawer side"]),
    sheet(3, [3, "Left side"], [3, "Right side"]),
    sheet(4, [1, "Back"], [3, "Bottom"]),
    sheet(5, [2, "Bottom"], [1, "Bottom"], [1, "Left side"], [1, "Right side"]),
    sheet(6, [2, "Left side"], [2, "Right side"]),
    { ...sheet(7, [4, "Left side"], [4, "Right side"], [4, "Bottom"]), saw: true },
  ];
  return { ...smallNesting(), pieces, unplaced: [] };
}

describe("carcass cut order", () => {
  it("finishes a lower with the fewest sheets, keeping the mixed sheet and every original cut", () => {
    const n = kitchen();
    const bytes = JSON.stringify(n);
    const choices = buildChoices(n, owner);
    expect(buildOrder(n, choices, "")).toBeUndefined();
    const o = buildOrder(n, choices, "lowers")!;
    expect(o).toMatchObject({ first: 2, last: 3, beforeFirst: 5, beforeLast: 6, count: 2 });
    expect(o.pieces.slice(0, 3).map(p => p.index)).toEqual([4, 5, 6]);
    expect(o.steps.get(n.pieces[4])?.finishes).toEqual([names[1]]);
    expect(o.steps.get(n.pieces[5])?.finishes).toEqual([names[2]]);
    expect(o.pieces[0].placements.some(q => q.name === "Bottom")).toBe(true);
    expect(new Set(o.pieces)).toEqual(new Set(n.pieces));
    expect(o.pieces).toHaveLength(n.pieces.length);
    for (const p of o.pieces) expect(p).toBe(n.pieces[p.index - 1]);
    expect(JSON.stringify(n)).toBe(bytes);
    expect(buildOrder(n, choices, "run-A")!.pieces).toEqual(o.pieces);
  });

  it("keeps runs A and AA separate, and offers a custom name or a pantry individually", () => {
    const n = kitchen();
    const choices = buildChoices(n, owner);
    expect(buildOrder(n, choices, "run-AA")!.pieces.slice(0, 2).map(p => p.index)).toEqual([3, 4]);
    expect(buildOrder(n, choices, "uppers")!.count).toBe(1);
    expect(buildOrder(n, choices, "box-4")!.pieces[0].saw).toBe(true);
    expect(buildOrder(n, choices, "all")!.count).toBe(4);
    const same = buildChoices(n, item => ({ ...owner(item)!, name: "Custom" }));
    expect(buildOrder(n, same, "box-2")!.label).toBe("Custom (#2)");
    expect(buildOrder(n, same, "all")!.count).toBe(4);
    expect(same.has("lowers")).toBe(false);
  });

  it("declines partial lists and cabinets missing a side", () => {
    const n = kitchen();
    expect(buildChoices({ ...n, visible_only: true }, owner).size).toBe(0);
    expect(buildChoices({ ...n, unplaced: smallNesting().unplaced }, owner).size).toBe(0);
    n.pieces[4].placements.pop();
    expect(buildChoices(n, owner).has("box-1")).toBe(false);
  });

  it("adds only the requested checklist to the two shop reports", () => {
    const n = kitchen();
    const order = orderText(buildOrder(n, buildChoices(n, owner), "lowers")!);
    expect(order).toContain("Step 1 · #4");
    expect(order).toContain("Last carcass parts for A1 · Sink base 1");
    expect(order).toContain("#7 · Track saw");
    expect(order).toContain("#1 · Board");
    expect(order.match(/\[ \] Step/g)).toHaveLength(n.pieces.length);
    for (const report of [
      (s?: string) => jobSheetsText([], "Shop", s),
      (s?: string) => runSheetsText([], n, "sixteenth", "Shop", () => null, s),
    ]) {
      expect(report()).not.toContain("CUT ORDER");
      expect(report(order).replace("\n\f\n" + order, "")).toBe(report());
    }
  });
});
