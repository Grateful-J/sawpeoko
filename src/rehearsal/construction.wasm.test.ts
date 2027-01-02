// @vitest-environment node
import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { pack } from "../../plugins/cabinet-generator/keep.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import type { DocState, Nesting } from "../kernel/types";
import { newDoc, pkg } from "../nesting/cabinetNest.testkit";
import { sheetSetOps } from "../nesting/sheetset";
import type { ReviewInput } from "../review/packet";
import { applyToShop, defaultSetup } from "../cam/project";
import { V24 } from "../cam/v20Stock";
import { defaultShop } from "../cam/store";
import { measureJob } from "./solids";
import { checkWood, rowIssues } from "../../plugins/cabinet-generator/construction.js";
import { isBlocking } from "../nesting/cnc";
import { constructionStops, prepareCabinets } from "./release";
import { review } from "./review";

const check = it.skipIf(!existsSync(pkg + "/sawhorse_wasm_bg.wasm") && !process.env.REQUIRE_KERNEL);

async function cabinet(id: string, over: Partial<Sizes> = {}) {
  const s = { ...applyPreset(defaults(false), id, false), hingeMarks: true, ...over };
  const plan = planCabinet(s, false);
  expect(plan.error).toBeNull();
  const d = await newDoc();
  d.apply_named_batch(JSON.stringify({ name: "Generate", ops: [importOp(plan.parts, [0,0,0], s.name, s.name, Object.values(MATERIALS))] }));
  const nest = () => JSON.parse(d.nest("{}")) as Nesting;
  d.apply_op(JSON.stringify(sheetSetOps(nest().library, 48 * 0.0254, 96 * 0.0254, false).op));
  const { graph } = JSON.parse(d.state_json()) as DocState;
  const root = graph.nodes.find(n => n.parent == null)!;
  const nesting = nest();
  const cutList = JSON.parse(d.cut_list("{}"));
  const input: ReviewInput = { ...graph, title: id, units: "frac-in", appVersion: "test", now: new Date(), cabinetStore: { [`n${root.id}`]: pack(s, false) },
    roomStore: null, cutList, nesting, library: nesting.library, setup: null, shop: null };
  const kernel = {
    faces: async (o: number) => JSON.parse(d.faces_json(o)),
    outline: async (_: string, o: number, i: number) => JSON.parse(d.outline("face", o, i)),
    cutList: async () => cutList,
  };
  const m = await measureJob(kernel, graph.objects, nesting);
  return { input, m, nesting, root, kernel };
}

check("a pantry with every runner bore still lacks eight independent strip attachments", async () => {
  const {input, m, nesting} = await cabinet("pantry");
  const strips = nesting.pieces.flatMap(p => p.placements).filter(p => p.name === "Runner strip");
  expect(strips).toHaveLength(8);
  for (const p of strips) expect(m.features.get(p.tag)?.drills).toHaveLength(3);
  expect(isBlocking(constructionStops(input, null, m))).toBe(true);
  const rows = review(input, null, m).findings.filter(f => f.kind === "Attachment" && /strip/i.test(f.item));
  expect(rows.map(f => f.tag).sort()).toEqual(strips.map(p => p.tag).sort());
});

check("a complete cabinet has no construction holds", async () => {
  const {input, m} = await cabinet("base");
  expect(review(input, null, m).findings.filter(f => f.kind !== "Room" && f.kind !== "Review")).toEqual([]);
});

check("the bottom strip covers the filler screw even when the slide holes are correct", async () => {
  const { input, m } = await cabinet("pantry", { base: "none", endLeft: "filler", fillerLeft: 0.0635, fillerHoles: true });
  const covered = constructionStops(input, null, m).filter(p => p.text.includes("covers a side screw"));
  expect(covered).toEqual([expect.objectContaining({ name: expect.stringContaining("Left side"), text: expect.stringContaining("Tray 1 left strip") })]);
});

check("a stale, dropped, duplicate or unselectable copy and a missing screw start each stop export", async () => {
  const {input, m, nesting, root} = await cabinet("base");
  const test = () => isBlocking(constructionStops(input, null, m));
  expect(test()).toBe(false);
  const row = input.cutList!.rows[0];
  row.included = false;
  expect(test()).toBe(true);
  row.included = true;
  const sheet = nesting.pieces[0];
  const p = sheet.placements.pop()!;
  expect(test()).toBe(true);
  sheet.placements.push(p, { ...p, tag: "duplicate" });
  expect(test()).toBe(true);
  sheet.placements.pop();
  const child = input.nodes.find(n => n.parent === root.id)!;
  const def = child.definition;
  child.definition = null;
  expect(test()).toBe(true);
  child.definition = def;
  input.nodes.push({ ...child, id: -1, name: "Extra rendered wood" });
  expect(test()).toBe(true);
  input.nodes.pop();
  expect(test()).toBe(false);
  const door = nesting.pieces.flatMap(s => s.placements).find(q => /door$/i.test(q.name))!;
  const drills = m.features.get(door.tag)!.drills;
  const pilot = drills.find(d => Math.abs(d.diameter - 0.004) < 1e-6)!;
  pilot.center[0] += 0.002;
  expect(test()).toBe(true);
  drills.splice(drills.indexOf(pilot), 1);
  expect(test()).toBe(true);
});

