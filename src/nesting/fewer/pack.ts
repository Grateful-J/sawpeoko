// Fewer sheets: a search for a layout that takes fewer sheets than the one the kernel made.
//
// The kernel lays each part, largest first, on the first sheet it fits and never moves it again.
// This starts from that layout and tries to empty its emptiest sheet: the parts of that sheet go
// in a bag, then over and over a few sheets are taken apart and laid again together with the bag,
// and the new layout is kept when the bag got smaller (or, early on, not much bigger). When the
// bag is empty a sheet is saved, and the next emptiest one is tried, down to the fewest sheets
// the parts could need (`fewest`) or until the tries run out.
//
// The same parts give the same layout on every computer: the random numbers come from a fixed
// seed, the search stops after a number of tries and never after a time, and only + - * / and
// comparisons are used. Sizes are in any one unit; a part's gap to the next is already in its
// size (the kerf on two sides, as in the sheet's: see fewer.ts).

/** A part to lay out. `turn`: it may also lie the other way. */
export interface Item {
  id: number;
  w: number;
  h: number;
  turn: boolean;
}
export interface Put {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** It lies the other way from its item. */
  turned: boolean;
}

/** Slack in fits, as the kernel's (1 nm in metres): floating-point noise only. */
export const EPS = 1e-9;
/** Tries before the search gives up: about a fifth of a second of work on 200 parts. On 48 made-up
 * kitchens (679 sheets) it saves 36 sheets; half as many tries save 34 and twice as many 37. */
export const TRIES = 10_000;

type Free = [x0: number, y0: number, x1: number, y1: number];
interface Part extends Item {
  a: number;
  long: number;
}

