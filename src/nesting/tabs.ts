// Where the holding tabs of a router sheet go: the parts stay joined to the sheet through the last
// pass, and each tab can be taken off with a flush-trim bit in a hand-held trim router. What the
// rules rest on: docs/research/holding-tabs-sources.md; what they mean in the shop: docs/HOLDING-TABS.md.
//
// A tab is wood the last pass leaves at the BOTTOM of the sheet, across the bit's slot. So:
// - on a straight edge, clear of its corners: the router's base must sit on the part. A round part has
//   neither: anywhere on its rim will do, as the bit's bearing follows it;
// - where the edge under any dado is still tall enough for the bit's bearing to ride;
// - on an edge nobody sees, when there is one (tabEdges.ts). A seen edge is the last choice, and said;
// - two parts nested a bit's width apart share one slot, so a tab there is two tabs, opposite each
//   other, or the second part's cut takes the first one's tab away;
// - round each part: enough of them, spread along it, with its middle inside them, so it can neither
//   turn nor tip;
// - and joined through to the sheet's edge: a pair of parts tabbed only to each other is loose.
// A part that cannot be held this way is refused by its tag; nothing is cut half held.
//
// Everything is in the sheet file's millimetres: x right, y up, the sheet's lower-left corner at 0,0.
import type { EdgeUse, EdgeUses } from "./tabEdges";

export type P2 = [number, number];
export interface Box { x0: number; y0: number; x1: number; y1: number }

export interface TabPart { tag: string; name: string; ring: P2[]; uses: EdgeUses }
export interface TabSheet {
  width: number;
  height: number;
  thickness: number;
  /** The outline bit's diameter. */
  bit: number;
  parts: TabPart[];
  /** Every other cut on the sheet: its box, and its depth from the top (null: through). */
  cuts: { box: Box; depth: number | null }[];
  /** The wood a tab is thick. */
  wood: number;
}

export interface Tab {
  /** The part it is on, an index into `parts`, and its middle on that part's outline. */
  part: number;
  at: P2;
  use: EdgeUse;
  /** It is nearer a corner than the router's base likes (`CLEAR`). */
  tight: boolean;
  /** The part its other end is on (null: the sheet's waste). */
  to: number | null;
}
export type TabPlan = { ok: true; tabs: Tab[] } | { ok: false; why: string[] };

// Starting values, mm. No maker or standard gives one for cabinet parts: each says what it rests on.
/** How wide a tab is: Carbide Create's own for a Contour (as the shop's files have it). */
export const TAB_WIDTH = 12;
/** How thick: Carbide Create's own 3 mm. Never more than half the sheet. */
export const TAB_WOOD = 3;
/** The least a tab may be: 12 mm wide and this thick is more wood than the 1.5 x 6 mm the one guide
 * with figures for a heavy panel starts at, and more than the 1 mm the shop has cut with. */
export const TAB_LEAST = 1.2;
/** From a tab's middle to the edge's corner: a bit more than half a trim router's 3 1/2 in base. */
const CLEAR = 50;
/** The same where there is no such room (a 4 in stretcher's end). */
const TIGHT = 25;
/** A cut this near the edge reaches it. */
const NEAR = 6;
/** Clean edge a flush-trim bit's bearing rides on, between a dado's floor and the tab. */
const BEARING = 6;
/** Along the part's long way, no point is further than this from a tab: one at least every 2 ft,
 * closer than in the shop's own tabbed files. A thin sheet bends more: every 16 in. The second is
 * for a part that would need a tab on a seen edge otherwise: 3 ft 3 in in 3/4 in, 28 in in 1/2 in. */
const reachFor = (thickness: number): [number, number] => (thickness >= 15 ? [300, 500] : thickness >= 8 ? [300, 360] : [200, 200]);
/** Tabs a part has at least: the top of what the guides give a small part. Two let a part turn. */
const LEAST = 4;
/** Between two tabs on one part, middle to middle. */
const APART = 40;
/** Uncut sheet there must be beyond the slot for a tab to hold on to, and what is more than a strip. */
const STRIP = 4;
const WIDE = 15;
/** How far from its middle to its outline a part's tabs must reach, every way; and at least, before
 * a seen edge is used. */
