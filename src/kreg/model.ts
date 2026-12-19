// A design as one undo step in the model: each cabinet a component of named parts, as the cabinet generator makes them, so the cut
// list, the nesting and the Carbide Create files take them as any other cabinet; and the bench, the machine's boxes and their
// cables as one locked group that is never cut.
import { flatImportOp, materialsFor } from "../../plugins/cabinet-generator/cabinet.js";
import { partMesh, type V3 } from "../../plugins/cabinet-generator/mesh.js";
import type { ImportItem, MaterialDef } from "../kernel/types";
import { BAYS, GEAR_IDS, GEAR, IN, boxOf, gearSize, type Design, type Layout } from "./bench";
import { CABLES, MACHINE, endOf, type Point, type Reach } from "./cables";
import type { Review } from "./review";

/** The shelf over the floor, for the picture only: it depends on how the feet are set. */
const SHELF = 17.25;
export const BENCH = "Kreg table (not cut)";
type Colour = [number, number, number, number];
const LOOKS = {
  steel: ["Kreg steel", [36, 73, 184, 255]],
  mdf: ["Kreg MDF", [185, 143, 86, 255]],
  lumber: ["Kreg 2x4", [224, 189, 133, 255]],
  black: ["Shapeoko", [48, 51, 56, 255]],
  grey: ["Machine box", [176, 181, 186, 255]],
  red: ["E-stop red", [200, 64, 47, 255]],
  cable: ["Cable", [60, 62, 66, 255]],
  tight: ["Cable, cutting across", [214, 138, 30, 255]],
} as const satisfies Record<string, readonly [string, readonly number[]]>;
type Look = keyof typeof LOOKS;

/** The graph's nodes as far as this needs them. */
export interface PlacedNode {
  id: number;
  label: string;
  parent: number | null;
}
/** What an earlier press put in the model, and where. */
export interface Placed {
  nodes: number[];
  at: [number, number];
}
export function readPlaced(raw: unknown): Placed | null {
  const r = raw as Partial<Placed> | null;
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  return r && typeof r === "object" && Array.isArray(r.nodes) && r.nodes.every(num) && Array.isArray(r.at) && r.at.length === 2 && r.at.every(num) ? { nodes: [...r.nodes], at: [r.at[0], r.at[1]] } : null;
}

const at = (o: V3, p: V3): V3 => [(o[0] + p[0]) * IN, (o[1] + p[1]) * IN, (o[2] + p[2]) * IN];

/** A bar from one point to another, `r` either side of the line. */
function bar(name: string, a: V3, b: V3, r: number, o: V3): Pick<ImportItem, "name" | "positions" | "faces"> | null {
  const d = b.map((v, k) => v - a[k]) as V3, long = Math.hypot(...d);
  if (long < 0.05) return null;
  const n = d.map((v) => v / long) as V3, up: V3 = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const u0 = cross(up, n), ul = Math.hypot(...u0), u = u0.map((v) => v / ul) as V3, v = cross(n, u);
  const ring = (c: V3): V3[] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([i, j]) => at(o, c.map((w, k) => w + u[k] * i + v[k] * j) as V3));
  return { name, positions: [...ring(a), ...ring(b)], faces: [[[3, 2, 1, 0]], [[4, 5, 6, 7]], ...[0, 1, 2, 3].map((i) => [[i, (i + 1) % 4, ((i + 1) % 4) + 4, i + 4]])] };
}

/** A cable's corners in space: up or down to the height cables run at, along, and to the plug. */
export function cableLine(d: Design, a: Point, b: Point, r: Reach): V3[] {
  const f = d.facts, run = f.inside - f.studHigh - 0.4, top = f.inside + f.mdf + 0.2;
  const out: V3[] = [[a.x, a.y, a.z]];
  let above = a.above;
  if (!above) out.push([a.x, a.y, run]);
  else out.push([a.x, a.y, top]);
  // Where a path crosses from the top to under it, its second or second-last corner is on the top's edge.
  const turn = a.above === b.above ? -1 : a.above ? 1 : r.path.length - 2;
  r.path.forEach((p, i) => {
    if (i && i < r.path.length) out.push([p.x, p.y, above ? top : run]);
    if (i === turn) {
      above = !above;
      out.push([p.x, p.y, above ? top : run]);
    }
  });
  out.push([b.x, b.y, b.z]);
  return out;
}

