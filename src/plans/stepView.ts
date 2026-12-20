// The picture of one step: the pieces already there in grey, the new ones in colour and pulled back the way they came, with
// an arrow. Drawn from the parts' own shapes, seen from the front, the right and above, as filled faces from the back
// forward. A picture to read, not a measurement: nothing is cut from it.
import type { Way } from "../fit/order";
import { pieceBounds, type Piece } from "../fit/pieces";
import { GRAY, INK, MIN_PT, line, poly, rect, text, type RGB, type Shape } from "./shapes";
import { textWidth } from "../cutlist/pdf";
import { across, type Spot } from "./hardwareSpots";
import type { Box } from "./labels";
import type { BuildStep } from "./steps";

type V3 = [number, number, number];
type P2 = [number, number];

/** Display values, not cut sizes: how far a new piece stands off (of its own size that way, at least, at most), and the smallest hole drawn. */
const OFF = 0.35;
const OFF_MIN = 0.09;
const OFF_MAX = 0.3;
const HOLE_MIN = 0.02;

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
/** Grey for what is there, amber for what goes in: the top, the front and the side of each. */
const THERE: [RGB, RGB, RGB] = [[248, 248, 246], [232, 232, 229], [214, 214, 210]];
const NEW: [RGB, RGB, RGB] = [[255, 226, 170], [250, 205, 130], [236, 182, 98]];
const ARROW: RGB = [190, 55, 35];

/** The cabinet's axes as the eye has them: across (to the right and toward the eye), back (away), up. Lying on its left
 * side the cabinet's across is up, and its top points to the left. */
const pose = (lying: boolean) => (p: V3): V3 => (lying ? [-p[2], p[1], p[0]] : p);
/** On the page, y down. Seen from the right, the front and above. */
const flat = ([x, y, z]: V3): P2 => [(x + y) * COS, (x - y) * SIN - z];

interface Solid {
  lo: V3;
  hi: V3;
  /** Faces toward the eye, deepest in the part first: the axis they face and their rings. */
  faces: { axis: 0 | 1 | 2; deep: number; rings: V3[][] }[];
  added: boolean;
}

/** A piece's wood as the eye sees it: only the faces toward it, square to the cabinet's axes. */
export function solidOf(p: Piece, lying: boolean, shift: V3, added: boolean): Solid {
  const to = pose(lying);
  const { mesh, at } = p.solids[0];
  const pts = mesh.positions.map((q) => to([q[0] + at[0] + shift[0], q[1] + at[1] + shift[1], q[2] + at[2] + shift[2]]));
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k]))) as V3;
  const hi = [0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k]))) as V3;
  const faces: Solid["faces"] = [];
  for (const f of mesh.faces) {
    const rings = f.map((r) => r.map((i) => pts[i]));
    const axis = ([0, 1, 2] as const).find((k) => rings[0].every((q) => Math.abs(q[k] - rings[0][0][k]) < 1e-7));
    if (axis === undefined) continue;
    // Newell's normal: which way along its axis the face looks.
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const area = rings[0].reduce((n, q, i) => { const r = rings[0][(i + 1) % rings[0].length]; return n + q[u] * r[v] - r[u] * q[v]; }, 0);
    // Toward the eye: the right (+), the front (-), the top (+).
    const toward = axis === 1 ? area < 0 : area > 0;
    if (!toward) continue;
    const c = rings[0][0][axis];
    const big = (r: V3[]) => [u, v].some((k) => Math.max(...r.map((q) => q[k])) - Math.min(...r.map((q) => q[k])) >= HOLE_MIN);
    // A pin hole's floor is as small as the hole: neither is drawn. (A small square face is a corner's, and is.)
    if (rings[0].length > 8 && !big(rings[0])) continue;
    faces.push({ axis, deep: axis === 1 ? c - lo[1] : hi[axis] - c, rings: rings.filter((r, i) => i === 0 || big(r)) });
  }
  faces.sort((a, b) => b.deep - a.deep);
  return { lo, hi, faces, added };
}

/** Whether `a` can hide part of `b` (1), `b` part of `a` (-1), or neither (0): from the axis they are apart on. A tongue in its
 * dado is in both boxes: the axis it goes least far in on is the one they are apart on. */
function nearer(a: Solid, b: Solid): number {
  const axes = ([0, 1, 2] as const).map((k) => {
    const high = a.lo[k] + a.hi[k] > b.lo[k] + b.hi[k];
    return { share: Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]), front: k === 1 ? !high : high };
  });
  const apart = axes.filter((x) => x.share <= 1e-6);
  if (!apart.length) return axes.reduce((m, x) => (x.share < m.share ? x : m)).front ? 1 : -1;
  // Apart on two axes, the near one on one and the far one on the other: neither hides the other.
  return apart.every((x) => x.front) ? 1 : apart.some((x) => x.front) ? 0 : -1;
}

