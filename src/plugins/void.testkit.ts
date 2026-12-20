// What a void filler's tests share: a space drawn in inches, the filler planned in it, and its parts read back as solids from their
// meshes alone (nothing here uses the planner's own geometry), so a mistake in it cannot hide in its test.
import { defaults, type Part } from "../../plugins/cabinet-generator/cabinet.js";
import { readProject, type Project } from "../../plugins/cabinet-generator/project.js";
import { planVoid, readVoid } from "../../plugins/cabinet-generator/voidbox.js";

export const IN = 0.0254;
export const DEG = Math.PI / 180;
export type P2 = [number, number];
export type P3 = [number, number, number];

/** A space in inches in the filler's own axes: its front on y = 0 from the opening's left end, then round anticlockwise. */
export interface Space { outline: P2[]; wall: boolean[]; width: number; turn?: { left?: number; right?: number }; shelves?: number; fillers?: { left?: number | null; right?: number | null }; hang?: { bottom: number; height: number; open?: true; pull?: number } }
export const askOf = (s: Space, extra: object = {}) => ({
  outline: s.outline.map((p) => p.map((v) => v * IN)), wall: s.wall, front: { at: [0, 0], dir: [1, 0], width: s.width * IN },
  turn: { left: (s.turn?.left ?? 0) * DEG, right: (s.turn?.right ?? 0) * DEG }, shelves: s.shelves ?? 1,
  ...(s.fillers ? { fillers: { left: s.fillers.left == null ? null : s.fillers.left * IN, right: s.fillers.right == null ? null : s.fillers.right * IN } } : {}),
  ...(s.hang ? { hang: { ...s.hang, bottom: s.hang.bottom * IN, height: s.hang.height * IN, ...(s.hang.pull === undefined ? {} : { pull: s.hang.pull * IN }) } } : {}), ...extra,
});
/** A project with the heights an 8 ft room takes, on a 3 1/2 in ladder. */
export const project = (base: "toekick" | "frame" = "frame"): Project => readProject({ v: 1, stocks: [], base, facing: null, box: null, back: null,
  heights: { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36.5 * IN, counterThickness: 0.03, ladder: 3.5 * IN, ladderStock: "lumber", upperBottom: 55 * IN } }, false)!;
export const planned = (s: Space, over: object = {}, metric = false) =>
  planVoid(readVoid(askOf(s)), { draft: { ...defaults(metric), ...over }, project: project(), metric });

/** The same space seen in a mirror. */
export const mirror = (s: Space): Space => ({
  outline: [[s.width - s.outline[1][0], 0], [s.width - s.outline[0][0], 0], ...s.outline.slice(2).reverse().map(([x, y]) => [s.width - x, y] as P2)],
  wall: [s.wall[0], ...s.wall.slice(1).reverse()], width: s.width, turn: { left: s.turn?.right, right: s.turn?.left }, shelves: s.shelves,
  ...(s.fillers ? { fillers: { left: s.fillers.right, right: s.fillers.left } } : {}), ...(s.hang ? { hang: s.hang } : {}),
});
/** A plain alcove: two cabinets at its sides, a wall behind. */
export const alcove: Space = { outline: [[0, 0], [30, 0], [30, 24], [0, 24]], wall: [false, false, true, false], width: 30 };
/** The corner of a bay, a 45 degree wall behind, its front across the corner between two rows. */
export const bay: Space = { outline: [[0, 0], [14, 0], [30, 16], [-1, 16], [-8.5, 8.5]], wall: [false, false, true, true, false], width: 14, turn: { left: 45, right: 45 } };
/** A blind end: the front runs on behind the cabinet round the corner, to a 45 degree wall. */
export const blind: Space = { outline: [[0, 0], [48, 0], [26, 22], [0, 22]], wall: [false, true, true, false], width: 36, turn: { right: 90 } };
/** An upper across a square corner, 25 1/4 in out along each wall and 12 in deep at its ends, its front at 45 degrees. */
const R2 = Math.SQRT2;
export const corner: Space = {
  outline: [[0, 0], [13.25 * R2, 0], [13.25 * R2 + 12 / R2, 12 / R2], [(13.25 * R2) / 2, 37.25 / R2], [-12 / R2, 12 / R2]], wall: [false, false, true, true, false],
  width: 13.25 * R2, turn: { left: 45, right: 45 }, shelves: 2, hang: { bottom: 54, height: 39 },
};
export const besideCorner: Record<string, Space> = { alcove, bay, "blind end": blind, "blind end, mirrored": mirror(blind), "bay, mirrored": mirror(bay) };

/** One piece standing in the cabinet: its name, its faces in the cabinet's axes (inches), and its box. */
export interface Piece { name: string; part: Part; faces: P3[][][]; lo: P3; hi: P3; from?: Piece; by?: P3 }
export function pieces(parts: Part[]): Piece[] {
  return parts.flatMap((part) => part.copies.map((c) => {
    const m = c.turn ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const pts = part.mesh.positions.map((p) => [0, 1, 2].map((r) => (m[r][0] * p[0] + m[r][1] * p[1] + m[r][2] * p[2] + c.at[r]) / IN) as P3);
    return {
      name: c.name ?? part.name, part, faces: part.mesh.faces.map((f) => f.map((l) => l.map((i) => pts[i]))),
      lo: [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))) as P3, hi: [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))) as P3,
    };
  }));
}

/** A piece somewhere else (inches): where it was, and how far it went. */
export const moved = (p: Piece, by: P3): Piece => {
  const go = (x: P3) => x.map((v, k) => v + by[k]) as P3;
  return { ...p, from: p, by, lo: go(p.lo), hi: go(p.hi) };
};

