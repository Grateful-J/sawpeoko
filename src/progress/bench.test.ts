// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { Nesting } from "../kernel/types";
import { BenchNotes } from "./benchNotes";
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
  it("withholds phone instructions for interrupted work, changed kits and unverified labels", async () => {
    const { instructions } = await import("./phonePlans");
    const f = fixture();
    const { row } = await open(f);
    const current = row(f.log);
    const status = statusOf(f.log, f.source.wants);
    const review = vi.fn(async () => null);
    for (const invalid of [
      { ...current, changed: true },
      { ...current, saved: { ...checkBench(f.log, current, {action:"hold"}, now).bench![0] } },
      { ...current, log: { ...f.log, interrupted: 1 } },
      { ...current, parts: current.parts.map(p => ({ ...p, label: undefined })) },
    ]) expect(await instructions(review, invalid, f.source, status)).toBeNull();
    expect(review).not.toHaveBeenCalled();
    expect(await instructions(review, current, f.source, status)).toBeNull();
    expect(review).toHaveBeenCalledOnce();
  });

  it("packs from physical pieces by owner, including omitted fronts, without counting strips or shared tools twice", async () => {
    const f = fixture();
    const [side, front, back] = f.source.list.rows;
    side.bom!.push({ sku: "R1", item: "Runner", qty: 2, unit: "pair" },
      { item: "Template", qty: 1, unit: "each", once: true });
    side.qty = 2;
    side.occurrences.push(...back.occurrences);
    f.source.list.rows.pop();
    f.source.wants.push({ ...f.source.wants[0], strip: 2, tag: "strip" });
    front.included = false;
    front.qty = 1;
    front.bom = [{ sku: "R1", item: "Runner", qty: 1, unit: "pair" },
      { sku: "R1", item: "Clip", qty: 4, unit: "each" }];
    f.source.wants.splice(1, 1);
    const { row, board, edit } = await open(f);
    const key = "sku|R1|pair";
    expect(row(f.log).hardware).toMatchObject([{ key, need: 3 }, { unit: "each", need: 4 }]);
    expect(board(f.log).rows[1].hardware).toMatchObject([{ key, need: 2 }]);
    const partial = edit(f.log, { action: "pack", key, qty: 2 });
    expect(partial.sheets).toBe(f.log.sheets);
    expect(row(partial)).toMatchObject({ unpacked: 2, stage: 0, hardware: [{ qty: 2 }, { qty: 0 }] });
    expect(board(partial).toPack).toMatchObject([{ key, need: 3 }, { unit: "each", need: 4 }]);
    const packed = edit(edit(partial, { action: "pack", key, qty: 3 }), { action: "pack", key: "sku|R1|each", qty: 4 });
    expect(row(packed).unpacked).toBe(0);
    expect(board(packed).toPack).toMatchObject([{ key, need: 2 }]);
    const note = edit(packed, { action: "note", text: "Bag C2" });
    const reopened = logIn(withLog(null, note));
    if (typeof reopened === "string") throw new Error(reopened);
    expect(row(reopened).unpacked).toBe(0);
    const other = edit(f.log, { action: "pack", key: "sku|R1|each", qty: 2 });
    expect(competingMarks(partial, other)).toBe(true);
    expect(differences(partial, other)[0]).toContain("2/3 R1 (pair)");
    expect(differences(partial, other)[0]).toContain("2/4 R1 (each)");
    expect(edit(partial, { action: "pack", key, qty: 0 }).bench![0].packed).toBeUndefined();
    front.bom[0].qty++;
    const changed = await open(f);
    expect(changed.row(note)).toMatchObject({ changed: true, unpacked: 2 });
    expect(changed.edit(note, { action: "reset" }).bench![0]).toMatchObject({ note: "Bag C2" });
    expect(changed.edit(note, { action: "reset" }).bench![0].packed).toBeUndefined();
  });

  it("refuses unsupported, stale, held or invalid packing marks", async () => {
    const f = fixture();
    f.source.list.rows[0].bom = [{ item: "Screw", qty: 4, unit: "each" }, { item: "New", qty: 2, unit: "other" }];
    const { row, edit } = await open(f);
    const key = "item|screw|each";
    const pack = { action: "pack", key, qty: 2 } as const;
    const partial = edit(f.log, pack);
    for (const qty of [-1, 1.5, NaN, 5]) expect(() => edit(partial, { ...pack, qty })).toThrow();
    for (const unknown of ["item|new|other", "absent"]) expect(() => edit(partial, { ...pack, key: unknown })).toThrow();
    expect(() => edit(edit(partial, { action: "hold" }), pack)).toThrow();
    expect(() => checkBench(partial, row(f.log), pack, now)).toThrow();
    const mark = partial.bench![0];
    const line = mark.packed![0];
    for (const packed of [[line, line], [{ ...line, qty: 5 }], [{ ...line, qty: 0 }], [{ ...line, key: 2 }]])
      expect(readLog({ ...partial, bench: [{ ...mark, packed }] })).toBeNull();
    expect(row({ ...partial, bench: [{ ...mark, packed: [{ ...line, key: "absent" }] }] }).changed).toBe(true);
  });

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

