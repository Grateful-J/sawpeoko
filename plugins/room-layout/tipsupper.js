// @ts-check
// Design tip 10: uppers that stop short of a corner with room past them for one upper across it. How far it may reach, and what stops it, is
// cornerfit.js's answer, the one the corner upper's own block starts from. Pure; tips.js reads it.

import { cornerFit, likeBeside, NARROWEST, sameCorner } from "./cornerfit.js";
import { cornerAt, TOL, wallCount, wallName } from "./room.js";
import { WHY } from "./tipswhy.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").Corner} Corner */
/** The project's uppers, for a corner with no run of them by it. @typedef {{ depth: number, height: number, bottom: number }} Uppers */
/** @typedef {{ text: string, more: string, corner: Pick<Corner, "wall" | "other" | "right"> }} Tip */

/** One tip for each square inside corner where the first thing along one of its walls is one of the uppers there, with none in the corner and room
 * for an upper with a door. Past a window or a hood the uppers are another group's, and their corner is left alone.
 * @param {Room} room @param {Cab[]} cabs @param {(m: number) => string} fmt @param {Uppers} uppers @param {boolean} metric @returns {Tip[]} */
export function upperTips(room, cabs, fmt, uppers, metric) {
  /** @type {Tip[]} */
  const out = [];
  for (let wall = 0; wall < wallCount(room.walls); wall++) {
    const other = cornerAt(room.walls, wall, true)?.other;
    if (other === undefined) continue;
    const at = { wall, other, right: true };
    if (room.corners?.some((c) => sameCorner(c, at))) continue;
    const like = likeBeside(room, cabs, at, uppers, metric);
    const fit = cornerFit(room, cabs, { ...at, ...like }, metric);
    if (!fit?.sides.some((s) => s.stop.row) || fit.sides.some((s) => s.inWay.length) || fit.reach < like.depth + NARROWEST / Math.SQRT2 - TOL) continue;
    out.push({ text: `Corner of walls ${wallName(Math.min(wall, other))} and ${wallName(Math.max(wall, other))}: the uppers stop short of it. One upper fits there, ${fmt(fit.reach)} along both walls.`, more: WHY.upperCorner, corner: at });
  }
  return out;
}
