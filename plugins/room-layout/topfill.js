// @ts-check
// The countertop between the tops and the walls. A top follows its cabinets, so cabinets that stand off a wall (a bay, an angled
// corner, a run on an invisible wall) leave a hole behind them. Each hole shut in by the tops and the walls is filled, to the wall,
// at the height of the tops beside it. What is floor is never filled: where a cabinet opens, a doorway, a place wide enough to walk,
// what is farther from every top than stone is carried, or where a range, a refrigerator or a tall cabinet stands. Drawn and counted, never cut. Pure.
// Unit-tested in src/plugins/room-topfill.test.ts.
import { applianceBox, footprint, halfPieces, overlaps, SCRIBE_MAX, segs, TOL } from "./room.js";
import { besideOf } from "./voidspace.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {{ name: string, poly: V2[], z0: number, z1: number }} Slab */
/** A piece of fill before it is named, at the height of the top it lies along the most (`by`: how much). @typedef {{ poly: V2[], z0: number, z1: number, by: number }} Piece */
/** A straight edge of something: a wall's face, a half wall's or a top's side. `of`: whose, `top`: the top's place in the list, or -1.
 * @typedef {{ a: V2, b: V2, of: string, top: number }} Edge */

const IN = 0.0254;
/** What a fill is called in the model; more than one are numbered. */
export const FILL_NAME = "Top to the wall";
/** Corners this near are one. */
const SAME = 1e-5;
/** Room to stand at a front, as the Void tool takes it (voidspace.js STAND). */
const STAND = 12 * IN;
/** "The width of a walkway should be at least 36 in" (NKBA Kitchen Planning Guidelines, guideline 7): as wide as this is floor. */
const WALKWAY = 36 * IN;
/** "Front to back support must be given every 24 in" (MSI's quartz installation guide): what is farther than this from every top is
 * not stone between them, it is floor. */
const SUPPORT = 24 * IN;
/** Less than a square inch is a nick at a corner, not a hole. */
const NICK = IN * IN;
/** How finely a hole is looked over for a place that wide, and a front for where its top ends. */
const LOOK = IN;

/** @param {V2} a @param {V2} b @returns {V2} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** @param {V2} a @param {V2} b */
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** @param {V2} a @param {V2} b */
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** @param {V2} a @param {V2} d @param {number} k @returns {V2} */
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
/** @param {V2[]} p */
const signed = (p) => p.reduce((s, q, i) => s + cross(q, p[(i + 1) % p.length]), 0) / 2;
/** The point of an edge nearest `p`. @param {V2} p @param {V2} a @param {V2} b @returns {V2} */
function nearest(p, a, b) {
  const d = sub(b, a);
  const l = d[0] * d[0] + d[1] * d[1];
  const t = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)) : 0;
  return along(a, d, t);
}
/** @param {V2[]} poly @param {V2} p */
function inside(poly, p) {
  let on = false;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) on = !on;
  }
  return on;
}
/** @param {V2[]} poly @param {V2} p */
const toEdge = (poly, p) => Math.min(...poly.map((a, i) => far(p, nearest(p, a, poly[(i + 1) % poly.length]))));

/** A point inside a simple outline: halfway along its widest stretch, level with the middle of its tallest step. @param {V2[]} poly @returns {V2} */
function within(poly) {
  const ys = poly.map((p) => p[1]).sort((a, b) => a - b);
  let k = 0;
  for (let i = 0; i + 1 < ys.length; i++) if (ys[i + 1] - ys[i] > ys[k + 1] - ys[k]) k = i;
  const y = (ys[k] + ys[k + 1]) / 2;
  const xs = poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return a[1] > y !== b[1] > y ? [a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])] : [];
  }).sort((a, b) => a - b);
  let j = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > xs[j + 1] - xs[j]) j = i;
  return [(xs[j] + xs[j + 1]) / 2, y];
}

/** Every place shut in by the edges: they are cut where they meet, loose ends are taken off, and each loop is walked with its inside
 * on the left. A loop that touches itself is left out: it is no plain outline. @param {Edge[]} edges @returns {V2[][]} */
