// @ts-check
// An upper across the corner of two walls: how far it may reach along each, what stops it, and whether its door opens past what stands
// beside it. Pure: the room and its cabinets in, numbers out. The box and its parts are the Cabinet generator's (voidbox.js, `hang`), and so
// is where its door is (`leaves`): nothing here guesses a door's size. Unit-tested in src/plugins/room-cornerfit.test.ts.
//
// Plan units are metres. A wall is read from the corner out, so either wall of a corner can be the first.
import { applianceBox, cornerAt, cornerBox, footprint, hoodBox, kindOf, membership, nextRunId, overlaps, seg, TOL, wallCount } from "./room.js";

/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {import("./room.js").Run} Run */
/** @typedef {import("./voidspace.js").Filler} Filler */
/** Something in the model that is no cabinet and no part of the room: what is selected for it, and the box of each solid in it.
 * `inside`: the group it is in. Selecting it from outside selects that whole group. @typedef {{ kind: "instance" | "solid", id: number, name: string, inside?: string, boxes: { min: number[], max: number[] }[] }} Piece */
/** Where a corner upper stops on one wall: what is there, how far from the corner it starts, and how much is left beside it.
 * `row`: it is one of the uppers along this wall: a cabinet hung there (not one whose end comes to it round a corner), or a hood or a microwave with one on the same wall. `deep`: one in line with it, how far the front of its sides stands from the wall.
 * @typedef {{ name: string, at: number, spare: number, row?: true, deep?: number }} Stop */
/** One wall of the corner: its stop, and the cabinets that hang where the corner upper goes. @typedef {{ wall: number, stop: Stop, inWay: Cab[] }} Side */
/** The fit: how far it reaches along both walls, each wall, and what is left past it (`rest`, metres; 0 when nothing worth a cabinet is).
 * @typedef {{ reach: number, sides: [Side, Side], rest: [number, number] }} Fit */
/** What a door may meet, seen from above, and the room it must keep; `cab` the cabinet whose pull it is. @typedef {{ name: string, poly: V2[], keep: number, cab?: number }} Thing */
/** @typedef {{ hinge: "left" | "right", x0: number, x1: number, back: number, face: number, pull: number }} Leaf */
/** How a door does: the least room it keeps on its way, what it comes nearest to, and at what angle it meets something (null: nothing up to OPEN).
 * @typedef {{ gap: number, near: string, hits: { name: string, degrees: number, cab?: number } | null }} Swing */

const IN = 0.0254;
const MM = 0.001;
/** Left beside an appliance or a microwave, and beside a window for its trim. Starting values: the owner measures both. */
export const BESIDE = 0.5 * IN;
export const TRIM = 1.5 * IN;
/** How far a piece must come into a corner upper to be in it: less is two faces that touch. */
const IN_IT = MM;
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
/** How high a pull-out's front is under the door when nothing beside it says: a starting value. It is never more than half the cabinet. */
const PULL_OUT = 18 * IN;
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

/** How high over a corner upper's bottom the line between a pull-out's front and the door over it goes: level with the top of the microwave or
 * hood beside it, or with the bottom of a cabinet hung higher beside it, when that is in the cabinet's middle third, so the line runs on. Else a
 * starting value. @param {Room} room @param {Cab[]} cabs @param {Corner} c @param {boolean} metric */
