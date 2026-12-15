// @vitest-environment node
// What is left, through the real kernel: cabinets made by the generator, some of their parts cut,
// then one of the cabinets made again at another size. Needs `npm run wasm`.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { cncSettings } from "../components/NestingSection";
import type { CutList, DocState, FaceInfo, Item, Nesting, V3 } from "../kernel/types";
import { assemblyIndex } from "../lib/assembly";
import { newDoc, pkg } from "../nesting/cabinetNest.testkit";
import { measureNest } from "../nesting/measure";
import { sheetSetOps } from "../nesting/sheetset";
import { itemKey, nestLeft } from "./nestLeft";
import { markCut, recordPlan } from "./record";
import { sameShape, shapesOf, unturned } from "./shape";
import { statusOf, type Want } from "./status";

const run = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const IN = 0.0254;
type Doc = Awaited<ReturnType<typeof newDoc>>;

function add(d: Doc, name: string, at: number, width: number) {
  const s = { ...applyPreset(defaults(false), "base", false), width: width * IN };
  const p = plan(s, false);
  expect(p.error).toBeNull();
  d.apply_named_batch(JSON.stringify({ name, ops: [importOp(p.parts, [at, 0, 0], name, name, Object.values(MATERIALS))] }));
}
async function shop(a1: number): Promise<Doc> {
  const d = await newDoc();
  add(d, "A1", 0, a1);
  add(d, "A2", 2, 24);
  const lib = (JSON.parse(d.nest("{}")) as Nesting).library;
  d.apply_op(JSON.stringify(sheetSetOps(lib, 48 * IN, 48 * IN, false).op));
  d.apply_op(JSON.stringify({ op: "set_nest_settings", settings: { ...(JSON.parse(d.nest("{}")) as Nesting).library.settings, ...cncSettings(false) } }));
  return d;
}
async function copyOf(d: Doc): Promise<Doc> {
  const c = await newDoc();
  c.open_shz(d.save_shz("frac-in", new Uint8Array(), ""));
  return c;
}
async function read(d: Doc, n: Nesting) {
  const st = JSON.parse(d.state_json()) as DocState;
  const kernel = { faces: async (o: number) => JSON.parse(d.faces_json(o)) as FaceInfo[], outline: async (_: string, o: number, i: number) => JSON.parse(d.outline("face", o, i)) as V3[][], cutList: async (o: unknown) => JSON.parse(d.cut_list(JSON.stringify(o))) as CutList };
  const shapes = shapesOf(n, await measureNest(kernel, st.graph.objects, unturned(n)));
  const owner = assemblyIndex(st.graph);
  const rows = (JSON.parse(d.cut_list("{}")) as CutList).rows;
  const cabOf = (q: { item: Item }) => owner(q.item)?.name ?? null;
  const materialOf = (q: { row: number }) => rows[q.row].material;
  const wants: Want[] = n.pieces.flatMap((p) => p.placements).map((q) => ({ item: q.item, tag: q.tag, name: q.name, cab: cabOf(q), material: materialOf(q), shape: shapes.get(q.tag)! }));
  return { shapes, wants, info: { shapes, cabOf, materialOf, now: new Date(0), newId: () => "t" } };
}

