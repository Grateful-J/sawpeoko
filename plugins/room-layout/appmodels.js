// @ts-check
// The appliances drawn as what they are: a range, a dishwasher, a wine fridge, a wine rack and a microwave (a refrigerator
// has its own file, fridge.js). For the eye only: the box, the space round it and every check stay the appliance's own sizes,
// and nothing here is ever cut. Pure: items.js puts each solid in the room.
//
// What goes where is read off Samsung's own sheets (docs/research/appliance-looks-sources.md): the NSG6D*8700 gas range (a
// black panel with three knobs, a dial and two knobs, five burners, a storage drawer) and the DW90F89T0U dishwasher (a pocket
// handle under a top strip, a black kick plate). The sheets print no size for those parts, so each one below is a STARTING
// VALUE for the drawing. No maker's name or mark is drawn.
import { at, face, runEnds } from "./room.js";
import { bow, eased, rounded, softened, tube, turned } from "./drawn.js";
import { plate, rect } from "./solidplate.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").V3} V3 */
/** @typedef {import("./appliancekinds.js").Appliance} Appliance */
/** @typedef {"appliance_white" | "appliance_steel" | "appliance_black" | "appliance_trim" | "appliance_rack"} Mat */
/** @typedef {{ name: string, mat: Mat, positions: V3[], faces: number[][][], edge_flags?: [number, number, number][] }} Solid */

const IN = 0.0254;
/** How far a part laid on a front stands out of it: enough for the two to show apart. */
const PROUD = 0.06 * IN;
/** A wine rack's cell, the least: a 750 ml bottle is 3 3/32 in across (docs/research/bottle-and-stemware-sources.md), and room round it. */
const CELL = 3.75 * IN;
const SLAT = 0.5 * IN;

/** The colour of a kind that comes in more than one. @param {Appliance} a @returns {Mat} */
const coat = (a) => (a.finish === "stainless" ? "appliance_steel" : a.finish === "black" ? "appliance_black" : "appliance_white");

/** How far a door's front edges are rounded off, and the round of its corners. */
const EASE = 0.1875 * IN;
const ROUND = 0.25 * IN;

/** Where a point of an appliance stands in the room: `t` from its left side along the run, `d` out from the wall and `z` up from its
 * bottom. Null when its run is gone. @param {Room} room @param {Appliance} a */
export function placer(room, a) {
  const r = room.runs.find((x) => x.id === a.run);
  if (!r) return null;
  const g = face(room, r.wall);
  const { forward } = runEnds(room, r);
  return (/** @type {number} */ t, /** @type {number} */ d, /** @type {number} */ z) => {
    const p = at(g, forward ? r.from + a.at + t : r.to - a.at - t, d);
    return /** @type {V3} */ ([p[0], p[1], a.bottom + z]);
  };
}

/** A round pull on two bent ends: `len` long from its middle at (`t`, `z`), upright or level, out from `d` by `out`, `thick` through.
 * @param {string} name @param {(t: number, d: number, z: number) => V3} to @param {{ t: number, z: number, len: number, upright: boolean, d: number, out: number, thick: number }} h */
export function pull(name, to, { t, z, len, upright, d, out, thick }) {
  const r = Math.min(thick / 2, out / 3, len / 6);
  return tube(name, bow(len, out, r, 3 * r), r, (u, o, c) => (upright ? to(t + c, d + o, z + u) : to(t + u, d + o, z + c)));
}

