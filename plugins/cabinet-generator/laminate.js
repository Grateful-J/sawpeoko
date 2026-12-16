// @ts-check
// Laminate bought as sheets and glued on by hand (docs/LAMINATE.md): which faces of a cabinet take it, what that does to the wood
// under it, and each piece to cut from the sheet. The sizes typed are the finished ones, so every layer comes off the wood:
// a door is its sheet with a layer on each face, an upper is a layer shorter than its height, and an edge strip is a band
// (cabinet.js bandPart). A cabinet with none of it (`lamName` absent) is planned, kept and cut as before.
// Pure, and it imports nothing: the app reads the pieces back with readPiece.

const MM = 0.001;
const IN = 0.0254;
/** A laminate's thickness: the limits a measured band has (0.1 mm to 1/4 in). */
export const LAM_MIN = 0.1 * MM;
export const LAM_MAX = 0.25 * IN;
/** The longest name, as Project setup's. */
export const LAM_NAME_MAX = 30;
/** High-pressure laminate's least density, kg/m3 (docs/research/laminate-sheet-sources.md): what it adds to a door's weight. */
export const LAM_DENSITY = 1350;

/** @typedef {[number, number, number]} V3 */
/** @typedef {import("./mesh.js").Prism} Prism */
/** @typedef {import("./mesh.js").Hole} Hole */
/** @typedef {import("./laminate.js").LamSizes} LamSizes */
/** @typedef {import("./laminate.js").LamPiece} LamPiece */

/** The settings a cabinet keeps for it. */
export const LAM_KEYS = /** @type {const} */ (["lamName", "lamThick", "lamEdges", "lamFronts", "lamUnder", "lamUnderName", "lamUnderThick"]);

/** A name as it may be kept, or null: text, at most 30 characters, none of them control characters. @param {unknown} v */
const nameOf = (v) => (typeof v === "string" && v.length <= LAM_NAME_MAX && v === v.trim() && v && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(v) ? v : null);
/** @param {unknown} v @returns {v is number} */
const isThick = (v) => typeof v === "number" && Number.isFinite(v) && v >= LAM_MIN - 1e-9 && v <= LAM_MAX + 1e-9;

/**
 * The laminate settings as stored, checked: {} when the cabinet has none, or when its name or thickness is not usable (nothing
 * else of it means anything without them). Each choice is there only when it is on. @param {Record<string, unknown>} s @returns {LamSizes}
 */
export function readLaminate(s) {
  const lamName = nameOf(s.lamName);
  if (!lamName || !isThick(s.lamThick)) return {};
  const under = s.lamUnder === "same" || s.lamUnder === "other" || s.lamUnder === "none" ? s.lamUnder : null;
  const other = under === "other" ? nameOf(s.lamUnderName) : null;
  return {
    lamName,
    lamThick: s.lamThick,
    ...(s.lamEdges === true ? { lamEdges: /** @type {const} */ (true) } : {}),
    ...(s.lamFronts === true ? { lamFronts: /** @type {const} */ (true) } : {}),
    // "none" is a bottom left bare on purpose, when the project laminates it.
    ...(under === "same" || under === "none" ? { lamUnder: under } : {}),
    ...(under === "other" && other && isThick(s.lamUnderThick) ? { lamUnder: under, lamUnderName: other, lamUnderThick: s.lamUnderThick } : {}),
  };
}

/** Whether a cabinet's laminate is counted from sheets. @param {LamSizes} s */
export const lamOn = (s) => !!s.lamName && isThick(s.lamThick);
/** The layer on each face of its doors and drawer faces: 0 when they have none. @param {LamSizes} s @returns {number} */
export const frontLam = (s) => (lamOn(s) && s.lamFronts ? /** @type {number} */ (s.lamThick) : 0);
/** Whether its edges are strips of the laminate and not banding. @param {LamSizes} s */
export const lamStrips = (s) => lamOn(s) && s.lamEdges === true;
/** The layer on what stands in line with the carcass's front (a filler, a toe kick): 0 when neither its edges nor its fronts are laminated.
 * @param {LamSizes} s @returns {number} */
export const faceLam = (s) => (lamStrips(s) || frontLam(s) > 0 ? /** @type {number} */ (s.lamThick) : 0);

/** The laminate on each side of a cabinet: its sheet's thickness, or the one typed for a cabinet with no sheets; 0 where the side has none.
 * @param {LamSizes & { endLeft: string, endRight: string, endLaminate: number }} s @returns {{ left: number, right: number }} */
export function sideLam(s) {
  const thick = lamOn(s) ? /** @type {number} */ (s.lamThick) : s.endLaminate;
  return { left: s.endLeft === "laminate" ? thick : 0, right: s.endRight === "laminate" ? thick : 0 };
}

/** The layer under the cabinet, or null: only with nothing under it (a toe kick hides its bottom). @param {LamSizes & { base: string }} s
 * @returns {{ name: string, thickness: number } | null} */
