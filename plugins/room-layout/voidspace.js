// @ts-check
// The space under a click, as a shape a cabinet can be cut to: between the walls and what stands on either side, behind a straight
// front. Pure. For each front that could close it (across a corner, in line with a neighbour's front, or flush with a neighbour's end)
// the largest space with no inward corner is taken that holds the click: it starts as everything behind that front, and each wall and
// each neighbour in it, nearest first, cuts it back along its own line. So what comes out never reaches into anything, whatever the room.
// A front that leaves a side open, has no room to stand at, or is crossed by a doorway is not offered.
import { applianceBox, footprint, halfPieces, kindOf, membership, overlaps, runRect, seg, segs, wallCount } from "./room.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").V2} V2 */
/** What stands beside a space: its outline anticlockwise, and its front as someone facing it sees it (null: a half wall). `solid`: a half wall, scribed to as a wall is.
 * `top`: how high a base cabinet's top is above the floor; none for anything else.
 * @typedef {{ name: string, poly: V2[], front: { left: V2, right: V2, out: V2 } | null, solid: boolean, top?: number }} Beside */
/** A filler in the model, as the Cabinet generator lists it. @typedef {{ id: number, name: string, by: string, outline: V2[], wall: boolean[], width: number, at: V2, dir: V2,
 *   turn: { left: number, right: number }, fillers: { left: number | null, right: number | null }, shelves: number, hinge: "left" | "right" | null,
 *   height: number, proud: number, bottom?: number, tall?: number, open?: boolean, leaves?: import("./cornerfit.js").Leaf[] }} Filler `height` its top above the floor, `proud` how far its doors stand in front of its box, `bottom` its bottom above the floor when it hangs, and then `tall` its height, `open` its front without doors, `leaves` its doors as they swing */
/** A space to fill: its outline anticlockwise from its front's left end, which edges are walls, the opening in its front, how the fronts
 * beside it turn in, how the front was chosen (`by`) and the words for it. `top`: how high the base cabinets beside it are, when they are all one height.
 * @typedef {{ outline: V2[], wall: boolean[], front: { at: V2, dir: V2, width: number }, turn: { left: number, right: number }, by: "corner" | "line" | "end", words: string, top?: number }} Space */

const IN = 0.0254;
/** What the Cabinet generator calls a filler's bottom (voidbox.js VOID_BOTTOM): it tells one from a square cabinet. */
export const VOID_BOTTOM = "Void bottom";
/** How far from the click a space is looked for, and how far off a neighbour still counts. A limit on the search, not a size. */
const REACH = 120 * IN;
/** The narrowest opening offered: the Cabinet generator says what a door needs. */
const LEAST_FRONT = 6 * IN;
/** Two things this near are touching. */
const TOUCH = 0.0002;
/** Tops this near are one height: the countertop lies on both. */
const LEVEL = 0.001;
/** What stands this close in front of a front shuts it there. */
const SHUTS = 1.5 * IN;
/** A front's shut end shorter than this is cut off square instead. */
const LEAST_BLIND = 4 * IN;
/** An edge shorter than this takes no upright: the corner is cut off. */
const LEAST_EDGE = 3 * IN;
/** What is open along a side and narrower than this is no way in: the air behind an appliance that stands off its wall. */
const SLOT = 3 * IN;
/** Room to stand at a front. */
const STAND = 12 * IN;
/** A front across a corner is offered from this angle to its neighbours: nearer in line, it is in line. */
const ACROSS = Math.sin((10 * Math.PI) / 180);
/** How near a front must come to the corner it is taken from. */
const NEAR = IN;
/** The deepest space offered: as deep as a 4 ft sheet is wide. Past that it is floor, not a corner. */
const DEEPEST = 48 * IN;
/** A side with nothing against it here is still shut when something stands this near behind it: a pocket, not the floor. */
const POCKET = 24 * IN;
/** The most fronts offered. */
export const MOST_FRONTS = 3;

