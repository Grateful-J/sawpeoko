// Needs `npm run wasm`: the planner's batch in a real document, then through the app's own nesting, bits and Carbide Create writer.
import { describe, expect, it } from "vitest";
import { decodeC2d } from "../c2d/model";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop } from "../cam/store";
import { cncSettings } from "../components/NestingSection";
import type { CutList, DocState, FaceInfo, Nesting, V3 } from "../kernel/types";
import { newDoc } from "../nesting/cabinetNest.testkit";
import { sheetC2d } from "../nesting/c2dJob";
import { routerShare } from "../nesting/cnc";
import { nestingDxf } from "../nesting/dxf";
import { jobSheets } from "../nesting/jobsheet";
import { measureNest } from "../nesting/measure";
import { lastCheck, leadProblems } from "../nesting/sheetGate";
import { renestPatch } from "../nesting/spacingFix";
import { edgeUses } from "../nesting/tabEdges";
import { cncDxfOptions } from "../nesting/tool-layers";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { Part } from "../../plugins/cabinet-generator/cabinet.js";
import { IN, SHEETS, START, moved, type Design, type SheetKey } from "./bench";
import { BENCH, madeNodes, readPlaced, stillThere, tableOps, type Placed } from "./model";
import { review } from "./review";

const state = (doc: any) => JSON.parse(doc.state_json()) as DocState;
/** One press of "Put it in the model". */
function press(doc: any, d: Design, was: Placed | null = null): Placed {
  const st = state(doc), { ops, made } = tableOps(d, review(d), was, st.graph.nodes, [0, 0], st.materials.map((m) => m.name));
  const out = JSON.parse(doc.apply_named_batch(JSON.stringify({ name: "Kreg table", ops }))) as { outcomes?: unknown[]; outcome?: { outcomes: unknown[] } };
  return { nodes: madeNodes(out.outcomes ?? out.outcome!.outcomes, made), at: [0, 0] };
}
const tops = (doc: any) => state(doc).graph.nodes.filter((n) => n.parent === null).map((n) => n.label).sort();

describe("the table in the model", () => {
  it("is one undo step: the bench locked and left out, each cabinet a component in the cut list", async () => {
    const doc = await newDoc(), placed = press(doc, START);
    expect(placed.nodes).toHaveLength(3);
    const names = tops(doc);
    expect(names).toContain(BENCH);
    expect(names.filter((n) => /^DRAFT Kreg table/.test(n))).toHaveLength(2);
    const list = JSON.parse(doc.cut_list("{}")) as CutList, r = review(START);
    const want = [...r.cabs.left!.parts, ...r.cabs.middle!.parts].reduce((n, p) => n + p.copies.length, 0);
    expect(list.rows.filter((q) => !q.included).map((q) => q.name)).toEqual([BENCH]);
    expect(list.rows.filter((q) => q.included).reduce((n, q) => n + q.qty, 0)).toBe(want);
    doc.undo();
    expect(state(doc).graph.nodes).toEqual([]);
  });

  it("replaces what it put there before, and nothing else", async () => {
    const doc = await newDoc(), first = press(doc, START);
    const before = tops(doc).length, again = press(doc, { ...START, taped: true }, first);
    expect(tops(doc)).toHaveLength(before);
    expect(tops(doc).some((n) => n.startsWith("DRAFT"))).toBe(false);
    // An id that is another object's now is not ours to delete.
    expect(stillThere(again, state(doc).graph.nodes)).toEqual(again.nodes);
    expect(stillThere(again, again.nodes.map((id) => ({ id, label: "Pantry", parent: null })))).toEqual([]);
  });

  it("does not go in while anything is a stop", () => {
    const d = moved(START, "estop", { x: 5, y: 6 });
    expect(() => tableOps(d, review(d), null, [], [0, 0], [])).toThrow("cannot be built");
  });

  it("reads back only what it wrote", () => {
    expect(readPlaced({ nodes: [4, 5], at: [1, 2], more: 1 })).toEqual({ nodes: [4, 5], at: [1, 2] });
    for (const raw of [null, {}, { nodes: ["4"], at: [0, 0] }, { nodes: [4], at: [0] }]) expect(readPlaced(raw)).toBeNull();
  });
});