export function pullLine(room, cabs, c, metric) {
  const tops = (room.appliances ?? []).flatMap((a) => { const h = a.hood ? hoodBox(room, a) : null; return h && (h.wall === c.wall || h.wall === c.other) ? [h.z1 - c.bottom] : []; });
  const p0 = cornerAt(room.walls, c.wall, c.right)?.point(0, 0);
  const over = cabs.flatMap((cab) => {
    if (!p0 || kindOf(cab) !== "wall") return [];
    const f = footprint(cab);
    return [{ z: f.z0 - c.bottom, far: Math.min(...f.corners.map((p) => Math.hypot(...sub(p, p0)))) }];
  }).filter((x) => x.far <= c.reach + NARROWEST).sort((x, y) => x.far - y.far).map((x) => x.z);
  const level = [...tops, ...over].find((z) => z >= c.height / 3 - TOL && z <= (c.height * 2) / 3 + TOL);
  return level === undefined ? Math.floor((Math.min(PULL_OUT, c.height / 2) + 1e-9) / step(metric)) * step(metric) : tidy(level);
}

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
    /** @type {Stop[]} */
    const hoods = unseen(room, wall, z0, z1).map((u) => ({ name: u.name, at: far(u.from, u.to), spare: BESIDE }));
    for (const a of room.appliances ?? []) {
      const h = a.hood ? hoodBox(room, a) : null;
      const b = applianceBox(room, a)?.box;
      for (const x of [h && { ...h, name: a.hood?.microwave ? "the microwave" : "the hood" }, b && { ...b, name: a.name.toLowerCase() }]) {
        if (!x || x.z0 >= z1 - TOL || x.z1 <= z0 + TOL) continue;
        const at = onWall(x.poly, c.depth);
        if (at !== null) (x.z0 > TOL ? hoods : stops).push({ name: x.name, at, spare: BESIDE });
      }
    }
    stops.push(...hoods);
    /** @type {Cab[]} */
    const inWay = [];
    for (const cab of cabs) {
      const f = footprint(cab);
      if (f.z0 >= z1 - TOL || f.z1 <= z0 + TOL) continue;
      const at = onWall(f.corners, c.depth);
      if (at === null) continue;
      // Round the corner on the other wall it is that wall's, wherever it reaches here.
      if (at < least && kindOf(cab) === "wall") inWay.push(cab);
      else {
        const back = Math.min(...f.corners.map((p) => (p[0] - g.a[0]) * g.n[0] + (p[1] - g.a[1]) * g.n[1]));
        const along = Math.abs(cab.world.linear[0][0] * g.dir[0] + cab.world.linear[1][0] * g.dir[1]) > 0.9;
        stops.push({ name: cab.name, at, spare: 0, ...(along && kindOf(cab) === "wall" ? { row: /** @type {const} */ (true) } : {}), ...(cab.sideDepth && kindOf(cab) === "wall" && Math.abs(f.z0 - z0) <= TOL ? { deep: back + cab.sideDepth } : {}) });
      }
    }
    const stop = stops.reduce((a, b) => (b.at - b.spare < a.at - a.spare - TOL ? b : a));
    return { wall, inWay, stop: hoods.includes(stop) && stops.some((s) => s.row) ? { ...stop, row: /** @type {const} */ (true) } : stop };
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
 * @param {{ hinge?: "left" | "right" | null, fillers?: { left: number | null, right: number | null }, replace?: number | null, inside?: ("shelf" | "turntable" | "tray" | "pullout")[] | null, pull?: number | null }} [o] `inside`: what
 * is on each level, the bottom's first; `pull`: a pull-out on the bottom one, its front this high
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
  const inside = o.pull ? Array.from({ length: c.shelves + 1 }, (_, i) => (i ? o.inside?.[i] ?? "shelf" : /** @type {const} */ ("pullout"))) : o.inside;
  return {
    outline, wall: [false, false, true, true, false], front: { at: a, dir: /** @type {V2} */ ([(e[0] - a[0]) / width, (e[1] - a[1]) / width]), width },
    turn: { left: Math.PI / 4, right: Math.PI / 4 }, by: "upper", shelves: c.shelves, hinge: o.hinge ?? null,
    fillers: o.fillers ?? { left: null, right: null }, replace: o.replace ?? null, hang: { bottom: c.bottom, height: c.height, ...(c.open ? { open: /** @type {const} */ (true) } : {}), ...(o.pull ? { pull: o.pull } : {}) },
    ...(inside?.some((x) => x !== "shelf") ? { inside } : {}),
  };
}