/** @param {V2} a @param {V2} b @returns {V2} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** @param {V2} a @param {V2} b @param {number} k @returns {V2} */
const along = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
/** @param {V2} a @param {V2} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** @param {V2} a @param {V2} b */
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** @param {V2} a @returns {V2} */
const unit = (a) => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
/** @param {V2[]} p */
const area = (p) => p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0) / 2;
/** @param {V2[]} p @returns {V2[]} */
const round = (p) => (area(p) < 0 ? [...p].reverse() : p);
/** @param {V2[]} p @returns {V2} */
export const middle = (p) => {
  const a = area(p) * 6;
  const c = p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; const k = cross(q, r); return [s[0] + (q[0] + r[0]) * k, s[1] + (q[1] + r[1]) * k]; }, [0, 0]);
  return [c[0] / a, c[1] / a];
};
/** @param {V2[]} p @param {V2} x */
const holds = (p, x) => p.every((a, i) => cross(sub(p[(i + 1) % p.length], a), sub(x, a)) >= 0);

/** Whether a filler hangs on the wall: an upper across a corner, nothing to the floor, its spaces or its tops. @param {Filler} f */
export const hangs = (f) => f.bottom !== undefined;

/** What stands on the floor beside a space: cabinets, appliances, runs still empty, half walls and the other fillers.
 * @param {Room} room @param {Cab[]} cabs @param {Filler[]} fillers @returns {Beside[]} */
export function besideOf(room, cabs, fillers = []) {
  /** @type {Beside[]} */
  const out = [];
  for (const c of cabs) {
    if (kindOf(c) === "wall") continue;
    // Its doors stand in front of its box: a front lines up with the box, where its sides start. A cabinet's own axes may start anywhere
    // (one made beside another has its neighbour's), so that is read from its sides, never from a zero. With no sides to read, its doors.
    const face = c.sideDepth ? c.max[1] - c.sideDepth : c.min[1];
    const p = footprint(face > c.min[1] && face < c.min[1] + 3 * IN ? { ...c, min: [c.min[0], face, c.min[2]] } : c).corners;
    out.push({ name: c.name, poly: round(p), front: { left: p[0], right: p[1], out: unit(sub(p[0], p[3])) }, solid: false, ...(kindOf(c) === "base" ? { top: c.world.translation[2] + c.max[2] } : {}) });
  }
  const taken = membership(room, cabs).byRun;
  for (const a of room.appliances ?? []) {
    const box = applianceBox(room, a);
    if (!box || box.box.z0 > STAND) continue;
    out.push(onWall(a.name, box.space.poly));
  }
  for (const r of room.runs) {
    if (r.kind === "wall" || (taken.get(r.id) ?? []).length || (room.appliances ?? []).some((a) => a.run === r.id)) continue;
    out.push(onWall(`run ${r.id}`, runRect(room, r)));
  }
  for (const h of halfPieces(room)) out.push({ name: `half wall H${h.half}`, poly: round(h.poly), front: null, solid: true });
  for (const f of fillers) {
    if (hangs(f)) continue;
    const right = along(f.at, f.dir, f.width);
    out.push({ name: f.name, poly: round(f.outline), front: { left: f.at, right, out: [f.dir[1], -f.dir[0]] }, solid: false });
  }
  return out;
}
/** @param {string} name @param {V2[]} p from its back's one end to the other, then its front @returns {Beside} */
function onWall(name, p) {
  const out = unit(sub(p[3], p[0]));
  // Facing it, left is the end a quarter turn on from the way it faces.
  const [a, b] = dot(sub(p[2], p[3]), [-out[1], out[0]]) < 0 ? [p[2], p[3]] : [p[3], p[2]];
  return { name, poly: round(p), front: { left: b, right: a, out }, solid: false };
}

/** A front to try: a line with the space on its left, and the corners its opening starts or ends at (`both`: it runs from one to the other).
 * @typedef {{ q: V2, d: V2, by: Space["by"], words: string, ends: V2[], both: boolean }} Try */
