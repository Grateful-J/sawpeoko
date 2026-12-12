// @ts-check
// A flat outline, with holes in it, pushed out into a closed solid: a countertop over a sink, an oven door round its
// window, a rack's grid. Every face is wound outward, whichever way the outline was given and however its plane is turned.
// Pure: no app calls.

/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").V3} V3 */

/** @param {V2[]} p */
const area = (p) => p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2;
/** @param {V2[]} p @param {boolean} ccw */
const wound = (p, ccw) => (area(p) >= 0 === ccw ? p : [...p].reverse());

/** @param {V2[]} outer @param {V2[][]} holes each inside `outer`, clear of its edge and of each other
 * @param {number} lo @param {number} hi @param {(u: number, v: number, w: number) => V3} [place] where a point of the outline (`u`, `v`) at height `w`
 * stands: as it is when left out @returns {{ positions: V3[], faces: number[][][] }} */
export function plate(outer, holes, lo, hi, place = (u, v, w) => [u, v, w]) {
  const loops = [wound(outer, true), ...holes.map((h) => wound(h, false))];
  /** @type {V3[]} */
  const positions = [];
  /** @type {number[][]} */
  const low = [];
  /** @type {number[][]} */
  const high = [];
  for (const l of loops) {
    low.push(l.map(([u, v]) => positions.push(place(u, v, lo)) - 1));
    high.push(l.map(([u, v]) => positions.push(place(u, v, hi)) - 1));
  }
  /** @type {number[][][]} */
  const faces = [low.map((l) => [...l].reverse()), high];
  loops.forEach((l, k) => l.forEach((_, i) => {
    const j = (i + 1) % l.length;
    faces.push([[low[k][i], low[k][j], high[k][j], high[k][i]]]);
  }));
  // A plane seen from behind (a mirrored `place`) turns every face inward: turn them back.
  const [o, x, y, z] = [place(0, 0, 0), place(1, 0, 0), place(0, 1, 0), place(0, 0, 1)];
  const d = (/** @type {V3} */ p) => /** @type {V3} */ ([p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
  const [a, b, c] = [d(x), d(y), d(z)];
  const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return { positions, faces: det < 0 ? faces.map((f) => f.map((l) => [...l].reverse())) : faces };
}

/** A rectangle's outline. @param {number} u0 @param {number} u1 @param {number} v0 @param {number} v1 @returns {V2[]} */
export const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** A circle's outline, `n` sides. @param {number} u @param {number} v @param {number} r @param {number} [n] @returns {V2[]} */
export const disc = (u, v, r, n = 20) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((2 * Math.PI * i) / n), v + r * Math.sin((2 * Math.PI * i) / n)]);