/** A box in the model, on the floor. @param {number[]} min @param {number[]} max @returns {V2[]} */
const flat = (min, max) => [[min[0], min[1]], [max[0], min[1]], [max[0], max[1]], [min[0], max[1]]];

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
    if (gone.includes(cab.id)) continue;
    // Its box to the front of its sides, and each door as wide as it is: shut, two doors in a corner are nearer than the cabinets' edges.
    const open = cab.fronts?.length && cab.sideDepth ? cab.sideDepth : null;
    /** @type {Pick<Cab, "min" | "max">[]} */
    const boxes = open === null ? [cab] : [{ min: [cab.min[0], cab.max[1] - open, cab.min[2]], max: cab.max }, ...(cab.fronts ?? [])];
    for (const { min, max } of boxes) { const f = footprint({ ...cab, min, max }); add(cab.name, f.corners, f.z0, f.z1, 0); }
  }
  for (const w of [c.wall, c.other]) { const g = seg(room.walls, w); add(`wall ${w + 1}`, [g.a, g.b], z0, z1, 0); }
  return out;
}

/** The edge pulls on the uppers' shut doors: a door that meets one stops there. @param {Cab[]} cabs @param {Pick<Corner, "bottom" | "height">} c @param {number[]} [gone] @returns {Thing[]} */
export const pullThings = (cabs, c, gone = []) => cabs.flatMap((cab) => (gone.includes(cab.id) ? [] : (cab.pulls ?? []).flatMap(({ min, max }) => (min[2] < c.bottom + c.height - TOL && max[2] > c.bottom + TOL
  ? [{ name: `${cab.name}'s pull`, cab: cab.id, keep: 0, poly: flat(min, max) }] : []))));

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
          if (g <= 1e-9 && (!out.hits || deg < out.hits.degrees)) out = { ...out, hits: { name: t.name, degrees: deg, ...(t.cab === undefined ? {} : { cab: t.cab }) } };
        }
      }
    }
  }
  return out;
}

/** What a tray or a pull-out meets on its way straight out, or comes nearer to than its room: its name, or "". @param {{ x0: number, x1: number, out: number }} slide from `x0` to `x1` across the
 * front, `out` in front of it @param {{ at: V2, dir: V2 }} front @param {Thing[]} things in the room */
export function inTheSlide({ x0, x1, out }, front, things) {
  const [dx, dy] = front.dir;
  const p = (/** @type {number} */ x, /** @type {number} */ y) => /** @type {V2} */ ([front.at[0] + dx * x + dy * y, front.at[1] + dy * x - dx * y]);
  const way = [p(x0, 0), p(x1, 0), p(x1, out), p(x0, out)];
  return things.find((t) => between(way, t.poly) <= Math.max(t.keep - 1e-9, 1e-9))?.name ?? "";
}

/** Whether a door that does so is safe to cut: it meets nothing, and keeps its room from every appliance. @param {Swing} s */
export const clears = (s) => !s.hits && s.gap >= KEEP - 1e-9;

/**
 * The widest door that opens: the door as planned, or with a strip at its free end, a step wider each time, until it clears. Null when none of
 * at least NARROWEST does. `strip` is added to what is there. @param {Leaf} leaf @param {{ at: V2, dir: V2 }} front @param {Thing[]} things @param {boolean} metric
 * @param {number} [out] a pull-out's front as wide as the door is under it, and comes this far out: it must clear too
 * @returns {{ leaf: Leaf, strip: number, swing: Swing } | null}
 */
export function widestDoor(leaf, front, things, metric, out = 0) {
  const by = step(metric);
  const wide = leaf.x1 - leaf.x0;
  const whole = swing(leaf, front, things);
  const slides = (/** @type {Leaf} */ l) => !out || !inTheSlide({ x0: l.x0, x1: l.x1, out }, front, things);
  if (clears(whole) && slides(leaf)) return { leaf, strip: 0, swing: whole };
  // A narrowed door is cut to a whole step: the first strip takes the odd part.
  for (let w = Math.floor((wide + 1e-9) / by) * by; w >= NARROWEST - 1e-9; w -= by) {
    const l = leaf.hinge === "left" ? { ...leaf, x1: leaf.x0 + w } : { ...leaf, x0: leaf.x1 - w };
    const s = swing(l, front, things);
    if (clears(s) && slides(l)) return { leaf: l, strip: wide - w, swing: s };
  }
  return null;
}