/** A space while it is cut back: each corner, and whose the edge from it is: a wall by its place in the list, then what stands beside by its place after the
 * walls, the front, or nobody yet. @typedef {{ p: V2[], who: (number | null)[] }} Shape */
const FRONT = -1;

/** The part of a shape to the left of a line. @param {Shape} s @param {V2} q @param {V2} d @param {number} who @returns {Shape} */
function cutBack(s, q, d, who) {
  /** @type {Shape} */
  const out = { p: [], who: [] };
  const off = s.p.map((a) => cross(d, sub(a, q)));
  s.p.forEach((a, i) => {
    const j = (i + 1) % s.p.length;
    const b = s.p[j];
    const [x, y] = [off[i], off[j]];
    if (x >= -1e-9) {
      out.p.push(a);
      out.who.push(x <= 1e-9 && y < -1e-9 ? who : s.who[i]);
    }
    if ((x > 1e-9 && y < -1e-9) || (x < -1e-9 && y > 1e-9)) {
      out.p.push(along(a, sub(b, a), x / (x - y)));
      out.who.push(x > 0 ? who : s.who[i]);
    }
  });
  const keep = out.p.map((a, i) => Math.hypot(...sub(a, out.p[(i + 1) % out.p.length])) > 1e-7);
  return { p: out.p.filter((_, i) => keep[i]), who: out.who.filter((_, i) => keep[i]) };
}

/** How much of a segment is inside a shape by more than a touch. @param {V2[]} p @param {V2} a @param {V2} b */
function within(p, a, b) {
  let [lo, hi] = [0, 1];
  for (let i = 0; i < p.length; i++) {
    const d = unit(sub(p[(i + 1) % p.length], p[i]));
    const x = cross(d, sub(a, p[i])) - TOUCH;
    const y = cross(d, sub(b, p[i])) - TOUCH;
    if (x < 0 && y < 0) return 0;
    if (x < 0) lo = Math.max(lo, x / (x - y));
    if (y < 0) hi = Math.min(hi, x / (x - y));
  }
  return Math.max(0, hi - lo) * Math.hypot(...sub(b, a));
}

/** How long a shape's front is. @param {Shape} s */
const frontOf = (s) => {
  const i = s.who.indexOf(FRONT);
  return i < 0 ? 0 : Math.hypot(...sub(s.p[(i + 1) % s.p.length], s.p[i]));
};

/**
 * The largest space behind a front that holds the click and nothing else. Null when a side stays open or something is in the way.
 * @param {V2} seed @param {{ q: V2, d: V2 }} front the space on its left
 * @param {{ a: V2, b: V2, i: number }[]} walls each with the room on its left, nearest first @param {Beside[]} list nearest first @returns {Shape | null}
 */
function grow(seed, front, walls, list) {
  const r = REACH;
  /** @type {Shape} */
  let s = { p: [[seed[0] - r, seed[1] - r], [seed[0] + r, seed[1] - r], [seed[0] + r, seed[1] + r], [seed[0] - r, seed[1] + r]], who: [null, null, null, null] };
  s = cutBack(s, front.q, front.d, FRONT);
  for (const w of walls) {
    if (within(s.p, w.a, w.b) <= TOUCH) continue;
    const d = unit(sub(w.b, w.a));
    if (cross(d, sub(seed, w.a)) <= TOUCH) return null;
    s = cutBack(s, w.a, d, w.i);
    if (frontOf(s) < LEAST_FRONT) return null;
  }
  for (const [k, b] of list.entries()) {
    if (!overlaps(s.p, b.poly, TOUCH)) continue;
    /** @type {Shape | null} */
    let best = null;
    b.poly.forEach((a, i) => {
      // The space on the left of the neighbour's side: the other way round it.
      const d = unit(sub(a, b.poly[(i + 1) % b.poly.length]));
      if (cross(d, sub(seed, a)) <= TOUCH) return;
      const next = cutBack(s, a, d, walls.length + k);
      if (frontOf(next) >= LEAST_FRONT && (!best || area(next.p) > area(best.p))) best = next;
    });
    if (!best) return null;
    s = best;
  }
  return s.who.includes(null) ? null : s;
}