/** A piece's faces that are not upright: each as its corners seen from above, its box there, and its height at (x, y). Worked out once. */
const lids = new WeakMap<Piece["faces"], { loops: P2[][]; lo: P2; hi: P2; z: (x: number, y: number) => number }[]>();
function lidsOf(faces: Piece["faces"]) {
  let out = lids.get(faces);
  if (!out) {
    out = [];
    for (const loops of faces) {
      const [a, b, c] = plane(loops[0]);
      const n: P3 = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      if (Math.abs(n[2]) < 1e-9 * Math.hypot(...n)) continue;
      const flat = loops.map((l) => l.map((p): P2 => [p[0], p[1]]));
      const [xs, ys] = [0, 1].map((k) => flat[0].map((p) => p[k]));
      out.push({ loops: flat, lo: [Math.min(...xs), Math.min(...ys)], hi: [Math.max(...xs), Math.max(...ys)], z: (x, y) => a[2] - (n[0] * (x - a[0]) + n[1] * (y - a[1])) / n[2] });
    }
    lids.set(faces, out);
  }
  return out;
}

/** Whether a point is in a piece: how many of its faces a line straight up from it goes through. */
export function holds(p: Piece, at: P3): boolean {
  if (at.some((v, k) => v <= p.lo[k] || v >= p.hi[k])) return false;
  if (p.from) return holds(p.from, at.map((v, k) => v - p.by![k]) as P3);
  let n = 0;
  for (const f of lidsOf(p.faces)) {
    if (at[0] < f.lo[0] || at[0] > f.hi[0] || at[1] < f.lo[1] || at[1] > f.hi[1] || f.z(at[0], at[1]) <= at[2]) continue;
    let odd = false;
    for (const l of f.loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++)
      if (l[i][1] > at[1] !== l[j][1] > at[1] && at[0] < ((l[j][0] - l[i][0]) * (at[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) odd = !odd;
    if (odd) n++;
  }
  return n % 2 === 1;
}
/** Three points of a loop that are not in line. */
function plane(l: P3[]): [P3, P3, P3] {
  for (let i = 1; i + 1 < l.length; i++) {
    const [a, b, c] = [l[0], l[i], l[i + 1]];
    const s = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (s > 1e-6) return [a, b, c];
  }
  return [l[0], l[1], l[2]];
}

/** A row of numbers from 0 to 1 that is the same every time. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pieces that stand in each other, tried at points all over where their boxes meet. */
export function clashes(list: Piece[], rnd: () => number, tries = 160): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [a, b] = [list[i], list[j]];
    const lo = a.lo.map((v, k) => Math.max(v, b.lo[k]));
    const hi = a.hi.map((v, k) => Math.min(v, b.hi[k]));
    if (lo.some((v, k) => hi[k] - v < 1e-4)) continue;
    for (let n = 0; n < tries; n++) {
      const x = lo.map((v, k) => v + (hi[k] - v) * rnd()) as P3;
      if (holds(a, x) && holds(b, x)) { out.push(`${a.name} in ${b.name} at ${x.map((v) => v.toFixed(2)).join(", ")}`); break; }
    }
  }
  return out;
}

/** How much of a piece bears on others (square inches): its faces with another piece within 0.08 in, or others' faces with it that near,
 * whichever finds more (a thin edge on a wide face is found from the edge). */
export const bearing = (q: Piece, others: Piece[], rnd: () => number) => Math.max(touching([q], others, rnd), touching(others, [q], rnd));

/** How much of these pieces' faces has one of those within `off` of it, tried at points all over each face that comes near one. */
function touching(these: Piece[], those: Piece[], rnd: () => number, off = 0.08, tries = 40): number {
  let sum = 0;
  for (const q of these) for (const loops of q.faces) {
    const pts = loops[0];
    const flo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k])) - off);
    const fhi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) + off);
    const near = those.filter((x) => x !== q && x.lo.every((v, k) => v < fhi[k] && x.hi[k] > flo[k]));
    if (!near.length) continue;
    const [a, b, c] = plane(pts);
    const n: P3 = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const l = Math.hypot(...n);
    const u = n.map((v) => v / l) as P3;
    const drop = u.map(Math.abs).indexOf(Math.max(...u.map(Math.abs)));
    const [i, j] = [0, 1, 2].filter((k) => k !== drop);
    const lo = [i, j].map((k) => Math.min(...pts.map((p) => p[k])));
    const hi = [i, j].map((k) => Math.max(...pts.map((p) => p[k])));
    const each = ((hi[0] - lo[0]) * (hi[1] - lo[1])) / Math.abs(u[drop]) / tries;
    if (each * tries < 0.5) continue;
    for (let t = 0; t < tries; t++) {
      const [x, y] = [lo[0] + (hi[0] - lo[0]) * rnd(), lo[1] + (hi[1] - lo[1]) * rnd()];
      let odd = false;
      for (const r of loops) for (let k = 0, m = r.length - 1; k < r.length; m = k++)
        if (r[k][j] > y !== r[m][j] > y && x < ((r[m][i] - r[k][i]) * (y - r[k][j])) / (r[m][j] - r[k][j]) + r[k][i]) odd = !odd;
      if (!odd) continue;
      const p = [0, 0, 0] as P3;
      p[i] = x;
      p[j] = y;
      p[drop] = a[drop] - (u[i] * (x - a[i]) + u[j] * (y - a[j])) / u[drop];
      // Either side: which way a face winds is the solid test's business.
      if ([off, -off].some((k) => { const z = p.map((v, w) => v + u[w] * k) as P3; return !holds(q, z) && near.some((o) => holds(o, z)); })) sum += each;
    }
  }
  return sum;
}
