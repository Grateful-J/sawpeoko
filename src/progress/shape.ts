// A part's shape as it is cut, small enough to keep in the project: its thickness, width and
// length, and every hole, pocket, opening and notch, seen from above with the cut face up, length
// along x. It is what says whether a part already cut is still the part the model asks for.
//
// Lengths are whole hundredths of a millimetre. Two parts are the same part when nothing on them
// is more than 0.1 mm apart (what machine.ts takes for one place), as they lie or turned half
// round. A mirror image is another part: a left side is not a right one.
import type { Nesting, Placement, V3 } from "../kernel/types";
import type { BlankFeatures, MachineDrill, MachineLoop } from "../nesting/machine";
import type { MeasuredNest } from "../nesting/measure";

/** Hundredths of a millimetre. */
export const unit = (m: number) => Math.round(m * 1e5);
export const metres = (u: number) => u / 1e5;
/** 0.1 mm. */
export const SAME = 10;

/** x, y, x, y, ... */
export type Ring = number[];
/** A pocket: its depth, then its ring. */
export type Pocket = { d: number; r: Ring };
/** A round hole: centre, diameter, depth. */
export type Hole = [x: number, y: number, diameter: number, depth: number];
export interface Cuts {
  p?: Pocket[];
  h?: Hole[];
}
export interface Shape extends Cuts {
  /** Thickness, width, length. */
  s: [number, number, number];
  /** The outline, when it is not the plain rectangle. */
  o?: Ring;
  /** Openings through the part that are not round. */
  c?: Ring[];
  /** Cuts in the other face. */
  f?: Cuts;
  /** Its cuts could not be read from the model: only its size is known. */
  u?: 1;
}

const ring = (l: readonly (readonly [number, number])[]): Ring => l.flatMap(([x, y]) => [unit(x), unit(y)]);
const pocket = (m: MachineLoop): Pocket => ({ d: unit(m.depth), r: ring(m.loop) });
const hole = (m: MachineDrill): Hole => [unit(m.center[0]), unit(m.center[1]), unit(m.diameter), unit(m.depth)];

function cutsOf(f: { pockets: MachineLoop[]; drills: MachineDrill[] }): Cuts {
  return { ...(f.pockets.length ? { p: f.pockets.map(pocket) } : {}), ...(f.drills.length ? { h: f.drills.map(hole) } : {}) };
}

/** A part's shape from its size and its measured cuts (none: a plain rectangle). */
export function shapeOf(size: V3, cuts: BlankFeatures | null, unread = false): Shape {
  const out: Shape = { s: [unit(size[0]), unit(size[1]), unit(size[2])] };
  if (cuts) {
    Object.assign(out, cutsOf(cuts));
    if (cuts.profile) out.o = ring(cuts.profile);
    if (cuts.cutouts.length) out.c = cuts.cutouts.map(ring);
    const f = cutsOf(cuts.flip);
    if (f.p || f.h) out.f = f;
  }
  if (unread || cuts?.skipped) out.u = 1;
  return out;
}

/** The nesting with every part lying the same way, so each is measured length along x. */
export function unturned(n: Nesting): Nesting {
  return { ...n, pieces: n.pieces.map((p) => ({ ...p, placements: p.placements.map((q) => (q.turned ? { ...q, turned: false } : q)) })) };
}

/** The size a placement is cut to: a glue-up's strip is its own width. */
export const sizeOf = (q: Placement): V3 => (q.strip ? [q.size[0], q.dy, q.size[2]] : q.size);

/** Every part's shape by tag. `measured` is of `unturned(n)`; null: nothing could be read. */
export function shapesOf(n: Nesting, measured: MeasuredNest | null): Map<string, Shape> {
  const out = new Map<string, Shape>();
  for (const p of n.pieces) for (const q of p.placements) {
    const cuts = q.strip ? null : (measured?.features.get(q.tag) ?? null);
    out.set(q.tag, shapeOf(sizeOf(q), cuts, !q.strip && (!measured || measured.skipped.includes(q.name))));
  }
  return out;
}

const near = (a: number, b: number) => Math.abs(a - b) <= SAME;

/** Every point of each on a point of the other: one ring, wherever it starts. */
function sameRing(a: Ring, b: Ring): boolean {
  const on = (x: Ring, y: Ring) => {
    for (let i = 0; i < x.length; i += 2) {
      let hit = false;
      for (let j = 0; j < y.length && !hit; j += 2) hit = near(x[i], y[j]) && near(x[i + 1], y[j + 1]);
      if (!hit) return false;
    }
    return true;
  };
  return on(a, b) && on(b, a);
}

