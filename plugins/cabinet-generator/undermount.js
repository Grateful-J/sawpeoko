// @ts-check
// An undermount sink in a sink base: it hangs from the underside of the countertop, between the two stretchers. What
// changes in the cabinet is one thing: the stretchers are made narrower when the sink would not go between them. The sink
// itself is drawn, never cut. Every size is the maker's (docs/research/undermount-sink-specs-sources.md), or typed.
// A cabinet with `bowl: "none"` never uses this.
//
// Axes are the cabinet's (cabinet.js): y = 0 the carcass front, z up from the floor.
import { loft, rounded, turned } from "./drawn.js";

const IN = 0.0254;
const MM = 0.001;

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {"stainless" | "gunmetal" | "black" | "gray" | "white" | "brown"} SinkFinish */

/** The makers' spec sheets (inches). `wide` and `deep`: the whole sink, side to side and front to back. `bowl`: its inside, and how deep; `over`: front to back
 * over the ledges a board slides on, where the sheet says.
 * `base`: the narrowest cabinet the sheet takes. `drain`: its centre from the bowl's right side (null: the middle) and from its back;
 * Ruvati prints "Rear Center" and no distance, so its 5 in is a starting value for the drawing. `finishes`: the colours sold.
 * Kraus's KWU110-36 is sold in stainless only; its KWU110-32 in "Black Stainless" too (model KWU110-32/PGM). */
export const BOWLS = {
  "kwu110-36": { label: "Kraus Kore KWU110-36, 39 in base", wide: 36, deep: 19, bowl: [34, 16, 9], over: 17, base: 39, drain: [5, 5], finishes: /** @type {SinkFinish[]} */ (["stainless"]) },
  "kwu110-32": { label: "Kraus Kore KWU110-32, 36 in base", wide: 32, deep: 19, bowl: [30, 16, 10], over: 17, base: 36, drain: [5, 5], finishes: /** @type {SinkFinish[]} */ (["stainless", "gunmetal"]) },
  "kguw2-33mbl": { label: "Kraus Bellucci KGUW2-33MBL, metallic black, 36 in base", wide: 32, deep: 19, bowl: [30, 16, 9.375], over: 17, base: 36, drain: [4.875, 4.875], finishes: /** @type {SinkFinish[]} */ (["black"]) },
  rvg2080: { label: "Ruvati RVG2080, 36 in base", wide: 32, deep: 19.25, bowl: [30.25, 16.75, 9.5], over: 16.75, base: 36, drain: [null, 5], finishes: /** @type {SinkFinish[]} */ (["black", "gray", "white", "brown"]) },
};
export const BOWL_KINDS = /** @type {const} */ (["none", "kwu110-36", "kwu110-32", "kguw2-33mbl", "rvg2080", "other"]);
/** The colours: what the panel calls each, and how it is drawn (by eye: no maker prints a colour value). @type {Record<SinkFinish, { label: string, color: [number, number, number, number] }>} */
export const FINISHES = {
  stainless: { label: "Stainless steel", color: [178, 182, 186, 255] },
  gunmetal: { label: "Black stainless (gunmetal)", color: [72, 74, 79, 255] },
  black: { label: "Black", color: [36, 37, 39, 255] },
  gray: { label: "Gray", color: [122, 124, 126, 255] },
  white: { label: "White", color: [240, 240, 236, 255] },
  brown: { label: "Brown", color: [76, 62, 52, 255] },
};
const FINISH_KEYS = /** @type {SinkFinish[]} */ (Object.keys(FINISHES));

/** Starting values for the drawing, not a maker's: the rim round a typed sink's bowl, and the bowl's walls (room.js opens the countertop
 * inside them: SINK_WALL there is this). */
const RIM = 1 * IN;
export const WALL = 0.125 * IN;
/** The Bellucci drawing gives 10 in overall and 9⅜ in inside. @param {Sizes} s */
const floorThickness = (s) => s.bowl === "kguw2-33mbl" ? 0.625 * IN : WALL;
/** Starting values for the drawing too (no sheet read prints them): the bowl's corners, the curve from its walls to its floor, how far
 * down the ledges are, and the flange it hangs by. */