const spanOf = (s: Solid) => {
  const c = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => flat([i & 1 ? s.hi[0] : s.lo[0], i & 2 ? s.hi[1] : s.lo[1], i & 4 ? s.hi[2] : s.lo[2]]));
  return { x0: Math.min(...c.map((p) => p[0])), x1: Math.max(...c.map((p) => p[0])), y0: Math.min(...c.map((p) => p[1])), y1: Math.max(...c.map((p) => p[1])) };
};

/** The solids from the back forward: each after every one it can hide. Where that goes round in a ring, the farther middle first. */
export function backToFront(solids: Solid[]): Solid[] {
  const spans = solids.map(spanOf);
  const far = (s: Solid) => s.lo[0] + s.hi[0] - s.lo[1] - s.hi[1] + s.lo[2] + s.hi[2];
  const under = solids.map(() => new Set<number>());
  for (let i = 0; i < solids.length; i++)
    for (let j = i + 1; j < solids.length; j++) {
      const [p, q] = [spans[i], spans[j]];
      if (p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0) continue;
      const n = nearer(solids[i], solids[j]);
      if (n > 0) under[i].add(j);
      else if (n < 0) under[j].add(i);
    }
  const left = new Set(solids.map((_, i) => i));
  const out: Solid[] = [];
  while (left.size) {
    const ready = [...left].filter((i) => [...under[i]].every((j) => !left.has(j)));
    const pick = (ready.length ? ready : [...left]).sort((a, b) => far(solids[a]) - far(solids[b]) || a - b)[0];
    left.delete(pick);
    out.push(solids[pick]);
  }
  return out;
}