/** One of `b` for each of `a`, none twice. */
function pairs<T>(a: readonly T[] = [], b: readonly T[] = [], same: (x: T, y: T) => boolean): boolean {
  if (a.length !== b.length) return false;
  const left = [...b];
  return a.every((x) => {
    const i = left.findIndex((y) => same(x, y));
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}

const sameCuts = (a: Cuts = {}, b: Cuts = {}) =>
  pairs(a.p, b.p, (x, y) => near(x.d, y.d) && sameRing(x.r, y.r)) && pairs(a.h, b.h, (x, y) => x.every((v, i) => near(v, y[i])));

const sameInside = (a: Shape, b: Shape) =>
  sameCuts(a, b) && sameCuts(a.f, b.f) && pairs(a.c, b.c, sameRing) && (a.o && b.o ? sameRing(a.o, b.o) : !a.o && !b.o);

type Move = (x: number, y: number) => [number, number];
const moveRing = (r: Ring, f: Move): Ring => {
  const out: Ring = [];
  for (let i = 0; i < r.length; i += 2) out.push(...f(r[i], r[i + 1]));
  return out;
};
const moveCuts = (c: Cuts, f: Move): Cuts => ({
  ...(c.p ? { p: c.p.map((x) => ({ d: x.d, r: moveRing(x.r, f) })) } : {}),
  ...(c.h ? { h: c.h.map(([x, y, d, z]): Hole => [...f(x, y), d, z]) } : {}),
});
function moved(a: Shape, f: Move): Shape {
  return { ...a, ...moveCuts(a, f), ...(a.o ? { o: moveRing(a.o, f) } : {}), ...(a.c ? { c: a.c.map((r) => moveRing(r, f)) } : {}), ...(a.f ? { f: moveCuts(a.f, f) } : {}) };
}
/** Turned half round on the bench. */
const halfRound = (a: Shape): Shape => moved(a, (x, y) => [a.s[2] - x, a.s[1] - y]);

/** The same part, as it lies or turned half round. A part whose cuts could not be read is the
 * same as nothing: its size alone does not say it fits. */
export function sameShape(a: Shape, b: Shape): boolean {
  if (a.u || b.u || !a.s.every((v, i) => near(v, b.s[i]))) return false;
  return sameInside(a, b) || sameInside(halfRound(a), b);
}

/** Where the new part lies in the one already cut: its corner, in the cut part as drawn or turned half round. */
export interface Trim {
  x: number;
  y: number;
  turned: boolean;
}

/** Cut down to a `l` x `w` window at (ox, oy); null when a hole is cut through by the new edge. */
function windowed(a: Shape, ox: number, oy: number, l: number, w: number): Shape | null {
  const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
  const inside: Move = (x, y) => [clamp(x - ox, l), clamp(y - oy, w)];
  const area = (r: Ring) => {
    let s = 0;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length;
      s += r[i] * r[j + 1] - r[j] * r[i + 1];
    }
    return Math.abs(s) / 2;
  };
  // What is left narrower than the slack is gone with the waste.
  const kept = (r: Ring) => area(r) > SAME * SAME && Math.max(...r.filter((_, i) => i % 2 === 0)) - Math.min(...r.filter((_, i) => i % 2 === 0)) > SAME && Math.max(...r.filter((_, i) => i % 2 === 1)) - Math.min(...r.filter((_, i) => i % 2 === 1)) > SAME;
  let split = false;
  const cuts = (c: Cuts | undefined): Cuts => {
    const p = (c?.p ?? []).map((x) => ({ d: x.d, r: moveRing(x.r, inside) })).filter((x) => kept(x.r));
    const h: Hole[] = [];
    for (const [x, y, d, z] of c?.h ?? []) {
      const [cx, cy, r] = [x - ox, y - oy, d / 2];
      if (cx + r <= SAME || cy + r <= SAME || cx - r >= l - SAME || cy - r >= w - SAME) continue;
      if (cx - r < -SAME || cy - r < -SAME || cx + r > l + SAME || cy + r > w + SAME) split = true;
      h.push([cx, cy, d, z]);
    }
    return { ...(p.length ? { p } : {}), ...(h.length ? { h } : {}) };
  };
  const f = cuts(a.f);
  const out: Shape = { s: [a.s[0], w, l], ...cuts(a), ...(f.p || f.h ? { f } : {}) };
  return split ? null : out;
}

/**
 * How `now` can be had by only cutting `cut` smaller with straight cuts: every hole and dado it
 * needs is already there, and none it does not. Null when it cannot. Not worked out for a part
 * with a notch or an opening: those are a new part.
 */
export function trimTo(cut: Shape, now: Shape): Trim | null {
  if (cut.u || now.u || cut.o || now.o || cut.c || now.c || !near(cut.s[0], now.s[0])) return null;
  const [dw, dl] = [cut.s[1] - now.s[1], cut.s[2] - now.s[2]];
  if (dw < -SAME || dl < -SAME || (dw <= SAME && dl <= SAME)) return null;
  for (const turned of [false, true]) {
    const from = turned ? halfRound(cut) : cut;
    for (const x of dl > SAME ? [0, dl] : [0]) for (const y of dw > SAME ? [0, dw] : [0]) {
      const w = windowed(from, x, y, now.s[2], now.s[1]);
      if (w && sameInside(w, now)) return { x, y, turned };
    }
  }
  return null;
}

/** What differs: each size as now less as cut, and whether the holes and dados do. */
export interface Change {
  thickness: number;
  width: number;
  length: number;
  /** The sizes agree and the cuts do not, or the cuts could not be read. */
  cuts: boolean;
}
export function changeOf(cut: Shape, now: Shape): Change {
  const d = (i: 0 | 1 | 2) => (near(cut.s[i], now.s[i]) ? 0 : now.s[i] - cut.s[i]);
  const c = { thickness: d(0), width: d(1), length: d(2) };
  return { ...c, cuts: !c.thickness && !c.width && !c.length && !sameShape(cut, now) };
}