/** What draws one appliance: solids given in its own axes (`placer`'s). Null when its run is gone. @param {Room} room @param {Appliance} a */
function drawer(room, a) {
  const to = placer(room, a);
  if (!to) return null;
  /** @type {Solid[]} */
  const out = [];
  const named = (/** @type {string} */ part) => (part ? `${a.name}, ${part}` : a.name);
  /** @param {string} part @param {Mat} mat @param {{ positions: V3[], faces: number[][][], edge_flags?: [number, number, number][] }} m */
  const add = (part, mat, { positions, faces, edge_flags }) => void out.push({ name: named(part), mat, positions, faces, ...(edge_flags ? { edge_flags } : {}) });
  return {
    out,
    /** A door or a panel on the front, its edges eased: `t0` to `t1`, `z0` to `z1`, from `d0` out to `d1`. @param {string} part @param {Mat} mat
     * @param {[number, number, number, number]} box @param {number} d0 @param {number} d1 @param {number} [round] @param {number} [ease] */
    panel: (part, mat, box, d0, d1, round = ROUND, ease = EASE) => add(part, mat, eased(part, box, d0, d1, round, ease, (t, z, d) => to(t, d, z))),
    /** A turned part on the front, its profile [radius, out from `d`]. @param {string} part @param {Mat} mat @param {number} t @param {number} z @param {number} d @param {V2[]} profile */
    knob: (part, mat, t, z, d, profile) => {
      const m = turned(part, profile);
      const r = Math.max(...profile.map((p) => p[0]));
      add(part, mat, turnedAt(m, (x, y, w) => to(t + x - r, d + w, z + y - r)));
    },
    /** A turned part standing on a flat top. @param {string} part @param {Mat} mat @param {number} t @param {number} d @param {number} z @param {V2[]} profile */
    stood: (part, mat, t, d, z, profile) => {
      const m = turned(part, profile, 20);
      const r = Math.max(...profile.map((p) => p[0]));
      add(part, mat, turnedAt(m, (x, y, w) => to(t + x - r, d + y - r, z + w)));
    },
    /** A round pull (`pull`). @param {string} part @param {Mat} mat @param {Parameters<typeof pull>[2]} h */
    pull: (part, mat, h) => add(part, mat, pull(part, to, h)),
    /** An outline on the front (`t`, `z`), from `d0` out to `d1`. @param {string} part @param {Mat} mat @param {V2[]} shape @param {number} d0 @param {number} d1 @param {V2[][]} [holes] */
    front: (part, mat, shape, d0, d1, holes = []) => add(part, mat, softened(plate(shape, holes, d0, d1, (t, z, d) => to(t, d, z)))),
    /** An outline seen from above (`t`, `d`), from `z0` up to `z1`. @param {string} part @param {Mat} mat @param {V2[]} shape @param {number} z0 @param {number} z1 @param {V2[][]} [holes] */
    flat: (part, mat, shape, z0, z1, holes = []) => add(part, mat, softened(plate(shape, holes, z0, z1, (t, d, z) => to(t, d, z)))),
  };
}

/** A solid's points put somewhere else; a place seen from behind turns its faces inside out, so they are turned back.
 * @param {import("./drawn.js").Mesh} m @param {(x: number, y: number, z: number) => V3} place @returns {import("./drawn.js").Mesh} */
function turnedAt(m, place) {
  const o = place(0, 0, 0);
  const [x, y, z] = [place(1, 0, 0), place(0, 1, 0), place(0, 0, 1)].map((p) => p.map((v, k) => v - o[k]));
  const det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
  return { ...m, positions: m.positions.map((p) => place(...p)), faces: det < 0 ? m.faces.map((f) => f.map((l) => [...l].reverse())) : m.faces };
}

/** Even openings across `w` by `h`, each at least `least` wide where that fits, with `bar` between and round them.
 * @param {number} u0 @param {number} w @param {number} v0 @param {number} h @param {number} cols @param {number} rows @param {number} bar @returns {V2[][]} */
function grid(u0, w, v0, h, cols, rows, bar) {
  const cw = (w - bar * (cols + 1)) / cols;
  const ch = (h - bar * (rows + 1)) / rows;
  if (!(cw > 0 && ch > 0)) return [];
  return Array.from({ length: cols * rows }, (_, i) => {
    const u = u0 + bar + (i % cols) * (cw + bar);
    const v = v0 + bar + Math.floor(i / cols) * (ch + bar);
    return rect(u, u + cw, v, v + ch);
  });
}

/** @typedef {NonNullable<ReturnType<typeof drawer>>} Draw */