/** mulberry32: a small seeded generator, 0 up to 1. */
function random(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const inside = (a: Free, b: Free) => b[0] >= a[0] - EPS && b[1] >= a[1] - EPS && b[2] <= a[2] + EPS && b[3] <= a[3] + EPS;

/** The largest empty rectangles once (x, y, X, Y) is taken. */
function take(free: Free[], x: number, y: number, X: number, Y: number): Free[] {
  const next: Free[] = [];
  const cut: Free[] = [];
  for (const f of free) {
    if (!(f[0] < X - EPS && x < f[2] - EPS && f[1] < Y - EPS && y < f[3] - EPS)) {
      next.push(f);
      continue;
    }
    if (x > f[0] + EPS) cut.push([f[0], f[1], x, f[3]]);
    if (f[2] > X + EPS) cut.push([X, f[1], f[2], f[3]]);
    if (y > f[1] + EPS) cut.push([f[0], f[1], f[2], y]);
    if (f[3] > Y + EPS) cut.push([f[0], Y, f[2], f[3]]);
  }
  const whole = next.length;
  for (let i = 0; i < cut.length; i++) {
    const c = cut[i];
    let keep = true;
    for (let j = 0; keep && j < whole; j++) keep = !inside(next[j], c);
    for (let j = 0; keep && j < cut.length; j++) keep = j === i || !inside(cut[j], c) || (inside(c, cut[j]) && j > i);
    if (keep) next.push(c);
  }
  return next;
}

/** How a part's place is chosen: the snuggest fit, rows or columns from the corner, or the smallest space. */
const RULES = 4;

/** One sheet filled with the parts in this order, each where `rule` says; the rest are left. */
export function fill<T extends Item>(parts: readonly T[], W: number, H: number, rule: number): { puts: Put[]; on: T[]; left: T[] } {
  let free: Free[] = [[0, 0, W, H]];
  const puts: Put[] = [];
  const on: T[] = [];
  const left: T[] = [];
  for (const it of parts) {
    let s0 = Infinity;
    let s1 = Infinity;
    let at: Free | null = null;
    let turned = false;
    for (const r of free) {
      const rw = r[2] - r[0];
      const rh = r[3] - r[1];
      for (let o = 0; o < (it.turn ? 2 : 1); o++) {
        const w = o ? it.h : it.w;
        const h = o ? it.w : it.h;
        if (w > rw + EPS || h > rh + EPS) continue;
        const a = rule === 0 ? Math.min(rw - w, rh - h) : rule === 1 ? r[1] + h : rule === 2 ? r[0] + w : rw * rh - w * h;
        const b = rule === 0 ? Math.max(rw - w, rh - h) : rule === 1 ? r[0] : rule === 2 ? r[1] : Math.min(rw - w, rh - h);
        if (a < s0 - EPS || (a <= s0 + EPS && b < s1 - EPS)) {
          s0 = a;
          s1 = b;
          at = r;
          turned = o === 1;
        }
      }
    }
    if (!at) {
      left.push(it);
      continue;
    }
    const w = turned ? it.h : it.w;
    const h = turned ? it.w : it.h;
    puts.push({ id: it.id, x: at[0], y: at[1], w, h, turned });
    on.push(it);
    free = take(free, at[0], at[1], at[0] + w, at[1] + h);
  }
  return { puts, on, left };
}

/**
 * The fewest sheets the parts could need: no layout, by this search or any other, takes fewer.
 * The plain answer is their area over a sheet's. Parts over half a sheet wide cannot lie beside
 * each other, which the area does not see, so the sizes are also read through functions that
 * never let more on a sheet than it holds (dual feasible functions: Fekete and Schepers, "A
 * General Framework for Bounds for Higher-Dimensional Orthogonal Packing Problems", 2004), each
 * part taken the way round that asks for less.
 */
export function fewest(items: readonly Item[], W: number, H: number): number {
  // Every length a hair short, so that rounding never makes the answer too high.
  const share = (v: number, of: number) => Math.max(0, v / of - 1e-9);
  const fs: ((v: number) => number)[] = [(v) => v];
  for (let i = 1; i < 25; i++) {
    const e = i / 50;
    fs.push((v) => (v > 1 - e ? 1 : v < e ? 0 : v));
  }
  for (let k = 1; k < 6; k++) fs.push((v) => Math.floor(v * (k + 1)) / k);
  let most = 0;
  for (const f of fs)
    for (const g of fs) {
      let sum = 0;
      for (const i of items) {
        const flat = f(share(i.w, W)) * g(share(i.h, H));
        sum += i.turn ? Math.min(flat, f(share(i.h, W)) * g(share(i.w, H))) : flat;
      }
      most = Math.max(most, sum);
    }
  return Math.max(items.length ? 1 : 0, Math.ceil(most - 1e-6));
}

const area = (l: readonly Part[]) => {
  let s = 0;
  for (const p of l) s += p.a;
  return s;
};

interface Sheet {
  on: Part[];
  puts: Put[];
}

/**
 * The parts on fewer sheets than `start` takes, or null when the search finds no such layout.
 * The fullest sheet is first and the emptiest last. A sheet the search never needed to touch
 * keeps its layout.
 */
export function fewerThan(items: readonly Item[], start: readonly (readonly Put[])[], W: number, H: number, tries = TRIES): Put[][] | null {
  const parts = new Map(items.map((i): [number, Part] => [i.id, { ...i, a: i.w * i.h, long: Math.max(i.w, i.h) }]));
  const least = fewest(items, W, H);
  const R = random(20261215);
  const bin = W * H;
  const byFill = (a: Sheet, b: Sheet) => area(b.on) - area(a.on);
  let sheets: Sheet[] = start.map((puts) => ({ on: puts.map((p) => parts.get(p.id)!), puts: [...puts] }));
  let spent = 0;
  while (sheets.length > least && spent < tries) {
    const now = [...sheets].sort(byFill);
    let bag = now.pop()!.on;
    let slack = 0.05 * bin;
    while (bag.length && spent < tries) {
      spent++;
      const n = Math.min(1 + Math.floor(R() * 3), now.length);
      const which: number[] = [];
      while (which.length < n) {
        const i = Math.floor(R() * now.length);
        if (!which.includes(i)) which.push(i);
      }
      let pool = [...bag, ...which.flatMap((i) => now[i].on)];
      const fresh: Sheet[] = [];
      for (let q = 0; q < n; q++) {
        let best: Sheet & { left: Part[] } = { on: [], puts: [], left: pool };
        let most = 0;
        for (let t = 0; t < 3; t++) {
          const noise = R() < 0.5 ? 0.15 : 0.6;
          const byArea = R() < 0.5;
          const keyed = pool.map((p) => ({ p, k: (byArea ? p.a : p.long * p.long) * (1 + noise * (2 * R() - 1)) }));
          keyed.sort((a, b) => b.k - a.k);
          const line = keyed.map((x) => x.p);
          if (R() < 0.3) line.unshift(...line.splice(Math.floor(R() * line.length), 1));
          const f = fill(line, W, H, Math.floor(R() * RULES));
          const on = area(f.on);
          if (on > most) {
            most = on;
            best = f;
          }
        }
        fresh.push(best);
        pool = best.left;
      }
      if (area(pool) <= area(bag) + slack) {
        which.forEach((i, q) => (now[i] = { on: fresh[q].on, puts: fresh[q].puts }));
        bag = pool;
      }
      slack *= 0.999;
    }
    if (bag.length) break;
    sheets = now;
  }
  return sheets.length < start.length ? sheets.sort(byFill).map((s) => s.puts) : null;
}
