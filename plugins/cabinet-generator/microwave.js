// @ts-check
// A built-in microwave in a cabinet in sections: one section is its opening. The opening is exactly the maker's cutout: the
// section's height is the cutout's, and a side strip each side takes what the cabinet is wider. The doors over and under it
// keep clear of its frame, and a rail closes the space between the frame and each door. The microwave itself is drawn, never cut.
// Every size is the maker's (docs/research/built-in-microwave-sources.md), or typed. A cabinet with no such section never uses this.
//
// Axes are the cabinet's (cabinet.js): y = 0 the carcass front, z up from the floor.
import { partMesh } from "./mesh.js";

const IN = 0.0254;
const MM = 0.001;

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./microwave.js").MicroSizes} MicroSizes */
/** @typedef {import("./microwave.js").MicroFinish} MicroFinish */

/**
 * The makers' sheets (inches; a size printed in mm is that over 25.4). `wide` and `high`: the cutout, least and most. `deep`: least.
 * `trim`: the frame, wide and high. `over`: how far it stands over the cutout's top and bottom edges (null: not printed, so each
 * door keeps clear of all of it). `doors`: the least from the cutout to a door over and under it (0: not printed). `cabinet`: the
 * narrowest cabinet (0: not printed). `floor`: the least from the floor to the opening (0: not printed). `load`: what its shelf
 * carries, lb (0: not printed). `proud`: how far the frame stands out, and `body` the case behind it, for the drawing.
 */
export const MICROS = {
  "gmbs3068-27": {
    label: "Frigidaire GMBS3068B, 27 in trim kit", wide: [24.75, 25], high: [16.75, 17], deep: 20, trim: [685.8 / 25.4, 460.8 / 25.4], over: null, doors: [0, 0], cabinet: 0, floor: 36, load: 100,
    proud: 40.9 / 25.4, body: [24.4375, 13.625, 19.625], strip: true,
    models: { stainless: "GMBS3068BF with trim kit GMTK2768AF", black: "GMBS3068BD with trim kit GMTK2768AD" },
    outlet: "in the top 4 in of the opening's back, but not its right 6 in, or in the bottom 4 in",
  },
  "gmbs3068-30": {
    label: "Frigidaire GMBS3068B, 30 in trim kit", wide: [24.75, 25], high: [16.75, 17], deep: 20, trim: [759 / 25.4, 460.8 / 25.4], over: null, doors: [0, 0], cabinet: 0, floor: 36, load: 100,
    proud: 40.9 / 25.4, body: [24.4375, 13.625, 19.625], strip: true,
    models: { stainless: "GMBS3068BF with trim kit GMTK3068AF", black: "GMBS3068BD with trim kit GMTK3068AD" },
    outlet: "in the top 4 in of the opening's back, but not its right 6 in, or in the bottom 4 in",
  },
  wmbt7030: {
    label: "Whirlpool WMBT7030, 30 in", wide: [28.4375, 28.5625], high: [17.0625, 17.1875], deep: 16.75, trim: [29.875, 18.625], over: [1, 0.4375], doors: [2, 1.5625], cabinet: 30, floor: 36, load: 150,
    proud: 1.375, body: [28.375, 16.75, 11.375], strip: false,
    models: { stainless: "WMBT7030SZ", black: "WMBT7030SV" },
    outlet: "in the upper right of the opening's back, 4 to 40 in behind the microwave",
  },
  smbi24: {
    label: "Summit SMBI24, 24 in, trim included", wide: [22.5, 22.625], high: [15.75, 15.875], deep: 18.25, trim: [24.25, 17], over: null, doors: [0, 0], cabinet: 0, floor: 0, load: 0,
    proud: 0.75, body: [22.25, 15.5, 17], strip: false,
    models: { stainless: "SMBI24" },
    outlet: "behind the 4 by 4 in corner left out at the rear right for its cord",
  },
};
export const MICRO_KINDS = /** @type {const} */ (["gmbs3068-27", "gmbs3068-30", "wmbt7030", "smbi24", "other"]);