const SPREAD: [number, number] = [0.4, 0.1];
/** Ways there must be from every part to the sheet's edge, through different tabs. */
const WAYS = 3;
/** Between two places tried along an edge. */
const STEP = 20;

/** What a tab costs: the time to trim it, and how much it matters on that edge. */
const COST: Record<EdgeUse, number> = { hidden: 0, end: 1, unknown: 1, shows: 2, seen: 30 };
const EACH = 2;
const COST_TIGHT = 6;
const COST_CUT = 4;
const COST_STRIP = 1;

interface Spot { part: number; at: P2; use: EdgeUse; tight: boolean; cost: number }
/** One tab, or two opposite each other. `beyond`: a point in the waste a single one holds on to. */
interface Place { a: Spot; b: Spot | null; beyond: P2; cost: number; region: number }
/** `rim`: one place on a round part, at the middle of a line that touches its rim there. */
interface Run { p: P2; t: P2; n: P2; len: number; use: EdgeUse; rim?: true }

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const along = (p: P2, t: P2, s: number, n: P2, k: number): P2 => [p[0] + t[0] * s + n[0] * k, p[1] + t[1] * s + n[1] * k];
const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function boxOf(points: readonly P2[], grow = 0): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { x0: Math.min(...xs) - grow, y0: Math.min(...ys) - grow, x1: Math.max(...xs) + grow, y1: Math.max(...ys) + grow };
}
const meets = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function signedArea(ring: readonly P2[]): number {
  return ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + (p[0] * q[1] - q[0] * p[1]) / 2;
  }, 0);
}

function middleOf(ring: readonly P2[]): P2 {
  const a = signedArea(ring);
  let [x, y] = [0, 0];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const k = p[0] * q[1] - q[0] * p[1];
    x += (p[0] + q[0]) * k;
    y += (p[1] + q[1]) * k;
  });
  return [x / (6 * a), y / (6 * a)];
}

function toSegment(p: P2, a: P2, b: P2): number {
  const d: P2 = [b[0] - a[0], b[1] - a[1]];
  const len = dot(d, d);
  const k = len > 0 ? Math.min(1, Math.max(0, dot([p[0] - a[0], p[1] - a[1]], d) / len)) : 0;
  return Math.hypot(p[0] - a[0] - k * d[0], p[1] - a[1] - k * d[1]);
}