const CORNER = 0.75 * IN;
const COVE = 0.5 * IN;
const LEDGE = 1 * IN;
const FLANGE = 0.0625 * IN;
/** The narrowest a stretcher is built, as the cabinet's own check has it. @param {boolean} metric */
const least = (metric) => (metric ? 50 * MM : 2 * IN);

/** @typedef {{ bowl: typeof BOWL_KINDS[number], bowlFinish: SinkFinish, bowlWide: number, bowlDeep: number, bowlHigh: number, bowlBase: number }} BowlSizes */

/** None. An "other" sink has no sizes until they are typed from its sheet. @returns {BowlSizes} */
export const bowlDefaults = () => ({ bowl: "none", bowlFinish: "stainless", bowlWide: 0, bowlDeep: 0, bowlHigh: 0, bowlBase: 0 });

/** The colours a sink comes in. @param {string} bowl @returns {SinkFinish[]} */
export const finishesOf = (bowl) => BOWLS[/** @type {keyof typeof BOWLS} */ (bowl)]?.finishes ?? FINISH_KEYS;

/** Saved settings, checked. @param {Record<string, unknown>} s @returns {BowlSizes} */
export function normalizeBowl(s) {
  const bowl = BOWL_KINDS.find((k) => k === s.bowl) ?? "none";
  if (bowl === "none") return bowlDefaults();
  const num = (/** @type {unknown} */ v) => (bowl === "other" && typeof v === "number" && Number.isFinite(v) && v > 0 && v < 2 ? v : 0);
  const sold = finishesOf(bowl);
  return { bowl, bowlFinish: sold.find((k) => k === s.bowlFinish) ?? sold[0], bowlWide: num(s.bowlWide), bowlDeep: num(s.bowlDeep), bowlHigh: num(s.bowlHigh), bowlBase: num(s.bowlBase) };
}

/** @param {{ bowl?: string }} s */
export const bowlOn = (s) => !!s.bowl && s.bowl !== "none";

/** The sink's sizes, in metres. @param {Sizes} s */
function sinkOf(s) {
  const k = BOWLS[/** @type {keyof typeof BOWLS} */ (s.bowl)];
  if (!k) return { wide: s.bowlWide, deep: s.bowlDeep, bowl: [s.bowlWide - 2 * RIM, s.bowlDeep - 2 * RIM, s.bowlHigh], over: s.bowlDeep - 2 * RIM, base: s.bowlBase, drain: [null, 5 * IN] };
  return { wide: k.wide * IN, deep: k.deep * IN, bowl: k.bowl.map((v) => v * IN), over: k.over * IN, base: k.base * IN, drain: k.drain.map((v) => (v === null ? null : v * IN)) };
}

/** Where the stretchers end at the rear: the rear edge when the back is in a groove, else the back's face. @param {Sizes} s */
const railEnd = (s) => (s.back && s.backMount !== "groove" ? s.depth - s.backThickness : s.depth);

/** The stretchers' width with this sink between them: `wide` as they would be, or as much as the sink leaves (a whole 1/16 in, or mm).
 * @param {Sizes} s @param {number} wide @param {number} narrowest what their joints take @param {boolean} metric */
export function bowlStretcher(s, wide, narrowest, metric) {
  if (!bowlOn(s)) return wide;
  const step = metric ? MM : IN / 16;
  const left = Math.floor((railEnd(s) - sinkOf(s).deep) / 2 / step + 1e-6) * step;
  return Math.min(wide, Math.max(left, narrowest, least(metric)));
}

/** The narrowest cabinet this sink takes: its maker's, and never narrower inside than the sink. Zero with none. @param {Sizes} s @param {boolean} metric */
export function bowlWidth(s, metric) {
  if (!bowlOn(s)) return 0;
  const k = sinkOf(s);
  const step = metric ? MM : IN / 16;
  return Math.max(k.base, Math.ceil((k.wide + 2 * s.thickness) / step - 1e-6) * step);
}