/** A slide-in gas range. @param {Draw} k @param {Appliance} a */
function range(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const u = h / (36 * IN);
  const mat = coat(a);
  const body = dp - 1.25 * IN;
  const top = h - 0.5 * IN;
  const panel = top - 4.5 * IN * u;
  const band = panel - 3 * IN * u;
  const glass = 10 * IN * u;
  const drawerTop = 5.5 * IN * u;
  const gap = 0.5 * IN * u;
  k.flat("", "appliance_trim", rect(0, w, 0, body), 0, top);
  k.flat("cooktop", "appliance_black", rounded(0, w, 0, dp, [0.001, 0.001, ROUND, ROUND], 4), top, h);
  k.panel("control panel", "appliance_black", [0, w, panel, top], body, dp, 0);
  // Three knobs, the dial, two knobs: each a skirt, a grip and a round edge.
  const size = Math.min(1, (top - panel) / (2.6 * IN), (w * 0.1) / (2.2 * IN));
  const spun = (/** @type {number[][]} */ p) => p.map(([r, d]) => /** @type {V2} */ ([r * size * IN, d * IN]));
  for (const [i, at] of [0.07, 0.17, 0.27, 0.5, 0.83, 0.93].entries())
    if (i === 3) k.knob("dial", "appliance_steel", w * at, (panel + top) / 2, dp, spun([[0.85, 0], [0.85, 0.52], [0.74, 0.6]]));
    else k.knob(`knob ${i > 3 ? i : i + 1}`, "appliance_steel", w * at, (panel + top) / 2, dp, spun([[1, 0], [1, 0.14], [0.8, 0.2], [0.76, 0.9], [0.64, 1]]));
  // The door: its top band is the pull, then the glass, then a band as the drawer.
  // With the handle's depth measured, a bar stands that far out: "front handle", the one part past the box the cabinet checks
  // count (clearance.js). Where it is level and how thick are starting values: only how far out it stands was measured.
  const out = a.reach == null ? null : a.reach - dp;
  if (out != null && out >= 0.75 * IN) {
    k.panel("door top", mat, [0, w, band, panel - gap / 2], body, dp, 0);
    k.pull("front handle", "appliance_steel", { t: w / 2, z: (band + panel) / 2, len: w * 0.9, upright: false, d: dp, out, thick: 0.875 * IN });
  } else k.panel(out == null ? "door pull" : "front handle", mat, [0, w, band, panel - gap / 2], body, dp + (out ?? 1 * IN), 0, out == null ? 0.5 * IN : Math.min(EASE, out));
  k.front("oven glass", "appliance_black", rect(0, w, glass, band), body, dp);
  k.front("oven window", "appliance_trim", rounded(w * 0.18, w * 0.82, glass + (band - glass) * 0.25, glass + (band - glass) * 0.8, Math.min(0.75 * IN, w / 12, (band - glass) / 6)), dp, dp + PROUD);
  k.panel("door", mat, [0, w, drawerTop + gap, glass], body, dp, 0);
  k.panel("drawer", mat, [0, w, 0.75 * IN, drawerTop], body, dp, 0);
  // Five burners, each a head and its cap, under grates that run edge to edge in three sections.
  const back = 2 * IN;
  const deep = dp - 3 * IN;
  const fit = Math.min(1, w / (30 * IN), deep / (20 * IN));
  for (const [i, [x, y, r]] of /** @type {[number, number, number][]} */ ([[0.18, 0.72, 1.9], [0.82, 0.72, 2.3], [0.18, 0.26, 1.7], [0.82, 0.26, 1.4], [0.5, 0.5, 2.1]]).entries())
    k.stood(`burner ${i + 1}`, i === 1 ? "appliance_rack" : "appliance_steel", w * x, back + deep * y, h, /** @type {V2[]} */ ([[r, 0], [r, 0.22], [r * 0.74, 0.28], [r * 0.74, 0.42], [r * 0.58, 0.5]].map(([a, b]) => [a * fit * IN, b * IN])));
  const third = (w - 1.5 * IN) / 3;
  for (let i = 0; i < 3 && third > 0; i++) {
    const t = 0.75 * IN + i * third;
    k.flat(`grates ${i + 1}`, "appliance_black", rounded(t, t + third - 0.0625 * IN, back, back + deep, Math.min(0.5 * IN, third / 6, deep / 6), 4), h + 0.35 * IN, h + 0.85 * IN, grate(t, third - 0.0625 * IN, back, deep));
  }
}

/** A grate's openings: six to a section, each round at its corners. @param {number} t @param {number} w @param {number} d @param {number} deep @returns {V2[][]} */
const grate = (t, w, d, deep) => grid(t, w, d, deep, 2, 3, 0.45 * IN).map((o) => rounded(o[0][0], o[2][0], o[0][1], o[2][1], Math.min(0.4 * IN, (o[2][0] - o[0][0]) / 4, (o[2][1] - o[0][1]) / 4), 2));

/** A dishwasher with a pocket handle. @param {Draw} k @param {Appliance} a */
function dishwasher(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const u = h / (34 * IN);
  const mat = coat(a);
  const body = dp - 1.5 * IN;
  const kick = 3.5 * IN * u;
  const strip = h - 1.25 * IN * u;
  const pocket = strip - 1.5 * IN * u;
  const s = 0.0625 * IN;
  k.flat("", "appliance_trim", rect(0, w, 0, body), kick, h);
  k.flat("kick plate", "appliance_black", rect(0, w, 0, dp - 3 * IN), 0, kick);
  k.panel("door", mat, [s, w - s, kick, pocket], body, dp, 0);
  k.front("pocket handle", "appliance_steel", rect(s, w - s, pocket, strip), body, dp - 1 * IN);
  k.panel("door top", mat, [s, w - s, strip, h], body, dp, 0);
}

