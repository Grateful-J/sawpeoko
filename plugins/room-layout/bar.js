// @ts-check
// A seating edge belongs to one face only. All readings are planning dimensions.
// See docs/research/peninsula-seating-hood-bench-sources.md for the maker comparison.
import { alongRun, apply, backOf, face, halfOf, invert, isLine, membership, project, sSpan, TOL, tops } from "./room.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").V3} V3 */

/** Depth of the actual side panels, excluding the moving door and the front edge band.
 * A rotated AABB cannot give an exact support line. Leave it unverified.
 * @param {number[][]} axes @param {{ min: number[], max: number[] } | undefined} side */
export function sideDepth(axes, side) {
  const k = [0, 1].find((j) => Math.abs(Math.abs(axes[j][1]) - 1) < 1e-9);
  return side && k != null ? side.max[k] - side.min[k] : undefined;
}

/** What stands out in front of a cabinet's sides, in the cabinet's own axes: its doors, and an end panel that comes out to them, with the laminate
 * glued on as its box has it (laminated.js). None when the sides do not say where that is (sideDepth): the cabinet's whole box then counts.
 * @param {{ world: import("./room.js").Frame, min: V3, max: V3 }} f the cabinet as its parts have it @param {number | undefined} deep its sideDepth
 * @param {{ min: V3, max: V3 }[]} parts in the model @param {readonly number[]} [glued] @returns {{ min: V3, max: V3 }[]} */
export function ahead(f, deep, parts, glued = [0, 0, 0, 0]) {
  if (!deep) return [];
  const own = invert(f.world);
  const [left, right, under, front] = glued;
  return parts.flatMap((p) => {
    const [a, b] = [apply(own, p.min), apply(own, p.max)];
    const min = /** @type {V3} */ (a.map((v, k) => Math.min(v, b[k])));
    const max = /** @type {V3} */ (a.map((v, k) => Math.max(v, b[k])));
    if (min[1] >= f.max[1] - deep - TOL) return [];
    const edge = [min[0] <= f.min[0] + TOL ? left : 0, max[0] >= f.max[0] - TOL ? right : 0];
    return [{ min: [min[0] - edge[0], min[1] - front, min[2] - under], max: [max[0] + edge[1], max[1], max[2]] }];
  });
}

/** Compare the continuous base footprint under a single slab, conditional on structural connection.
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
  /** Each side has its own run coordinates. Both share the divider's station axis.
   * @param {import("./room.js").WallKey} side */
  const row = (side) => room.runs.filter((r) => r.kind === "base" && r.wall === side).flatMap((r) =>
    (byRun.get(r.id) ?? []).map(({ cab, label }) => {
      const pos = alongRun(room, r, cab);
      const [a, b] = sSpan(room, r, pos.t0, pos.t1);
      const d = cab.sideDepth;
      const valid = d && d > 0 && d <= pos.front - pos.back + TOL && Math.abs(pos.z1 - slab.z0) <= TOL;
      return { a, b, label, pos, depth: valid ? d : 0 };
    }));
  const members = row(wall);
  const back = backOf(wall);
  const opposite = back && isLine(h.half) ? row(back) : [];
  // Split at every cabinet edge on either face. A partial return cannot lend its
  // depth to a gap, and a deep corner box crossing the divider counts just once.
  const cuts = [start, end, ...[...members, ...opposite].flatMap(({ a, b }) => [a, b])]
    .filter((s) => s >= start && s <= end).sort((a, b) => a - b);
  let complete = !h.half.bar?.raised;
  const cases = [];
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] <= TOL) continue;
    const mid = (cuts[i] + cuts[i - 1]) / 2;
    const here = members.filter((m) => m.a <= mid && mid < m.b);
    if (here.length !== 1 || !here[0].depth) {
      complete = false;
      continue;
    }
    const m = here[0];
    const across = opposite.filter((x) => x.a <= mid && mid < x.b);
    const other = across.length === 1 && Math.abs(m.pos.back + across[0].pos.back) <= TOL ? across[0] : null;
    const depth = m.depth + (other?.depth ?? 0);
    const over = edge - m.pos.back - m.depth;
    cases.push({ label: m.label, partner: other?.depth ? other.label : null, depth, over,
      limit: depth / 3, margin: depth / 3 - over, single: m.depth / 3 });
  }
  const limiting = cases.sort((a, b) => a.margin - b.margin)[0];
  const clear = members.length ? edge - Math.max(...members.map((m) => m.pos.front)) : null;
  const lip = complete && limiting && clear != null ? clear + limiting.margin : null;
  return { width: end - start, depth, height: slab.z1, limiting, paired: cases.find((x) => x.partner), complete, clear, lip };
}