it("a new part, missing copy, purchased bypass or hand-only mounting note cannot enter the wood plan", () => {
  const part = planCabinet(defaults(false), false).parts[0];
  expect(() => checkWood([{ ...part, name: "New support" }])).toThrow(/attachment/);
  expect(() => checkWood([{ ...part, copies: [] }])).toThrow(/selectable/);
  expect(() => checkWood([{ ...part, bought: true }])).toThrow(/attachment/);
  expect(() => checkWood([part], [["New latch", "Screw on", "-", "-", "Hand"]])).toThrow(/CNC/);
});

check("only a recut may restore absent sheets for the assembly check", async () => {
  const { input, nesting, kernel } = await cabinet("base");
  expect(nesting.pieces.length).toBeGreaterThan(1);
  const partial = { ...nesting, pieces: nesting.pieces.slice(0, 1) };
  expect((await prepareCabinets(kernel, input, null, partial)).stops.length).toBeGreaterThan(0);
  expect((await prepareCabinets(kernel, input, null, partial, undefined, true)).stops).toEqual([]);
});

check("lost cabinet settings and sending a CNC blank to lumber or the saw stop export", async () => {
  const { input, m, nesting } = await cabinet("base");
  const holds = () => constructionStops(input, null, m).map(h => h.text);
  const sheet = nesting.pieces[0];
  sheet.kind = "board";
  expect(holds()).toContain("Put this cabinet part on CNC sheet stock.");
  sheet.kind = "sheet";
  sheet.saw = true;
  expect(holds().some(t => t.includes("cannot fit the bed"))).toBe(true);
  sheet.saw = false;
  input.cabinetStore = null;
  expect(holds().some(t => t.includes("Restore the cabinet settings"))).toBe(true);
});

it("hand notes cannot release reachable cuts, mounting work or registration", () => {
  const work = ["Nailers", "Back", "Boxes"].map(p => [p, "", "", "", "Hand"]);
  expect(rowIssues([...work, ["Left door", "", "", "", "By hand"]])).toHaveLength(4);
});

check("the actual hole bit cannot silently turn a through filler bore into a hand operation", async () => {
  const { input, m } = await cabinet("base", { doorPull: "none", endLeft: "filler", fillerLeft: 0.0635, fillerHoles: true });
  input.shop = applyToShop(defaultShop(), defaultSetup());
  const short = () => constructionStops(input, null, m).filter(h => h.text.includes("flute reach"));
  expect(short()).toEqual([expect.objectContaining({ name: "Left side", text: expect.stringContaining("14 mm") })]);
  const tool = input.shop.tools.find(t => t.id === input.shop!.jobs.tools.hole)!;
  tool.cuttingLength = 0.025;
  expect(short()).toEqual([]);
});

check("an outline-only return filler cannot hide in an installation trim group", async () => {
  const { input, m, root } = await cabinet("base");
  const trim = { ...root, id: -20, definition: null, kind: "group" as const, name: "Installation trim, applied backs and rails" };
  input.nodes.push(trim, { ...root, id: -21, definition: -21, parent: trim.id, name: "Return filler" });
  expect(constructionStops(input, null, m).some(h => h.name.includes("Return filler"))).toBe(true);
});

check("a shelf overlaps the screw axis with only the end gap for the head", async () => {
  const { input, m } = await cabinet("wall", {
    width: 0.8763, height: 0.9906, depth: 0.3048, thickness: V24.carcass, backThickness: V24.back,
    shelfPin: "hillman", lineBoring: "full", shelves: 2, doors: "two", shopStep: 0.00079375,
    band: true, band1Size: "custom", band1Thick: 0.001016,
    endLeft: "filler", fillerLeft: 0.0381, fillerHoles: true,
  });
  const conflicts = constructionStops(input, null, m).filter(h => h.text.includes("filler screw axis"));
  expect(conflicts).toEqual([expect.objectContaining({ text: expect.stringContaining("1.147 mm gap") })]);
});