/** An undercounter wine fridge: a framed glass door, its shelves behind. @param {Draw} k @param {Appliance} a */
function wine(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const wall = 1 * IN;
  const toe = Math.min(3 * IN, h / 8);
  const body = dp - 1.5 * IN;
  const frame = Math.min(1.75 * IN, w / 8);
  // Open at the front, with no pane drawn: the shelves show.
  k.flat("", "appliance_black", rect(0, w, 0, wall), 0, h);
  k.front("case", "appliance_black", rect(0, w, toe, h), wall, body, [rect(wall, w - wall, toe + wall, h - wall)]);
  k.flat("toe grille", "appliance_trim", rect(0, w, wall, body - 1 * IN), 0, toe);
  const rows = Math.max(2, Math.floor((h - toe - 2 * frame) / (4.5 * IN)));
  const step = (h - toe - 2 * frame) / rows;
  // Each shelf a steel rack with a wood front.
  for (let i = 1; i < rows; i++) {
    const z = toe + frame + i * step;
    k.flat(`rack ${i}`, "appliance_steel", rect(wall, w - wall, wall, body - 2 * IN), z - 0.3 * IN, z - 0.05 * IN, grid(wall, w - 2 * wall, wall, body - 2 * IN - wall, 5, 1, 0.3 * IN));
    k.front(`shelf ${i}`, "appliance_rack", rect(wall, w - wall, z - 0.6 * IN, z + 0.4 * IN), body - 2 * IN, body - 0.5 * IN);
  }
  k.front("door", "appliance_steel", rounded(0, w, toe, h, Math.min(ROUND, w / 8), 4), body, dp, [rounded(frame, w - frame, toe + frame, h - frame, Math.min(0.5 * IN, w / 10, (h - toe) / 10), 4)]);
  // The handle on the side away from the hinge.
  k.pull("handle", "appliance_steel", { t: a.opens === "right" ? frame / 2 : w - frame / 2, z: toe + (h - toe) / 2, len: (h - toe) * 0.6, upright: true, d: dp, out: 1.25 * IN, thick: Math.min(0.625 * IN, frame * 0.6) });
}

/** A wine rack: a case of square cells, open at the front. @param {Draw} k @param {Appliance} a */
function winerack(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const n = (/** @type {number} */ m) => Math.max(1, Math.floor((m - SLAT + 1e-9) / (CELL + SLAT)));
  k.flat("", "appliance_rack", rect(0, w, 0, SLAT), 0, h);
  k.front("cells", "appliance_rack", rect(0, w, 0, h), SLAT, dp, grid(0, w, 0, h, n(w), n(h), SLAT));
}

/** A microwave over the range. @param {Draw} k @param {Appliance} a */
function microwave(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const mat = coat(a);
  const body = dp - Math.min(1 * IN,dp/2);
  const side = w * 0.78;
  k.flat("", "appliance_trim", rect(0, w, 0, body), 0, h);
  k.panel("door", mat, [0, side, 0, h], body, dp, 0);
  k.front("window", "appliance_black", rounded(side * 0.08, side * 0.82, h * 0.18, h * 0.84, Math.min(0.5 * IN, side / 10, h / 10)), dp, dp + PROUD);
  k.pull("handle", "appliance_steel", { t: side * 0.91, z: h / 2, len: h * 0.76, upright: true, d: dp, out: 1.25 * IN, thick: Math.min(0.625 * IN, side * 0.1) });
  k.panel("controls", "appliance_black", [side, w, 0, h], body, dp, 0);
}

/** ME19CB704112AA has the same vertical pull and right-hand controls as
 * the stand-alone microwave. The pull is illustrative, outside the body.
 * @param {Room} room @param {Appliance} a @param {import("./appliancekinds.js").Hood} h */
export function bespokeParts(room, a, h) {
  const unit = {...a, name:a.name+" · microwave", finish:h.microwave,
    width:h.width, height:h.height, depth:h.depth,
    at:a.at+(a.width-h.width)/2, bottom:a.bottom+a.height+h.gap};
  const k = drawer(room,unit);
  if (!k) return [];
  microwave(k,unit);
  return k.out;
}

const DRAW = { range, dishwasher, wine, winerack, microwave };

/** An appliance's solids, the first one with its own name; null for a kind drawn another way (or whose run is gone).
 * @param {Room} room @param {Appliance} a @returns {Solid[] | null} */
export function modelParts(room, a) {
  const how = a.kind in DRAW ? DRAW[/** @type {keyof typeof DRAW} */ (a.kind)] : null;
  const k = drawer(room, a);
  if (!how || !k) return null;
  how(k, a);
  return k.out;
}