const area = (loop: readonly (readonly number[])[]) => Math.abs(loop.reduce((n, p, i) => n + p[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * p[1], 0)) / 2;
/** Square metres of pocket floor a part's own solid has: the flat faces between its two big ones. */
function floors(p: Part): number {
  const k = p.blank.indexOf(Math.min(...p.blank)), [u, v] = [0, 1, 2].filter((i) => i !== k);
  return p.mesh.faces.reduce((n, f) => {
    const at = f[0].map((i) => p.mesh.positions[i]), h = at[0][k];
    return h < 1e-6 || h > p.blank[k] - 1e-6 || at.some((q) => Math.abs(q[k] - h) > 1e-7) ? n : n + area(at.map((q) => [q[u], q[v]]));
  }, 0);
}

describe("its cut files", () => {
  it("are written by the app's own writer, read back whole, and pocket what the drawers need and no more", async () => {
    const doc = await newDoc(), r = review(START), parts = [...r.cabs.left!.parts, ...r.cabs.middle!.parts];
    press(doc, START);
    const shop = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) }), bit = profileBit(shop)!;
    for (const k of Object.keys(SHEETS) as SheetKey[]) doc.apply_op(JSON.stringify({ op: "define_stock", stock: { name: SHEETS[k].label, kind: "sheet", width: 48 * IN, length: 48 * IN, thickness: START.sheets[k] * IN, nominal: null, grain: "none" }, replace: null }));
    const nest = () => JSON.parse(doc.nest("{}")) as Nesting;
    doc.apply_op(JSON.stringify({ op: "set_nest_settings", settings: { ...nest().library.settings, ...cncSettings(false), ...renestPatch(bit.diameter, false, 0), sheetSize: { width: 48 * IN, length: 48 * IN }, mix: true } }));
    const all = nest(), n = routerShare(all);
    expect(all.unplaced ?? []).toEqual([]);
    const measured = await measureNest(
      { faces: async (o: number) => JSON.parse(doc.faces_json(o)) as FaceInfo[], outline: async (_: string, o: number, i: number) => JSON.parse(doc.outline("face", o, i)) as V3[][], cutList: async (o: unknown) => JSON.parse(doc.cut_list(JSON.stringify(o))) },
      state(doc).graph.objects,
      n,
    );
    expect(measured.skipped).toEqual([]);
    const jobs = jobSheets(all, measured, shop, "sixteenth", "Kreg table", () => null);
    const texts = n.pieces.map((_, i) => nestingDxf(n, "lwpolyline", measured.features, { piece: i, overcut: true, ...cncDxfOptions(jobs[i]) }));
    expect([...leadProblems(all, "sixteenth", bit), ...lastCheck(n, texts.map((text, index) => ({ index, text })), bit)]).toEqual([]);
    let pocketed = 0, outlines = 0;
    n.pieces.forEach((piece, index) => {
      const q = sheetC2d({ n, index, sheet: jobs[index], dxf: texts[index], shop, edges: (p: any) => edgeUses(p.name, measured.axes?.get(p.tag), IDENTITY), options: { hold: "tabs", through: 0.5, chips: true } as never });
      expect(q.ok ? [] : q.why).toEqual([]);
      const back = decodeC2d((q as { sheet: { file: Uint8Array } }).sheet.file);
      expect(back.unreadable).toEqual([]);
      expect(back.thickness! / 1000).toBeCloseTo(piece.thickness, 5);
      outlines += back.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU")).length;
      for (const s of back.shapes) if (s.layerName.startsWith("POCKET_")) pocketed += area((s.points as unknown as ({ x: number; y: number } | number[])[]).map((p) => (Array.isArray(p) ? p : [p.x, p.y]))) / 1e6;
    });
    expect(outlines).toBe(parts.reduce((m, p) => m + p.copies.length, 0));
    // A groove that closes on itself would be written as its outer edge alone, which clears everything inside it. Grooves that run
    // out of an edge are drawn a little past it, so the files may pocket a little more than the parts call for.
    const wanted = parts.reduce((m, p) => m + floors(p) * p.copies.length, 0);
    expect(pocketed).toBeGreaterThan(wanted * 0.9);
    expect(pocketed).toBeLessThan(wanted * 1.25 + 15 / 1550);
  }, 60_000);
});
