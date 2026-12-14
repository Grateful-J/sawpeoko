// @ts-check
// Where cabinets are laminated by hand: the model holds their wood, and the laminate glued on stands out past it. The Cabinet
// generator says by how much (its "laminated" request), and the room measures each cabinet with it on: runs, gaps, openings and
// lights are then those of the finished cabinets. Pure. A model with no laminate is measured exactly as before.

/** @typedef {[number, number, number]} V3 */
/** How far it stands out (metres) past the left side, the right side, the bottom and the fronts. @typedef {[number, number, number, number]} StandOut */

/** The thickest laminate there is here (the Cabinet generator's own limit, 1/4 in). */
const MOST = 0.25 * 0.0254 + 1e-9;

/** The answer as it came, checked: each cabinet's id and its four figures. Anything else in it is left out. @param {unknown} raw @returns {Map<number, StandOut>} */
export function readLaminated(raw) {
  /** @type {Map<number, StandOut>} */
  const out = new Map();
  if (!Array.isArray(raw)) return out;
  for (const r of raw) {
    if (!Array.isArray(r) || r.length !== 5 || !Number.isSafeInteger(r[0])) continue;
    const by = r.slice(1);
    if (by.every((v) => typeof v === "number" && v >= 0 && v <= MOST) && by.some((v) => v > 0)) out.set(r[0], /** @type {StandOut} */ (by));
  }
  return out;
}

/** A cabinet's box in its own axes (x across, y to the back, z up) with its laminate on; the same box when it has none.
 * @param {{ min: V3, max: V3 }} box @param {StandOut | undefined} by @returns {{ min: V3, max: V3 }} */
export function withLaminateOn(box, by) {
  if (!by) return box;
  const [left, right, under, front] = by;
  return { min: [box.min[0] - left, box.min[1] - front, box.min[2] - under], max: [box.max[0] + right, box.max[1], box.max[2]] };
}