/** The way a piece moves in, as a direction on the page. */
function arrowOf(way: Way, lying: boolean): P2 {
  const v: V3 = [0, 0, 0];
  v[way.axis] = -way.sign;
  const [x, y] = flat(pose(lying)(v));
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

/** The back of the box with its two diagonals and what both read. */
function squareView(q: NonNullable<BuildStep["square"]>, box: Box): Shape[] {
  const pad = 14;
  const k = Math.min((box.w - 2 * pad) / q.width, (box.h - 2 * pad) / q.height);
  const [w, h] = [q.width * k, q.height * k];
  const [x, y] = [box.x + (box.w - w) / 2, box.y + (box.h - h) / 2];
  const tw = textWidth(q.reads, 10, true) + 10;
  return [
    rect(x, y, w, h, { fill: THERE[1], stroke: GRAY, width: 0.8 }),
    line(x, y, x + w, y + h, { width: 1.4, rgb: ARROW, tag: "diagonal" }),
    line(x + w, y, x, y + h, { width: 1.4, rgb: ARROW, tag: "diagonal" }),
    rect(x + w / 2 - tw / 2, y + h / 2 - 8, tw, 16, { fill: [255, 255, 255], stroke: ARROW, width: 0.8 }),
    text(x + w / 2, y + h / 2 + 3.5, q.reads, { size: 10, bold: true, align: "center", tag: "square" }),
  ];
}

/** How large the labels and the arrow are drawn: the paper's own sizes, or larger for a phone held at arm's length. */
export interface Look {
  /** The label's letters, in the box's units. */
  mark: number;
  /** The arrow, as a multiple of the paper's. */
  arrow: number;
}
const PAPER: Look = { mark: MIN_PT + 1, arrow: 1 };

/** The solids fitted to `box`, the same scale both ways and centred: where a point of the cabinet is on the page. */
function fitted(solids: Solid[], box: Box): (p: V3) => P2 {
  const all = solids.map(spanOf);
  const [x0, x1, y0, y1] = [Math.min(...all.map((s) => s.x0)), Math.max(...all.map((s) => s.x1)), Math.min(...all.map((s) => s.y0)), Math.max(...all.map((s) => s.y1))];
  const pad = 12;
  const k = Math.min((box.w - 2 * pad) / (x1 - x0), (box.h - 2 * pad) / (y1 - y0));
  const X = box.x + (box.w - (x1 - x0) * k) / 2 - x0 * k;
  const Y = box.y + (box.h - (y1 - y0) * k) / 2 - y0 * k;
  return (p) => { const [x, y] = flat(p); return [X + x * k, Y + y * k]; };
}

/** One solid's faces, in its tone. */
function drawn(s: Solid, at: (p: V3) => P2): Shape[] {
  const tone = s.added ? NEW : THERE;
  const rgb = { 2: tone[0], 1: tone[1], 0: tone[2] };
  const edge = s.added ? INK : GRAY;
  return [
    // The outline filled first, so a pocket's slanted wall never shows what is behind the part.
    ...s.faces.filter((f) => f.rings.length > 1).map((f) => poly([f.rings[0].map(at)], { fill: tone[2], tag: s.added ? "new-under" : "there-under" })),
    ...s.faces.map((f) => poly(f.rings.map((r) => r.map(at)), { fill: rgb[f.axis], stroke: edge, width: s.added ? 0.5 : 0.3, tag: s.added ? "new" : "there" })),
  ];
}

/** The whole cabinet standing, all grey, and any one of its pieces in amber at its own place in that picture (drawn over
 * it, so a piece inside shows too) with the middle of it: where a piece in the hand ends up. */
export function placeView(all: Piece[], box: Box): { shapes: Shape[]; of: (p: Piece) => { shapes: Shape[]; mid: P2 } } {
  const solids = all.map((p) => solidOf(p, false, [0, 0, 0], false));
  if (!solids.length) return { shapes: [], of: () => ({ shapes: [], mid: [box.x + box.w / 2, box.y + box.h / 2] }) };
  const at = fitted(solids, box);
  return {
    shapes: backToFront(solids).flatMap((s) => drawn(s, at)),
    of: (p) => {
      const s = solidOf(p, false, [0, 0, 0], true);
      return { shapes: drawn(s, at), mid: at([0, 1, 2].map((n) => (s.lo[n] + s.hi[n]) / 2) as V3) };
    },
  };
}

/** A hole drawn no smaller than this across, so its place can be seen: its size is not read off a picture. In metres. */
const DOT = 0.009;
const dot = ([u, v]: P2, dia: number): P2[] => Array.from({ length: 12 }, (_, i): P2 => [u + (Math.max(dia, DOT) / 2) * Math.cos((i * Math.PI) / 6), v + (Math.max(dia, DOT) / 2) * Math.sin((i * Math.PI) / 6)]);

/** What is glued on a piece besides hardware (edgeWork.ts): the face to look at, its edge bands as boxes, and whether the face
 * is laminated. */
export interface Trim {
  axis: 0 | 1 | 2;
  toward: 1 | -1;
  bands: readonly Piece["solids"][number][];
  faced: boolean;
}
/** A band is a millimetre thick: drawn this wide, so it is seen. In points. */
const BAR = 4;

/** One face of a piece, square on and with its top up, as someone holding it sees it: its cuts, the hardware that goes on it
 * in amber with the holes drilled for it, each kind named once, and the edge that faces the front of the cabinet (the top
 * edge of a door or a front, which has no front edge). Every spot must be on the one face. With `trim`, that face with its
 * banded edges, and itself when it is laminated, in amber. */
export function faceView(p: Piece, spots: readonly Spot[], box: Box, size: number, trim?: Trim): Shape[] {
  if (!spots.length && !trim) return [];
  const { axis, toward } = trim ?? spots[0];
  const [u, v] = across(axis);
  // Looking at the face, its first axis runs to the right or the left: at a side's inside, a door's back, a bottom's top.
  const way = axis === 1 ? -toward : toward;
  const { mesh, at: stands } = p.solids[0];
  const points = mesh.positions.map((q): V3 => [q[0] + stands[0], q[1] + stands[1], q[2] + stands[2]]);
  const b = pieceBounds(p);
  const [w, h] = [b.hi[u] - b.lo[u], b.hi[v] - b.lo[v]];
  // Room round the piece for the word at its front or top edge, which never covers a hole.
  const edge = axis === 1 ? "top" : "front";
  const [padX, padY] = axis === 0 ? [textWidth(edge, size, true) + size * 1.4, size] : [size, size * 2];
  const k = Math.min((box.w - 2 * padX) / w, (box.h - 2 * padY) / h);
  const mid = [(b.lo[u] + b.hi[u]) / 2, (b.lo[v] + b.hi[v]) / 2];
  const at = ([x, y]: P2): P2 => [box.x + box.w / 2 + way * (x - mid[0]) * k, box.y + box.h / 2 - (y - mid[1]) * k];
  const area = (r: V3[]) => r.reduce((n, q, i) => { const next = r[(i + 1) % r.length]; return n + q[u] * next[v] - next[u] * q[v]; }, 0);
  // Newell's normal along the face's axis is this area, its sign turned for the middle axis.
  const all = mesh.faces.flatMap((f) => {
    const rings = f.map((r) => r.map((i) => points[i]));
    if (!rings[0].every((q) => Math.abs(q[axis] - rings[0][0][axis]) < 1e-7) || Math.sign(area(rings[0])) !== (axis === 1 ? -toward : toward)) return [];
    const big = (r: V3[]) => [u, v].some((n) => Math.max(...r.map((q) => q[n])) - Math.min(...r.map((q) => q[n])) >= HOLE_MIN);
    return [{ c: rings[0][0][axis] * toward, small: !big(rings[0]), rings: rings.filter((r, i) => !i || big(r)) }];
  }).sort((x, y) => x.c - y.c);
  const top = Math.max(...all.map((f) => f.c));
  // A small face below the top is the floor of a drilled hole, drawn with its hardware; one level with it is a corner of the face.
  const faces = all.filter((f) => !f.small || f.c > top - 1e-6);
  const flat = (f: (typeof faces)[number]) => f.rings.map((r) => r.map((q) => at([q[u], q[v]])));
  // A laminated face is one sheet: the outline of all its parts first, then each in amber over it, so that the seams where the
  // mesh is divided (at the dadoes of its other side) do not show as cuts.
  const [sheet, rest] = [faces.filter((f) => trim?.faced && f.c > top - 1e-6), faces.filter((f) => !trim?.faced || f.c <= top - 1e-6)];
  const out: Shape[] = [
    ...rest.map((f) => poly(flat(f), { fill: f.c > top - 1e-6 ? THERE[0] : THERE[2], stroke: GRAY, width: 0.3, tag: "there" })),
    ...sheet.map((f) => poly(flat(f), { stroke: INK, width: 1.5, tag: "ink" })),
    ...sheet.map((f) => poly(flat(f), { fill: NEW[1], stroke: NEW[1], width: 0.5, tag: "faced" })),
  ];
  for (const { mesh: band, at: from } of trim?.bands ?? []) {
    const span = (n: number) => { const q = band.positions.map((r) => r[n] + from[n]); return [Math.min(...q), Math.max(...q)]; };
    const [a, c] = [at([span(u)[0], span(v)[0]]), at([span(u)[1], span(v)[1]])];
    const [x0, x1, y0, y1] = [Math.min(a[0], c[0]), Math.max(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[1], c[1])];
    // Wider outward only, off the wood: the side of the picture's middle it is on says which way that is.
    const tall = x1 - x0 < y1 - y0;
    const [cx, cy] = at(mid as P2);
    const [l, r] = tall ? (x0 < cx ? [x1 - BAR, x1] : [x0, x0 + BAR]) : [x0, x1];
    const [t, d] = tall ? [y0, y1] : y0 < cy ? [y1 - BAR, y1] : [y0, y0 + BAR];
    out.push(poly([[[l, t], [r, t], [r, d], [l, d]]], { fill: NEW[2], stroke: INK, width: 0.5, tag: "band" }));
  }
  const taken: Box[] = [];
  const label = (words: string, [x, y]: P2) => {
    const tw = textWidth(words, size, true) + size * 0.7;
    const th = size * 1.4;
    const b2 = { x: Math.min(Math.max(x - tw / 2, box.x + 1), box.x + box.w - tw - 1), y: Math.min(Math.max(y - th / 2, box.y + 1), box.y + box.h - th - 1), w: tw, h: th };
    // Out of another's way: down while there is room, else up.
    const hit = () => taken.some((t) => b2.x < t.x + t.w && t.x < b2.x + b2.w && b2.y < t.y + t.h && t.y < b2.y + b2.h);
    const first = b2.y;
    while (hit() && b2.y + th < box.y + box.h - size) b2.y += size / 2;
    if (hit()) for (b2.y = first; hit() && b2.y > box.y + size; ) b2.y -= size / 2;
    taken.push(b2);
    out.push(text(b2.x + tw / 2, b2.y + size * 1.06, words, { size, bold: true, align: "center", tag: `id:${words}` }));
  };
  for (const s of spots) if (s.outline.length) out.push(poly([s.outline.map(at)], { fill: NEW[1], stroke: INK, width: 0.5, tag: "fit" }));
  // A hole as large as its hardware (a hinge's cup) is the amber itself.
  for (const s of spots) for (const hole of s.holes) if (hole.dia < HOLE_MIN) out.push(poly([dot(hole.mid, hole.dia).map(at)], { fill: INK, tag: "hole" }));
  const half = (textWidth(edge, size, true) + size * 0.7) / 2;
  const [ex, ey] = at(axis === 1 ? [mid[0], b.hi[v]] : axis === 0 ? [b.lo[1], mid[1]] : [mid[0], b.lo[1]]);
  label(edge, axis === 1 ? [ex, ey - size] : axis === 0 ? [ex - way * (half + size * 0.3), ey] : [ex, ey + size]);
  const said = new Set<string>();
  for (const s of spots) {
    if (said.has(s.kind)) continue;
    said.add(s.kind);
    const pts = (s.outline.length ? s.outline : s.holes.map((x) => x.mid)).map(at);
    label(s.name[spots.filter((x) => x.kind === s.kind).length > 1 ? 1 : 0], [(Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2, Math.max(...pts.map((q) => q[1])) + size]);
  }
  return out;
}

/** The step drawn inside `box`; `idOf` gives what is written on a piece. */
export function stepView(step: BuildStep, box: Box, idOf: (p: Piece) => string, look: Look = PAPER): Shape[] {
  if (step.square) return squareView(step.square, box);
  const way = step.way;
  const shift: V3 = [0, 0, 0];
  if (way) {
    const ext = Math.max(...step.added.map((p) => { const b = pieceBounds(p); return b.hi[way.axis] - b.lo[way.axis]; }));
    shift[way.axis] = way.sign * Math.min(OFF_MAX, Math.max(OFF_MIN, OFF * ext));
  }
  const solids = [...step.there.map((p) => solidOf(p, step.lying, [0, 0, 0], false)), ...step.added.map((p) => solidOf(p, step.lying, shift, true))];
  if (!solids.length) return [];
  const at = fitted(solids, box);
  const shapes: Shape[] = backToFront(solids).flatMap((s) => drawn(s, at));
  // The hardware that goes on at this step, over the wood: what is inside a side shows too, as it must to be found.
  for (const f of step.fit ?? []) {
    const [u, v] = across(f.axis);
    shapes.push(poly([f.outline.map((q) => { const p: V3 = [0, 0, 0]; p[f.axis] = f.at; p[u] = q[0]; p[v] = q[1]; return at(pose(step.lying)(p)); })], { fill: NEW[1], stroke: INK, width: 0.5, tag: "fit" }));
  }
  if (way) {
    // One arrow, from the new piece toward where it goes.
    const b = step.added.map(pieceBounds);
    const mid = [0, 1, 2].map((n) => (Math.min(...b.map((q) => q.lo[n])) + Math.max(...b.map((q) => q.hi[n]))) / 2) as V3;
    const to = pose(step.lying);
    const from = at(to(mid.map((v, n) => v + shift[n]) as V3));
    const end = at(to(mid.map((v, n) => v + shift[n] * 0.25) as V3));
    const len = Math.hypot(end[0] - from[0], end[1] - from[1]) || 1;
    const [ux, uy] = [(end[0] - from[0]) / len, (end[1] - from[1]) / len];
    const [tip, half] = [5 * look.arrow, 3.4 * look.arrow];
    shapes.push(line(from[0], from[1], end[0], end[1], { width: 1.6 * look.arrow, rgb: ARROW, tag: "arrow" }));
    shapes.push(poly([[[end[0] + ux * tip, end[1] + uy * tip], [end[0] - uy * half, end[1] + ux * half], [end[0] + uy * half, end[1] - ux * half]]], { fill: ARROW, tag: "arrow" }));
  }
  // What is written on each new piece, on it; on what goes in whole, its name once. Drawers built alike are drawn once and named in words.
  const taken: Box[] = [];
  const [ax, ay] = way ? arrowOf(way, step.lying) : [0, 0];
  // The paper's label is 11 high round letters of 8, and the rest keeps that proportion.
  const u = look.mark / PAPER.mark;
  for (const { piece, mark } of step.each ? [] : (step.whole ?? step.added.map((p) => ({ piece: p, mark: idOf(p) })))) {
    const s = solidOf(piece, step.lying, shift, true);
    const c = at([0, 1, 2].map((n) => (s.lo[n] + s.hi[n]) / 2) as V3);
    const id = mark;
    const w = Math.max(11 * u, textWidth(id, look.mark, true) + 5 * u);
    // Behind the arrow's tail, so neither covers the other.
    const b = { x: c[0] - w / 2 - ax * (w / 2 + 4 * u), y: c[1] - 5.5 * u - ay * 9 * u, w, h: 11 * u };
    while (taken.some((t) => b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h)) b.y -= 12 * u;
    taken.push(b);
    shapes.push(rect(b.x, b.y, b.w, b.h, { fill: [255, 255, 255], stroke: INK, width: 0.6, tag: `badge:${id}` }), text(b.x + b.w / 2, b.y + 8.2 * u, id, { size: look.mark, bold: true, align: "center", tag: `id:${id}` }));
  }
  return shapes;
}
