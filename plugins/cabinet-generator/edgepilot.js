// @ts-check
// The project and the generator use the same measurements, in metres.
// The plate is 20 mm deep. No dimensions for pilots can be inferred from it.
/** @typedef {{ edgeSetback: number, edgeDiameter: number, edgeDepth: number }} EdgePilot */
/** @param {unknown} raw @returns {EdgePilot | null} */
export function readPilot(raw) {
  if (!raw || typeof raw !== "object") return null;
  const { edgeSetback, edgeDiameter, edgeDepth } = /** @type {EdgePilot} */ (raw);
  if (![edgeSetback, edgeDiameter, edgeDepth].every(n => Number.isFinite(n) && n > 0)) return null;
  if (edgeDiameter > .012 || edgeSetback <= edgeDiameter / 2 || edgeSetback + edgeDiameter / 2 >= .020 || edgeDepth >= 1) return null;
  return { edgeSetback, edgeDiameter, edgeDepth };
}