/** How each finish is drawn (by eye: no maker prints a colour value). @type {Record<MicroFinish, { label: string, color: [number, number, number, number] }>} */
export const MICRO_FINISHES = {
  stainless: { label: "Stainless steel", color: [178, 182, 186, 255] },
  black: { label: "Black stainless", color: [62, 64, 68, 255] },
};
const FINISH_KEYS = /** @type {MicroFinish[]} */ (Object.keys(MICRO_FINISHES));

// Starting values, with no source: the narrowest side strip and the lowest rail worth cutting and fixing.
const STRIP = 0.375 * IN;
const RAIL = 1 * IN;

/** No section is a microwave until one is picked; the model named is the one it starts at. @returns {MicroSizes} */
export const microDefaults = () => ({ micro: "gmbs3068-27", microFinish: "stainless", microWide: 0, microHigh: 0, microDeep: 0, microTrimWide: 0, microTrimHigh: 0 });

/** The colours a microwave comes in. @param {string} micro @returns {MicroFinish[]} */
export const microFinishes = (micro) => {
  const k = MICROS[/** @type {keyof typeof MICROS} */ (micro)];
  return k ? FINISH_KEYS.filter((f) => f in k.models) : FINISH_KEYS;
};

/** Saved settings, checked. @param {Record<string, unknown>} s @returns {MicroSizes} */
export function normalizeMicro(s) {
  const micro = MICRO_KINDS.find((k) => k === s.micro) ?? microDefaults().micro;
  const num = (/** @type {unknown} */ v) => (micro === "other" && typeof v === "number" && Number.isFinite(v) && v > 0 && v < 2 ? v : 0);
  const sold = microFinishes(micro);
  return { micro, microFinish: sold.find((k) => k === s.microFinish) ?? sold[0], microWide: num(s.microWide), microHigh: num(s.microHigh), microDeep: num(s.microDeep), microTrimWide: num(s.microTrimWide), microTrimHigh: num(s.microTrimHigh) };
}

/** Which section is the microwave's, bottom to top (0 the lowest), or -1. @param {Sizes} s */
export function microAt(s) {
  if (s.layout !== "sections") return -1;
  const v = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (s));
  for (let i = 0; i < s.sections; i++) if (v[`sec${i + 1}In`] === "microwave") return i;
  return -1;
}
/** @param {Sizes} s */
export const microOn = (s) => microAt(s) >= 0;

/** The microwave's sizes, in metres: a range's middle is what the opening is made to. @param {Sizes} s */
function sizesOf(s) {
  const k = MICROS[/** @type {keyof typeof MICROS} */ (s.micro)];
  if (!k)
    return {
      wide: [s.microWide, s.microWide], w: s.microWide, h: s.microHigh, deep: s.microDeep, trim: [s.microTrimWide, s.microTrimHigh], over: null, doors: [0, 0], cabinet: 0, floor: 0, load: 0,
      proud: 0.75 * IN, body: [s.microWide - 0.5 * IN, s.microHigh - 0.5 * IN, s.microDeep - 1 * IN], strip: false,
    };
  const m = (/** @type {number[]} */ v) => v.map((x) => x * IN);
  return {
    wide: m(k.wide), w: ((k.wide[0] + k.wide[1]) / 2) * IN, h: ((k.high[0] + k.high[1]) / 2) * IN, deep: k.deep * IN, trim: m(k.trim), over: k.over ? m(k.over) : null, doors: m(k.doors),
    cabinet: k.cabinet * IN, floor: k.floor * IN, load: k.load, proud: k.proud * IN, body: m(k.body), strip: k.strip,
  };
}

/** The opening's height: what its section is inside. @param {Sizes} s */
export const microHigh = (s) => sizesOf(s).h;

/**
 * From the opening's top up, and from its bottom down, to the line the next front ends at (its edge is half a gap past it): the
 * maker's least, and a gap clear of the frame. @param {Sizes} s @returns {{ up: number, down: number }}
 */
export function microRoom(s) {
  const k = sizesOf(s);
  // Where the frame stands over the opening is not always printed: then all of it could be on either side.
  const spare = Math.max(0, k.trim[1] - k.h);
  const [a, b] = k.over ?? [spare, spare];
  return { up: Math.max(k.doors[0], a + s.gap) - s.gap / 2, down: Math.max(k.doors[1], b + s.gap) - s.gap / 2 };
}

