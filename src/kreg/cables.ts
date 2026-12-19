// Whether the cables in the boxes reach. Each runs from where it leaves the machine, or from one box, to another: the length it
// takes run square along the frame, the length it takes pulled straight round the cabinets, and the length it has.
//
// Carbide 3D prints few of these lengths. A maker's number is marked so; the rest are one owner's tape each, from the maker's
// forum, and one nobody has published is asked for, never guessed. docs/research/kreg-table-sources.md has every page.
import { BAYS, built, CABLE_IDS, GEAR, layout, type Box, type CableId, type Design, type From, type GearId, type Layout, type Spot } from "./bench";

const CM = 1 / 2.54;
/** What the spindle's 6 m cable leaves outside the machine: 12 ft in the 4 x 4's two drag chains, 65 cm free at the spindle and
 * 15 cm between the chains. */
export const SPINDLE = { whole: 600 * CM, chains: 144, atSpindle: 65 * CM, between: 15 * CM };
export const SPINDLE_LEFT = SPINDLE.whole - SPINDLE.chains - SPINDLE.atSpindle - SPINDLE.between;
/** Slack at each end that is plugged in, so nothing pulls on a connector. A starting value. */
export const SLACK = 4;

type End = GearId | "chain" | "harness" | "plate";
export interface Cable {
  label: string;
  a: End;
  b: GearId;
  /** As shipped, inches; null: no length is published. */
  long: number | null;
  from: From;
  /** Ends that plug in (the other comes out of the machine). */
  ends: 1 | 2;
  note: string;
  /** What to do when it is too short. */
  longer: string;
  /** A longer one can be bought, so a short one is no reason to stop. */
  buy?: true;
}
export const CABLES: Record<CableId, Cable> = {
  estop: { label: "E-stop cable", a: "controller", b: "estop", long: 78, from: "owner", ends: 2, note: "One owner's tape: 6 1/2 ft. Dealers call it a 2 m tether.", longer: "Carbide does not support extending it." },
  spindle: { label: "Spindle cable", a: "chain", b: "vfd", long: SPINDLE_LEFT, from: "owner", ends: 1, note: "Carbide ships 6 m. The 4 x 4's drag chains take about 12 ft of it (one owner's tape), and the guide leaves 65 cm free at the spindle. This is what is left at the back left.", longer: "Carbide sells no longer one, and told an owner that splicing it ends the warranty." },
  vfd: { label: "Spindle control cable", a: "controller", b: "vfd", long: 96, from: "owner", ends: 2, note: "One owner's tape: about 8 ft. The 5 Pro's adapter adds a little.", longer: "Move the two boxes closer together." },
  motors: { label: "Motor wires", a: "harness", b: "controller", long: 36, from: "owner", ends: 1, note: "One owner's tape, from the back of the machine.", longer: "They are part of the machine's harness: move the controller back." },
  switches: { label: "Limit switch wires", a: "harness", b: "controller", long: 30, from: "owner", ends: 1, note: "One owner's tape, from the back of the machine. The shortest, so it says where the controller can go.", longer: "They are part of the machine's harness: move the controller back." },
  usb: { label: "USB cable", a: "controller", b: "computer", long: 72, from: "maker", ends: 2, note: "Carbide: 6 ft, and no longer one is supported.", longer: "Carbide's answer is an active repeater cable or a powered hub.", buy: true },
  vfdPower: { label: "Spindle power cord", a: "wall", b: "vfd", long: null, from: "maker", ends: 2, note: "Carbide does not print it for the 65 mm kit. The 80 mm kit's is 5 1/2 ft (one owner's tape).", longer: "It carries 12 A: ask an electrician before using a longer cord.", buy: true },
  power: { label: "Controller power cord", a: "outlet", b: "controller", long: null, from: "maker", ends: 2, note: "Carbide does not print it.", longer: "Use a longer cord.", buy: true },
  probe: { label: "BitZero cable", a: "plate", b: "probe", long: null, from: "maker", ends: 2, note: "Carbide does not print it. It plugs in at the machine's front right corner, and has to reach the work from there too.", longer: "Move the holder toward the front right corner." },
};