run("what is left to cut", () => {
  it("lays out exactly the parts asked for, under the tags they had, and leaves the model alone", async () => {
    const d = await shop(24);
    const n = JSON.parse(d.nest("{}")) as Nesting;
    const { shapes } = await read(d, n);
    const cut = new Set(n.pieces[0].placements.map((q) => itemKey(q.item)));
    const rest = n.pieces.flatMap((p) => p.placements).filter((q) => !cut.has(itemKey(q.item)));
    const before = [d.document_hash(), d.nest("{}")];
    const left = nestLeft(await copyOf(d), {}, rest.map((q) => q.item));
    expect([d.document_hash(), d.nest("{}")]).toEqual(before);
    const got = left.pieces.flatMap((p) => p.placements);
    expect(got.map((q) => `${q.tag} ${itemKey(q.item)} ${q.name}`).sort()).toEqual(rest.map((q) => `${q.tag} ${itemKey(q.item)} ${q.name}`).sort());
    const again = shapesOf(left, await measureNest({ faces: async (o) => JSON.parse(d.faces_json(o)), outline: async (_, o, i) => JSON.parse(d.outline("face", o, i)), cutList: async (o) => JSON.parse(d.cut_list(JSON.stringify(o))) }, (JSON.parse(d.state_json()) as DocState).graph.objects, unturned(left)));
    for (const [tag, s] of again) expect(sameShape(s, shapes.get(tag)!), tag).toBe(true);
    expect(left.pieces.every((p) => p.kerf === n.pieces[0].kerf && p.trim === n.pieces[0].trim)).toBe(true);
  });
  it("shares a stock's sheets whatever the project says: a failed toe kick goes on a sheet with a door, and the settings shown stay the project's", async () => {
    const d = await shop(24);
    const n = JSON.parse(d.nest("{}")) as Nesting;
    expect(n.library.settings.share).toBeFalsy();
    const all = n.pieces.flatMap((p) => p.placements);
    const some = [all.find((q) => q.name === "Door")!, all.find((q) => q.name === "Toe kick")!];
    const at = (x: Nesting) => some.map((q) => x.pieces.find((p) => p.placements.some((y) => itemKey(y.item) === itemKey(q.item)))!);
    expect(new Set(at(n).map((p) => p.material)).size).toBe(2);
    expect(new Set(at(n).map((p) => p.stock)).size).toBe(1);
    const left = nestLeft(await copyOf(d), {}, some.map((q) => q.item));
    expect(left.pieces).toHaveLength(1);
    expect(left.library).toEqual(n.library);
  });
  it("with every part still to cut is the whole job of a project that shares its sheets, sheet for sheet", async () => {
    const d = await shop(24);
    d.apply_op(JSON.stringify({ op: "set_nest_settings", settings: { ...(JSON.parse(d.nest("{}")) as Nesting).library.settings, share: true } }));
    const n = JSON.parse(d.nest("{}")) as Nesting;
    expect(nestLeft(await copyOf(d), {}, n.pieces.flatMap((p) => p.placements.map((q) => q.item))).pieces).toEqual(n.pieces);
  });
  it("lays out a part the person has hidden, and refuses one that is gone", async () => {
    const d = await shop(24);
    const n = JSON.parse(d.nest("{}")) as Nesting;
    const one = n.pieces[0].placements[0].item;
    const top = (JSON.parse(d.state_json()) as DocState).graph.nodes.filter((g) => g.parent === null);
    d.apply_op(JSON.stringify({ op: "set_hidden", items: top.map((g) => ({ node: g.id })), hidden: true }));
    expect(nestLeft(await copyOf(d), {}, [one]).pieces.flatMap((p) => p.placements).map((q) => q.item)).toEqual([one]);
    const c = await copyOf(d);
    expect(() => nestLeft(c, {}, [{ node: 999999 }])).toThrow(/not in the model/);
  });
  it("a cabinet made 1/8 in narrower after its parts were cut: its sides still count, what spans it is asked about, the other cabinet is untouched", async () => {
    const d = await shop(24);
    const n = JSON.parse(d.nest("{}")) as Nesting;
    const a = await read(d, n);
    let log = recordPlan(null, n, a.info);
    for (const s of log.sheets) log = markCut(log, s.no, true, new Date(0));
    expect(statusOf(log, a.wants)).toMatchObject({ left: [], questions: [], failed: [] });
    const e = await shop(23.875);
    const b = await read(e, JSON.parse(e.nest("{}")) as Nesting);
    const s = statusOf(log, b.wants);
    expect(s.done.filter((w) => w.cab === "A2")).toHaveLength(b.wants.filter((w) => w.cab === "A2").length);
    const sides = b.wants.filter((w) => w.cab === "A1" && /side$/.test(w.name));
    expect(sides.length).toBeGreaterThan(0);
    expect(sides.every((w) => s.done.includes(w))).toBe(true);
    // Every part that is not counted is asked about, and is 1/8 in (3.18 mm) or half of it shorter one way.
    expect(s.questions.length).toBe(s.left.length);
    expect(s.questions.length).toBeGreaterThan(0);
    for (const q of s.questions) {
      expect(q.part.cab).toBe("A1");
      const off = [q.change!.width, q.change!.length].filter((v) => v !== 0);
      expect(off).toHaveLength(1);
      expect([-318, -317, -159, -158]).toContain(off[0]);
    }
    // Worked out by hand: a plain part, or one whose groove runs end to end, is sawn down. The bottom and the
    // front stretcher have a notch at both ends and the door its cups at one edge and pull at the other: new ones.
    const can = (t: boolean) => s.questions.filter((q) => (q.trim !== null) === t).map((q) => q.part.name).sort();
    expect(can(true)).toEqual(["Back", "Rear stretcher", "Shelf", "Toe kick"]);
    expect(can(false)).toEqual(["Bottom", "Door", "Front stretcher"]);
  });
});