/** The height of the rail that closes the opening behind a door `room` away, past the shelf between (`between` thick): the door laps
 * it by half a thickness, as it would a shelf. 0: the shelf's own edge is enough. @param {Sizes} s @param {number} room @param {number} between */
export function microRail(s, room, between) {
  const h = room + s.thickness / 2 - between;
  // Shop sizes: up to a whole step, behind the door.
  const step = s.shopStep ?? 0;
  const tall = Math.max(h, RAIL);
  return h > 1e-9 ? (step > 0 ? Math.ceil(tall / step - 1e-6) * step : tall) : 0;
}

/** The strip each side of the opening, 0 when the sides themselves are in the cutout's range. @param {Sizes} s */
export function microStrip(s) {
  const k = sizesOf(s);
  const inner = s.width - 2 * s.thickness;
  if (inner <= k.wide[1] + 0.05 * MM) return 0;
  const side = (inner - k.w) / 2;
  // Shop sizes: down to a whole step, while the opening stays in the cutout's range.
  const step = s.shopStep ?? 0;
  const down = step > 0 ? Math.floor(side / step + 1e-6) * step : side;
  return inner - 2 * down <= k.wide[1] + 0.05 * MM ? down : side;
}

/** Inside depth as the cabinet has it (its back's inset as cabinet.js backInsetOf: nailers stand behind the back), less the nailers of
 * a cabinet with no back. @param {Sizes} s */
function roomDeep(s) {
  const nailed = s.nailers !== "none";
  if (!s.back) return s.depth - (nailed ? s.thickness : 0);
  if (s.backMount !== "groove") return s.depth - s.backThickness;
  return s.depth - (nailed ? Math.max(s.backInset, s.thickness + s.fit) : s.backInset) - s.backThickness;
}

/** What a laminate on its sides takes of the cabinet's finished width. The builder is given the carcass's width, without it. @param {Sizes} s */
const laminate = (s) => (s.endLeft === "laminate" ? s.endLaminate : 0) + (s.endRight === "laminate" ? s.endLaminate : 0);

/** The opening's floor over the cabinet's own bottom (z = 0). @param {Sizes} s @param {{ high: number }[]} all the sections @param {number} between */
export function microFloor(s, all, between) {
  const i = microAt(s);
  return (s.base === "toekick" ? s.toeKick : 0) + s.thickness + all.slice(0, Math.max(0, i)).reduce((z, x) => z + x.high + between, 0);
}

/** The narrowest finished width from this carcass's up that takes it, on a 1/4 in or 5 mm step. @param {Sizes} s the carcass @param {boolean} metric */
function widthFrom(s, metric) {
  const step = metric ? 5 * MM : IN / 4;
  const lam = laminate(s);
  const k = sizesOf(s);
  const from = Math.max(s.width, k.cabinet, k.trim[0]) + lam;
  for (let n = Math.ceil(from / step - 1e-6); n * step < from + 0.2; n++) if (!widthWrong({ ...s, width: n * step - lam })) return n * step;
  return null;
}
/** @param {Sizes} s */
function widthWrong(s) {
  const k = sizesOf(s);
  const side = microStrip(s);
  return s.width < Math.max(k.cabinet, k.trim[0]) - 0.05 * MM || s.width - 2 * s.thickness < k.wide[0] - 0.05 * MM || (side > 0 && side < STRIP - 1e-9);
}

/**
 * What cannot be built, with what to change, or null.
 * @param {Sizes} s @param {{ high: number }[]} all the sections, bottom to top @param {number} between what stands between two @param {boolean} metric @param {(m: number) => string} say
 */