/** What cannot be built, with what to change, or null. @param {Sizes} s @param {number} wide the stretchers' width as built @param {boolean} metric @param {(m: number) => string} say */
export function bowlIssue(s, wide, metric, say) {
  if (!bowlOn(s)) return null;
  const k = sinkOf(s);
  if (s.apron && s.apron !== "none") return "One sink to a cabinet: set Farmhouse sink or Undermount sink to None.";
  if (s.layout !== "doors" || (s.blind ?? "none") !== "none") return "An undermount sink goes over doors: set Style to Doors and shelves, and Blind corner to None.";
  if (s.top !== "stretchers") return "The sink hangs through the top: set Top to Two stretchers.";
  if (s.shelves > 0) return "The sink and its drain fill this cabinet: set Shelves to 0.";
  if (!(k.wide > 2 * RIM && k.deep > 2 * RIM && k.bowl[2] > 0)) return "Type the undermount sink's width, front to back and bowl depth from its maker's sheet, or pick one of the listed sinks.";
  const need = bowlWidth(s, metric);
  if (s.width < need - 0.5 * MM) return `This sink needs a base cabinet at least ${say(need)} wide; this one is ${say(s.width)}.`;
  if (s.bowl === "kguw2-33mbl" && (s.width < 36 * IN - 1e-9 || s.depth < 24 * IN - 1e-9))
    return "The Bellucci needs a 36 × 24 in base measured before doors.";
  const short = k.deep + 2 * wide - railEnd(s);
  if (short > 0.05 * MM) return `The sink is ${say(k.deep)} front to back and does not fit between the stretchers: make the cabinet ${say(short)} deeper${s.fastener !== "none" && !s.dados ? ", or use blind dados" : ""}.`;
  if (s.height - k.bowl[2] - floorThickness(s) - ((s.base === "toekick" ? s.toeKick : 0) + s.thickness) < 4 * IN) return "The cabinet is too short for this sink and its drain: make it taller.";
  return null;
}

/** The shop sheet's rows. @param {Sizes} s @param {number} wide the stretchers' width as built @param {number} asked as they would be without the sink @param {(m: number) => string} say @returns {[string, string, string, string, string][]} */
export function bowlRows(s, wide, asked, say) {
  if (!bowlOn(s)) return [];
  /** @type {[string, string, string, string, string][]} */
  const rows = [["Undermount sink", `Hangs from the countertop between the stretchers (${say(sinkOf(s).deep)} front to back). Dry fit the sink and its clips in the cabinet before the stone is cut from the sink's own template`, "-", "-", "Hand"]];
  if (s.bowl === "kguw2-33mbl") rows.push(["Bellucci KGUW2-33MBL", "Kraus specifies a 36 × 24 in minimum cabinet. Verify box depth, rim and clips against the actual template before cutting.", "-", "-", "Check"]);
  if (wide < asked - 1e-9) rows.push(["Stretchers", `Narrowed from ${say(asked)} to ${say(wide)}, so the sink goes between them. The Stretcher width setting is kept as you set it`, "-", "-", "Check"]);
  return rows;
}

/** The sink's solids' names (room-layout reads them: the countertop is opened over the bowl). */
export const BOWL = "Undermount sink";
/** @param {Sizes} s @returns {{ name: string, color: [number, number, number, number] }[]} */
export const bowlMaterials = (s) => (bowlOn(s) ? [{ name: `${BOWL}, ${FINISHES[s.bowlFinish].label.toLowerCase()}`, color: FINISHES[s.bowlFinish].color }, { name: `${BOWL} drain`, color: [96, 98, 102, 255] }] : []);

/** A kitchen sink's strainer, standing on the bowl's floor: the flange of a 3 1/2 in drain (the makers' sheets), its dish and its knob.
 * @param {string} name */
export const strainer = (name) =>
  turned(name, /** @type {[number, number][]} */ ([[1.75, 0], [1.75, 0.08], [1.45, 0.12], [1.24, 0.03], [0.34, 0.06], [0.3, 0.4]].map(([r, z]) => [r * IN, z * IN])), 20);

/** A bowl's inside, as rings from its top down to its floor: round corners, and a curve into the floor. `x0` to `x1` and `y0` to `y1` at
 * the floor's level before the curve. @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @param {number} top @param {number} floor @returns {import("./mesh.js").V3[][]} */
export function bowlRings(x0, x1, y0, y1, top, floor) {
  const r = Math.min(CORNER, (x1 - x0) / 4, (y1 - y0) / 4);
  const c = Math.min(COVE, r * 0.7, (top - floor) / 4);
  const ring = (/** @type {number} */ inset, /** @type {number} */ z) => rounded(x0 + inset, x1 - inset, y0 + inset, y1 - inset, r - inset).map(([x, y]) => /** @type {import("./mesh.js").V3} */ ([x, y, z]));
  return [ring(0, top), ...[0, 1, 2, 3].map((k) => ring(c * (1 - Math.cos((Math.PI * k) / 6)), floor + c * (1 - Math.sin((Math.PI * k) / 6))))];
}