/** The run of uppers that starts nearest a corner on either wall, or null: the one over a range, higher up, is further along. @param {Room} room @param {Pick<Corner, "wall" | "other" | "right">} c */
export function nearestUppers(room, c) {
  const corner = cornerAt(room.walls, c.wall, c.right)?.point(0, 0);
  if (!corner) return null;
  const off = (/** @type {Run} */ r) => { const g = seg(room.walls, /** @type {number} */ (r.wall)); return Math.hypot(...sub(g.a, corner)) <= TOL ? r.from : g.len - r.to; };
  return room.runs.filter((r) => r.kind === "wall" && (r.wall === c.wall || r.wall === c.other)).sort((a, b) => off(a) - off(b))[0] ?? null;
}

/** The numbers an upper in a corner starts from: the uppers already beside it, else the project's (`uppers`). In line with the upper it comes to, when it
 * comes to one. A run's own depth has its doors in it, and says nothing here. @param {Room} room @param {Cab[]} cabs @param {Pick<Corner, "wall" | "other" | "right">} at
 * @param {{ depth: number, height: number, bottom: number }} uppers @param {boolean} metric */
export function likeBeside(room, cabs, at, uppers, metric) {
  const { height, bottom } = nearestUppers(room, at) ?? uppers;
  const stops = cornerFit(room, cabs, { ...at, depth: uppers.depth, height, bottom }, metric)?.sides.map((s) => s.stop) ?? [];
  return { depth: stops.find((s) => s.deep)?.deep ?? uppers.depth, height, bottom };
}

/** What the model holds besides its cabinets and the room, each as a person would pick it up: the whole component a solid is in, else the solid.
 * @param {{ id: number, kind: string, name?: string | null, label: string, parent?: number | null, tag?: string | null }[]} nodes @param {{ id: number, name?: string | null, parent?: number | null, visible: boolean, tag?: string | null, min: number[], max: number[] }[]} solids
 * @param {Set<number | null>} ours the top of the model that is the room's, a cabinet's or a filler's @param {string[]} tags and what is on these is left out @returns {Piece[]} */
export function piecesOf(nodes, solids, ours, tags) {
  const byNode = new Map(nodes.map((n) => [n.id, n]));
  /** @type {Map<string, Piece>} */
  const out = new Map();
  for (const s of solids) {
    if (!s.visible) continue;
    let [skip, whole] = [tags.includes(s.tag ?? ""), /** @type {(typeof nodes)[number] | null} */ (null)];
    for (let up = s.parent, hops = 0; up != null && hops < 64; hops++) {
      const n = byNode.get(up);
      if (ours.has(up) || tags.includes(n?.tag ?? "")) skip = true;
      if (n?.kind === "instance") whole = n;
      up = n?.parent;
    }
    if (skip) continue;
    const held = byNode.get(/** @type {number} */ ((whole ?? s).parent));
    const key = whole ? `n${whole.id}` : `s${s.id}`;
    const had = out.get(key);
    const box = { min: [s.min[0], s.min[1], s.min[2]], max: [s.max[0], s.max[1], s.max[2]] };
    if (had) had.boxes.push(box);
    else out.set(key, { kind: whole ? "instance" : "solid", id: whole?.id ?? s.id, name: (whole ? whole.name ?? whole.label : s.name) || "A part", ...(held ? { inside: held.name ?? held.label } : {}), boxes: [box] });
  }
  return [...out.values()];
}

/** The pieces that stand where a corner upper hangs, its shut door with it: the trim, say, of an upper it took the place of. Touching it is not
 * in it. @param {Filler} f @param {Piece[]} pieces @returns {Piece[]} */
export function inItsPlace(f, pieces) {
  if (f.bottom === undefined) return [];
  const [dx, dy] = f.dir;
  const far = /** @type {V2} */ ([f.at[0] + dx * f.width, f.at[1] + dy * f.width]);
  const out = (/** @type {V2} */ p) => /** @type {V2} */ ([p[0] + dy * f.proud, p[1] - dx * f.proud]);
  const shapes = [f.outline, ...(f.open ? [] : [[f.at, far, out(far), out(f.at)]])];
  const [z0, z1] = [f.bottom, f.height];
  return pieces.filter((p) => p.boxes.some(({ min, max }) => min[2] < z1 - IN_IT && max[2] > z0 + IN_IT && shapes.some((s) => overlaps(flat(min, max), s, IN_IT))));
}

