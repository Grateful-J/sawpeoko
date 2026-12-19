// The Kreg 64 x 64 bench a 4 x 4 Shapeoko stands on: its sizes, what is in each bay under it, and the room a cabinet has
// there. One source for the planner's drawing, its checks and the parts put in the model. Where every number is from:
// docs/research/kreg-table-sources.md.
//
// Inches in this folder, as the bench and the tape measure are: x across from the left leg's outside, y back from the front
// leg's outside, z up from the shelf's MDF. North is the back of the table. Parts go out in metres (model.ts).
import { RUNNERS } from "../../plugins/cabinet-generator/cabinet.js";

export const IN = 0.0254;

/** you: the owner's tape. maker: a maker's document. owner: another owner's tape, on the maker's forum. photo: worked out from
 * photos, so tape it before cutting. */
export type From = "you" | "maker" | "owner" | "photo";
export interface Fact {
  v: number;
  from: From;
  label: string;
  note: string;
  /** What can be typed. */
  range: [number, number];
}
const fact = (v: number, from: From, label: string, range: [number, number], note = ""): Fact => ({ v, from, label, note, range });

export const FACTS = {
  outer: fact(64, "maker", "Outside, leg to leg", [63, 66], "Kreg's 64 in rails. The machine is 60 x 59 in, so no shorter rail holds it."),
  clear: fact(60, "you", "Between the legs", [54, 64]),
  bay: fact(23.25, "you", "Between the 2x4s", [12, 40], "The middle bay."),
  inside: fact(18, "you", "Shelf MDF up to the top's MDF", [10, 30]),
  rail: fact(2.92, "photo", "Kreg rail, top to bottom", [1, 5], "This sets the drawer height. The photos give 2.7 to 3.05."),
  stud: fact(1.5, "maker", "2x4, thick", [1, 2]),
  studHigh: fact(3.5, "maker", "2x4, on edge", [1, 6]),
  block: fact(31, "photo", "Front to the cross-block", [10, 64]),
  mdf: fact(0.75, "photo", "Shelf and top MDF", [0.4, 1.5]),
  over: fact(1, "photo", "Top past the legs, each side", [0, 6]),
  machineFront: fact(4, "photo", "Front leg to the machine", [0, 12], "Sets where its cables come off the back."),
  stopDeep: fact(3.2, "photo", "E-stop, wall to button tip", [1.5, 6]),
  stopHigh: fact(2.6, "photo", "E-stop box, top to bottom", [1.5, 4]),
  switchOver: fact(1, "photo", "Light switch, into the left bay", [0, 4]),
  switchDown: fact(4.6, "photo", "Light switch, below the rail", [2, 8]),
  panelGap: fact(1, "photo", "Right 2x4 to the grey panel", [0, 6]),
  panelClear: fact(6.5, "photo", "Grey panel, left edge to the switch plate", [2, 12], "The E-stop's notch has to stay inside this."),
  laptop: fact(16, "photo", "Laptop over the top", [0, 40], "On its arm. The USB cable climbs this too."),
} satisfies Record<string, Fact>;
export type FactKey = keyof typeof FACTS;

/** Starting sheets, used when Project setup has none measured. */
export const SHEETS = {
  box: { v: 0.72, label: "3/4 in ply", range: [0.6, 0.85] },
  drawer: { v: 0.52, label: "1/2 in ply", range: [0.4, 0.7] },
  thin: { v: 0.252, label: "1/4 in ply", range: [0.18, 0.3] },
} as const;
export type SheetKey = keyof typeof SHEETS;

export const SLIDES = {
  wood: { label: "No hardware: wood in slots", nl: 0 },
  blum18: { label: "Blum 18 in runners", nl: 457 },
  blum21: { label: "Blum 21 in runners", nl: 533 },
} as const;
export type Slides = keyof typeof SLIDES;
/** The part the runner's screw holes are for. */
export const runnerPart = (s: Slides) => RUNNERS.tandem.lengths.find((q) => q.nl === SLIDES[s].nl)?.part ?? "";

export const BAYS = ["left", "middle", "right"] as const;
export type BayId = (typeof BAYS)[number];
export const KINDS = { drawers: "Drawers", shelves: "Adjustable shelves", slots: "Case slots", open: "Open", panel: "Electrical panel" } as const;
export type Kind = keyof typeof KINDS;
export interface Bay {
  kind: Kind;
  count: number;
  /** The top drawer's front, inches; 0: all fronts alike. */
  topFront: number;
}

