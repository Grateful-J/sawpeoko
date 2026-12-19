// Drawers with no slides. Each drawer's 1/2 in bottom is wider than its box and rides in a slot in each cabinet side. A 3/8 in
// dowel pushed out through each drawer side runs in a second, closed groove: it stops the drawer two thirds out, and pulled back
// in, it lets the drawer come right out.
//
// The empty cabinet (sides, top, bottom, back and their joints) is the cabinet generator's own. The slots, the grooves and the
// drawers are made here with its part builder, so nesting, bits, tabs and the Carbide Create writer treat them as any other part.
// Lengths here are inches; parts go out in metres, as the generator's do (x across, y back, z up).
import { MATERIALS, grainFor, plan, stockMaterial, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { audit, partMesh, type Hole, type Prism, type V3 } from "../../plugins/cabinet-generator/mesh.js";
import { IN, down as floorTo } from "./bench";

const down = (v: number, step = 1 / 32) => floorTo(v, step);

/** Starting values, not yet cut: docs/research/kreg-table-sources.md. */
export const WOOD = {
  slot: 0.25, // slot and stop groove, into a 3/4 in side
  play: 1 / 32, // slot over the bottom's thickness, up and down
  end: 1 / 32, // bottom's edge to the slot's floor, each side
  gap: 1 / 16, // drawer box to cabinet side, each side
  over: 1 / 8, // air over a drawer's sides
  web: 1 / 8, // wood left between any two cuts
  joint: 1 / 8, // how deep the box sits in its bottom
  rabbet: 1 / 4, // ends of the drawer sides, for the sub-front and back
  fit: 0.015, // glued joints: the generator's own
  peg: 3 / 8, // dowel
  pegUp: 1 / 2, // dowel's centre over the drawer's floor
  pegBack: 1.5, // dowel's centre in from the drawer's rear end
  least: 1.25, // least room inside a drawer, high
  notch: [4, 1], // finger notch, wide and deep
  fingers: 1.6, // least room for fingers, from the top of the front down to the sub-front
} as const;

/** A part with the box cuts it was made of, so a check can ask what is wood and what is not. */
export type CutPart = Part & { cuts: Prism[] };
export interface DrawerRoom {
  w: number;
  d: number;
  h: number;
  face: number;
  /** The stop pin's height over the cabinet's underside. */
  pegZ: number;
}
export interface WoodPlan {
  error: string | null;
  parts: CutPart[];
  /** How far a drawer comes out, and how long it is. */
  travel: number;
  length: number;
  peg: { long: number; reach: number; y: number };
  rooms: DrawerRoom[];
}

/** A generator part's own cuts, read back from the key it finds equal parts by, so more can be added. Refused when they are not
 * the whole part (it then builds that part another way). */
function cutsOf(part: Part): Prism[] {
  const [, blank, cuts, drills] = JSON.parse((Object.getOwnPropertyDescriptor(part, "key")?.value as string | undefined) ?? "[0,[],[],[]]") as [string, number[], Prism[], unknown[]];
  const m = (v: V3) => v.map((n) => n / 1e6) as V3;
  const prisms = cuts.map((c) => ({ ...c, min: m(c.min), max: m(c.max) }));
  const same = blank.length === 3 && !drills.length && Math.abs(audit(partMesh("check", part.blank, prisms)).volume - audit(part.mesh).volume) < 1e-8;
  if (!same) throw new Error(`The ${part.name.toLowerCase()} is built in a way these drawers cannot add a slot to.`);
  return prisms;
}

const NONE = { travel: 0, length: 0, peg: { long: 0, reach: 0, y: 0 }, rooms: [] };
/** `s`: the generator's sizes for an empty cabinet (no shelves). `topFront` in inches, 0 for equal fronts. */
export function woodDrawers(s: Sizes, o: { count: number; topFront: number; notched: boolean }): WoodPlan {
  const bare = plan(s, false);
  if (bare.error) return { ...NONE, error: bare.error, parts: [] };
  try {
    return { error: null, ...build(s, bare.parts, o.count, o.topFront, o.notched) };
  } catch (e) {
    return { ...NONE, error: e instanceof Error ? e.message : String(e), parts: [] };
  }
}

function build(s: Sizes, bare: Part[], n: number, topFront: number, notched: boolean): Omit<WoodPlan, "error"> {
  const W = s.width / IN, H = s.height / IN, D = s.depth / IN, t = s.thickness / IN, tf = s.frontThickness / IN, b = s.drawerThickness / IN, bT = s.backThickness / IN;
  const gap = s.gap / IN, bit = s.bit / IN, w = WOOD, inner = W - 2 * t;

  // Front to back: the slots stop short of the back's groove, the drawers short of the slots' round ends.
  const slotEnd = Math.min(D - s.dadoStop / IN, D - s.backInset / IN - bT - s.fit / IN - w.web);
  const L = down(slotEnd - bit / 2 - 1 / 32), travel = down((L * 2) / 3, 0.5), pegY = L - w.pegBack;

  // Fronts: an overlay front over each drawer, the same gap between them all.
  const rest = topFront > 0 && n > 1, each = rest ? (H - topFront - n * gap) / (n - 1) : H / n - gap;
  if (rest && topFront > each) throw new Error("The top drawer is not the shortest: make its front shorter, or choose equal fronts.");
  const faces = Array.from({ length: n }, (_, i) => ({ z: gap / 2 + i * (each + gap), h: rest && i === n - 1 ? topFront : down(each) }));

  // Each drawer, bottom to top: where its bottom rests, and how high its sides go.
  const floor = t + s.fit / IN / 2 + w.web;
  const rests = faces.map((f, i) => (i ? f.z + 1 / 8 : floor));
  const boxW = down(inner - 2 * w.gap), wide = down(inner + 2 * (w.slot - w.end));
  const drawers = faces.map((f, i) => {
    const on = rests[i] + b, top = Math.min(i < n - 1 ? rests[i + 1] - w.over : H - t - w.over, f.z + f.h - w.over);
    const h = down(top - on);
    if (!(h >= w.least)) throw new Error(`Drawer ${i + 1} from the bottom would be only ${Math.max(0, top - on).toFixed(2)} in high inside.`);
    const lip = Math.max(on + 0.375, f.z + f.h - w.notch[1] - 1);
    if (notched && f.z + f.h - lip < w.fingers) throw new Error(`Drawer ${i + 1} from the bottom is too shallow for a finger notch.`);
    return { ...f, rest: rests[i], on, h, lip };
  });

  const parts: CutPart[] = [], keys = new Map<string, CutPart>();
  const add = (name: string, material: string, size: V3, prisms: Prism[], holes: Hole[], at: V3, label: string) => {
    const M = (v: V3) => v.map((x) => x * IN) as V3;
    const key = JSON.stringify([name, size, prisms, holes], (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1e5) : v));
    let p = keys.get(key);
    if (!p) {
      const cuts = prisms.map((c) => ({ ...c, min: M(c.min), max: M(c.max) }));
      const drill = holes.map((q) => ({ ...q, at: q.at * IN, center: [q.center[0] * IN, q.center[1] * IN] as [number, number], radius: q.radius * IN, depth: q.depth * IN }));
      p = { name, material, blank: M(size), copies: [], mesh: partMesh(name, M(size), cuts, drill), grain: grainFor(s, name, M(size)), cuts };
      keys.set(key, p);
      parts.push(p);
    }
    p.copies.push({ at: M(at), name: label });
  };

  // The cabinet: the generator's, with a slot and a stop groove for every drawer in each side.
  for (const p of bare) {
    const left = p.name === "Left side";
    const cuts = cutsOf(p);
    if (!left && p.name !== "Right side") {
      parts.push({ ...p, cuts });
      continue;
    }
    const x = left ? [t - w.slot, t] : [0, w.slot], r = w.peg / 2 + w.play;
    const cut = (y0: number, y1: number, z0: number, z1: number, more: Partial<Prism> = {}): Prism => ({ min: [x[0] * IN, y0 * IN, z0 * IN], max: [x[1] * IN, y1 * IN, z1 * IN], ...more });
    for (const q of drawers) {
      const z = q.on + w.pegUp;
      cuts.push(cut(0, slotEnd, q.rest, q.on + w.play, { trimOut: true }), cut(pegY - travel - w.peg / 2, pegY + w.peg / 2 + w.web, z - r, z + r));
    }
    parts.push({ ...p, cuts, mesh: partMesh(p.name, p.blank, cuts) });
  }

  const x0 = (W - boxW) / 2, bx = (W - wide) / 2, sx = x0 - bx, inside = boxW - 2 * b, long = inside + 2 * (w.rabbet - 1 / 64), [nw, nd] = w.notch;
  drawers.forEach((q, i) => {
    const tag = `Drawer ${i + 1}`, box = MATERIALS.box.name, z0 = q.on - w.joint, hs = q.h + w.joint, mid = W / 2, fw = W - gap, face = faces[i].h;
    add("Drawer front", stockMaterial("drawerFronts", s.stock).name, [fw, tf, face], notched ? [{ min: [fw / 2 - nw / 2, 0, face - nd], max: [fw / 2 + nw / 2, tf, face] }] : [], [], [gap / 2, -tf, q.z], `${tag} front`);
    // The bottom: one straight groove for each side. The sub-front and back stand on it, between the sides. A groove for them too
    // would close into a ring, and a ring is written to the cut file as its outer edge alone: the whole floor would be milled away.
    const g = [b - w.joint, b], f = w.fit / 2;
    add("Drawer bottom", box, [wide, L, b], [{ min: [sx - f, 0, g[0]], max: [sx + b + f, L, g[1]] }, { min: [sx + boxW - b - f, 0, g[0]], max: [sx + boxW + f, L, g[1]] }], [], [bx, 0, q.rest], `${tag} bottom`);
    for (const [word, x, inX] of [["left", x0, [b - w.rabbet, b]], ["right", x0 + boxW - b, [0, w.rabbet]]] as const) {
      add("Drawer side", box, [b, L, hs], [{ min: [inX[0], 0, 0], max: [inX[1], b + f, hs] }, { min: [inX[0], L - b - f, 0], max: [inX[1], L, hs] }],
        [{ axis: 0, at: 0, inward: 1, center: [pegY, w.joint + w.pegUp], radius: w.peg / 2, depth: b, through: true }], [x, 0, z0], `${tag} ${word}`);
    }
    const ex = mid - long / 2, low = q.lip - q.on;
    add("Drawer sub-front", box, [long, b, q.h], notched && low < q.h ? [{ min: [long / 2 - nw / 2, 0, low], max: [long / 2 + nw / 2, b, q.h] }] : [], [], [ex, 0, q.on], `${tag} sub-front`);
    add("Drawer back", box, [long, b, q.h], [], [], [ex, L - b, q.on], `${tag} back`);
  });

  // Dowels: snug in the drawer side, short of the groove's floor, with an end inside the drawer to pull on.
  const reach = w.gap + w.slot - w.end, pegLong = down(b + reach + 0.5, 1 / 16);
  return {
    parts, travel, length: L, peg: { long: pegLong, reach, y: pegY },
    rooms: drawers.map((q, i) => ({ w: inside, d: L - 2 * b, h: q.h, face: faces[i].h, pegZ: q.on + w.pegUp })),
  };
}