export function microIssue(s, all, between, metric, say) {
  const i = microAt(s);
  if (i < 0) return null;
  const v = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (s));
  if (all.filter((_, n) => v[`sec${n + 1}In`] === "microwave").length > 1) return "One microwave to a cabinet: give the other section something else.";
  const k = sizesOf(s);
  if (!(k.w > 0 && k.h > 0 && k.deep > 0 && k.trim[0] >= k.w && k.trim[1] >= k.h)) return "Type the microwave's opening (width, height, depth) and its frame's width and height from its maker's sheet, or pick one of the listed ones.";
  if (i === all.length - 1) return `Section ${i + 1}: the top section takes the height that is left, and a microwave's opening is one height. Put it in a section lower down.`;
  if (!s.dados && s.fastener === "none") return "The microwave's shelf carries its weight: use blind dados, or dowels or screws.";
  if (widthWrong(s)) {
    const w = widthFrom(s, metric);
    return `This microwave needs a cabinet ${w ? `${say(w)} wide` : "of another width"}; this one is ${say(s.width + laminate(s))}.`;
  }
  const deep = roomDeep(s);
  if (deep < k.deep - 0.05 * MM) return `This microwave needs ${say(k.deep)} of depth inside; there is ${say(deep)}. Make the cabinet ${say(k.deep - deep)} deeper.`;
  // A cabinet on its own toe kick stands on the floor. One on a ladder, or hung, is checked where it stands (microLow).
  const low = k.floor - microFloor(s, all, between);
  if (s.base === "toekick" && low > 0.05 * MM) return `The microwave's maker asks for at least ${say(k.floor)} from the floor to its opening; here it is ${say(k.floor - low)}. ${i ? `Make section ${i} ${say(low)} taller.` : "Put a section under it."}`;
  return null;
}

/** How far under its maker's least height the opening is, where the cabinet stands `lift` above the floor: 0 when it is not.
 * @param {Sizes} s @param {{ high: number }[]} all @param {number} between @param {number} lift @returns {{ least: number, at: number } | null} */
export function microLow(s, all, between, lift) {
  if (microAt(s) < 0) return null;
  const k = sizesOf(s);
  const at = lift + microFloor(s, all, between);
  return at < k.floor - 0.5 * MM ? { least: k.floor, at } : null;
}

/** The cabinet changed so that the microwave fits: wider, deeper, or the section under it taller; null when that is not enough.
 * @param {Sizes} finished with its finished width @param {(s: Sizes) => { high: number }[]} sectionsOf @param {number} between @param {boolean} metric @returns {Sizes | null} */
export function microFitted(finished, sectionsOf, between, metric) {
  const i = microAt(finished);
  const s = { ...finished, width: finished.width - laminate(finished) };
  const say = () => "";
  if (i < 0 || !microIssue(s, sectionsOf(s), between, metric, say)) return null;
  const step = metric ? 5 * MM : IN / 4;
  const up = (/** @type {number} */ m) => Math.ceil(m / step - 1e-6) * step;
  const k = sizesOf(s);
  const out = { ...s };
  if (widthWrong(s)) out.width = (widthFrom(s, metric) ?? s.width + laminate(s)) - laminate(s);
  const short = k.deep - roomDeep(s);
  if (short > 0.05 * MM) out.depth = up(s.depth + short);
  const low = k.floor - microFloor(s, sectionsOf(s), between);
  if (s.base === "toekick" && low > 0.05 * MM && i > 0) {
    const key = /** @type {"sec1High"} */ (`sec${i}High`);
    out[key] = up(s[key] + low);
  }
  return microIssue(out, sectionsOf(out), between, metric, say) ? null : { ...out, width: out.width + laminate(s) };
}

/** The shop sheet's rows. @param {Sizes} s @param {number} floor the opening's floor, from the cabinet's bottom @param {(m: number) => string} say @returns {[string, string, string, string, string][]} */
export function microRows(s, floor, say) {
  const k = sizesOf(s);
  const maker = MICROS[/** @type {keyof typeof MICROS} */ (s.micro)];
  const side = microStrip(s);
  /** @type {[string, string, string, string, string][]} */
  const rows = [
    ["Microwave", `${maker ? `${maker.label.split(",")[0]}: buy ${/** @type {Record<string, string>} */ (maker.models)[s.microFinish]}` : "Typed sizes"}. Its opening is ${say(s.width - 2 * s.thickness - 2 * side)} wide, ${say(k.h)} high and at least ${say(k.deep)} deep, its floor ${say(floor)} from the cabinet's bottom. Have it in hand, and check its own installation sheet, before you cut`, "-", "-", "Hand"],
    ["Microwave", `Its outlet: ${maker ? maker.outlet : "where its own sheet says"}. No opening for it is cut: mark the back from the outlet itself`, "-", "-", "Hand"],
    ["Microwave", `Glue the shelf under it into its joints${k.load ? `: its maker asks for ${k.load} lb (${Math.round(k.load * 0.45359237)} kg) of support` : ""}. Glue and screw each microwave rail to the shelf it meets, its face flush with the carcass front`, "-", "-", "Hand"],
  ];
  if (side) rows.push(["Microwave", `A side strip ${say(side)} wide each side, its face flush with the carcass front: glue and screw it to the side from inside the opening`, "-", "-", "Hand"]);
  return rows;
}