describe("bench keys over plain http", () => {
  // Worked out a second time without bench.ts: the key is the SHA-256 of the kit's own data.
  const expected = () => {
    const sha = (s: string) => createHash("sha256").update(s).digest("hex");
    const shape = { s: [1800, 30000, 40000] };
    const c2 = [
      JSON.stringify(["n10", undefined, "Left side", "Birch", shape, [{ unit: "m", item: "edge banding, oak", qty: 1 }]]),
      JSON.stringify(["n11", undefined, "Drawer front", "Birch", shape, []]),
    ].sort();
    const g1 = [JSON.stringify(["n12", undefined, "Back", "Birch", shape, []])];
    return { C2: sha(JSON.stringify(["job", "C2", 1, undefined, c2])), G1: sha(JSON.stringify(["job", "G1", 2, undefined, g1])) };
  };
  const keys = async () => {
    const { source, log } = fixture();
    const kits = await identify(source, log.id);
    return { C2: kits.get("C2")?.key, G1: kits.get("G1")?.key };
  };

  it("are the keys saved before", async () => {
    expect(await keys()).toEqual(expected());
  });

  it("are the same where the browser has no Web Crypto", async () => {
    vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto), randomUUID: () => "x" });
    try {
      expect(await keys()).toEqual(expected());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("phone bench drafts", () => {
  it("keeps separate drafts across filters and combines them with new bench marks in one edit", async () => {
    const f = fixture();
    const { board, edit } = await open(f);
    const count = vi.fn();
    const notes = new BenchNotes(count);
    const [a,b] = board(f.log).rows;
    notes.type(a, "R");
    notes.type(a, "Rack 4");
    notes.type(b, "  Dry fit only  ");
    expect(count.mock.calls).toEqual([[1], [2]]);
    const held = edit(f.log, {action:"hold"});
    notes.attach(board(held).rows);
    const saved = notes.apply(held, now);
    expect(saved.rev).toBe(held.rev+1);
    expect(saved.bench).toMatchObject([{cab:b.name,note:"Dry fit only"}, {cab:a.name,note:"Rack 4",hold:true}]);
    expect(logIn(withLog(null, saved))).toEqual(saved);
    expect(f.log.bench).toBeUndefined();
    notes.clear();
    expect(notes.apply(saved,now)).toBe(saved);
  });

  it("retains a deliberate deletion but refuses stale, missing or ambiguous assemblies", async () => {
    const f = fixture();
    const { board, edit } = await open(f);
    const log=edit(f.log,{action:"note",text:"Old location"});
    const notes = new BenchNotes(vi.fn());
    const [a,b] = board(log).rows;
    notes.type(a, "");
    notes.type(b, "Next");
    for(const rows of [[b],[a,a,b],[{...a,key:"changed"},b],[{...a,changed:true},b],board(edit(log,{action:"note",text:"New location"})).rows]){
      notes.attach(rows);
      expect(()=>notes.apply(log,now)).toThrow();
    }
    const detach=notes.attach([a,b]);
    expect(notes.apply(log,now).bench?.find(m=>m.cab===a.name)?.note).toBe("");
    detach();
    expect(()=>notes.apply(log,now)).toThrow();
    expect(notes.value(b)).toBe("Next");
  });
});
