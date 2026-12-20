// @ts-check
// The turntables in a cabinet cut to a space (voidbox.js): a round shelf on a bought bearing, on any of its levels. Pure geometry.
//
// Its size is worked out, never asked for. It is the largest disc that does two things: it turns clear of everything that stands round it
// (the space's own sides, the posts, the hinges on them, the doors), and it goes in and comes out again through the door opening, tilted,
// with every shelf in place. Then down to the quarter inch. The sources: docs/research/turntable-bearings.md. Its screws are not drilled:
// makers' bearings have their holes in different places, so they are marked from the one bought.
// Tested in src/plugins/cabinet-turntable.test.ts.
import { dot, left, sub } from "./voidplan.js";

/** @typedef {import("./voidplan.js").V2} V2 */
/** @typedef {import("./voidplan.js").Line} Line */
/** Something standing in the cabinet, in plan. @typedef {{ x0: number, x1: number, y0: number, y1: number }} Box */

const IN = 0.0254;
const MM = 0.001;
/** What its part is called. */
export const TURNTABLE = "Void turntable";
/** Square bearings, by the turntables they are for: Lee Valley's table (12K01.01, 2013). The larger is used from where it starts: 500 lb, not 300. */
const BEARINGS = [
  { size: 6, least: 15 * IN, most: 30 * IN, load: 500 },
  { size: 4, least: 12 * IN, most: 25 * IN, load: 300 },
];
/** The smallest and the largest turntable a bearing here is for. */
export const LEAST = 12 * IN;
export const MOST = 30 * IN;
/** How thick both are: 5/16 in, as Woodcraft sells them. */
export const BEARING = (5 / 16) * IN;
/** Left all round it as it turns. A starting value: no maker's figure was read. */
export const ROUND = IN / 2;
/** Left in the door opening's width, and in its height, as it passes. A starting value. */
export const PASS = IN / 4;
/** An open CLIP top 110 hinge: how far it stands into the opening, and how far back from the front it reaches (Blum, CLIP top brochure, pp. 20-21:
 * docs/research/pullout-pantry-sources.md). */
export const HINGE = { in: 21.5 * MM, back: 66.5 * MM };
/** Its outline's sides: 3 degrees each, 0.07 mm off a true circle at 16 in. */
const SIDES = 120;

/** The bearing for a turntable this wide. @param {number} wide */
export const bearingFor = (wide) => /** @type {typeof BEARINGS[number]} */ (BEARINGS.find((b) => wide >= b.least - 1e-9) ?? BEARINGS[1]);

/** How far a place is from what stands nearest: the lines (the space on their left) and the boxes. @param {V2} p @param {Line[]} lines @param {Box[]} boxes */
export function clearAt(p, lines, boxes) {
  let d = Infinity;
  for (const l of lines) d = Math.min(d, dot(sub(p, l.q), left(l.d)));
  for (const b of boxes) d = Math.min(d, Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.y0 - p[1], 0, p[1] - b.y1)));
  return d;
}

/** The middle of the largest circle in there, and its radius (0: none). A grid over `span`, then finer and finer round the best of it: the
 * answer is cut down to a quarter inch, so a hair is nothing, and it is the same every time. @param {Line[]} lines @param {Box[]} boxes @param {Box} span @returns {{ at: V2, r: number }} */
export function largestCircle(lines, boxes, span) {
  const N = 24;
  let best = { at: /** @type {V2} */ ([(span.x0 + span.x1) / 2, (span.y0 + span.y1) / 2]), r: 0 };
  const look = (/** @type {V2} */ at) => {
    const r = clearAt(at, lines, boxes);
    if (r > best.r + 1e-12) best = { at, r };
  };
  let [w, h] = [(span.x1 - span.x0) / N, (span.y1 - span.y0) / N];
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) look([span.x0 + w * i, span.y0 + h * j]);
  for (; Math.max(w, h) > 1e-7; w *= 0.6, h *= 0.6) {
    const [x, y] = best.at;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) look([x + (w * i) / 3, y + (h * j) / 3]);
  }
  return best;
}

/** The widest disc `t` thick that goes edge first through an opening, tilted as far as is best: its widest part is then a strip `t` thick lying
 * across the opening. @param {number} width @param {number} height @param {number} t */
export function passes(width, height, t) {
  /** The widest at a tilt, by the opening's width and by its height. @param {number} a */
  const at = (a) => [(width - t * Math.sin(a)) / Math.cos(a), (height - t * Math.cos(a)) / Math.sin(a)];
  if (!(width > t && height > t)) return 0;
  // Flatter, the width stops it; steeper, the height does. The best is where they meet, or flat, or upright.
  let [lo, hi] = [1e-6, Math.PI / 2 - 1e-6];
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const [w, h] = at(mid);
    if (w < h) lo = mid;
    else hi = mid;
  }
  return Math.max(width, height, Math.min(...at((lo + hi) / 2)));
}

/** Down to what a tape reads: 1/4 in, or 5 mm. @param {number} v @param {boolean} metric */
const down = (v, metric) => { const k = metric ? 5 * MM : IN / 4; return Math.floor(v / k + 1e-6) * k; };

/**
 * The turntable for each level, from the bottom: its middle, and its width (0 where none a bearing is made for would do).
 * @param {{ lines: Line[], boxes: Box[], span: Box, opening: number, hinges: number, heights: number[], t: number, metric: boolean }} o `lines` the inner faces
 * of what is round the space and the front, `boxes` the posts and the hinges, `opening` between the posts, `hinges` how many of its sides have
 * them, `heights` each level's clear height, `t` the sheet
 * @returns {{ at: V2, wide: number[] }}
 */
export function turntables({ lines, boxes, span, opening, hinges, heights, t, metric }) {
  const { at, r } = largestCircle(lines, boxes, span);
  const turns = 2 * (r - ROUND);
  const wide = heights.map((h) => {
    const w = down(Math.min(turns, passes(opening - hinges * HINGE.in - PASS, h - PASS, t), MOST), metric);
    return w >= LEAST - 1e-9 ? w : 0;
  });
  return { at, wide };
}

/** A disc's outline, its width exact across and back. @param {V2} at @param {number} wide @returns {V2[]} */
export const disc = (at, wide) => Array.from({ length: SIDES }, (_, k) => { const a = (2 * Math.PI * k) / SIDES; return /** @type {V2} */ ([at[0] + (wide / 2) * Math.cos(a), at[1] + (wide / 2) * Math.sin(a)]); });

/** What is bought for one. @param {number} wide @returns {import("./cabinet.js").BomItem[]} */
export function turntableItems(wide) {
  const b = bearingFor(wide);
  return [
    { item: `Lazy Susan bearing, ${b.size} in square, 5/16 in thick, ${b.load} lb`, qty: 1, unit: "each" },
    { item: "Wood screw, #6 x 1/2 in, turntable bearing", qty: 8, unit: "each" },
  ];
}