/** The cabinets that hang where a corner upper goes, which it takes the place of. @param {Room} room @param {Cab[]} cabs @param {Corner} c @returns {Cab[]} */
export function inPlace(room, cabs, c) {
  const b = cornerBox(room.walls, { ...c, wrap: undefined });
  if (!b) return [];
  return cabs.filter((cab) => {
    const f = footprint(cab);
    return kindOf(cab) === "wall" && f.z0 < b.z1 - TOL && f.z1 > b.z0 + TOL && overlaps(b.poly, f.corners);
  });
}

/** A length read back from the model without the micrometre it was kept to, when it was a sixty-fourth or a tenth of a millimetre. @param {number} v */
const tidy = (v) => [IN / 64, MM / 10].map((s) => Math.round(v / s) * s).find((x) => Math.abs(x - v) < 2e-6) ?? v;

/** The corner a hung cabinet stands in, read from where it stands, or null when no corner of the room's is there.
 * @param {Room} room @param {import("./voidspace.js").Filler} f @returns {Corner | null} */
export function cornerOf(room, f) {
  if (f.outline.length !== 5 || f.bottom === undefined || f.tall === undefined) return null;
  const o = f.outline;
  const long = (/** @type {V2} */ a, /** @type {V2} */ b) => Math.hypot(...sub(a, b));
  for (let wall = 0; wall < wallCount(room.walls); wall++) for (const right of [false, true]) {
    const at = cornerAt(room.walls, wall, right);
    if (!at || long(at.point(0, 0), o[3]) > TOL) continue;
    const c = { wall, other: at.other, right, reach: tidy(long(o[3], o[4])), depth: tidy(long(o[0], o[4])), bottom: tidy(f.bottom), height: tidy(f.tall), shelves: f.shelves, open: !!f.open };
    const ask = cornerAsk(room, c);
    if (ask && ask.outline.every((p, i) => long(p, o[i]) <= TOL)) return c;
  }
  return null;
}

/** Where a corner upper's backs lie on its two walls, from each wall's left end as you face it, for its studs (survey.js). @param {Room} room @param {Corner} c */
export const backsOn = (room, c) => [{ wall: c.wall, right: c.right }, { wall: c.other, right: !c.right }].map(({ wall, right }) => {
  const { len } = seg(room.walls, wall);
  return right ? { wall, from: len - c.reach, to: len } : { wall, from: 0, to: c.reach };
});

/** Whether two corners are the same one, read from either wall; a Lazy Susan base's place is no upper's. @param {Corner} a @param {Pick<Corner, "wall" | "other">} b */
export const sameCorner = (a, b) => !a.turn && ((a.wall === b.wall && a.other === b.other) || (a.wall === b.other && a.other === b.wall));

/** The room with this corner free: what is planned or kept there is not in the way of itself. @param {Room} room @param {Pick<Corner, "wall" | "other">} c @returns {Room} */
export const without = (room, c) => (room.corners?.some((x) => sameCorner(x, c)) ? { ...room, corners: room.corners.filter((x) => !sameCorner(x, c)) } : room);

/** The corner upper's place as the room keeps it: where it is and how big, nothing to draw. @param {Corner} c @returns {Corner} */
const place = ({ wrap: _w, turn: _t, ...c }) => ({ ...c, cut: true });

/**
 * The room once a corner upper stands in it: its place kept, the runs on its two walls cut back to it (or grown to it, when it was larger), the
 * ones with nothing left of them gone, and an empty run where a cabinet still fits beside it, up to the window or whatever stops it.
 * `fill`: an empty run beside it to fill, or null. @param {Room} room @param {Cab[]} cabs the cabinets that stay @param {Corner} c @param {Fit | null} fit
 * @returns {{ room: Room, fill: string | null }}
 */