export function loops(edges) {
  /** @type {V2[]} */
  const pts = [];
  const id = (/** @type {V2} */ p) => {
    const k = pts.findIndex((q) => Math.abs(q[0] - p[0]) < SAME && Math.abs(q[1] - p[1]) < SAME);
    return k >= 0 ? k : pts.push(p) - 1;
  };
  /** @type {Map<number, Set<number>>} */
  const next = new Map();
  const join = (/** @type {number} */ a, /** @type {number} */ b) => void (next.get(a) ?? next.set(a, new Set()).get(a))?.add(b);
  for (const e of edges) {
    const d = sub(e.b, e.a);
    const len = Math.hypot(...d);
    if (len < SAME) continue;
    /** @type {[number, V2][]} */
    const on = [[0, e.a], [1, e.b]];
    for (const f of edges) {
      if (f === e) continue;
      for (const p of [f.a, f.b]) {
        const q = nearest(p, e.a, e.b);
        if (far(p, q) < SAME) on.push([far(e.a, q) / len, p]);
      }
      const g = sub(f.b, f.a);
      const den = cross(d, g);
      if (Math.abs(den) < 1e-12) continue;
      const t = cross(sub(f.a, e.a), g) / den;
      const u = cross(sub(f.a, e.a), d) / den;
      if (t > 0 && t < 1 && u > 0 && u < 1) on.push([t, along(e.a, d, t)]);
    }
    const ids = on.sort((a, b) => a[0] - b[0]).map((x) => id(x[1]));
    for (let i = 0; i + 1 < ids.length; i++) if (ids[i] !== ids[i + 1]) {
      join(ids[i], ids[i + 1]);
      join(ids[i + 1], ids[i]);
    }
  }
  const loose = [...next.keys()].filter((k) => next.get(k)?.size === 1);
  for (let k = loose.pop(); k !== undefined; k = loose.pop()) {
    for (const n of next.get(k) ?? []) {
      next.get(n)?.delete(k);
      if (next.get(n)?.size === 1) loose.push(n);
    }
    next.delete(k);
  }
  // Round each corner, by angle: the next edge of a loop is the one just clockwise of the way back.
  const turn = new Map([...next].map(([k, to]) => [k, [...to].sort((a, b) => Math.atan2(pts[a][1] - pts[k][1], pts[a][0] - pts[k][0]) - Math.atan2(pts[b][1] - pts[k][1], pts[b][0] - pts[k][0]))]));
  const seen = new Set();
  /** @type {V2[][]} */
  const out = [];
  for (const [k, to] of turn) for (const n of to) {
    if (seen.has(`${k},${n}`)) continue;
    /** @type {number[]} */
    const walk = [];
    for (let [a, b] = [k, n]; !seen.has(`${a},${b}`); ) {
      seen.add(`${a},${b}`);
      walk.push(a);
      const round = /** @type {number[]} */ (turn.get(b));
      [a, b] = [b, round[(round.indexOf(a) + round.length - 1) % round.length]];
    }
    const poly = walk.map((i) => pts[i]);
    if (new Set(walk).size === walk.length && poly.length > 2 && signed(poly) > 0) out.push(poly);
  }
  return out;
}

/** The narrow gaps between the tops, and between a top and a wall (up to a scribe's width, SCRIBE_MAX), each shut by the shortest line
 * across it, so a hole behind them is not open to the floor through one. @param {Edge[]} edges @returns {Edge[]} */
function shut(edges) {
  /** @type {Edge[]} */
  const out = [];
  for (const e of edges) for (const f of edges) {
    if (e.of === f.of || (e.top < 0 && f.top < 0)) continue;
    for (const p of [e.a, e.b]) {
      const q = nearest(p, f.a, f.b);
      const gap = far(p, q);
      if (gap > SAME && gap <= SCRIBE_MAX + TOL) out.push({ a: p, b: q, of: "gap", top: -1 });
    }
  }
  return out;
}

/** Whether some of a hole is farther from every top than stone is carried. Looked at along its edge: a place in its middle that far from
 * all of them is wider than a walkway already. @param {V2[]} poly @param {Slab[]} tops */
function strays(poly, tops) {
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const steps = Math.ceil(far(a, b) / LOOK);
    return Array.from({ length: steps }, (_, k) => along(a, sub(b, a), k / steps)).some((p) => tops.every((t) => toEdge(t.poly, p) > SUPPORT + TOL));
  });
}