const NAME = "Microwave";
const GLASS = { name: `${NAME} glass`, color: /** @type {[number, number, number, number]} */ ([24, 25, 27, 255]) };
const WINDOW = { name: `${NAME} window`, color: /** @type {[number, number, number, number]} */ ([52, 54, 58, 255]) };
/** @param {Sizes} s @returns {{ name: string, color: [number, number, number, number] }[]} */
export const microMaterials = (s) => (microOn(s) ? [{ name: `${NAME}, ${MICRO_FINISHES[s.microFinish].label.toLowerCase()}`, color: MICRO_FINISHES[s.microFinish].color }, GLASS, WINDOW] : []);

/** The microwave where it stands, to look at: never cut, and left out of the cut list. Its frame and case are the maker's sizes; the
 * glass, window and strip in it are by eye, with no maker's mark. @param {Sizes} s with its finished width @param {number} floor the opening's floor @returns {import("./cabinet.js").Part[]} */
export function microShown(s, floor) {
  if (!microOn(s)) return [];
  const k = sizesOf(s);
  const [w, h] = k.trim;
  const [bw, bh, bd] = k.body;
  if (!(w > 0 && h > 0 && bw > 0 && bh > 0 && bd > 0)) return [];
  const [coat, glass, pane] = microMaterials(s);
  // The carcass's middle: a laminated side is not part of it.
  const mid = (s.endLeft === "laminate" ? s.endLaminate : 0) + (s.width - laminate(s)) / 2;
  const x = mid - w / 2;
  const z = floor - (k.over ? k.over[1] : (h - k.h) / 2);
  const deep = k.proud;
  // The glass: as wide as the case in front of a trim kit's frame, or the door itself but its rim.
  const gw = Math.min(w - 1.5 * IN, bw);
  const gh = Math.min(h - 1.5 * IN, bh);
  const [gx, gz] = [(w - gw) / 2, (h - gh) / 2];
  const inset = 0.125 * IN;
  /** @type {import("./cabinet.js").Part[]} */
  const out = [];
  const add = (/** @type {string} */ name, /** @type {string} */ material, /** @type {[number, number, number]} */ size, /** @type {[number, number, number]} */ at, /** @type {import("./mesh.js").Prism[]} */ cuts = []) =>
    void out.push({ name, material, blank: size, copies: [{ at, name }], mesh: partMesh(name, size, cuts), grain: "none", bought: true });
  add(NAME, coat.name, [w, deep, h], [x, -deep, z], [{ min: [gx, 0, gz], max: [gx + gw, deep / 2, gz + gh] }]);
  add(`${NAME} case`, glass.name, [bw, Math.min(bd, roomDeep(s)), bh], [mid - bw / 2, 0, floor]);
  add(`${NAME} glass`, glass.name, [gw, deep / 2 - inset, gh], [x + gx, -deep + inset, z + gz]);
  // The window over the door's part of the glass; the controls are to its right.
  add(`${NAME} window`, pane.name, [gw * 0.62, inset / 2, gh * 0.62], [x + gx + gw * 0.08, -deep + inset / 2, z + gz + gh * 0.22]);
  if (k.strip) add(`${NAME} strip`, coat.name, [gw, inset / 2, 0.625 * IN], [x + gx, -deep + inset / 2, z + gz + 0.25 * IN]);
  return out;
}
