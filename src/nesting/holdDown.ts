// Where screws can hold a router sheet down: in its waste, clear of everything the file cuts, and
// over the MDF slats of the bed, never over a T-track. Millimetres as in the sheet's Carbide Create
// file: 0,0 is the sheet's lower-left corner, the tracks run front to back (along Y).
// The bed's sizes are the maker's (docs/research/hold-down-sources.md). Where its tracks lie under the
// sheet is in no document, so it is measured at the machine (src/cam/bed.ts): no measurement, no holes.
import type { Bed } from "../cam/bed";

export type P2 = [number, number];

/** The widest screw head allowed for: a #8 modified truss head is 0.401 to 0.441 in across. */
const HEAD = 11.2;
/** Our starting values, not a maker's (mm): the gap between a head and the nearest cut; how far a
 * screw stays from the sheet's edge, which may lie 1/2 in out of square; how far apart screws are,
 * and how near when a sheet would get fewer than `FEW`; the most a sheet gets; and how near a
 * corner of the sheet one must be to hold it. */
const GAP = 3;
const EDGE = 19;
const APART = 250;
const NEARER = 120;
const FEW = 4;
const MOST = 12;
const HOLDS = 400;
/** Across a slat, from its middle: past the bolts in its centre line (11 mm counterbores), and short
 * of its edge (75 mm wide), so the sheet or the tape may be 4 mm out one way and 10 mm the other. */
const FROM_BOLTS = 12;
const FROM_MIDDLE = 27.5;
const STEP = 5;

export interface ScrewSheet {
  width: number;
  height: number;
  /** Every closed line the file cuts. */
  cuts: readonly (readonly P2[])[];
  /** The widest bit: a cut may reach this far outside its line. */
  bit: number;
  bed: Bed;
}

export const CORNERS = ["near left", "near right", "far left", "far right"] as const;
export type Corner = (typeof CORNERS)[number];

export interface Spots {
  at: P2[];
  /** The sheet's corners no screw is near: hold them another way. "near" is toward the person. */
  loose: Corner[];
}

/** From a point to a closed line: 0 inside it. */
function toRing([x, y]: P2, ring: readonly P2[]): number {
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    const [dx, dy] = [bx - ax, by - ay];
    const len = dx * dx + dy * dy;
    const k = len > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(x - ax - k * dx, y - ay - k * dy));
  }
  return inside ? 0 : best;
}

/** The places across the sheet that are over a slat, clear of its bolts and of the tracks. Only
 * between the two tracks that were measured: past them nobody has said what is under the sheet. */
export function slatLines(bed: Bed, width: number): number[] {
  const out: number[] = [];
  const slats = Math.round((bed.last - bed.first) / bed.pitch);
  for (let k = 0; k < slats; k++) {
    const middle = bed.first + (k + 0.5) * bed.pitch;
    for (const side of [-1, 1]) for (let d = FROM_BOLTS; d <= FROM_MIDDLE; d += STEP) out.push(middle + side * d);
  }
  return out.filter((x) => x >= EDGE && x <= width - EDGE).sort((a, b) => a - b);
}

/** The screws' places: the roomiest near a corner first, then each as far as it can be from those
 * before it, until there is no place `APART` from them all. */
export function placeScrews(s: ScrewSheet): Spots {
  const least = s.bit + HEAD / 2 + GAP;
  const boxes = s.cuts.map((ring) => {
    const [xs, ys] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
    return { ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  /** Room round a place, up to twice the least; -1: too little. */
  const room = (p: P2): number => {
    let best = 2 * least;
    for (const b of boxes) {
      if (p[0] < b.x0 - best || p[0] > b.x1 + best || p[1] < b.y0 - best || p[1] > b.y1 + best) continue;
      best = Math.min(best, toRing(p, b.ring));
      if (best < least) return -1;
    }
    return best;
  };
  const places: { at: P2; room: number }[] = [];
  for (const x of slatLines(s.bed, s.width))
    for (let y = EDGE; y <= s.height - EDGE; y += STEP) {
      const r = room([x, y]);
      if (r > 0) places.push({ at: [x, y], room: r });
    }
  const corners: P2[] = [[0, 0], [s.width, 0], [0, s.height], [s.width, s.height]];
  const apart = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const at: P2[] = [];
  // Each place with its distance to the nearest screw so far (the first: how near a corner it is).
  const left = places.map((p) => ({ ...p, d: -Math.min(...corners.map((c) => apart(p.at, c))) }));
  while (left.length && at.length < MOST) {
    // Room round a screw counts for a little: 25 mm nearer is worth twice the room.
    const score = (p: (typeof left)[number]) => p.d + (25 * p.room) / least;
    const pick = left.reduce((best, p) => (score(p) > score(best) + 1e-9 ? p : best));
    if (at.length && pick.d < (at.length < FEW ? NEARER : APART)) break;
    for (const p of left) p.d = at.length ? Math.min(p.d, apart(p.at, pick.at)) : apart(p.at, pick.at);
    at.push(pick.at);
  }
  return {
    at: at.sort((a, b) => a[1] - b[1] || a[0] - b[0]),
    loose: CORNERS.filter((_, i) => !at.some((p) => apart(p, corners[i]) <= HOLDS)),
  };
}