/** Whether somewhere in an outline is `wide` across. @param {V2[]} poly @param {number} wide */
function holds(poly, wide) {
  const [xs, ys] = [0, 1].map((k) => poly.map((p) => p[k]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x1 - x0 < wide || y1 - y0 < wide) return false;
  for (let x = x0 + wide / 2; x <= x1 - wide / 2 + LOOK / 2; x += LOOK)
    for (let y = y0 + wide / 2; y <= y1 - wide / 2 + LOOK / 2; y += LOOK) if (inside(poly, [x, y]) && toEdge(poly, [x, y]) >= wide / 2 - LOOK / 2) return true;
  return false;
}

/** Whether something opens into a hole with room to stand there: from three places on its front, straight out, the first floor met
 * past its own top is in the hole and at least STAND deep. @param {V2[]} poly @param {import("./voidspace.js").Beside["front"]} front @param {V2[][]} tops */
function opensInto(poly, front, tops) {
  if (!front) return false;
  return [0.1, 0.5, 0.9].some((k) => {
    const from = along(front.left, sub(front.right, front.left), k);
    for (let d = LOOK / 4; d < 2 * WALKWAY; d += LOOK / 4) {
      const p = along(from, front.out, d);
      if (tops.some((t) => inside(t, p))) continue;
      if (!inside(poly, p)) return false;
      for (let s = LOOK; s < STAND; s += LOOK) if (!inside(poly, along(p, front.out, s))) return false;
      return true;
    }
    return false;
  });
}

/** The pieces that fill the holes between the tops (`slabs`: the runs' and the void fillers') and the walls.
 * @param {Room} room @param {Cab[]} cabs @param {Slab[]} slabs @param {import("./voidspace.js").Filler[]} [fillers] @returns {Slab[]} */
export function wallFills(room, cabs, slabs, fillers = []) {
  const low = slabs.filter((s) => !s.name.startsWith("Bar "));
  if (!room.top.on || !low.length) return [];
  /** @param {V2[]} p @param {string} of @param {number} [top] @returns {Edge[]} */
  const sides = (p, of, top = -1) => p.map((a, i) => ({ a, b: p[(i + 1) % p.length], of, top }));
  const walls = segs(room.walls);
  /** @type {Edge[]} */
  const edges = [
    ...walls.map((g) => ({ a: g.a, b: g.b, of: "walls", top: -1 })),
    ...halfPieces(room).flatMap((h) => sides(h.poly, "walls")),
    ...low.flatMap((s, i) => sides(s.poly, `top ${i}`, i)),
  ];
  const solid = [...low.map((s) => s.poly), ...halfPieces(room).map((h) => h.poly)];
  const fronts = besideOf(room, cabs, fillers).map((b) => b.front);
  const standing = [...cabs.map((c) => { const f = footprint(c); return { poly: f.corners, z0: f.z0, z1: f.z1 }; }), ...(room.appliances ?? []).flatMap((a) => applianceBox(room, a)?.box ?? [])];
  const doors = room.openings.filter((o) => o.kind !== "window").flatMap((o) => { const g = walls[o.wall]; return g ? [{ a: along(g.a, g.dir, o.from), b: along(g.a, g.dir, o.to) }] : []; });
  /** @type {Piece[]} */
  const out = [];
  for (const poly of loops([...edges, ...shut(edges)])) {
    const middle = within(poly);
    const round = poly.reduce((s, p, i) => s + far(p, poly[(i + 1) % poly.length]), 0);
    // Under a top already, or a sliver no wider than the tolerance.
    if (solid.some((s) => inside(s, middle)) || (2 * signed(poly)) / round < TOL) continue;
    /** How much of the hole's edge lies along a line. @param {V2} a @param {V2} b */
    const shared = (a, b) => poly.reduce((s, p, i) => {
      const q = poly[(i + 1) % poly.length];
      return s + (far(p, nearest(p, a, b)) < 2 * SAME && far(q, nearest(q, a, b)) < 2 * SAME ? far(p, q) : 0);
    }, 0);
    const beside = low.map((s) => ({ s, by: sides(s.poly, "").reduce((t, e) => t + shared(e.a, e.b), 0) })).sort((m, n) => n.by - m.by)[0];
    // The back of a wall is no place for a top: the hole is on the room's side of every wall it touches.
    const behind = walls.some((g) => shared(g.a, g.b) > TOL && (middle[0] - g.a[0]) * g.n[0] + (middle[1] - g.a[1]) * g.n[1] < 0 && !poly.some((p) => (p[0] - g.a[0]) * g.n[0] + (p[1] - g.a[1]) * g.n[1] > SAME));
    if (behind) continue;
    const { z0, z1 } = beside.s;
    if (standing.some((b) => b.z0 < z0 && b.z1 > z0 + TOL && meets(poly, b.poly))) continue;
    if (doors.some((d) => poly.some((p, i) => { const q = poly[(i + 1) % poly.length]; return covers(p, q, d.a, d.b) > SCRIBE_MAX; }))) continue;
    if (strays(poly, low) || holds(poly, WALKWAY) || fronts.some((f) => opensInto(poly, f, solid))) continue;
    out.push({ poly, z0, z1, by: beside.by });
  }
  // A corner of a narrow gap may only touch a top at a point: it goes with the piece it joins, and alone it is nothing.
  return joined(out).filter((s) => s.by > 0 && signed(s.poly) >= NICK).sort((a, b) => signed(b.poly) - signed(a.poly)).map(({ poly, z0, z1 }, k) => ({ name: k ? `${FILL_NAME} (${k + 1})` : FILL_NAME, poly, z0, z1 }));
}

/** The pieces with those that meet along a line across a narrow gap made one: that line is no seam. Pieces that go right round
 * something, or would touch themselves at a corner, stay apart. Corners are compared as the same points: `loops` hands each out once.
 * @param {Piece[]} pieces @returns {Piece[]} */
function joined(pieces) {
  const out = [...pieces];
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const [p, q] = [out[i], out[j]];
      if (p.by && q.by && Math.abs(p.z0 - q.z0) > TOL) continue;
      const k = p.poly.findIndex((a, n) => { const m = q.poly.indexOf(a); return m >= 0 && q.poly[(m + q.poly.length - 1) % q.poly.length] === p.poly[(n + 1) % p.poly.length]; });
      if (k < 0) continue;
      // Round the first from the end of the shared line to its start, then round the second the same way.
      const m = q.poly.indexOf(p.poly[k]);
      const poly = [...turned(p.poly, k + 1), ...turned(q.poly, m).slice(1, -1)];
      if (new Set(poly).size !== poly.length) continue;
      out[i] = { ...(q.by > p.by ? q : p), poly };
      out.splice(j, 1);
      j = i;
    }
  }
  return out.map((s) => ({ ...s, poly: straight(s.poly) }));
}
/** An outline started at corner `k`. @param {V2[]} p @param {number} k */
const turned = (p, k) => p.map((_, i) => p[(i + k) % p.length]);