export function roomAfter(room, cabs, c, fit) {
  const box = cornerBox(room.walls, { ...c, wrap: undefined });
  if (!box) return { room, fill: null };
  const was = (room.corners ?? []).find((x) => x.cut && sameCorner(x, c));
  const before = was ? cornerBox(room.walls, was)?.spans ?? [] : [];
  const corners = [...(without(room, c).corners ?? []), place(c)];
  const { byRun } = membership(room, cabs);
  const held = (/** @type {Run} */ r) => (byRun.get(r.id) ?? []).length > 0;
  const [z0, z1] = [c.bottom, c.bottom + c.height];
  /** @type {string | null} */
  let fill = null;
  const runs = room.runs.flatMap((r) => {
    const span = box.spans.find((s) => s.wall === r.wall);
    if (!span || r.kind !== "wall" || r.bottom >= z1 - TOL || r.bottom + r.height <= z0 + TOL) return [r];
    const low = span.from <= TOL;
    const old = before.find((s) => s.wall === r.wall);
    const grown = old && Math.abs(low ? r.from - old.to : r.to - old.from) <= TOL;
    if (!grown && (r.from >= span.to - TOL || r.to <= span.from + TOL)) return [r];
    const now = low ? { ...r, from: span.to } : { ...r, to: span.from };
    if (now.to - now.from < (held(r) ? TOL : SMALLEST)) return [];
    if (!held(r)) fill ??= r.id;
    return [now];
  });
  for (const side of fit?.sides ?? []) {
    const rest = side.stop.at - side.stop.spare - c.reach;
    const span = box.spans.find((s) => s.wall === side.wall);
    // Only up to a thing that stops it near: a long empty wall is the person's to fill.
    if (!span || rest < SMALLEST || rest > WIDEST + SMALLEST) continue;
    const [from, to] = span.from <= TOL ? [span.to, span.to + rest] : [span.from - rest, span.from];
    if (runs.some((r) => r.wall === side.wall && r.kind !== "base" && r.from < to - TOL && r.to > from + TOL && r.bottom < z1 - TOL && r.bottom + r.height > z0 + TOL)) continue;
    const id = nextRunId(runs);
    runs.push({ id, wall: side.wall, from, to, kind: "wall", depth: c.depth, height: c.height, bottom: c.bottom });
    fill ??= id;
  }
  return { room: { ...room, corners, runs }, fill };
}

/** The room with a place kept for each corner upper that hangs in it and for none that is gone; the same room when it is so already.
 * @param {Room} room @param {Corner[]} hung where they stand */
export function keepCorners(room, hung) {
  const { corners = [], ...rest } = room;
  const same = corners.filter((c) => c.cut).length === hung.length && hung.every((h) => corners.some((c) => c.cut && isPlace(c, h)));
  if (same) return room;
  const kept = [...corners.filter((c) => !c.cut && !hung.some((h) => sameCorner(c, h))), ...hung.map(place)];
  return kept.length ? { ...rest, corners: kept } : rest;
}
/** Whether a kept place is this corner upper's, from either wall. @param {Corner} a @param {Corner} b */
export const isPlace = (a, b) => sameCorner(a, b) && [a.reach - b.reach, a.depth - b.depth, a.bottom - b.bottom, a.height - b.height].every((v) => Math.abs(v) <= TOL);

/** The square corner a point on the floor is in, within `REACH` and a half of both its walls, or null. @param {Room} room @param {V2} p @returns {Pick<Corner, "wall" | "other" | "right"> | null} */
export function cornerNear(room, p) {
  /** @type {{ d: number, c: Pick<Corner, "wall" | "other" | "right"> } | null} */
  let best = null;
  for (let wall = 0; wall < wallCount(room.walls); wall++) {
    const at = cornerAt(room.walls, wall, true);
    if (!at) continue;
    const [o, x, y] = [at.point(0, 0), at.point(1, 0), at.point(0, 1)];
    const q = sub(p, o);
    const [u, v] = [x, y].map((e) => { const d = sub(e, o); return q[0] * d[0] + q[1] * d[1]; });
    if (u < -TOL || v < -TOL || Math.max(u, v) > REACH * 1.5) continue;
    if (!best || Math.hypot(u, v) < best.d) best = { d: Math.hypot(u, v), c: { wall, other: at.other, right: true } };
  }
  return best && best.c;
}