function crosses(a: P2, b: P2, c: P2, d: P2): boolean {
  const side = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function inside(p: P2, ring: readonly P2[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** The space between two closed outlines (0: they meet). */
function gap(a: readonly P2[], b: readonly P2[]): number {
  if (inside(a[0], b) || inside(b[0], a)) return 0;
  let best = Infinity;
  for (let i = 0; i < a.length; i++) {
    const [p, q] = [a[i], a[(i + 1) % a.length]];
    for (let j = 0; j < b.length; j++) {
      const [r, s] = [b[j], b[(j + 1) % b.length]];
      if (crosses(p, q, r, s)) return 0;
      best = Math.min(best, toSegment(p, r, s), toSegment(q, r, s), toSegment(r, p, q), toSegment(s, p, q));
    }
  }
  return best;
}

/** A round part is drawn with at least this many sides (the turntable's has 120): fewer is a shape with corners. */
const ROUND_SIDES = 48;
/** How far a round part's corners may be off its circle, mm: more than a file's rounding, less than any real shape. */
const ROUND_OFF = 0.1;
/** How far along the line that touches a rim is still on it, mm. */
const ON_RIM = 1;

/** The middle of a part that is a circle all round; null for any other. */
function roundOf(ring: readonly P2[]): P2 | null {
  if (ring.length < ROUND_SIDES) return null;
  const mid = middleOf(ring);
  const far = ring.map((p) => dist(p, mid));
  return Math.max(...far) - Math.min(...far) <= ROUND_OFF ? mid : null;
}

/** A part's straight edges, each with its direction, the way out of the part, and what it is for. A round part's: every corner of its
 * outline as a place of its own, which it is nowhere near a corner of. */
function runsOf(part: TabPart): Run[] {
  const ring = signedArea(part.ring) < 0 ? [...part.ring].reverse() : part.ring;
  const useOf = (n: P2) => (Math.abs(n[0]) > Math.abs(n[1]) ? (n[0] > 0 ? part.uses.right : part.uses.left) : n[1] > 0 ? part.uses.top : part.uses.bottom);
  const mid = roundOf(ring);
  if (mid)
    return ring.map((at) => {
      const r = dist(at, mid);
      const n: P2 = [(at[0] - mid[0]) / r, (at[1] - mid[1]) / r];
      const t: P2 = [-n[1], n[0]];
      return { p: along(at, t, -TIGHT, n, 0), t, n, len: 2 * TIGHT, use: useOf(n), rim: true };
    });
  const way = (a: P2, b: P2): P2 => [(b[0] - a[0]) / dist(a, b), (b[1] - a[1]) / dist(a, b)];
  const pts = ring.filter((p, i) => dist(p, ring[(i + 1) % ring.length]) > 1e-6);
  const corners = pts.filter((p, i) => {
    const [a, c] = [pts[(i + pts.length - 1) % pts.length], pts[(i + 1) % pts.length]];
    const [u, v] = [way(a, p), way(p, c)];
    return Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-4 || dot(u, v) < 0;
  });
  return corners.map((p, i) => {
    const q = corners[(i + 1) % corners.length];
    const t = way(p, q);
    const n: P2 = [t[1], -t[0]];
    return { p, t, n, len: dist(p, q), use: useOf(n) };
  });
}

/** A tab's middle `s` along a run: null where one cannot be. */
function spotAt(sheet: TabSheet, part: number, run: Run, s: number): Spot | null {
  const off = run.rim ? ON_RIM : 1e-6;
  if (s < TIGHT - off || s > run.len - TIGHT + off) return null;
  if (run.rim) s = TIGHT;
  const tight = !run.rim && (s < CLEAR - 1e-6 || s > run.len - CLEAR + 1e-6);
  const half = TAB_WIDTH / 2 + sheet.bit / 2;
  const window = boxOf([along(run.p, run.t, s - half, run.n, -NEAR), along(run.p, run.t, s + half, run.n, 0)]);
  let cost = COST[run.use] + (tight ? COST_TIGHT : 0);
  const reaching = sheet.cuts.filter((c) => meets(c.box, window));
  if (reaching.some((c) => c.depth === null || sheet.thickness - c.depth - sheet.wood < BEARING)) return null;
  if (reaching.length) cost += COST_CUT;
  const at = along(run.p, run.t, s, run.n, 0);
  return { part, at, use: run.use, tight, cost };
}

/** The uncut sheet a tab must reach, as an outline: across the slot and `STRIP` beyond it. */
const reachOf = (sheet: TabSheet, run: Run, s: number): P2[] => {
  const [half, out] = [TAB_WIDTH / 2 + 2, sheet.bit + STRIP];
  return [along(run.p, run.t, s - half, run.n, 0), along(run.p, run.t, s + half, run.n, 0), along(run.p, run.t, s + half, run.n, out), along(run.p, run.t, s - half, run.n, out)];
};

/** Every place a tab, or a pair of them, can go. */
function placesOf(sheet: TabSheet, runs: readonly Run[][]): Place[] {
  const out: Place[] = [];
  const boxes = sheet.parts.map((p) => boxOf(p.ring, sheet.bit));
  /** The parts whose own cut passes through what a tab here holds on to. */
  const cutBy = (part: number, reach: P2[]) => {
    const b = boxOf(reach);
    return sheet.parts.map((_, i) => i).filter((i) => i !== part && meets(boxes[i], b) && gap(reach, sheet.parts[i].ring) < sheet.bit - 1e-6);
  };
  sheet.parts.forEach((_, i) => {
    for (const run of runs[i]) {
      const room = run.len - 2 * TIGHT;
      if (room < -1e-6) continue;
      const steps = Math.max(1, Math.ceil(room / STEP));
      for (let k = 0; k <= (room < 1 ? 0 : steps); k++) {
        const s = TIGHT + (room * k) / steps;
        const a = spotAt(sheet, i, run, s);
        if (!a) continue;
        const reach = reachOf(sheet, run, s);
        const others = cutBy(i, reach);
        if (others.length > 1) continue;
        if (!others.length) {
          const b = boxOf(reach);
          if (b.x0 < -1e-6 || b.y0 < -1e-6 || b.x1 > sheet.width + 1e-6 || b.y1 > sheet.height + 1e-6) continue;
          const far = along(run.p, run.t, s, run.n, sheet.bit + WIDE);
          const strip = far[0] < 0 || far[1] < 0 || far[0] > sheet.width || far[1] > sheet.height;
          out.push({ a, b: null, beyond: along(run.p, run.t, s, run.n, sheet.bit + STRIP / 2), cost: EACH + a.cost + (strip ? COST_STRIP : 0), region: -1 });
          continue;
        }
        // One slot between two parts: the same place on the other's edge, or not here. Each pair is
        // found once, from the part that comes first.
        const j = others[0];
        if (j < i) continue;
        for (const far of runs[j]) {
          if (dot(far.n, run.n) > -0.9999) continue;
          const to: P2 = [a.at[0] - far.p[0], a.at[1] - far.p[1]];
          const apart = dot(to, far.n);
          if (apart < 0 || apart > 2 * sheet.bit + STRIP) continue;
          const b = spotAt(sheet, j, far, dot(to, far.t));
          if (b && cutBy(j, reachOf(sheet, far, dot(to, far.t))).every((x) => x === i)) out.push({ a, b, beyond: a.at, cost: EACH * 1.5 + a.cost + b.cost, region: -1 });
        }
      }
    }
  });
  return out;
}

/** The waste, cut up by the outlines: which piece of it each single tab holds on to. 0 is the piece
 * that runs round the sheet's edge; `area` is each piece's, mm². A grid of 2 mm squares. */
function wasteOf(sheet: TabSheet, places: Place[]): { area: number[] } {
  const G = 2;
  const [nx, ny] = [Math.ceil(sheet.width / G), Math.ceil(sheet.height / G)];
  const grid = new Int16Array(nx * ny).fill(-1);
  for (const { ring } of sheet.parts) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const box = boxOf([a, b], sheet.bit);
      for (let y = Math.max(0, Math.floor(box.y0 / G)); y <= Math.min(ny - 1, Math.floor(box.y1 / G)); y++)
        for (let x = Math.max(0, Math.floor(box.x0 / G)); x <= Math.min(nx - 1, Math.floor(box.x1 / G)); x++)
          if (toSegment([(x + 0.5) * G, (y + 0.5) * G], a, b) < sheet.bit) grid[y * nx + x] = -2;
    });
  }
  const area: number[] = [];
  const flood = (from: number) => {
    const id = area.length;
    let cells = 0;
    const todo = [from];
    grid[from] = id;
    while (todo.length) {
      const c = todo.pop()!;
      cells++;
      const x = c % nx;
      for (const [ok, n] of [[x > 0, c - 1], [x < nx - 1, c + 1], [c >= nx, c - nx], [c < nx * (ny - 1), c + nx]] as const) {
        if (ok && grid[n] === -1) {
          grid[n] = id;
          todo.push(n);
        }
      }
    }
    area.push(cells * G * G);
    return id;
  };
  flood(0);
  for (const p of places) {
    if (p.b) continue;
    const c = Math.min(ny - 1, Math.floor(p.beyond[1] / G)) * nx + Math.min(nx - 1, Math.floor(p.beyond[0] / G));
    p.region = grid[c] >= 0 ? grid[c] : grid[c] === -1 ? flood(c) : -1;
  }
  return { area };
}

