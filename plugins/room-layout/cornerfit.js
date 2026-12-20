// @ts-check
// An upper across the corner of two walls: how far it may reach along each, what stops it, and whether its door opens past what stands
// beside it. Pure: the room and its cabinets in, numbers out. The box and its parts are the Cabinet generator's (voidbox.js, `hang`), and so
// is where its door is (`leaves`): nothing here guesses a door's size. Unit-tested in src/plugins/room-cornerfit.test.ts.
//
// Plan units are metres. A wall is read from the corner out, so either wall of a corner can be the first.
import { applianceBox, cornerAt, cornerBox, footprint, hoodBox, kindOf, overlaps, seg, TOL } from "./room.js";

/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").Corner} Corner */
/** Where a corner upper stops on one wall: what is there, how far from the corner it starts, and how much is left beside it.
 * @typedef {{ name: string, at: number, spare: number }} Stop */
/** One wall of the corner: its stop, and the cabinets that hang where the corner upper goes. @typedef {{ wall: number, stop: Stop, inWay: Cab[] }} Side */
/** The fit: how far it reaches along both walls, each wall, and what is left past it (`rest`, metres; 0 when nothing worth a cabinet is).
 * @typedef {{ reach: number, sides: [Side, Side], rest: [number, number] }} Fit */
/** What a door may meet, seen from above, and the room it must keep. @typedef {{ name: string, poly: V2[], keep: number }} Thing */
/** @typedef {{ hinge: "left" | "right", x0: number, x1: number, back: number, face: number, pull: number }} Leaf */
/** How a door does: the least room it keeps on its way, what it comes nearest to, and at what angle it meets something (null: nothing up to OPEN).
 * @typedef {{ gap: number, near: string, hits: { name: string, degrees: number } | null }} Swing */

const IN = 0.0254;
const MM = 0.001;
/** Left beside an appliance or a microwave, and beside a window for its trim. Starting values: the owner measures both. */
export const BESIDE = 0.5 * IN;
export const TRIM = 1.5 * IN;
/** A corner upper's usual reach along each wall, and the widest door across it: 24 in both. Starting values. */
export const REACH = 24 * IN;
export const WIDEST = 24 * IN;
/** A front across the corner narrower than this is no use as a door, and an upper narrower than SMALLEST is not worth making. Starting values. */
export const NARROWEST = 12 * IN;
export const SMALLEST = 9 * IN;
/** The step a reach is rounded down to, and the one a filler strip grows by to make a door clear. */
export const step = (/** @type {boolean} */ metric) => (metric ? 5 * MM : IN / 4);
/** The room a swinging door keeps from an appliance: where it hangs is known to about this much. A starting value. */
export const KEEP = 0.25 * IN;
/** How far a door opens: a Blum 110 degree hinge (docs/research/upper-storage.md). */
export const OPEN = 110;
/** A microwave over a range when the room has none drawn: the Samsung ME19CB704112 (docs/research/wall-survey.md), centred in its 30 in opening. */
const MICROWAVE = { width: 30 * IN, depth: 16.5 * IN };

const rad = Math.PI / 180;
/** @param {V2} a @param {V2} b @returns {V2} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

/** The ranges with nothing drawn over them: a microwave or a hood is there in most kitchens, and a door must clear it. A cabinet that hangs lower
 * than a microwave's underside leaves no room for one, so nothing is supposed there. @param {Room} room @param {number} wall @param {number} z0 @param {number} z1 */
function unseen(room, wall, z0, z1) {
  return (room.appliances ?? []).flatMap((a) => {
    if (a.kind !== "range" || a.hood) return [];
    const r = room.runs.find((x) => x.id === a.run);
    const body = applianceBox(room, a)?.box;
    if (!r || r.wall !== wall || !body) return [];
    const drawn = (room.appliances ?? []).some((x) => {
      const b = x !== a && applianceBox(room, x)?.box;
      return b && b.z0 < z1 - TOL && b.z1 > z0 + TOL && overlaps(b.poly, body.poly);
    });
    if (drawn) return [];
    const g = seg(room.walls, wall);
    const along = body.poly.map((p) => (p[0] - g.a[0]) * g.dir[0] + (p[1] - g.a[1]) * g.dir[1]);
    const mid = (Math.min(...along) + Math.max(...along)) / 2;
    const p = (/** @type {number} */ s, /** @type {number} */ d) => /** @type {V2} */ ([g.a[0] + g.dir[0] * s + g.n[0] * d, g.a[1] + g.dir[1] * s + g.n[1] * d]);
    const [s0, s1] = [mid - MICROWAVE.width / 2, mid + MICROWAVE.width / 2];
    return [{ name: `the space over ${a.name.toLowerCase()}`, from: s0, to: s1, poly: [p(s0, 0), p(s1, 0), p(s1, MICROWAVE.depth), p(s0, MICROWAVE.depth)] }];
  });
}