/** The bench, the machine and its boxes as they stand, drawn and never cut. */
function benchItems(d: Design, r: Review, o: V3): ImportItem[] {
  const f = d.facts, items: ImportItem[] = [];
  const box = (name: string, look: Look, lo: V3, hi: V3) => {
    const size = hi.map((v, k) => (v - lo[k]) * IN) as V3;
    if (size.some((v) => v < 1e-4)) return;
    const m = partMesh(name, size), from = at(o, lo);
    items.push({ name, group: BENCH, material: LOOKS[look][0], positions: m.positions.map((p) => p.map((v, k) => v + from[k]) as V3), faces: m.faces });
  };
  const L: Layout = r.L, W = f.outer, top = f.inside + f.mdf, g = L.leg;
  for (const [x, y, name] of [[0, 0, "front left"], [W - g, 0, "front right"], [0, W - g, "back left"], [W - g, W - g, "back right"]] as const) box(`Leg, ${name}`, "steel", [x, y, -SHELF], [x + g, y + g, f.inside]);
  for (const [z, what] of [[f.inside, "top"], [-f.mdf, "shelf"]] as const) {
    const t = 0.12;
    box(`Rail, ${what} front`, "steel", [g, 0, z - f.rail], [W - g, t, z]);
    box(`Rail, ${what} back`, "steel", [g, W - t, z - f.rail], [W - g, W, z]);
    box(`Rail, ${what} left`, "steel", [0, g, z - f.rail], [t, W - g, z]);
    box(`Rail, ${what} right`, "steel", [W - t, g, z - f.rail], [W, W - g, z]);
  }
  box("Shelf", "mdf", [g, g, -f.mdf], [W - g, W - g, 0]);
  box("Top", "mdf", [-f.over, -f.over, f.inside], [W + f.over, W + f.over, top]);
  L.studs.forEach((x, i) => box(`2x4, ${i ? "right" : "left"}`, "lumber", [x, 0.2, L.studBottom], [x + f.stud, f.block, f.inside]));
  box("Cross-block", "lumber", [g, f.block, L.studBottom], [W - g, f.block + f.stud, f.inside]);
  // The machine: its bed, two rails and the gantry, at the back.
  const x0 = W / 2 - MACHINE.w / 2, x1 = x0 + MACHINE.w, y0 = f.machineFront, y1 = y0 + MACHINE.d;
  box("Shapeoko bed", "mdf", [x0 + 5, y0 + 2, top], [x1 - 5, y1 - 2, top + 1.5]);
  box("Shapeoko left rail", "black", [x0, y0, top], [x0 + 5, y1, top + MACHINE.rail]);
  box("Shapeoko right rail", "black", [x1 - 5, y0, top], [x1, y1, top + MACHINE.rail]);
  box("Shapeoko gantry", "black", [x0, y1 - 14, top + MACHINE.rail], [x1, y1 - 8, top + MACHINE.rail + 8]);
  const laptop = d.gear.computer;
  box("Laptop arm", "black", [laptop.x - 0.5, laptop.y - 0.5, top], [laptop.x + 0.5, laptop.y + 0.5, top + f.laptop - 0.5]);
  for (const id of GEAR_IDS) {
    const size = gearSize(d, id), b = boxOf(d.gear[id], size), end = endOf(d, L, id);
    const z = GEAR[id].on === "shelf" ? 0 : end.z - size[2] / 2;
    box(GEAR[id].label, id === "controller" || id === "computer" ? "black" : "grey", [b.x0, b.y0, z], [b.x1, b.y1, z + size[2]]);
    if (id === "estop") {
      const s = L.stop, y = (b.y0 + b.y1) / 2 - 1, tip = s.tip;
      box("E-stop button", "red", [s.dir > 0 ? tip : tip - 0.6, y - 0.8, s.up - 0.8], [s.dir > 0 ? tip + 0.6 : tip, y + 0.8, s.up + 0.8]);
    }
  }
  for (const q of r.reach) {
    const c = CABLES[q.id], pts = cableLine(d, endOf(d, L, c.a), endOf(d, L, c.b), q);
    for (let i = 1; i < pts.length; i++) {
      const m = bar(c.label, pts[i - 1], pts[i], 0.16, o);
      if (m) items.push({ ...m, group: BENCH, material: LOOKS[q.state === "straight" || q.state === "short" ? "tight" : "cable"][0] });
    }
  }
  return items;
}