export function underLam(s) {
  if (!lamOn(s) || !s.lamUnder || s.lamUnder === "none" || s.base !== "none") return null;
  return s.lamUnder === "other"
    ? { name: /** @type {string} */ (s.lamUnderName), thickness: /** @type {number} */ (s.lamUnderThick) }
    : { name: /** @type {string} */ (s.lamName), thickness: /** @type {number} */ (s.lamThick) };
}

/**
 * A part as cut under its laminate: the finished part less a layer off each end of `axis`, every cut where it was. A blind hole is
 * measured from the finished face, so it is the layer shallower in the wood; a through hole is as deep as the wood is.
 * @param {string} name @param {V3} size @param {Prism[]} prisms @param {Hole[]} holes @param {0 | 1 | 2} axis @param {number} lam
 * @returns {{ size: V3, prisms: Prism[], holes: Hole[] }}
 */
export function underFaces(name, size, prisms, holes, axis, lam) {
  const core = size[axis] - 2 * lam;
  if (!(core > 1e-9)) throw new Error(`${name}: its laminate leaves no wood.`);
  const put = (/** @type {number} */ v) => Math.max(0, Math.min(core, v - lam));
  const swap = (/** @type {V3} */ p) => /** @type {V3} */ (p.map((v, k) => (k === axis ? put(v) : v)));
  return {
    size: /** @type {V3} */ (size.map((v, k) => (k === axis ? core : v))),
    prisms: prisms.map((p) => ({ ...p, min: swap(p.min), max: swap(p.max) })),
    holes: holes.map((h) => {
      if (h.axis !== axis) {
        const at = [0, 1, 2].filter((k) => k !== h.axis).indexOf(axis);
        return { ...h, center: /** @type {[number, number]} */ (h.center.map((v, i) => (i === at ? v - lam : v))) };
      }
      const depth = h.through ? core : h.depth - lam;
      if (!(depth > LAM_MIN)) throw new Error(`${name}: a hole ${mm(h.depth)} mm deep ends in its laminate, with none of it in the wood. Make it deeper.`);
      return { ...h, at: put(h.at), depth };
    }),
  };
}

/** Millimetres to 0.01. @param {number} m */
const mm = (m) => Math.round((m / MM) * 100) / 100;

/**
 * One piece to cut from a sheet, as a part's shopping list carries it: what it covers, its finished size (along the sheet's length,
 * then across) and how many. The text is all a saved model keeps of it, and readPiece reads it back.
 * @param {{ name: string, thickness: number }} lam @param {string} what @param {number} along @param {number} across @param {number} [qty]
 * @returns {import("./cabinet.js").BomItem}
 */
export function pieceItem(lam, what, along, across, qty = 1) {
  const size = (/** @type {number} */ m) => Math.round((m / MM) * 10) / 10;
  return { item: `Laminate, ${lam.name}, ${mm(lam.thickness)} mm: ${what} ${size(along)} x ${size(across)} mm`, qty, unit: "each" };
}

const PIECE = /^Laminate, (.{1,30}), (\d{1,2}(?:\.\d{1,2})?) mm: ([a-z][a-z -]{0,30}) (\d{1,5}(?:\.\d)?) x (\d{1,5}(?:\.\d)?) mm$/;

/** A shopping item read back as a piece of laminate (metres), or null when it is not one. @param {unknown} item @returns {LamPiece | null} */
export function readPiece(item) {
  const m = typeof item === "string" ? PIECE.exec(item) : null;
  if (!m) return null;
  const [thickness, along, across] = [Number(m[2]) * MM, Number(m[4]) * MM, Number(m[5]) * MM];
  return along > 0 && across > 0 && thickness > 0 ? { name: m[1], thickness, what: m[3], along, across } : null;
}

/** The strips for a part's edges: one piece an edge, as long as the edge and as wide as the stock, equal ones together.
 * @param {LamSizes} s @param {number[]} runs @param {number} stock @returns {import("./cabinet.js").BomItem[]} */
export function stripItems(s, runs, stock) {
  /** @type {Map<string, import("./cabinet.js").BomItem>} */
  const out = new Map();
  for (const run of runs) {
    const one = pieceItem(sheetOf(s), "edge strip", run, stock);
    const had = out.get(one.item);
    if (had) had.qty++;
    else out.set(one.item, one);
  }
  return [...out.values()];
}

/** A cabinet's main laminate. @param {LamSizes} s @returns {{ name: string, thickness: number }} */
export const sheetOf = (s) => ({ name: /** @type {string} */ (s.lamName), thickness: /** @type {number} */ (s.lamThick) });

/** A cabinet with no laminate settings at all. @template {LamSizes} S @param {S} s @returns {S} */
export function withoutLaminate(s) {
  if (!LAM_KEYS.some((k) => k in s)) return s;
  const out = { ...s };
  for (const k of LAM_KEYS) delete out[k];
  return out;
}