/** Whether the room has a range by this corner with nothing drawn over it, so a microwave was supposed there. @param {Room} room @param {Pick<Corner, "wall" | "other">} c */
export const supposed = (room, c) => [c.wall, c.other].some((w) => unseen(room, w, 0, Infinity).length > 0);

/**
 * What a corner upper between `bottom` and `bottom + height` can reach. Openings, hoods, microwaves, tall things and the wall's end stop it; a
 * cabinet that hangs so near the corner that no door would be left is in its way, and is named; any other stops it too. Null with no square corner there.
 * @param {Room} room @param {Cab[]} cabs @param {Pick<Corner, "wall" | "other" | "right" | "depth" | "bottom" | "height">} c @param {boolean} metric @returns {Fit | null}
 */
export function cornerFit(room, cabs, c, metric) {
  const frame = cornerAt(room.walls, c.wall, c.right);
  if (!frame || frame.other !== c.other) return null;
  const [z0, z1] = [c.bottom, c.bottom + c.height];
  const least = c.depth + NARROWEST / Math.SQRT2;
  const sides = /** @type {[Side, Side]} */ ([c.wall, c.other].map((wall) => {
    const g = seg(room.walls, wall);
    const p0 = frame.point(0, 0);
    const fromA = Math.hypot(...sub(g.a, p0)) <= TOL;
    const far = (/** @type {number} */ from, /** @type {number} */ to) => (fromA ? from : g.len - to);
    /** How far from the corner a thing that stands against this wall starts, or null when it is not on it. @param {V2[]} poly @param {number} deep */
    const onWall = (poly, deep) => {
      const s = poly.map((p) => (p[0] - g.a[0]) * g.dir[0] + (p[1] - g.a[1]) * g.dir[1]);
      const d = poly.map((p) => (p[0] - g.a[0]) * g.n[0] + (p[1] - g.a[1]) * g.n[1]);
      return Math.min(...d) < deep - TOL && Math.max(...d) > TOL && Math.max(...s) > TOL && Math.min(...s) < g.len - TOL ? far(Math.min(...s), Math.max(...s)) : null;
    };
    /** @type {Stop[]} */
    const stops = [{ name: "the end of the wall", at: g.len, spare: 0 }];
    for (const o of room.openings) if (o.wall === wall && o.sill < z1 - TOL && o.head > z0 + TOL) stops.push({ name: `the ${o.kind}`, at: far(o.from, o.to), spare: TRIM });
    for (const u of unseen(room, wall, z0, z1)) stops.push({ name: u.name, at: far(u.from, u.to), spare: BESIDE });
    for (const a of room.appliances ?? []) {
      const h = a.hood ? hoodBox(room, a) : null;
      const b = applianceBox(room, a)?.box;
      for (const x of [h && { ...h, name: a.hood?.microwave ? "the microwave" : "the hood" }, b && { ...b, name: a.name.toLowerCase() }]) {
        if (!x || x.z0 >= z1 - TOL || x.z1 <= z0 + TOL) continue;
        const at = onWall(x.poly, c.depth);
        if (at !== null) stops.push({ name: x.name, at, spare: BESIDE });
      }
    }
    /** @type {Cab[]} */
    const inWay = [];
    for (const cab of cabs) {
      const f = footprint(cab);
      if (f.z0 >= z1 - TOL || f.z1 <= z0 + TOL) continue;
      const at = onWall(f.corners, c.depth);
      if (at === null) continue;
      // Round the corner on the other wall it is that wall's, wherever it reaches here.
      if (at < least && kindOf(cab) === "wall") inWay.push(cab);
      else stops.push({ name: cab.name, at, spare: 0 });
    }
    return { wall, inWay, stop: stops.reduce((a, b) => (b.at - b.spare < a.at - a.spare - TOL ? b : a)) };
  }));
  const free = sides.map((s) => s.stop.at - s.stop.spare);
  const room_ = Math.min(...free);
  // All of it when what would be left is too little for a cabinet of its own, as far as one door goes.
  const most = c.depth + WIDEST / Math.SQRT2;
  const want = room_ - REACH < SMALLEST ? Math.min(room_, most) : REACH;
  const reach = Math.floor((want + 1e-9) / step(metric)) * step(metric);
  return { reach, sides, rest: /** @type {[number, number]} */ (free.map((f) => (f - reach >= SMALLEST ? f - reach : 0))) };
}