type Ref = { $ref: number; path: string };
/** The ops, and which outcome holds each node made. `nodes` are the model's now: what an earlier press made is taken out first. */
export function tableOps(d: Design, r: Review, was: Placed | null, nodes: PlacedNode[], spot: [number, number], materials: string[]): { ops: unknown[]; made: Ref[] } {
  if (!r.ok) throw new Error("This table cannot be built as it is.");
  const ops: unknown[] = [], made: Ref[] = [], o: V3 = [spot[0], spot[1], SHELF], have = new Set(materials);
  // Ops name nodes made earlier in the batch by a $ref, which the kernel's own op type has no room for.
  const op = (q: { op: string; [k: string]: unknown }) => ops.push(q) - 1;
  const fresh = (all: { name: string; color: readonly number[] }[]) => all.filter((m) => !have.has(m.name) && have.add(m.name)).map((m) => ({ name: m.name, color: [...m.color] as Colour }));
  const bench = op({ op: "import", items: benchItems(d, r, o), materials: fresh(Object.values(LOOKS).map(([name, color]) => ({ name, color }))) as MaterialDef[] });
  const group: Ref = { $ref: bench, path: "groups.0" };
  op({ op: "set_include", part: { node: group }, include: false });
  op({ op: "set_locked", items: [{ node: group }], locked: true });
  made.push(group);
  for (const id of BAYS) {
    const c = r.cabs[id];
    if (!c) continue;
    const room = r.L.room[id], x = room.x + (room.w - c.sizes.width / IN) / 2;
    const put = op(flatImportOp(c.parts, at(o, [x, r.L.front, 0]), fresh(materialsFor(c.sizes.stock)) as Parameters<typeof flatImportOp>[2])), items: { node: Ref }[] = [];
    for (const p of c.parts) {
      const first: Ref = { $ref: put, path: `groups.${items.length}` };
      for (let k = 0; k < p.copies.length; k++) items.push({ node: { $ref: put, path: `groups.${items.length}` } });
      // "length" is every part's grain until said otherwise.
      if (p.grain !== "length") op({ op: "set_grain", part: { node: first }, grain: p.grain });
      if (p.bom?.length) op({ op: "set_bom", part: { node: first }, bom: p.bom });
    }
    made.push({ $ref: op({ op: "make_component", items, name: `${d.taped ? "" : "DRAFT "}${c.sizes.name}` }), path: "instance" });
  }
  // The old table goes last: deleted first, its ids would be free for the new parts, and the kernel refuses a batch that would
  // number them differently from the same ops one by one.
  for (const id of stillThere(was, nodes)) {
    op({ op: "set_locked", items: [{ node: id }], locked: false });
    op({ op: "delete_node", node: id });
  }
  return { ops, made };
}
/** Of what an earlier press made, what is in the model still, by its id and its name: an id alone could be another object's. */
export const stillThere = (was: Placed | null, nodes: PlacedNode[]): number[] =>
  (was?.nodes ?? []).filter((id) => nodes.some((n) => n.id === id && n.parent === null && (n.label === BENCH || /^(DRAFT )?Kreg table (left|middle|right) /.test(n.label))));

/** The ids of what a batch made, from its outcomes. */
export function madeNodes(outcomes: unknown[], made: Ref[]): number[] {
  return made.map((m) => {
    const v = m.path.split(".").reduce<unknown>((q, k) => (q && typeof q === "object" ? (q as Record<string, unknown>)[k] : undefined), outcomes[m.$ref]);
    if (typeof v !== "number") throw new Error("The model did not say what it made.");
    return v;
  });
}