/** 24 points evenly round an outline. */
function pointsRound(ring: readonly P2[]): P2[] {
  const sides = ring.map((a, i): [P2, P2, number] => [a, ring[(i + 1) % ring.length], dist(a, ring[(i + 1) % ring.length])]);
  const step = sides.reduce((s, [, , l]) => s + l, 0) / 24;
  const out: P2[] = [];
  let next = 0;
  for (const [a, b, l] of sides) {
    for (; next < l && out.length < 24; next += step) out.push([a[0] + ((b[0] - a[0]) * next) / l, a[1] + ((b[1] - a[1]) * next) / l]);
    next -= l;
  }
  return out;
}

interface Shape { reach: number; mid: P2; round: P2[]; axis: 0 | 1; lo: number; hi: number; ways: { d: P2; need: number }[]; size: number }

/** `loose`: held as little as a part may be, to keep its tabs off a seen edge. */
function shapeOf(ring: readonly P2[], thickness: number, loose: 0 | 1): Shape {
  const b = boxOf(ring);
  const mid = middleOf(ring);
  const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
  const axis = w >= h ? 0 : 1;
  const ways = Array.from({ length: 16 }, (_, i): { d: P2; need: number } => {
    const d: P2 = [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)];
    return { d, need: SPREAD[loose] * Math.max(...ring.map((p) => dot([p[0] - mid[0], p[1] - mid[1]], d))) };
  });
  return { reach: reachFor(thickness)[loose], mid, round: pointsRound(ring), axis, lo: axis ? b.y0 : b.x0, hi: axis ? b.y1 : b.x1, ways, size: Math.hypot(w, h) };
}