/**
 * The question the Cabinet generator is asked for a corner upper: the corner's five-sided outline, its front first, as voidspace.js askFor has
 * a space on the floor. @param {Room} room @param {Corner} c its `depth` the box's, its doors in front of it
 * @param {{ hinge?: "left" | "right" | null, fillers?: { left: number | null, right: number | null }, replace?: number | null }} [o]
 */
export function cornerAsk(room, c, o = {}) {
  const b = cornerBox(room.walls, { ...c, wrap: undefined });
  if (!b) return null;
  const p = b.point;
  const [r, d] = [c.reach, c.depth];
  const ring = [p(r, d), p(d, r), p(0, r), p(0, 0), p(r, 0)];
  const turn = ring.reduce((s, a, i) => { const q = ring[(i + 1) % ring.length]; return s + a[0] * q[1] - a[1] * q[0]; }, 0);
  // Anticlockwise, its front first: on the other hand's corner that is from the other end.
  const outline = turn > 0 ? ring : [ring[1], ring[0], ring[4], ring[3], ring[2]];
  const [a, e] = outline;
  const width = Math.hypot(...sub(e, a));
  return {
    outline, wall: [false, false, true, true, false], front: { at: a, dir: /** @type {V2} */ ([(e[0] - a[0]) / width, (e[1] - a[1]) / width]), width },
    turn: { left: Math.PI / 4, right: Math.PI / 4 }, by: "upper", shelves: c.shelves, hinge: o.hinge ?? null,
    fillers: o.fillers ?? { left: null, right: null }, replace: o.replace ?? null, hang: { bottom: c.bottom, height: c.height, ...(c.open ? { open: /** @type {const} */ (true) } : {}) },
  };
}

/** Everything near a corner upper its door could meet, at its height: appliances and hoods (with room kept), the cabinets, and the walls.
 * @param {Room} room @param {Cab[]} cabs @param {Corner} c @param {number[]} [gone] cabinets it takes the place of @returns {Thing[]} */
export function doorThings(room, cabs, c, gone = []) {
  const [z0, z1] = [c.bottom, c.bottom + c.height];
  /** @type {Thing[]} */
  const out = [];
  const add = (/** @type {string} */ name, /** @type {V2[]} */ poly, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {number} */ keep) => void (lo < z1 - TOL && hi > z0 + TOL && out.push({ name, poly, keep }));
  for (const a of room.appliances ?? []) {
    const h = a.hood ? hoodBox(room, a) : null;
    const b = applianceBox(room, a)?.box;
    if (h) add(a.hood?.microwave ? "the microwave" : "the hood", h.poly, h.z0, h.z1, KEEP);
    if (b) add(a.name.toLowerCase(), b.poly, b.z0, b.z1, KEEP);
  }
  for (const w of [c.wall, c.other]) for (const u of unseen(room, w, z0, z1)) add(u.name, u.poly, z0, z1, KEEP);
  for (const cab of cabs) {
    const f = footprint(cab);
    if (!gone.includes(cab.id)) add(cab.name, f.corners, f.z0, f.z1, 0);
  }
  for (const w of [c.wall, c.other]) { const g = seg(room.walls, w); add(`wall ${w + 1}`, [g.a, g.b], z0, z1, 0); }
  return out;
}

/** @param {V2} p @param {V2[]} poly how near a point is to an outline's edges */
function near(p, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const e = sub(poly[(i + 1) % poly.length], a);
    const q = sub(p, a);
    const t = Math.max(0, Math.min(1, (q[0] * e[0] + q[1] * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1)));
    d = Math.min(d, Math.hypot(q[0] - e[0] * t, q[1] - e[1] * t));
  }
  return d;
}
/** The room between two outlines, 0 when they share any. @param {V2[]} a @param {V2[]} b */
const between = (a, b) => (overlaps(a, b, 0) ? 0 : Math.min(...a.map((p) => near(p, b)), ...b.map((p) => near(p, a))));

