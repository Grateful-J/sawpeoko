// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Nesting } from "../kernel/types";
import { boardOf, checkBench, identify } from "./bench";
import { competingMarks, differences } from "./compare";
import { logIn, markBad, markCut, readLog, recordPlan, withLog, type CutLog } from "./record";
import { statusOf, type Want } from "./status";
import type { BenchSource } from "./useCuts";

const now = new Date(0);
function fixture() {
  const wants: Want[] = ["Left side", "Drawer front", "Back"].map((name, i) => ({
    item: { node: i + 10 }, name, cab: i === 2 ? "G1" : "C2", material: "Birch",
    tag: String(i), shape: { s: [1800, 30000, 40000] },
  }));
  const source = {
    wants, stocks: [], unplaced: [],
    graph: { nodes: [{ id: 1, name: "C2", parent: null }, { id: 2, name: "G1", parent: null },
      ...wants.map((w, i) => ({ id: i + 10, name: w.name, parent: i === 2 ? 2 : 1 }))], objects: [] },
    list: { rows: wants.map(({ item }, i) => ({ occurrences: [{ item }], bom: i ? [] : [{ unit: "m", item: "edge banding, oak", qty: 1 }] })) },
  } as unknown as BenchSource;
  const log: CutLog = { v: 1, id: "job", rev: 1, at: now.toISOString(), first: [], top: 2,
    sheets: [1, 2].map(no => ({
      no, kind: "sheet", stock: "Birch", material: null, size: [1800, 120000, 120000],
      parts: wants.filter(w => (w.name === "Drawer front") === (no === 2)).map(({ tag, name, material, cab, shape }) => ({
        id: no + ":" + tag, tag, name, cab, material, at: [0, 0, 30000, 40000], shape,
      })),
    })) };
  return { log, source };
}
async function open({ source, log }: ReturnType<typeof fixture>) {
  const kits = await identify(source, log.id);
  const board = (l: CutLog) => boardOf(l, statusOf(l, source.wants), source, kits);
  const row = (l: CutLog) => board(l).rows[0];
  const edit = (l: CutLog, action: Parameters<typeof checkBench>[2]) => checkBench(l, row(l), action, now);
  return { board, row, edit, advance: (l: CutLog) => edit(l, { action: "advance" }) };
}

describe("production board", () => {
  it("counts only kits a single ready sheet would complete and permits box work before fronts", async () => {
    const f = fixture();
    const { board, row, advance, edit } = await open(f);
    expect(board(f.log).best?.no).toBe(1);
    expect(board(f.log).finishes).toEqual(["C2", "G1"]);
    expect(() => advance(f.log)).toThrow();
    const cut = markCut(f.log, 1, true, now);
    expect(row(cut).next).toBe("Check edge prep");
    expect(() => advance(cut)).toThrow();
    expect(() => edit(cut, { action: "edge", id: "uncut" })).toThrow();
    const edge = { action: "edge", id: row(cut).needsEdge[0].id! } as const;
    const box = advance(advance(advance(edit(cut, edge))));
    expect(box.sheets).toBe(cut.sheets);
    expect(() => checkBench(box, row(cut), edge, now)).toThrow();
    expect(board(box).rows.find(r => r.name === "G1")?.stage).toBe(0);
    expect(row(box)).toMatchObject({ stage: 3, canAdvance: false });
    expect(() => advance(box)).toThrow();
    const fitted = advance(markCut(box, 2, true, now));
    expect(row(advance(fitted)).stage).toBe(5);
    expect(row(edit(fitted, edge)).stage).toBe(0);
    const failed = markBad(fitted, new Set(["1:0"]), true, now);
    expect(row(failed)).toMatchObject({ changed: true, stage: 0, canAdvance: false });
    expect(row(failed).parts[0].state).toContain("Failed");
    expect(row(markCut(fitted, 2, false, now)).changed).toBe(true);
    expect(row(edit(failed, { action: "reset" })).blocked).toBe("Needs layout");
  });

  it("carries holds, checks and notes across re-layouts and compares divergent offline copies", async () => {
    const f = fixture();
    const { row, edit } = await open(f);
    const note = edit(f.log, { action: "note", text: "Rack B" });
    const hold = edit(note, { action: "hold" });
    expect(row(hold).blocked).toBe("On hold");
    expect(logIn(withLog(null, hold))).toEqual(hold);
    expect(competingMarks(note, hold)).toBe(true);
    expect(differences(note, hold)[0]).toContain("Rack B");
    expect(differences(note, readLog(note)!)).toEqual([]);
    expect(recordPlan(hold, { pieces: [] } as unknown as Nesting, {
      now, newId: () => "new", shapes: new Map(), cabOf: () => null, materialOf: () => null,
    }).bench).toEqual(hold.bench);
    for (const bad of [{ stage: 6 }, { key: "x" }, { edges: [42] }, { note: "a".repeat(161) }])
      expect(readLog({ ...hold, bench: [{ ...hold.bench![0], ...bad }] })).toBeNull();
    expect(readLog(f.log)).toEqual(f.log);
    expect(withLog(null, f.log)).not.toContain('"bench"');
  });

  it("does not inherit checks on moved, mismatched or ambiguous assemblies", async () => {
    const f = fixture();
    const { edit } = await open(f);
    const note = edit(f.log, { action: "note", text: "Confirm fit" });
    f.source.wants[0].shape = { s: [1800, 20000, 40000] };
    expect((await open(f)).row(note).changed).toBe(true);
    f.source.graph.nodes[2].parent = 2;
    expect((await open(f)).row(note).problem).toContain("unique name");
    const g = fixture();
    g.source.unplaced.push({ item: { node: 10 } } as Nesting["unplaced"][number]);
    expect((await open(g)).row(g.log).problem).toContain("unplaced");
    expect((await open(g)).board(g.log).finishes).toEqual(["G1"]);
  });
});