/** What a part's tabs still lack (0: it is held): too few, a stretch of its long way with none, or
 * a side of its middle with none. Plain loops here and below: the search asks thousands of times. */
function lacks(shape: Shape, tabs: readonly P2[]): number {
  const at = tabs.map((p) => p[shape.axis]).sort((a, b) => a - b);
  let bare = 0;
  let from = shape.lo;
  for (const x of at) {
    if (x - shape.reach > from) bare += x - shape.reach - from;
    if (x + shape.reach > from) from = x + shape.reach;
  }
  bare += Math.max(0, shape.hi - from);
  let tip = 0;
  for (const { d, need } of shape.ways) {
    let has = 0;
    for (const p of tabs) has = Math.max(has, (p[0] - shape.mid[0]) * d[0] + (p[1] - shape.mid[1]) * d[1]);
    if (has < need) tip += (need - has) / need;
  }
  const l = Math.max(0, LEAST - tabs.length) + bare / shape.reach + tip / 4;
  return l < 1e-9 ? 0 : l;
}

/** How far the part's outline is from its tabs, 0 to about 25: of two ways to hold it, the more even one. */
function bunched(shape: Shape, tabs: readonly P2[]): number {
  if (!tabs.length) return 25;
  let sum = 0;
  for (const c of shape.round) {
    let near = Infinity;
    for (const p of tabs) near = Math.min(near, (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2);
    sum += near;
  }
  return (sum / shape.round.length / shape.size ** 2) * 100;
}

/** The sheet's tabs, or the parts that cannot be held. */
export function placeTabs(sheet: TabSheet): TabPlan {
  const runs = sheet.parts.map(runsOf);
  const places = placesOf(sheet, runs);
  wasteOf(sheet, places);
  const shapes = sheet.parts.map((p) => shapeOf(p.ring, sheet.thickness, 0));
  const usable = places.filter((p) => p.b || p.region >= 0);
  const byPart = sheet.parts.map((_, i) => usable.filter((p) => p.a.part === i || p.b?.part === i));
  const on = new Set<Place>();
  // The tabs on each part, kept as they change.
  const held: { by: Place; at: P2 }[][] = sheet.parts.map(() => []);
  const spots = (p: Place) => (p.b ? [p.a, p.b] : [p.a]);
  const known: (number | null)[] = sheet.parts.map(() => null);
  const add = (p: Place) => {
    on.add(p);
    for (const s of spots(p)) {
      held[s.part].push({ by: p, at: s.at });
      known[s.part] = null;
    }
  };
  const drop = (p: Place) => {
    on.delete(p);
    for (const s of spots(p)) {
      held[s.part] = held[s.part].filter((t) => t.by !== p);
      known[s.part] = null;
    }
  };
  const missing = (i: number) => lacks(shapes[i], held[i].map((t) => t.at));
  // A part not held, by however little, outweighs every other cost there is.
  const worth = (i: number, tabs: P2[]) => {
    const l = lacks(shapes[i], tabs);
    return (l > 0 ? 1e4 + 1e6 * l : 0) + bunched(shapes[i], tabs);
  };
  const standing = (i: number) => (known[i] ??= worth(i, held[i].map((t) => t.at)));
  /** What the sheet gains (less is better) when `out` goes and `into` come. Null: too close to another. */
  const change = (out: Place | null, into: readonly Place[]): number | null => {
    const touched = new Set([...(out ? spots(out) : []), ...into.flatMap(spots)].map((s) => s.part));
    let d = into.reduce((t, p) => t + p.cost, 0) - (out?.cost ?? 0);
    for (const i of touched) {
      const now = held[i].filter((t) => t.by !== out).map((t) => t.at);
      for (const s of into.flatMap(spots)) {
        if (s.part !== i) continue;
        if (now.some((p) => dist(p, s.at) < APART)) return null;
        now.push(s.at);
      }
      d += worth(i, now) - standing(i);
    }
    return d;
  };
  const best = (from: Iterable<Place>, out: Place | null): { place: Place; d: number } | null => {
    let pick: { place: Place; d: number } | null = null;
    for (const place of from) {
      if (on.has(place)) continue;
      const d = change(out, [place]);
      if (d !== null && (!pick || d < pick.d - 1e-9)) pick = { place, d };
    }
    return pick;
  };

  // The part with the fewest places first, each held before the next; then every tab is moved or
  // dropped while that makes the sheet better; then the parts are joined through to the sheet's edge.
  const order = sheet.parts.map((_, i) => i).sort((a, b) => byPart[a].length - byPart[b].length || a - b);
  const seen = (p: Place) => p.a.use === "seen" || p.b?.use === "seen";
  const cleanOf = byPart.map((ps) => ps.filter((p) => !seen(p)));
  const hold = (all: boolean) => {
    for (const i of order) {
      while (missing(i) > 0) {
        const pick = best(all ? byPart[i] : cleanOf[i], null);
        if (!pick || pick.d >= 0) break;
        add(pick.place);
      }
    }
  };
  const settle = (all: boolean) => {
    const from = all ? byPart : cleanOf;
    for (let round = 0; round < 8; round++) {
      let moved = false;
      for (const p of [...on]) {
        const without = change(p, [])!;
        const pick = best(new Set(spots(p).flatMap((s) => from[s.part])), p);
        if (without < -1e-9 && (!pick || without <= pick.d)) drop(p);
        else if (pick && pick.d < -1e-9) {
          drop(p);
          add(pick.place);
        } else continue;
        moved = true;
      }
      if (!moved) break;
    }
  };
  /** A part still not held: two new tabs for one of its old ones (a 4 in end has room for two only
   * when neither is in its middle). */
  const twoForOne = (i: number) => {
    const every = Math.ceil(cleanOf[i].length / 40);
    const some = cleanOf[i].filter((p, k) => k % every === 0 && !on.has(p));
    let pick: { out: Place | null; into: Place[]; d: number } | null = null;
    for (const out of [null, ...new Set(held[i].map((t) => t.by))]) {
      some.forEach((p, k) => {
        if (change(out, [p]) === null) return;
        for (const q of some.slice(k + 1)) {
          const d = change(out, [p, q]);
          if (d !== null && d < (pick?.d ?? 0) - 1e-9) pick = { out, into: [p, q], d };
        }
      });
    }
    const found = pick as { out: Place | null; into: Place[] } | null;
    if (found?.out) drop(found.out);
    found?.into.forEach(add);
    return found !== null;
  };
  // Without the seen edges first: they are used only for a part that cannot be held without.
  for (let k = 0; k < 4; k++) {
    hold(false);
    settle(false);
    for (const i of order) for (let tries = 0; tries < 3 && missing(i) > 0 && twoForOne(i); tries++);
    if (sheet.parts.every((_, i) => missing(i) === 0)) break;
    if (k === 1) sheet.parts.forEach((p, i) => {
      if (missing(i) > 0) {
        shapes[i] = shapeOf(p.ring, sheet.thickness, 1);
        known[i] = null;
      }
    });
  }
  hold(true);
  settle(true);
  // One tab on a seen edge may be what two elsewhere would do: kept only if the sheet is the better for it.
  const total = () => [...on].reduce((t, p) => t + p.cost, 0) + sheet.parts.reduce((t, _, i) => t + standing(i), 0);
  for (const p of [...on].filter(seen)) {
    if (!on.has(p)) continue;
    const [had, was] = [total(), [...on]];
    drop(p);
    hold(false);
    settle(false);
    if (total() < had - 1e-9) continue;
    for (const q of [...on]) drop(q);
    was.forEach(add);
  }
  // A part its neighbours' tabs left no room for: its own and theirs off, and it goes first.
  for (let tries = 0; tries < 3; tries++) {
    const stuck = order.filter((i) => missing(i) > 0);
    if (!stuck.length) break;
    const near = new Set(stuck.flatMap((i) => [i, ...byPart[i].flatMap(spots).map((s) => s.part)]));
    for (const p of [...on]) if (spots(p).some((s) => near.has(s.part))) drop(p);
    for (const i of stuck) order.unshift(...order.splice(order.indexOf(i), 1));
    hold(false);
    settle(false);
    hold(true);
    settle(true);
  }
  const why: string[] = [];
  const named = (i: number) => `${sheet.parts[i].tag} ${sheet.parts[i].name}`;
  sheet.parts.forEach((_, i) => {
    if (missing(i) > 0) why.push(`${named(i)}: no room for enough tabs clear of its corners, its cuts and the next part.`);
  });
  if (why.length) return { ok: false, why };

  for (let i = 0; i < sheet.parts.length; i++) {
    for (;;) {
      const cut = weakest(i, sheet.parts.length, on);
      if (!cut) break;
      const join = usable.filter((p) => !on.has(p) && cut.has(nodeA(p)) !== cut.has(nodeB(p, sheet.parts.length)));
      const pick = best(join, null);
      if (!pick) {
        why.push(`${[...cut].filter((k) => k < sheet.parts.length).map(named).join(", ")}: cannot be tabbed to the rest of the sheet in ${WAYS} places.`);
        return { ok: false, why };
      }
      add(pick.place);
    }
  }
  const tabs: Tab[] = [];
  for (const p of on) {
    const tab = (s: Spot, to: number | null): Tab => ({ part: s.part, at: s.at, use: s.use, tight: s.tight, to });
    tabs.push(tab(p.a, p.b?.part ?? null));
    if (p.b) tabs.push(tab(p.b, p.a.part));
  }
  return { ok: true, tabs: tabs.sort((a, b) => a.part - b.part || a.at[0] - b.at[0] || a.at[1] - b.at[1]) };
}

// The parts and the pieces of waste as points, the tabs as lines between them: part i is i, waste
// piece k is (parts + k), and piece 0 is the sheet's edge.
const nodeA = (p: Place) => p.a.part;
const nodeB = (p: Place, parts: number) => (p.b ? p.b.part : parts + p.region);

/** The parts and waste pieces that come away together with part `from` when fewer than `WAYS` tabs
 * let go (null: there are that many ways from it to the sheet's edge, each through tabs of its own). */
function weakest(from: number, parts: number, on: ReadonlySet<Place>): Set<number> | null {
  const lines = [...on].map((p) => ({ a: nodeA(p), b: nodeB(p, parts), flow: 0 }));
  for (let found = 0; ; found++) {
    const came = new Map<number, { line: (typeof lines)[number]; from: number } | null>([[from, null]]);
    const todo = [from];
    while (todo.length && !came.has(parts)) {
      const at = todo.shift()!;
      for (const line of lines) {
        if (line.a !== at && line.b !== at) continue;
        const to = line.a === at ? line.b : line.a;
        if (came.has(to) || (line.a === at ? line.flow : -line.flow) >= 1) continue;
        came.set(to, { line, from: at });
        todo.push(to);
      }
    }
    if (!came.has(parts)) return found >= WAYS ? null : new Set(came.keys());
    if (found + 1 >= WAYS) return null;
    for (let at = parts; at !== from; ) {
      const step = came.get(at)!;
      step.line.flow += step.line.a === step.from ? 1 : -1;
      at = step.from;
    }
  }
}