/**
 * A door swung open past what stands round it. Its hinge turns it about a line that itself moves, somewhere over the hinge cup, so it is swung
 * about three places from the door's edge to 0.6 in along it, and the worst counts: a starting value, no maker's path was found. Its pull is
 * taken to be on the free edge, the whole height of the door.
 * @param {Leaf} leaf in the front's axes @param {{ at: V2, dir: V2 }} front @param {Thing[]} things in the room @returns {Swing}
 */
export function swing(leaf, front, things) {
  const [dx, dy] = front.dir;
  const local = (/** @type {V2} */ p) => { const q = sub(p, front.at); return /** @type {V2} */ ([q[0] * dx + q[1] * dy, q[1] * dx - q[0] * dy]); };
  const left = leaf.hinge === "left";
  const [from, free] = left ? [leaf.x0, leaf.x1] : [leaf.x1, leaf.x0];
  const wide = leaf.x1 - leaf.x0;
  // The pull: the owner's are 5.9 in long at most along the edge's end of the door, 1 in in from it.
  const grip = left ? [free - Math.min(wide, 7 * IN), free - Math.min(wide / 2, IN)] : [free + Math.min(wide / 2, IN), free + Math.min(wide, 7 * IN)];
  /** @type {V2[][]} */
  const parts = [[[leaf.x0, -leaf.back], [leaf.x1, -leaf.back], [leaf.x1, -leaf.face], [leaf.x0, -leaf.face]]];
  if (leaf.pull > 0) parts.push([[grip[0], -leaf.face], [grip[1], -leaf.face], [grip[1], -leaf.face - leaf.pull], [grip[0], -leaf.face - leaf.pull]]);
  const round = wide + leaf.face + leaf.pull + 2 * IN;
  const pivot0 = /** @type {V2} */ ([from, -leaf.face]);
  // What it cannot reach, and what it already lies against when shut (the fronts and walls beside it), say nothing about its swing.
  const list = things.map((t) => ({ ...t, poly: t.poly.map(local) })).filter((t) => near(pivot0, t.poly) < round);
  /** @type {Swing} */
  let out = { gap: Infinity, near: "", hits: null };
  for (const along of [0, 0.3 * IN, 0.6 * IN]) {
    const px = from + (left ? along : -along);
    for (let deg = 0; deg <= OPEN; deg += 0.5) {
      const a = (left ? -1 : 1) * deg * rad;
      const [cs, sn] = [Math.cos(a), Math.sin(a)];
      for (const part of parts) {
        const q = part.map(([x, y]) => /** @type {V2} */ ([px + (x - px) * cs - (y + leaf.face) * sn, -leaf.face + (x - px) * sn + (y + leaf.face) * cs]));
        for (const t of list) {
          const g = between(q, t.poly);
          if (g < out.gap && t.keep > 0) out = { ...out, gap: g, near: t.name };
          if (g <= 1e-9 && (!out.hits || deg < out.hits.degrees)) out = { ...out, hits: { name: t.name, degrees: deg } };
        }
      }
    }
  }
  return out;
}

/** Whether a door that does so is safe to cut: it meets nothing, and keeps its room from every appliance. @param {Swing} s */
export const clears = (s) => !s.hits && s.gap >= KEEP - 1e-9;

/**
 * The widest door that opens: the door as planned, or with a strip at its free end, a step wider each time, until it clears. Null when none of
 * at least NARROWEST does. `strip` is added to what is there. @param {Leaf} leaf @param {{ at: V2, dir: V2 }} front @param {Thing[]} things @param {boolean} metric
 * @returns {{ leaf: Leaf, strip: number, swing: Swing } | null}
 */
export function widestDoor(leaf, front, things, metric) {
  const by = step(metric);
  const wide = leaf.x1 - leaf.x0;
  // Doors are cut to whole steps: the first strip takes the odd part.
  for (let w = Math.floor((wide + 1e-9) / by) * by; w >= NARROWEST - 1e-9; w -= by) {
    const l = leaf.hinge === "left" ? { ...leaf, x1: leaf.x0 + w } : { ...leaf, x0: leaf.x1 - w };
    const s = swing(l, front, things);
    if (clears(s)) return { leaf: l, strip: wide - w, swing: s };
  }
  return null;
}