export interface Point extends Spot {
  z: number;
  /** On the table's top, not under it. */
  above: boolean;
}
export interface Reach {
  id: CableId;
  /** What it has: typed, else as shipped; null: not known. */
  have: number | null;
  typed: boolean;
  /** What it takes run square along the frame, and pulled straight, both with the slack. */
  square: number;
  straight: number;
  /** square: reaches along the frame. straight: only cutting across. short: cannot reach. unknown: no length. */
  state: "square" | "straight" | "short" | "unknown";
  path: Spot[];
}

/** The machine on the top: 60 x 59 in, in the middle across. */
export const MACHINE = { w: 60, d: 59, rail: 5.5 };

/** Where a cable's end is. */
export function endOf(d: Design, L: Layout, end: End): Point {
  const f = d.facts, top = f.inside + f.mdf, mid = f.outer / 2, rear = f.machineFront + MACHINE.d;
  // The manual's drag chain for the spindle is fixed at the rear of the left rail; the motor and switch wires leave at the rear of the right.
  if (end === "chain") return { x: mid - MACHINE.w / 2 + 2.5, y: rear, z: top + MACHINE.rail, above: true };
  if (end === "harness") return { x: mid + MACHINE.w / 2 - 2.5, y: rear, z: top + 1.5, above: true };
  if (end === "plate") return { x: mid + MACHINE.w / 2 - 2, y: f.machineFront, z: top + 1, above: true };
  if (end === "computer") return { ...d.gear.computer, z: top + f.laptop, above: true };
  return { ...d.gear[end], z: end === "estop" ? L.stop.up : GEAR[end].z, above: false };
}

type Way = { far: number; path: Spot[] };
const through = (a: Spot, b: Spot, r: Box) => {
  // Does the line pass inside the box (touching its side is not inside)?
  let t0 = 0, t1 = 1;
  for (const [p, q, lo, hi] of [[a.x, b.x - a.x, r.x0, r.x1], [a.y, b.y - a.y, r.y0, r.y1]] as const) {
    if (Math.abs(q) < 1e-9) {
      if (p <= lo + 1e-6 || p >= hi - 1e-6) return false;
      continue;
    }
    const u = (lo - p) / q, v = (hi - p) / q;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-6;
};

/** The shortest way over a set of points, each pair joined where nothing is between them. */
function shortest(points: Spot[], solid: Box[], joined: (a: Spot, b: Spot) => boolean, length: (a: Spot, b: Spot) => number): Way | null {
  const far = points.map(() => Infinity), prev = points.map(() => -1), done = points.map(() => false);
  far[0] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < points.length; k++) if (!done[k] && far[k] < Infinity && (i < 0 || far[k] < far[i])) i = k;
    if (i < 0) return null;
    if (i === 1) break;
    done[i] = true;
    for (let k = 0; k < points.length; k++) {
      if (done[k] || !joined(points[i], points[k])) continue;
      const v = far[i] + length(points[i], points[k]);
      if (v < far[k] - 1e-9 && !solid.some((r) => through(points[i], points[k], r))) {
        far[k] = v;
        prev[k] = i;
      }
    }
  }
  const path: Spot[] = [];
  for (let i = 1; i >= 0; i = prev[i]) path.unshift(points[i]);
  return { far: far[1], path };
}

/** Under the table, pulled straight: from corner to corner of what is in the way. */
export function straightWay(a: Spot, b: Spot, solid: Box[]): Way | null {
  const corners = solid.flatMap((r) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x0, y: r.y1 }, { x: r.x1, y: r.y1 }]);
  return shortest([a, b, ...corners], solid, () => true, (p, q) => Math.hypot(p.x - q.x, p.y - q.y));
}
/** Under the table, square to the frame. */
export function squareWay(a: Spot, b: Spot, solid: Box[]): Way | null {
  const uniq = (v: number[]) => [...new Set(v)];
  const xs = uniq([a.x, b.x, ...solid.flatMap((r) => [r.x0, r.x1])]), ys = uniq([a.y, b.y, ...solid.flatMap((r) => [r.y0, r.y1])]);
  const grid = xs.flatMap((x) => ys.map((y) => ({ x, y }))).filter((p) => !(p.x === a.x && p.y === a.y) && !(p.x === b.x && p.y === b.y));
  return shortest([a, b, ...grid], solid, (p, q) => p.x === q.x || p.y === q.y, (p, q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y));
}

