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
import { disc, plate, rect } from "./solidplate.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").V3} V3 */
/** @typedef {import("./appliancekinds.js").Appliance} Appliance */
/** @typedef {"appliance_white" | "appliance_steel" | "appliance_black" | "appliance_trim" | "appliance_rack"} Mat */
/** @typedef {{ name: string, mat: Mat, positions: V3[], faces: number[][][] }} Solid */

const IN = 0.0254;
/** How far a part laid on a front stands out of it: enough for the two to show apart. */
const PROUD = 0.06 * IN;
/** A wine rack's cell, the least: a 750 ml bottle is 3 3/32 in across (docs/research/bottle-and-stemware-sources.md), and room round it. */
const CELL = 3.75 * IN;
const SLAT = 0.5 * IN;

/** The colour of a kind that comes in more than one. @param {Appliance} a @returns {Mat} */
const coat = (a) => (a.finish === "stainless" ? "appliance_steel" : a.finish === "black" ? "appliance_black" : "appliance_white");

/** What draws one appliance: solids given in its own axes, `t` from its left side along the run, `d` out from the wall and
 * `z` up from its bottom. Null when its run is gone. @param {Room} room @param {Appliance} a */
function drawer(room, a) {
  const r = room.runs.find((x) => x.id === a.run);
  if (!r) return null;
  const g = face(room, r.wall);
  const { forward } = runEnds(room, r);
  /** @param {number} t @param {number} d @param {number} z @returns {V3} */
  const to = (t, d, z) => {
    const p = at(g, forward ? r.from + a.at + t : r.to - a.at - t, d);
    return [p[0], p[1], a.bottom + z];
  };
  /** @type {Solid[]} */
  const out = [];
  const named = (/** @type {string} */ part) => (part ? `${a.name}, ${part}` : a.name);
  return {
    out,
    /** An outline on the front (`t`, `z`), from `d0` out to `d1`. @param {string} part @param {Mat} mat @param {V2[]} shape @param {number} d0 @param {number} d1 @param {V2[][]} [holes] */
    front: (part, mat, shape, d0, d1, holes = []) => void out.push({ name: named(part), mat, ...plate(shape, holes, d0, d1, (t, z, d) => to(t, d, z)) }),
    /** An outline seen from above (`t`, `d`), from `z0` up to `z1`. @param {string} part @param {Mat} mat @param {V2[]} shape @param {number} z0 @param {number} z1 @param {V2[][]} [holes] */
    flat: (part, mat, shape, z0, z1, holes = []) => void out.push({ name: named(part), mat, ...plate(shape, holes, z0, z1, (t, d, z) => to(t, d, z)) }),
  };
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
  k.flat("cooktop", "appliance_black", rect(0, w, 0, dp), top, h);
  k.front("control panel", "appliance_black", rect(0, w, panel, top), body, dp);
  // Three knobs, the dial, two knobs.
  for (const [i, at] of [0.07, 0.17, 0.27, 0.5, 0.83, 0.93].entries()) k.front(i === 3 ? "dial" : `knob ${i > 3 ? i : i + 1}`, "appliance_steel", disc(w * at, (panel + top) / 2, (i === 3 ? 0.85 : 1) * IN), dp, dp + (i === 3 ? 0.6 : 1) * IN);
  // The door: its top band is the pull, then the glass, then a band as the drawer.
  k.front("door pull", mat, rect(0, w, band, panel - gap / 2), body, dp + 1 * IN);
  k.front("oven glass", "appliance_black", rect(0, w, glass, band), body, dp);
  k.front("oven window", "appliance_trim", rect(w * 0.18, w * 0.82, glass + (band - glass) * 0.25, glass + (band - glass) * 0.8), dp, dp + PROUD);
  k.front("door", mat, rect(0, w, drawerTop + gap, glass), body, dp);
  k.front("drawer", mat, rect(0, w, 0.75 * IN, drawerTop), body, dp);
  // Five burners under grates that run edge to edge.
  const back = 2 * IN;
  const deep = dp - 3 * IN;
  for (const [i, [x, y, r]] of /** @type {[number, number, number][]} */ ([[0.18, 0.72, 1.9], [0.82, 0.72, 2.3], [0.18, 0.26, 1.7], [0.82, 0.26, 1.4], [0.5, 0.5, 2.1]]).entries()) k.flat(`burner ${i + 1}`, i === 1 ? "appliance_rack" : "appliance_steel", disc(w * x, back + deep * y, r * IN), h, h + 0.25 * IN);
  k.flat("grates", "appliance_black", rect(0.75 * IN, w - 0.75 * IN, back, back + deep), h + 0.25 * IN, h + 0.85 * IN, grid(0.75 * IN, w - 1.5 * IN, back, deep, 6, 4, 0.45 * IN));
}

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
  k.front("door", mat, rect(s, w - s, kick, pocket), body, dp);
  k.front("pocket handle", "appliance_steel", rect(s, w - s, pocket, strip), body, dp - 1 * IN);
  k.front("door top", mat, rect(s, w - s, strip, h), body, dp);
}

/** An undercounter wine fridge: a framed glass door, its shelves behind. @param {Draw} k @param {Appliance} a */
function wine(k, a) {
  const { width: w, height: h, depth: dp } = a;
  const wall = 1 * IN;
  const toe = Math.min(3 * IN, h / 8);
  const body = dp - 1.5 * IN;
  const frame = Math.min(1.75 * IN, w / 8);
  const inside = rect(frame, w - frame, toe + frame, h - frame);
  // Open at the front, with no pane drawn: the shelves show.
  k.flat("", "appliance_black", rect(0, w, 0, wall), 0, h);
  k.front("case", "appliance_black", rect(0, w, toe, h), wall, body, [rect(wall, w - wall, toe + wall, h - wall)]);
  k.flat("toe grille", "appliance_trim", rect(0, w, wall, body - 1 * IN), 0, toe);
  const rows = Math.max(2, Math.floor((h - toe - 2 * frame) / (4.5 * IN)));
  const step = (h - toe - 2 * frame) / rows;
  for (let i = 1; i < rows; i++) k.front(`shelf ${i}`, "appliance_rack", rect(wall, w - wall, toe + frame + i * step - 0.4 * IN, toe + frame + i * step + 0.4 * IN), wall, body - 0.5 * IN);
  k.front("door", "appliance_steel", rect(0, w, toe, h), body, dp, [inside]);
  // The handle on the side away from the hinge.
  const x = a.opens === "right" ? frame / 2 : w - frame / 2;
  k.front("handle", "appliance_steel", rect(x - 0.375 * IN, x + 0.375 * IN, toe + (h - toe) * 0.2, h - (h - toe) * 0.2), dp, dp + 1.25 * IN);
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
  const body = dp - 1 * IN;
  const side = w * 0.78;
  k.flat("", "appliance_trim", rect(0, w, 0, body), 0, h);
  k.front("door", mat, rect(0, side, 0, h), body, dp);
  k.front("window", "appliance_black", rect(side * 0.08, side * 0.82, h * 0.18, h * 0.84), dp, dp + PROUD);
  k.front("handle", "appliance_steel", rect(side * 0.91, side * 0.91 + 0.75 * IN, h * 0.12, h * 0.88), dp, dp + 1.25 * IN);
  k.front("controls", "appliance_black", rect(side, w, 0, h), body, dp);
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