/** What stands on, in or under the table and has a cable. `size` is across, back and up; `z` is where the cable plugs in. */
export const GEAR = {
  vfd: { label: "Spindle box (VFD)", short: "Spindle", size: [7, 7, 13], z: 4, on: "shelf" },
  controller: { label: "Shapeoko controller", short: "Controller", size: [6.75, 3.5, 13.25], z: 9, on: "shelf" },
  estop: { label: "E-stop", short: "E-stop", size: [3.2, 5, 2.6], z: 0, on: "rail" },
  computer: { label: "Laptop", short: "Laptop", size: [9, 5, 1], z: 0, on: "top" },
  probe: { label: "BitZero holder", short: "BitZero", size: [2.5, 1.5, 3], z: 9, on: "face" },
  outlet: { label: "Table's outlet", short: "Power", size: [4, 3, 3], z: 4, on: "face" },
  wall: { label: "Spindle's outlet", short: "Spindle power", size: [4, 3, 3], z: 4, on: "face" },
} as const;
export type GearId = keyof typeof GEAR;
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export interface Spot {
  x: number;
  y: number;
}

/** The cables in the machine's boxes and the spindle kit's (cables.ts has their lengths). */
export const CABLE_IDS = ["estop", "spindle", "vfd", "motors", "switches", "usb", "vfdPower", "power", "probe"] as const;
export type CableId = (typeof CABLE_IDS)[number];

export interface Design {
  version: 3;
  facts: Record<FactKey, number>;
  sheets: Record<SheetKey, number>;
  /** The project's name for its 3/4 in sheet; "" when it has none. */
  stock: string;
  /** The owner has taped the opening and calipered the sheets. */
  taped: boolean;
  /** Cabinet to 2x4 each side, and cabinet to the rail. */
  side: number;
  top: number;
  depth: number;
  notched: boolean;
  slides: Slides;
  /** Clear space in front of the E-stop's button. */
  hand: number;
  /** Two 2x4s under the shelf. */
  joists: boolean;
  bays: Record<BayId, Bay>;
  /** Each thing's middle, from above. */
  gear: Record<GearId, Spot>;
  /** A cable the owner has measured or replaced; null: as shipped. */
  cables: Record<CableId, number | null>;
  loads: { machine: number; spindle: number; stuff: number; perDrawer: number };
}

const bay = (kind: Kind, count = 0, topFront = 0): Bay => ({ kind, count, topFront });
export const START: Design = {
  version: 3,
  facts: Object.fromEntries(Object.entries(FACTS).map(([k, f]) => [k, f.v])) as Record<FactKey, number>,
  sheets: { box: SHEETS.box.v, drawer: SHEETS.drawer.v, thin: SHEETS.thin.v },
  stock: "",
  taped: false,
  side: 0.125,
  top: 0.375,
  depth: 23.25,
  notched: true,
  slides: "wood",
  hand: 4,
  joists: true,
  bays: { left: bay("shelves", 2), middle: bay("drawers", 3, 4), right: bay("panel") },
  // North west and north east, where the machine's own cables come out. The E-stop's is spots().right.
  gear: { vfd: { x: 8, y: 57 }, controller: { x: 57, y: 58.5 }, estop: { x: 45.1, y: 6 }, computer: { x: 59, y: 2 }, probe: { x: 49, y: 1 }, outlet: { x: 58, y: 1.5 }, wall: { x: 3, y: 63 } },
  cables: Object.fromEntries(CABLE_IDS.map((k) => [k, null])) as Record<CableId, number | null>,
  loads: { machine: 288, spindle: 15, stuff: 60, perDrawer: 20 },
};

export const PRESETS: Record<string, Record<BayId, Bay>> = {
  "Work horse": { left: bay("shelves", 2), middle: bay("drawers", 3, 4), right: bay("panel") },
  "Drawers only": { left: bay("open"), middle: bay("drawers", 3, 4), right: bay("panel") },
  "Deep drawers": { left: bay("slots", 4), middle: bay("drawers", 2), right: bay("panel") },
  "Six drawers": { left: bay("drawers", 3, 4), middle: bay("drawers", 3, 4), right: bay("panel") },
  "All drawers": { left: bay("drawers", 3, 4), middle: bay("drawers", 3, 4), right: bay("drawers", 2) },
};

