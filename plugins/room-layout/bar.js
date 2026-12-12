// @ts-check
// A seating edge belongs to one face only. All readings are planning dimensions.
// See docs/research/peninsula-seating-hood-bench-sources.md for the maker comparison.
import { alongRun, face, halfOf, membership, project, sSpan, TOL, tops } from "./room.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */

/** Depth of the actual side panels, excluding the moving door and the front edge band.
 * A rotated AABB cannot give an exact support line. Leave it unverified.
 * @param {number[][]} axes @param {{ min: number[], max: number[] } | undefined} side */
export function sideDepth(axes, side) {
  const k = [0, 1].find((j) => Math.abs(Math.abs(axes[j][1]) - 1) < 1e-9);
  return side && k != null ? side.max[k] - side.min[k] : undefined;
}

/** Compare each cabinet separately. Never add the drawer row to the supporting depth.
 * @param {Room} room @param {Cab[]} cabs @param {string} wall */
export function barMeasure(room, cabs, wall) {
  const h = halfOf(room, wall);
  if (!h) return null;
  const g = face(room, wall);
  const name = `${h.half.bar?.raised ? "Bar" : "Top"} H${h.half.id}`;
  const slabs = tops(room, cabs).filter((t) => t.name === name || t.name.startsWith(name + " ("));
  if (slabs.length !== 1) return null;
  const slab = slabs[0];
  const points = slab.poly.map((p) => project(g, p));
  const edge = Math.max(...points.map((p) => p.d));
  const start = Math.min(...points.map((p) => p.s));
  const end = Math.max(...points.map((p) => p.s));
  const depth = edge - Math.min(...points.map((p) => p.d));
  const { byRun } = membership(room, cabs);
  const members = room.runs.filter((r) => r.kind === "base" && r.wall === wall).flatMap((r) =>
    (byRun.get(r.id) ?? []).map(({ cab, label }) => ({ cab, label, r, pos: alongRun(room, r, cab) })));
  const cases = members.flatMap(({ cab, label, pos }) => {
    const d = cab.sideDepth;
    if (!d || !(d > 0 && d <= pos.front - pos.back + TOL) || (!h.half.bar?.raised && Math.abs(pos.z1 - slab.z0) > TOL)) return [];
    const over = edge - pos.back - d;
    return [{ label, over, limit: d / 3, depth: d, margin: d / 3 - over }];
  });
  const limiting = cases.sort((a, b) => a.margin - b.margin)[0];
  const spans = members.map(({ r, pos }) => sSpan(room, r, pos.t0, pos.t1)).sort((a,b) => a[0] - b[0]);
  const covered = spans.reduce((s, [a,b]) => a <= s + TOL ? Math.max(b, s) : s, start);
  const complete = cases.length === members.length && covered >= end - TOL;
  return { width: end - start, depth, height: slab.z1, limiting, complete: !!complete, clear: members.length ? edge - Math.max(...members.map((m) => m.pos.front)) : null };
}