/** The cabinets a cable cannot pass over: one under the E-stop is lower, and leaves the way open. */
export const blocks = (d: Design, L: Layout): Box[] =>
  BAYS.filter((id) => built(d, id) && L.room[id].h >= L.opening).map((id) => ({ x0: L.room[id].x, x1: L.room[id].x + L.room[id].w, y0: 0, y1: L.back }));

/** From one end to the other: under the table, or off the top's edge and in under the rail. */
function ways(d: Design, solid: Box[], a: Point, b: Point): { square: Way; straight: Way } | null {
  if (a.above === b.above) {
    const s = squareWay(a, b, a.above ? [] : solid), t = straightWay(a, b, a.above ? [] : solid);
    if (!s || !t) return null;
    const rise = Math.abs(a.z - b.z);
    return { square: { far: s.far + rise, path: s.path }, straight: { far: Math.hypot(t.far, rise), path: t.path } };
  }
  const [up, low] = a.above ? [a, b] : [b, a], f = d.facts, lo = -f.over, hi = f.outer + f.over, top = f.inside + f.mdf, under = f.inside - f.rail;
  const turn = (w: Way): Way => (a.above ? w : { far: w.far, path: [...w.path].reverse() });
  const on = (side: number, v: number): Spot => (side === 0 ? { x: v, y: lo } : side === 1 ? { x: v, y: hi } : side === 2 ? { x: lo, y: v } : { x: hi, y: v });
  const keep = (v: number) => Math.min(hi, Math.max(lo, v));
  let square: Way | null = null, straight: Way | null = null;
  const trySquare = (e: Spot) => {
    const w = squareWay(e, low, solid);
    const far = w && w.far + Math.abs(up.x - e.x) + Math.abs(up.y - e.y) + up.z - Math.min(under, low.z);
    if (w && far && (!square || far < square.far)) square = { far, path: [up, ...w.path] };
  };
  const tryStraight = (e: Spot) => {
    const w = straightWay(e, low, solid);
    const far = w && Math.hypot(up.x - e.x, up.y - e.y, up.z - top) + top - under + Math.hypot(w.far, Math.max(0, under - low.z));
    if (w && far && (!straight || far < straight.far)) straight = { far, path: [up, ...w.path] };
  };
  for (let side = 0; side < 4; side++) {
    const [p, q] = side < 2 ? [up.x, low.x] : [up.y, low.y];
    for (const v of [p, q]) trySquare(on(side, keep(v)));
    const [from, to] = [Math.min(p, q), Math.max(p, q)].map(keep);
    for (let v = from; v < to; v += 2) tryStraight(on(side, v));
    tryStraight(on(side, to));
  }
  return square && straight ? { square: turn(square), straight: turn(straight) } : null;
}

/** Every cable, with the design's boxes where they are. */
export function reaches(d: Design, L = layout(d)): Reach[] {
  const solid = blocks(d, L);
  return CABLE_IDS.map((id) => {
    const c = CABLES[id], have = d.cables[id] ?? c.long, typed = d.cables[id] !== null, slack = SLACK * c.ends;
    const w = ways(d, solid, endOf(d, L, c.a), endOf(d, L, c.b));
    if (!w) return { id, have, typed, square: Infinity, straight: Infinity, state: "short", path: [] };
    const square = w.square.far + slack, straight = w.straight.far + slack;
    const state = have === null ? "unknown" : square <= have + 1e-6 ? "square" : straight <= have + 1e-6 ? "straight" : "short";
    return { id, have, typed, square, straight, state, path: state === "straight" || state === "short" ? w.straight.path : w.square.path };
  });
}