export const down = (v: number, step = 1 / 16) => Math.floor(v / step + 1e-6) * step;
export const built = (d: Design, id: BayId) => d.bays[id].kind !== "open" && d.bays[id].kind !== "panel";
/** Open height left over a cabinet that stands under the E-stop, for a hand. */
export const REACH = 4;
/** A cabinet's front stands this far behind the leg's face, before its own drawer fronts. */
const SET_BACK = 0.125;

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface Layout {
  leg: number;
  sideBay: number;
  /** The two 2x4s' left faces. */
  studs: [number, number];
  /** Shelf to the rail's underside, and to the 2x4s'. */
  opening: number;
  studBottom: number;
  bays: Record<BayId, { x: number; w: number }>;
  /** The room a cabinet has in each bay. */
  room: Record<BayId, { x: number; w: number; h: number }>;
  /** Where a cabinet's carcass starts and its back ends. */
  front: number;
  back: number;
  stop: { bay: BayId; dir: 1 | -1; box: Box; tip: number; up: number };
  /** The notch in the grey panel the E-stop is reached through, or null. */
  notch: { x: number; w: number; h: number } | null;
}

export const boxOf = (s: Spot, [w, dp]: readonly [number, number, ...number[]]): Box => ({ x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - dp / 2, y1: s.y + dp / 2 });
/** Two boxes overlap, or come within `gap`. */
export const meets = (a: Box, b: Box, gap = 0) => a.x0 < b.x1 + gap - 1e-9 && b.x0 < a.x1 + gap - 1e-9 && a.y0 < b.y1 + gap - 1e-9 && b.y0 < a.y1 + gap - 1e-9;
export const gearSize = (d: Design, id: GearId): [number, number, number] => (id === "estop" ? [d.facts.stopDeep, GEAR.estop.size[1], d.facts.stopHigh] : [...GEAR[id].size]);

/** The bays from the left leg's outside, the E-stop, and the room both leave a cabinet. */
export function layout(d: Design): Layout {
  const f = d.facts, leg = (f.outer - f.clear) / 2, sideBay = (f.clear - f.bay - 2 * f.stud) / 2;
  const s1 = leg + sideBay, s2 = s1 + f.stud + f.bay, opening = f.inside - f.rail, studBottom = f.inside - f.studHigh;
  const bays = { left: { x: leg, w: sideBay }, middle: { x: s1 + f.stud, w: f.bay }, right: { x: s2 + f.stud, w: sideBay } };
  const front = SET_BACK + d.sheets.box, back = front + d.depth;
  // The E-stop hangs level with the 2x4s' undersides, its button toward the open side of its bay.
  const e = d.gear.estop, box = boxOf(e, gearSize(d, "estop"));
  const at: BayId = e.x < s1 + f.stud / 2 ? "left" : e.x < s2 + f.stud / 2 ? "middle" : "right";
  const dir = e.x < bays[at].x + bays[at].w / 2 ? 1 : -1;
  const stop = { bay: at, dir: dir as 1 | -1, box, tip: dir > 0 ? box.x1 : box.x0, up: studBottom - 0.1 - f.stopHigh / 2 };
  const room = Object.fromEntries(BAYS.map((id) => [id, { ...bays[id], h: opening }])) as Layout["room"];
  // A cabinet under the E-stop stops short of the rail: a hand goes in over it.
  const hand: Box = { ...box, x0: box.x0 - (dir < 0 ? d.hand : 0), x1: box.x1 + (dir > 0 ? d.hand : 0) };
  for (const id of BAYS) if (meets(hand, { x0: bays[id].x + d.side, x1: bays[id].x + bays[id].w - d.side, y0: 0, y1: back }, -0.1)) room[id].h = opening - REACH;
  // The light switch under the left 2x4 stays: the left cabinet stands beside it, or under it when it is short enough.
  if (room.left.h < opening) room.left.h = Math.min(room.left.h, opening - f.switchDown - SET_BACK);
  else room.left.w -= f.switchOver;
  const panel = bays.right.x + f.panelGap, fromFront = at === "right" && d.bays.right.kind === "panel" && reachOf(d, box) === "front";
  const notch = fromFront ? { x: panel, w: Math.max(0, Math.ceil(((dir > 0 ? hand.x1 : box.x1) - panel) * 4) / 4), h: Math.ceil((opening - stop.up + f.stopHigh / 2 + 1.5) * 4) / 4 } : null;
  return { leg, sideBay, studs: [s1, s2], opening, studBottom, bays, room, front, back, stop, notch };
}

/** The side of the table a thing is nearest, and how far in it is. */
export function inFrom(d: Design, b: Box): { side: "front" | "back" | "left" | "right"; far: number } {
  const o = d.facts.outer;
  const all = [["front", b.y0], ["right", o - b.x1], ["left", b.x0], ["back", o - b.y1]] as const;
  const [side, far] = all.reduce((a, q) => (q[1] < a[1] ? q : a));
  return { side, far };
}
const reachOf = (d: Design, b: Box) => inFrom(d, b).side;