/** The sink where it hangs, to look at: never cut, and left out of the cut list. @param {Sizes} s @returns {import("./cabinet.js").Part[]} */
export function bowlShown(s) {
  if (!bowlOn(s)) return [];
  const k = sinkOf(s);
  const [bw, bd, bh] = k.bowl;
  if (!(bw > 0 && bd > 0 && bh > 0)) return [];
  const [skin, metal] = bowlMaterials(s);
  const floor = floorThickness(s);
  const size = /** @type {[number, number, number]} */ ([bw + 2 * WALL, k.over + 2 * WALL, bh + floor]);
  const at = /** @type {[number, number, number]} */ ([(s.width - size[0]) / 2, (railEnd(s) - size[1]) / 2, s.height - size[2]]);
  const flat = (/** @type {number} */ z) => (/** @type {[number, number]} */ [x, y]) => /** @type {import("./mesh.js").V3} */ ([x, y, z]);
  const r = Math.min(CORNER, bw / 4, bd / 4);
  const out = rounded(0, size[0], 0, size[1], r + WALL);
  // From its under side up, over its edge, down past the ledges (as wide as they are front to back) and into the bowl.
  const ledge = (k.over - bd) / 2;
  const down = size[2] - LEDGE;
  const wide = rounded(WALL, size[0] - WALL, WALL, size[1] - WALL, r);
  // At its ends the ledge is a hair wide, so it is a face all round, and has no line there.
  const hair = ledge > 0 ? 0.1 * MM : 0;
  const atEnd = (/** @type {import("./mesh.js").V3} */ p) => ledge > 0 && Math.abs(p[2] - down) < 1e-9 && (p[0] < WALL + 2 * hair || p[0] > size[0] - WALL - 2 * hair);
  const bowl = loft(
    BOWL,
    [out.map(flat(0)), out.map(flat(size[2])), ...(ledge > 0 ? [wide.map(flat(size[2])), wide.map(flat(down))] : []), ...bowlRings(WALL + hair, size[0] - WALL - hair, WALL + ledge, size[1] - WALL - ledge, ledge > 0 ? down : size[2], floor)],
    { hide: (a, b) => atEnd(a) && atEnd(b) },
  );
  // The drain: a 3 1/2 in strainer (both makers' sheets) on the bowl's floor, facing the wall side's corner as the sheet draws it.
  const drain = strainer(`${BOWL} drain`);
  const dr = 1.75 * IN;
  const cx = k.drain[0] === null ? at[0] + size[0] / 2 : at[0] + WALL + bw - k.drain[0];
  const cy = at[1] + WALL + ledge + bd - /** @type {number} */ (k.drain[1]);
  /** @type {import("./cabinet.js").Part[]} */
  const parts = [
    { name: BOWL, material: skin.name, blank: size, copies: [{ at, name: BOWL }], mesh: bowl, grain: "none", bought: true },
    { name: drain.name, material: metal.name, blank: [2 * dr, 2 * dr, 0.4 * IN], copies: [{ at: [cx - dr, cy - dr, at[2] + floor], name: drain.name }], mesh: drain, grain: "none", bought: true },
  ];
  // The flange round it, out to the sheet's whole size: what the clips hold up to the stone.
  const [fx, fy] = [(k.wide - size[0]) / 2, (k.deep - size[1]) / 2];
  if (fx > FLANGE && fy > FLANGE) {
    const [edge, hole] = [rounded(0, k.wide, 0, k.deep, r), rounded(fx, k.wide - fx, fy, k.deep - fy, r + WALL)];
    const rim = loft(`${BOWL} rim`, [edge.map(flat(0)), edge.map(flat(FLANGE)), hole.map(flat(FLANGE)), hole.map(flat(0))], { round: true });
    parts.push({ name: rim.name, material: skin.name, blank: [k.wide, k.deep, FLANGE], copies: [{ at: [at[0] - fx, at[1] - fy, s.height - FLANGE], name: rim.name }], mesh: rim, grain: "none", bought: true });
  }
  return parts;
}
