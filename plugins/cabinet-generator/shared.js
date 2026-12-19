// @ts-check
// What a project can say once for every cabinet besides its sheets, heights and pulls: how the fronts sit, the gap between them,
// the hinges and the shelves. Each is the cabinet panel's own field; one the project does not set is left to each cabinet. Read by
// the generator and by Project setup. Pure: settings in, settings out.
import { hasDoors, hasFaces, hasShelves } from "./sections.js";
import { apronOn } from "./sinkbase.js";

/** @typedef {import("./shared.js").Shared} Shared */
/** @typedef {import("./cabinet.js").Sizes} Sizes */

export const SHARED = {
  front: { overlay: "Full overlay", inset: "Inset" },
  hingeClose: { soft: "Soft close", self: "Self-closing" },
  shelfType: { adjustable: "Adjustable, on pins", fixed: "Fixed, in dados" },
  hingeMarks: { on: "Marked: hinges, trash pull-out", off: "Not marked" },
};
/** The widest gap the planner takes, 1/2 in (cabinet.js `validate`). */
export const GAP_MAX = 0.0127;
/** The panel's fields a project can set. */
export const SHARED_KEYS = /** @type {const} */ (["front", "gap", "hingeClose", "shelfType", "hingeMarks"]);

/** What a project stores, checked: only known values are kept, and one that is not is left to each cabinet. Null when it sets none.
 * @param {unknown} raw @returns {Shared | null} */
export function readShared(raw) {
  if (!raw || typeof raw !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (raw);
  /** @type {Record<string, string | number | boolean>} */
  const out = {};
  for (const k of /** @type {const} */ (["front", "hingeClose", "shelfType"])) {
    const v = o[k];
    if (typeof v === "string" && Object.hasOwn(SHARED[k], v)) out[k] = v;
  }
  if (typeof o.gap === "number" && o.gap > 0 && o.gap <= GAP_MAX) out.gap = o.gap;
  if (typeof o.hingeMarks === "boolean") out.hingeMarks = o.hingeMarks;
  return Object.keys(out).length ? /** @type {Shared} */ (out) : null;
}

/** The same with the hinge screws marked unless the project says not to: one stored before there were marks never said (the owner, 2026-12-16).
 * @param {Shared | null} shared @returns {Shared} */
export const withMarks = (shared) => ({ hingeMarks: true, ...shared });

/** Whether it has a bought trash pull-out whose maker's drawing gives its screws (cabinet.js TRASH_KITS `screws`). @param {Sizes} s */
const kitScrews = (s) => s.layout === "trash" && s.trashUnit === "rv-4wcsc";

/** Whether a cabinet takes full overlay fronts only (cabinet.js `validate`): a blind corner, a farmhouse sink, one in sections. @param {Sizes} s */
const overlayOnly = (s) => s.blind !== "none" || apronOn(s) || s.layout === "sections";

/**
 * The project's settings for what this cabinet has. Push-to-open hinges and shelf slots are picked for one cabinet, so they stay;
 * a spice rack's shelves are set by its rack.
 * @param {Sizes} s @param {Shared | null | undefined} shared @returns {Partial<Sizes>}
 */
export function sharedPatch(s, shared) {
  /** @type {Partial<Sizes>} */
  const out = {};
  if (!shared) return out;
  if (hasDoors(s) || hasFaces(s)) {
    if (shared.front) out.front = overlayOnly(s) ? "overlay" : shared.front;
    if (shared.gap) out.gap = shared.gap;
  }
  if (shared.hingeClose && hasDoors(s) && s.hingeClose !== "push") out.hingeClose = shared.hingeClose;
  // A farmhouse base's hinges start 1 in from the door's ends, where the screw is 2.9 mm from the edge: the planner refuses marks there, so it is left as it is.
  if (shared.hingeMarks !== undefined && s.hardware && ((hasDoors(s) && !apronOn(s)) || kitScrews(s))) out.hingeMarks = shared.hingeMarks;
  if (shared.shelfType && hasShelves(s) && s.shelfType !== "slots" && !s.spice) out.shelfType = shared.shelfType;
  return out;
}

/** What of a cabinet is not the project's: "fronts", "hinges", "hinge screw marks" (a trash pull-out's: "screw marks"), "shelves", or null. One set apart on purpose (`ownShared`) is never
 * listed. @param {Sizes} s @param {Shared | null | undefined} shared @returns {string | null} */
export function sharedDiffers(s, shared) {
  if (s.ownShared) return null;
  const want = sharedPatch(s, shared);
  const what = [
    ...((want.front && want.front !== s.front) || (want.gap && Math.abs(want.gap - s.gap) > 1e-5) ? ["fronts"] : []),
    ...(want.hingeClose && want.hingeClose !== s.hingeClose ? ["hinges"] : []),
    ...(want.hingeMarks !== undefined && want.hingeMarks !== (s.hingeMarks === true) ? [hasDoors(s) ? "hinge screw marks" : "screw marks"] : []),
    ...(want.shelfType && want.shelfType !== s.shelfType ? ["shelves"] : []),
  ];
  return what.length ? [what.slice(0, -1).join(", "), ...what.slice(-1)].filter(Boolean).join(" and ") : null;
}

/** A cabinet after one of these fields is changed by hand: its own when it is not the project's. @param {Sizes} s @param {Shared | null | undefined} shared @returns {Sizes} */
export const markShared = (s, shared) => ({ ...s, ownShared: sharedDiffers({ ...s, ownShared: false }, shared) !== null });
