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

  it("includes the selected front last and the matching base, retaining shared sheets and file numbers", () => {
    const n = kitchen();
    const sample = n.pieces[1].placements[0];
    const add = (name: string, node: number) => ({ ...sample, item: { node }, name, tag: String(node) });
    n.pieces[0].placements = [add("Base sleeper", 5), add("Base front rail", 6)];
    n.pieces[2].placements.push(add("A2 plain applied back", 7), add("A20 wall filler", 7));
    const extras = ["Base frame A2", "Base frame A20", "Installation trim, applied backs and rails"];
    const who = (item: Item) => "node" in item && item.node >= 5 ? { id: item.node, name: extras[item.node-5] } : owner(item);
    const before = JSON.stringify(n);
    const choices = buildChoices(n, who);
    expect(buildOrder(n, choices, "box-2")!.pieces.slice(0, 2).map(p => p.index)).toEqual([5, 6]);
    const o = buildOrder(n, choices, "complete-2")!;
    expect(o.pieces.map(p => p.index)).toEqual([1, 6, 3, 5, 2, 4, 7]);
    expect(o.first).toBe(5);
    expect(o.last).toBe(5);
    expect(o.beforeLast).toBe(6);
    expect(o.target?.size).toBe(7);
    expect(o.target?.has(n.pieces[1].placements[0])).toBe(false);
    expect(o.target?.has(n.pieces[0].placements[1])).toBe(false);
    expect(orderText(o)).toContain("Complete cabinet first");
    expect(orderText(o)).toContain("Drawer front");
    expect(orderText(o)).toContain("Base sleeper");
    expect(JSON.stringify(n)).toBe(before);
    expect(buildChoices({ ...n, visible_only: true }, who).has("complete-2")).toBe(false);
    const duplicate = buildChoices(n, item => "node" in item && item.node === 1 ? { id: 1, name: "A2 · Duplicate" } : who(item));
    expect(buildOrder(n, duplicate, "complete-2")!.target?.size).toBe(5);
  });

  it("uses both named ends of a shared frame, leaves generic frames alone and keeps the two sides together", () => {
    const n = kitchen();
    const part = n.pieces[1].placements[0];
    n.pieces[0].placements = [5, 6].map(node => ({ ...part, item: { node }, name: "Base rail", tag: String(node) }));
    n.pieces[5].placements.reverse();
    n.pieces[3].placements.push(n.pieces[5].placements.shift()!);
    const choices = buildChoices(n, item => "node" in item && item.node >= 5
      ? { id: item.node, name: item.node === 5 ? "Base frame A1 to A2" : "Base frame 1" }
      : owner(item));
    for (const key of ["complete-1", "complete-2"]) {
      const o = buildOrder(n, choices, key)!;
      expect(o.target?.has(n.pieces[0].placements[0])).toBe(true);
      expect(o.target?.has(n.pieces[0].placements[1])).toBe(false);
    }
    expect(buildOrder(n, choices, "complete-2")!.pieces.map(p => p.index)).toEqual([1, 6, 4, 5, 2, 3, 7]);
    expect(buildOrder(n, choices, "complete-3")!.target?.has(n.pieces[0].placements[0])).toBe(false);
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