/** An outline without the corners along a straight edge. @param {V2[]} p */
const straight = (p) => p.filter((b, i) => Math.abs(cross(sub(b, p[(i + p.length - 1) % p.length]), sub(p[(i + 1) % p.length], b))) > 1e-9);

/** Whether something standing (a rectangle on the floor) reaches into a hole by more than a touch. The hole need not be convex, so it is
 * looked at in triangles from its own corners. @param {V2[]} poly @param {V2[]} box */
const meets = (poly, box) => ears(poly).some((t) => overlaps(t, box));

/** An outline cut into triangles, one ear at a time. @param {V2[]} poly @returns {V2[][]} */
function ears(poly) {
  const p = [...poly];
  /** @type {V2[][]} */
  const out = [];
  while (p.length > 3) {
    const k = p.findIndex((b, i) => {
      const [a, c] = [p[(i + p.length - 1) % p.length], p[(i + 1) % p.length]];
      const turn = cross(sub(b, a), sub(c, b));
      if (turn <= 0) return Math.abs(turn) < 1e-12;
      return !p.some((q) => q !== a && q !== b && q !== c && cross(sub(b, a), sub(q, a)) >= 0 && cross(sub(c, b), sub(q, b)) >= 0 && cross(sub(a, c), sub(q, c)) >= 0);
    });
    if (k < 0) break;
    out.push([p[(k + p.length - 1) % p.length], p[k], p[(k + 1) % p.length]]);
    p.splice(k, 1);
  }
  return [...out, p].filter((t) => signed(t) > 1e-9);
}

/** How long the stretch is that two edges on one line share. @param {V2} p @param {V2} q @param {V2} a @param {V2} b */
function covers(p, q, a, b) {
  const len = far(a, b);
  if (len < SAME) return 0;
  const d = /** @type {V2} */ ([(b[0] - a[0]) / len, (b[1] - a[1]) / len]);
  if ([p, q].some((x) => Math.abs(cross(d, sub(x, a))) > 2 * SAME)) return 0;
  const [s, t] = [p, q].map((x) => (x[0] - a[0]) * d[0] + (x[1] - a[1]) * d[1]).sort((m, n) => m - n);
  return Math.max(0, Math.min(t, len) - Math.max(s, 0));
}
