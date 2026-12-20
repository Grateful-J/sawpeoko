// @ts-check
// Slide-out trays in a cabinet cut to a space (voidbox.js): a low drawer box on runners, on any of its levels. The tray, its runner, its
// holes and the two strips it runs on are the pantry's (trays.js), planned here as the one tray of a plain cabinet as wide as the front and as
// deep as the space is square behind it. What is this file's own is where they stand: no side is beside them, so each strip stands on the level's
// deck, against the post. Pure. Sources: docs/research/pullout-pantry-sources.md. Tested in src/plugins/cabinet-voidtray.test.ts.
import { planCabinet } from "./trim.js";
import { dot, left } from "./voidplan.js";

/** @typedef {import("./cabinet.js").Part} Part */
/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./voidplan.js").Line} Line */
/** @typedef {[number, number, number]} V3 */
/** One tray as planned, on a level whose deck's top is at 0: its parts, how tall its strips are, its inside, and as it slides: from `x0` to `x1` across the front,
 * `out` in front of it when it is pulled right out. @typedef {{ parts: Part[], strip: number, inside: { wide: number, deep: number }, slide: { x0: number, x1: number, out: number }, gap: number }} Tray `gap` between the strips */

const IN = 0.0254;
/** Left behind a strip. A starting value, the planner's own panel gap. */
const BEHIND = IN / 32;
/** How high the plain cabinet's other section is: only there because a cabinet in sections has two. */
const OVER = 30 * IN;

/** How far straight back a box from `x0` to `x1` goes before it comes to one of the lines (the space on their left). @param {Line[]} lines @param {number} x0 @param {number} x1 */
export function squareDepth(lines, x0, x1) {
  let deep = Infinity;
  for (const l of lines) {
    const n = left(l.d);
    if (n[1] >= -1e-9) continue;
    for (const x of [x0, x1]) deep = Math.min(deep, (dot(l.q, n) - n[0] * x) / n[1]);
  }
  return deep - BEHIND;
}

/**
 * The tray for a level `high` clear, behind a front whose posts' outer faces are `width` apart and whose space is square `deep` back. Throws what
 * stops it, saying what to change. @param {Sizes} s @param {{ width: number, deep: number, high: number, metric: boolean }} o @returns {Tray}
 */
export function trayFor(s, { width, deep, high, metric }) {
  const t = s.thickness;
  const p = planCabinet(/** @type {Sizes} */ ({
    ...s, width, depth: deep, base: "none", height: high + OVER + 3 * t, hung: true, layout: "sections", stack: "one", sections: 2,
    sec1In: "trays", sec1Count: 1, sec1High: high, sec1Front: "door", sec2In: "shelves", sec2Count: 0, sec2Front: "shared", runner: 0,
  }), metric);
  if (p.error) throw new Error(p.error);
  const own = p.parts.filter((q) => /^Tray /.test(q.name) || q.name === "Runner strip");
  // Where the plain cabinet's own deck and side are: laminate under an upper lifts everything in it by its thickness.
  const bottom = p.parts.find((q) => q.name === "Bottom");
  const side = p.parts.find((q) => q.name === "Left side");
  if (!bottom || !side) throw new Error("The planner made no tray.");
  const floor = bottom.copies[0].at[2] + t;
  const edge = side.copies[0].at[0];
  const strips = own.filter((q) => q.name === "Runner strip");
  const sides = own.filter((q) => q.name === "Tray side");
  if (strips.length !== 2 || sides.length !== 2) throw new Error("The planner made no tray.");
  const [l, r] = strips.map((q) => q.copies[0].at[0]).sort((a, b) => a - b);
  const xs = sides.map((q) => q.copies[0].at[0]).sort((a, b) => a - b);
  const [ds, long] = sides[0].blank;
  return {
    parts: own.map((q) => ({ ...q, copies: q.copies.map((c) => ({ ...c, at: /** @type {V3} */ ([c.at[0] - edge, c.at[1], c.at[2] - floor]) })) })),
    strip: Math.max(...strips.map((q) => q.blank[2])), gap: r - l - strips[0].blank[0],
    inside: { wide: xs[1] - xs[0] - ds, deep: long - 2 * ds },
    slide: { x0: xs[0] - edge, x1: xs[1] + ds - edge, out: long },
  };
}

/** The same tray on each of these levels, numbered from the lowest. @param {Tray} tray @param {number} x the left post's outer face @param {number[]} floors the top of each level's deck @returns {Part[]} */
export const traysOn = (tray, x, floors) => tray.parts.map((q) => ({
  ...q, copies: floors.flatMap((z, k) => q.copies.map((c) => ({ ...c, at: /** @type {V3} */ ([c.at[0] + x, c.at[1], c.at[2] + z]), name: (c.name ?? q.name).replace(/^Tray 1\b/, `Tray ${k + 1}`) }))),
}));