/** Good places for the E-stop: each on something to screw it to, none out front. */
export function spots(d: Design): { id: string; label: string; at: Spot }[] {
  const f = d.facts, leg = (f.outer - f.clear) / 2, side = (f.clear - f.bay - 2 * f.stud) / 2, s1 = leg + side, s2 = s1 + f.stud + f.bay, half = f.stopDeep / 2;
  const q = (v: number) => Math.round(v * 10) / 10;
  return [
    { id: "right", label: "Right bay, behind the 2x4", at: { x: q(s2 - d.side + half), y: 6 } },
    { id: "rail", label: "Right side, behind the leg", at: { x: q(f.outer - leg - half), y: 10 } },
    { id: "middle", label: "Middle bay, where it is now", at: { x: q(s2 - 0.75 - half), y: 6 } },
    { id: "left", label: "Left bay, behind the switch", at: { x: q(s1 + f.stud + d.side - half), y: 7.8 } },
  ];
}

/** Move a thing, to the half inch, no farther than the top's edge. */
export function moved(d: Design, id: GearId, to: Spot): Design {
  const size = gearSize(d, id), lo = -d.facts.over, hi = d.facts.outer + d.facts.over;
  const put = (v: number, w: number) => Math.min(hi - w / 2, Math.max(lo + w / 2, Math.round(v * 2) / 2));
  return { ...d, gear: { ...d.gear, [id]: { x: put(to.x, size[0]), y: put(to.y, size[1]) } } };
}

/** The E-stop's three places in the planner this replaces (shopProjects/kreg-table, design version 2). */
const OLD_STOPS: Record<string, string> = { right: "right", left: "left", stay: "middle" };

/** A saved design, checked field by field. Unknown fields are dropped; a bad one keeps its starting value. */
export function readDesign(raw: unknown): Design {
  const out = structuredClone(START);
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, any>;
  const num = (v: unknown, lo: number, hi: number, was: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : was);
  for (const k of Object.keys(FACTS) as FactKey[]) out.facts[k] = num(r.facts?.[k], FACTS[k].range[0], FACTS[k].range[1], out.facts[k]);
  for (const k of Object.keys(SHEETS) as SheetKey[]) out.sheets[k] = num(r.sheets?.[k], SHEETS[k].range[0], SHEETS[k].range[1], out.sheets[k]);
  out.side = num(r.side, 0.03, 1, out.side);
  out.top = num(r.top, 0.06, 4, out.top);
  out.depth = num(r.depth, 22, 30, out.depth);
  out.hand = num(r.hand, 2.5, 8, out.hand);
  if (typeof r.stock === "string") out.stock = r.stock.slice(0, 30);
  if (typeof r.slides === "string" && Object.hasOwn(SLIDES, r.slides)) out.slides = r.slides as Slides;
  // Never transfer a measurement confirmation to a repaired or incomplete set of dimensions.
  out.taped = r.taped === true &&
    (Object.keys(FACTS) as FactKey[]).every(k => r.facts?.[k] === out.facts[k]) &&
    (Object.keys(SHEETS) as SheetKey[]).every(k => r.sheets?.[k] === out.sheets[k]) &&
    (["side", "top", "depth", "hand"] as const).every(k => r[k] === out[k]);
  for (const k of ["joists", "notched"] as const) if (typeof r[k] === "boolean") out[k] = r[k];
  for (const id of BAYS) {
    const b = r.bays?.[id], o = out.bays[id];
    if (!b || typeof b !== "object") continue;
    if (typeof b.kind === "string" && Object.hasOwn(KINDS, b.kind) && (b.kind !== "panel" || id === "right")) o.kind = b.kind;
    o.count = Math.round(num(b.count, 0, 8, o.count));
    o.topFront = num(b.topFront, 0, 14, 0);
  }
  for (const id of GEAR_IDS) {
    const g = r.gear?.[id], o = out.gear[id], far = out.facts.outer + out.facts.over;
    if (g && typeof g === "object") out.gear[id] = { x: num(g.x, -out.facts.over, far, o.x), y: num(g.y, -out.facts.over, far, o.y) };
  }
  for (const id of CABLE_IDS) out.cables[id] = typeof r.cables?.[id] === "number" ? num(r.cables[id], 1, 1200, 0) || null : null;
  for (const k of Object.keys(out.loads) as (keyof Design["loads"])[]) out.loads[k] = num(r.loads?.[k], 0, 1000, out.loads[k]);
  const old = !r.gear && spots(out).find((s) => s.id === OLD_STOPS[r.estop]);
  if (old) out.gear.estop = old.at;
  return out;
}