/** The stretches of a front that something stands in front of. @param {V2} q @param {V2} d @param {V2[][]} polys @returns {[number, number][]} */
function shutBy(q, d, polys) {
  const out = /** @type {[number, number][]} */ ([]);
  const n = /** @type {V2} */ ([d[1], -d[0]]);
  for (const p of polys) {
    // Clipped to the strip just in front of the line.
    let s = /** @type {Shape} */ ({ p, who: p.map(() => 0) });
    s = cutBack(s, along(q, n, SHUTS), d, 0);
    s = cutBack(s, along(q, n, TOUCH), /** @type {V2} */ ([-d[0], -d[1]]), 0);
    if (s.p.length < 3) continue;
    const xs = s.p.map((a) => dot(sub(a, q), d));
    out.push([Math.min(...xs), Math.max(...xs)]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * The spaces a click is in, best first, or the one line that says why there is none.
 * @param {Room} room @param {Beside[]} beside @param {V2} seed
 * @returns {{ spaces: Space[], error: string }}
 */
export function spacesAt(room, beside, seed) {
  /** @param {string} error */
  const none = (error) => ({ spaces: [], error });
  if (!wallCount(room.walls)) return none("Draw the walls first: a filler is cut to them.");
  const on = beside.find((b) => holds(b.poly, seed));
  if (on) return none(`${on.name[0].toUpperCase()}${on.name.slice(1)} stands here. Click the empty space beside it.`);
  const far = (/** @type {V2} */ a, /** @type {V2} */ b) => {
    const v = sub(b, a);
    const k = Math.max(0, Math.min(1, dot(sub(seed, a), v) / dot(v, v)));
    return Math.hypot(...sub(seed, along(a, v, k)));
  };
  const walls = segs(room.walls)
    .map((g) => ({ ...(cross(g.dir, g.n) > 0 ? { a: g.a, b: g.b } : { a: g.b, b: g.a }) }))
    .map((w) => ({ ...w, off: far(w.a, w.b) })).filter((w) => w.off < REACH).sort((a, b) => a.off - b.off).map((w, i) => ({ a: w.a, b: w.b, i }));
  const list = beside.map((b) => ({ b, off: Math.min(...b.poly.map((a, i) => far(a, b.poly[(i + 1) % b.poly.length]))) })).filter((x) => x.off < REACH).sort((a, b) => a.off - b.off).map((x) => x.b);
  const fronts = list.filter((b) => b.front);
  if (!fronts.length) return none("Nothing stands beside this space. Place a cabinet or draw a run on each side of it, then click again.");

  /** The fronts to try, each with the corners its opening starts or ends at. @type {Try[]} */
  const tries = [];
  /** @param {V2} q @param {V2} d a line, either way @param {Space["by"]} by @param {string} words @param {V2[]} ends @param {boolean} both */
  const offer = (q, d, by, words, ends, both) => {
    const side = cross(d, sub(seed, q));
    if (Math.abs(side) > IN) tries.push({ q, d: side > 0 ? d : [-d[0], -d[1]], by, words, ends, both });
  };
  for (const b of fronts) {
    const f = /** @type {NonNullable<Beside["front"]>} */ (b.front);
    offer(f.left, unit(sub(f.right, f.left)), "line", `In line with ${b.name}`, [f.left, f.right], false);
    for (const c of [f.left, f.right]) offer(c, f.out, "end", `Flush with the end of ${b.name}`, [c], false);
  }
  for (let i = 0; i < fronts.length; i++) for (let j = i + 1; j < fronts.length; j++) {
    const [f, g] = [fronts[i], fronts[j]].map((x) => /** @type {NonNullable<Beside["front"]>} */ (x.front));
    for (const a of [f.left, f.right]) for (const b of [g.left, g.right]) {
      const v = sub(b, a);
      if (Math.hypot(...v) < LEAST_FRONT) continue;
      const d = unit(v);
      if ([f.out, g.out].some((o) => Math.min(Math.abs(dot(d, o)), Math.abs(cross(d, o))) < ACROSS)) continue;
      offer(a, d, "corner", `Across the corner from ${fronts[i].name} to ${fronts[j].name}`, [a, b], true);
    }
  }

  let door = "";
  /** @type {(Space & { size: number })[]} */
  const found = [];
  for (const t of tries) {
    const s = grow(seed, t, walls, list);
    if (!s) continue;
    const space = spaceOf(s, t, seed, walls, list);
    if (!space) continue;
    const way = doorIn(room, space);
    if (way) { door = way; continue; }
    if (!found.some((x) => sameSpace(x, space))) found.push({ ...space, size: area(space.outline) });
  }
  if (!found.length) return none(door || "This space is open on a side. Place a cabinet or draw a run on each side of it, then click again.");
  found.sort((a, b) => Number(b.by === "corner") - Number(a.by === "corner") || b.size - a.size);
  return { spaces: found.slice(0, MOST_FRONTS).map(({ size: _, ...x }) => x), error: "" };
}

/** A grown shape as a space: its front found and opened where nothing shuts it, its small edges cut off. Null when its front is no way in.
 * @param {Shape} shape @param {Try} t @param {V2} seed @param {{ a: V2, b: V2, i: number }[]} walls @param {Beside[]} list @returns {Space | null} */
function spaceOf(shape, t, seed, walls, list) {
  let s = shape;
  for (let guard = 0; guard < 3; guard++) {
    const k = s.who.indexOf(FRONT);
    const q = s.p[k];
    const end = s.p[(k + 1) % s.p.length];
    const d = unit(sub(end, q));
    const len = Math.hypot(...sub(end, q));
    const out = /** @type {V2} */ ([d[1], -d[0]]);
    /** @type {[number, number, number][]} */
    const shut = list.flatMap((b, i) => shutBy(q, d, [b.poly]).map(([a, z]) => /** @type {[number, number, number]} */ ([a, z, walls.length + i])));
    let [from, to] = [0, len];
    let [whoL, whoR] = [s.who[(k + s.p.length - 1) % s.p.length], s.who[(k + 1) % s.p.length]];
    for (const [a, z, who] of shut.sort((x, y) => x[0] - y[0])) {
      if (z <= TOUCH || a >= len - TOUCH) continue;
      // What is open on the wider side of it.
      if (a - from > to - z) { if (a < to) [to, whoR] = [a, who]; } else if (z > from) [from, whoL] = [z, who];
    }
    if (to - from < LEAST_FRONT || Math.max(...s.p.map((a) => -dot(sub(a, q), out))) > DEEPEST) return null;
    const met = t.ends.filter((c) => Math.min(...[from, to].map((x) => Math.hypot(...sub(c, along(q, d, x))))) <= NEAR).length;
    if (met < (t.both ? 2 : 1)) return null;
    // A shut end too short for a panel: the space stops there, square to its front.
    if (from > TOUCH && from < LEAST_BLIND) { s = cutBack(s, along(q, d, from), /** @type {V2} */ ([-out[0] * -1, -out[1] * -1]), /** @type {number} */ (whoL)); if (s.who.includes(FRONT)) continue; return null; }
    if (len - to > TOUCH && len - to < LEAST_BLIND) { s = cutBack(s, along(q, d, to), /** @type {V2} */ ([-out[0], -out[1]]), /** @type {number} */ (whoR)); if (s.who.includes(FRONT)) continue; return null; }
    const stand = along(along(q, d, (from + to) / 2), out, STAND);
    if (list.some((b) => holds(b.poly, stand)) || walls.some((w) => cross(sub(w.b, w.a), sub(stand, w.a)) < 0 && within([along(stand, d, -TOUCH * 4), along(along(q, d, (from + to) / 2), d, -TOUCH * 4), along(along(q, d, (from + to) / 2), d, TOUCH * 4), along(stand, d, TOUCH * 4)], w.a, w.b) > 0)) return null;
    if (list.some((b) => b.front && blocks(s.p, b.front)) || !shutIn(s, walls, list)) return null;
    const turned = { p: [...s.p.slice(k), ...s.p.slice(0, k)], who: [...s.who.slice(k), ...s.who.slice(0, k)] };
    const cut = cutCorners(turned);
    if (!cut || !holds(cut.p, seed)) return null;
    /** How the front at one end turns in toward this one. @param {number | null} who */
    const turn = (who) => {
      const b = who === null || who < walls.length ? null : list[who - walls.length];
      if (!b?.front || Math.max(...b.poly.map((a) => dot(sub(a, q), out))) < IN / 2) return 0;
      return Math.acos(Math.max(-1, Math.min(1, dot(b.front.out, out))));
    };
    const isWall = (/** @type {number | null} */ who) => who !== null && who >= 0 && (who < walls.length || list[who - walls.length].solid);
    const at = along(q, d, from);
    // As high as the base cabinets against it, when they agree: one countertop goes over them all.
    const tops = [...new Set([whoL, whoR, ...cut.who])].flatMap((who) => (who === null || who < walls.length ? [] : list[who - walls.length].top ?? []));
    const level = tops.length && Math.max(...tops) - Math.min(...tops) <= LEVEL ? { top: tops[0] } : {};
    return { outline: cut.p, wall: cut.who.map(isWall), front: { at: from > TOUCH ? at : cut.p[0], dir: d, width: to - from }, turn: { left: turn(whoL), right: turn(whoR) }, by: t.by, words: t.words, ...level };
  }
  return null;
}

/** Whether every side of a space but its front has a wall or a neighbour against it, or close behind it, all along but a slot: an edge is cut
 * on its owner's line, which goes on past where the owner ends. @param {Shape} s @param {{ a: V2, b: V2 }[]} walls @param {Beside[]} list */
function shutIn(s, walls, list) {
  const sides = [...walls.map((w) => [w.a, w.b]), ...list.flatMap((b) => b.poly.map((a, i) => [a, b.poly[(i + 1) % b.poly.length]]))];
  return s.p.every((a, i) => {
    if (s.who[i] === FRONT) return true;
    const v = sub(s.p[(i + 1) % s.p.length], a);
    const l = Math.hypot(...v);
    const d = unit(v);
    const out = /** @type {V2} */ ([d[1], -d[0]]);
    const shut = (/** @type {V2} */ x) => sides.some(([p, q]) => {
      // How far out from here this side is, where a line square to the edge meets it.
      const e = sub(q, p);
      const den = cross(out, e);
      if (Math.abs(den) < 1e-9) return false;
      const far = cross(sub(p, x), e) / den;
      const on = cross(sub(p, x), out) / den;
      return far > -NEAR && far < POCKET && on >= -1e-6 && on <= 1 + 1e-6;
    });
    /** How much of it is open, looked at every `step`. @param {number} step */
    const open = (step) => {
      const n = Math.max(1, Math.ceil(l / step));
      return (Array.from({ length: n }, (_, k) => along(a, v, (k + 0.5) / n)).filter((x) => !shut(x)).length * l) / n;
    };
    // Closer only where the first look finds an opening: this runs as the cursor moves.
    return open(2 * IN) === 0 || open(IN / 8) < SLOT;
  });
}

/** Whether a space stands in front of a neighbour's doors: in the first foot in front of its front, an inch in from its ends.
 * @param {V2[]} p @param {NonNullable<Beside["front"]>} f */
function blocks(p, f) {
  const d = unit(sub(f.right, f.left));
  const [a, b] = [along(f.left, d, NEAR), along(f.right, d, -NEAR)];
  return dot(sub(b, a), d) > 0 && overlaps(p, [along(a, f.out, NEAR), along(b, f.out, NEAR), along(b, f.out, STAND), along(a, f.out, STAND)], TOUCH);
}

/** A shape whose every edge behind the front takes an upright: at a shorter one the corner is cut off, whichever way loses less.
 * @param {Shape} s its front first @returns {Shape | null} */
function cutCorners(s) {
  let { p, who } = s;
  for (let guard = 0; guard < 12; guard++) {
    const i = p.findIndex((a, k) => k > 0 && Math.hypot(...sub(p[(k + 1) % p.length], a)) < LEAST_EDGE);
    if (i < 0) return p.length >= 3 ? { p, who } : null;
    if (p.length <= 3) return null;
    // Either end of the short edge goes, never an end of the front.
    const drops = [i, (i + 1) % p.length].filter((k) => k > 1).map((k) => ({ k, p: p.filter((_, j) => j !== k) }));
    if (!drops.length) return null;
    const best = drops.sort((a, b) => area(b.p) - area(a.p))[0];
    // The edge that now runs past the corner is whoever's wall it touches: a wall's gap is the larger.
    const [gone, kept] = [who[best.k], who[(best.k + p.length - 1) % p.length]];
    who = who.filter((_, j) => j !== best.k);
    if (gone !== null && kept !== null) who[best.k - 1] = Math.min(gone, kept);
    p = best.p;
  }
  return null;
}

/** The line for a doorway or walkway in a wall a space stands against, or "". @param {Room} room @param {Space} s */
function doorIn(room, s) {
  for (const o of room.openings) {
    if (o.kind === "window") continue;
    const g = seg(room.walls, o.wall);
    const a = along(along(g.a, g.dir, o.from), g.n, 2 * TOUCH);
    const b = along(along(g.a, g.dir, o.to), g.n, 2 * TOUCH);
    if (within(s.outline, a, b) > IN) return `A ${o.kind} opens into this space: leave it clear.`;
  }
  return "";
}

/** Whether two spaces are one, to half a millimetre. @param {Pick<Space, "outline" | "front" | "turn" | "wall">} a @param {Pick<Space, "outline" | "front" | "turn" | "wall">} b */
export function sameSpace(a, b) {
  const near = (/** @type {V2} */ p, /** @type {V2} */ q) => Math.hypot(...sub(p, q)) < 0.0005;
  return a.outline.length === b.outline.length && a.outline.every((p, i) => near(p, b.outline[i])) && a.wall.every((w, i) => w === b.wall[i]) && near(a.front.at, b.front.at) &&
    Math.abs(a.front.width - b.front.width) < 0.0005 && Math.abs(a.turn.left - b.turn.left) < 0.01 && Math.abs(a.turn.right - b.turn.right) < 0.01;
}

/** The space a filler stands in now, and whether it still fits it: read again from the middle of where it stands, with the front it was made
 * with, and is as high as the cabinets beside it. `top`: how high they are. @param {Room} room @param {Cab[]} cabs @param {Filler[]} fillers @param {Filler} f
 * @returns {{ fits: true, top?: number } | { fits: false, space: Space } | { fits: false, space: null, why: string }} */
export function refitOf(room, cabs, fillers, f) {
  const { spaces, error } = spacesAt(room, besideOf(room, cabs, fillers.filter((x) => x.id !== f.id)), middle(f.outline));
  const was = { outline: f.outline, wall: f.wall, front: { at: f.at, dir: f.dir, width: f.width }, turn: f.turn };
  const same = spaces.find((s) => sameSpace(s, was));
  if (same) return same.top !== undefined && Math.abs(same.top - f.height) > LEVEL ? { fits: false, space: same } : { fits: true, ...(same.top === undefined ? {} : { top: same.top }) };
  const mid = middle(f.outline);
  const off = (/** @type {Space} */ s) => Math.hypot(...sub(middle(s.outline), mid)) + (s.by === f.by ? 0 : 100);
  const space = [...spaces].sort((a, b) => off(a) - off(b))[0];
  return space ? { fits: false, space } : { fits: false, space: null, why: error };
}

/** The question the Cabinet generator is asked about a space. @param {Space} s @param {{ shelves?: number, hinge?: "left" | "right" | null, fillers?: { left: number | null, right: number | null }, replace?: number | null }} [o] */
export const askFor = (s, o = {}) => ({ outline: s.outline, wall: s.wall, front: s.front, turn: s.turn, by: s.by, ...(s.top === undefined ? {} : { top: s.top }), shelves: o.shelves ?? 1, hinge: o.hinge ?? null, fillers: o.fillers ?? { left: null, right: null }, replace: o.replace ?? null });

/**
 * The countertop over each filler: its space whole, to the walls, and out over its doors as the tops beside it go. Where a front beside it
 * turns, the edge runs from that top's corner to the next, so the slab goes round the corner in one line; a top already there (a bar) stops it.
 * @param {Room} room @param {Filler[]} fillers @param {{ poly: V2[], z0: number, z1: number }[]} slabs the other tops
 * @returns {{ name: string, poly: V2[], z0: number, z1: number }[]}
 */
export function fillerTops(room, fillers, slabs) {
  if (!room.top.on) return [];
  return fillers.filter((f) => !hangs(f)).map((f) => {
    const out = /** @type {V2} */ ([f.dir[1], -f.dir[0]]);
    const o = f.proud + room.top.overhang;
    const ends = [f.at, along(f.at, f.dir, f.width)];
    // In line or square to it, straight out; at an angle between, out as the neighbour's own top goes.
    const [a, b] = [f.turn.left, -f.turn.right].map((t, i) => {
      const angled = Math.abs(t) > 0.02 && Math.abs(t) < (80 * Math.PI) / 180;
      return along(ends[i], angled ? along([out[0] * Math.cos(t), out[1] * Math.cos(t)], f.dir, Math.sin(t)) : out, o);
    });
    const z0 = f.height;
    const z1 = z0 + room.top.thickness;
    /** @type {Shape} */
    let lip = { p: [a, b, ends[1], ends[0]], who: [0, 0, 0, 0] };
    for (const t of slabs) {
      if (t.z1 <= z0 + TOUCH || t.z0 >= z1 - TOUCH || !lip.p.length || !overlaps(lip.p, t.poly, TOUCH)) continue;
      const side = round(t.poly);
      lip = side.map((q, i) => cutBack(lip, q, unit(sub(q, side[(i + 1) % side.length])), 0)).sort((x, y) => (y.p.length > 2 ? area(y.p) : 0) - (x.p.length > 2 ? area(x.p) : 0))[0];
    }
    const off = (/** @type {V2} */ p) => dot(sub(p, f.at), out);
    const run = (/** @type {V2} */ p) => dot(sub(p, f.at), f.dir);
    const on = lip.p.filter((p) => Math.abs(off(p)) < 1e-6).map(run);
    const front = lip.p.filter((p) => off(p) >= 1e-6).sort((p, q) => run(p) - run(q));
    const poly = !front.length || on.length < 2 ? f.outline : [...front, along(f.at, f.dir, Math.max(...on)), ...f.outline.slice(1), f.outline[0], along(f.at, f.dir, Math.min(...on))];
    return { name: `Top ${f.name}`, poly: straight(poly), z0, z1 };
  });
}

/** An outline without corners in one place or along a straight edge. @param {V2[]} p @returns {V2[]} */
function straight(p) {
  const far = p.filter((a, i) => Math.hypot(...sub(a, p[(i + 1) % p.length])) > 1e-6);
  return far.filter((a, i) => Math.abs(cross(sub(a, far[(i + far.length - 1) % far.length]), sub(far[(i + 1) % far.length], a))) > 1e-9);
}
