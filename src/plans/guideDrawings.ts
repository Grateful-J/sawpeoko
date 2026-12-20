// The hardware guide's own drawings (hardwareGuide.ts): plain cuts and views in millimetres, fitted to a box on the page,
// with numbered callouts and their key under the picture, so no label runs into another. Wood is grey, the hardware amber,
// what not to do red. Display drawings: the wood's sizes are Blum's (13 mm bottom recess, 6 mm hook hole 24 mm up, 7 mm in)
// and the drawer front cross-section is schematic. Nothing is cut
// from them.
import type { DrawingId } from "./hardwareGuide";
import { GRAY, INK, line, poly, text, wrap, type RGB, type Shape } from "./shapes";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const WOOD: RGB = [232, 232, 229];
const WOOD_DARK: RGB = [214, 214, 210];
const PART: RGB = [250, 205, 130];
const RED: RGB = [190, 55, 35];
const WHITE: RGB = [255, 255, 255];
const KEY = 8;
const KEY_LEAD = 10.5;
const PAD = 12;

type P = [number, number];
/** A callout: its number's place, the point it leads to (none: the number sits on it), its words, and red for "not this". */
type Note = { at: P; to?: P; say: string; red?: boolean };

interface Pen {
  at: (p: P) => P;
  r: (x0: number, z0: number, x1: number, z1: number, fill: RGB) => Shape;
  seg: (p: P, q: P, rgb?: RGB, width?: number, dash?: [number, number]) => Shape;
  circle: (c: P, rmm: number, fill: RGB) => Shape;
  small: (p: P, s: string, align?: "left" | "center" | "right") => Shape;
}

/** A pen that draws millimetres (x right, z up) into `area`, the same scale both ways, centred. */
function pen(area: Box, lo: P, hi: P): Pen {
  const s = Math.min((area.w - 2 * PAD) / (hi[0] - lo[0]), (area.h - 2 * PAD) / (hi[1] - lo[1]));
  const ox = area.x + (area.w - s * (hi[0] - lo[0])) / 2;
  const oy = area.y + (area.h + s * (hi[1] - lo[1])) / 2;
  const at = ([x, z]: P): P => [ox + (x - lo[0]) * s, oy - (z - lo[1]) * s];
  return {
    at,
    r: (x0, z0, x1, z1, fill) => {
      const [a, b] = [at([x0, z0]), at([x1, z1])];
      return poly([[[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]], { fill, stroke: GRAY, width: 0.5 });
    },
    seg: (p, q, rgb = INK, width = 0.6, dash) => {
      const [a, b] = [at(p), at(q)];
      return line(a[0], a[1], b[0], b[1], { rgb, width, ...(dash ? { dash } : {}) });
    },
    circle: (c, rmm, fill) => {
      const [cx, cy] = at(c);
      const rr = rmm * s;
      return poly([Array.from({ length: 24 }, (_, i): [number, number] => [cx + rr * Math.cos((i * Math.PI) / 12), cy + rr * Math.sin((i * Math.PI) / 12)])], { fill, stroke: INK, width: 0.5 });
    },
    small: (p, str, align = "center") => {
      const [x, y] = at(p);
      return text(x, y, str, { size: KEY, align, rgb: GRAY });
    },
  };
}

/** A screw from its head to its tip: a shank and a short bar for the head. */
function screw(d: Pen, head: P, tip: P, rgb: RGB = INK): Shape[] {
  const [dx, dz] = [tip[0] - head[0], tip[1] - head[1]];
  const n = Math.hypot(dx, dz);
  const [px, pz] = [(-dz / n) * 2.2, (dx / n) * 2.2];
  return [d.seg(head, tip, rgb, 1.4), d.seg([head[0] + px, head[1] + pz], [head[0] - px, head[1] - pz], rgb, 1.6)];
}

/** How a drawing is set out in its box. */
type Frame = (box: Box, heading: string, lo: P, hi: P, draw: (d: Pen) => { shapes: Shape[]; notes: Note[] }) => Shape[];

/** A frame at the top of the box: a heading line, the picture as large as the box allows, its callouts, and the key right
 * under it. The frame ends under the key, so a wide picture leaves no empty band above and below it. */
const framedDrawing: Frame = (box, heading, lo, hi, draw) => {
  const width = box.w - 2 * PAD;
  // The key first, to know how much of the box the picture may take.
  const probe = draw(pen(box, lo, hi)).notes;
  const keyLines = probe.map((n, i) => wrap(`${i + 1}  ${n.say}`, KEY, width - 10));
  const keyH = keyLines.reduce((h, l) => h + l.length * KEY_LEAD + 3, 0);
  const most = box.h - 16 - keyH - 12 - PAD;
  const s = Math.min(width / (hi[0] - lo[0]), (most - 2 * PAD) / (hi[1] - lo[1]));
  const area: Box = { x: box.x, y: box.y + 16, w: box.w, h: s * (hi[1] - lo[1]) + 2 * PAD };
  const d = pen(area, lo, hi);
  const { shapes, notes } = draw(d);
  const end = area.y + area.h + 12 + keyH + PAD - 3;
  const out: Shape[] = [
    poly([[[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, end], [box.x, end]]], { stroke: [215, 215, 212], width: 0.5 }),
    text(box.x + PAD, box.y + 14, heading, { size: KEY, rgb: GRAY }),
    ...shapes,
  ];
  notes.forEach((n, i) => {
    const rgb = n.red ? RED : INK;
    const [x, y] = d.at(n.at);
    if (n.to) {
      const [tx, ty] = d.at(n.to);
      out.push(line(x, y, tx, ty, { rgb, width: 0.5 }));
    }
    out.push(poly([Array.from({ length: 20 }, (_, k): [number, number] => [x + 6 * Math.cos((k * Math.PI) / 10), y + 6 * Math.sin((k * Math.PI) / 10)])], { fill: WHITE, stroke: rgb, width: 0.7 }));
    out.push(text(x, y + 2.7, String(i + 1), { size: 7.5, bold: true, align: "center", rgb }));
  });
  let y = area.y + area.h + 12;
  keyLines.forEach((lines, i) => {
    const rgb = notes[i].red ? RED : INK;
    lines.forEach((l, k) => {
      out.push(text(box.x + PAD + (k ? 10 : 0), y, l, { size: KEY, rgb, bold: !!notes[i].red }));
      y += KEY_LEAD;
    });
    y += 3;
  });
  return out;
};

/** The same picture with no frame, heading or key, as large as the box allows: for a phone, which writes the key itself.
 * Every shape is tagged with how it is drawn, a number or a size by `id:`, and the key's lines by `key:`. */
const bareDrawing: Frame = (box, _heading, lo, hi, draw) => {
  const d = pen(box, lo, hi);
  const { shapes, notes } = draw(d);
  const same = (a: RGB | undefined, b: RGB) => !!a && a.every((v, i) => v === b[i]);
  const out = shapes.map((s): Shape =>
    s.k === "poly" ? { ...s, tag: same(s.fill, PART) ? "fit" : same(s.fill, WHITE) ? "gap" : same(s.fill, WOOD_DARK) ? "wood-dark" : "wood" }
    : s.k === "line" ? { ...s, tag: same(s.rgb, RED) ? "diagonal" : "ink" }
    : s.k === "text" ? { ...s, tag: `id:${s.s}` } : s);
  notes.forEach((n, i) => {
    const [x, y] = d.at(n.at);
    if (n.to) out.push(line(x, y, ...d.at(n.to), { tag: n.red ? "diagonal" : "ink" }));
    out.push(text(x, y, String(i + 1), { align: "center", tag: `id:${i + 1}` }), text(0, 0, n.say, { tag: n.red ? "key:no" : "key:yes" }));
  });
  return out;
};

/** A cut through a drawer's front corner, right side up: the device under the bottom, its screws nearly level into the
 * back of the box front, and the wrong way (straight up into the bottom) crossed out. */
function locks(box: Box, frame: Frame): Shape[] {
  return frame(box, "Cut through a front corner, the drawer right side up", [-22, -16], [70, 48], (d) => {
    const B = 12.7; // a 1/2 in box front, display
    const R = 13; // Blum's bottom recess
    const T = 6.35; // a 1/4 in bottom in its groove
    const shapes: Shape[] = [
      d.r(-19, -14, 0, 45, WOOD_DARK),
      d.r(0, 0, B, 45, WOOD),
      d.r(B / 2, R, 70, R + T, WOOD),
      d.r(B, 2, B + 3, R, PART),
      d.r(B, 6, 50, R, PART),
    ];
    // Two screws through the tab, 75° from upright (15° above level), into the box front.
    const a = (15 * Math.PI) / 180;
    for (const z of [4.5, 8.5]) shapes.push(...screw(d, [B + 4.5, z], [B + 4.5 - 13 * Math.cos(a), z + 13 * Math.sin(a)]));
    // Upright, the line the 75° is measured from.
    shapes.push(d.seg([B + 4.5, 4.5], [B + 4.5, -12], GRAY, 0.5, [2, 2]), d.small([B + 6, -14], "upright", "left"));
    // The wrong way: straight up into the bottom, crossed out.
    shapes.push(...screw(d, [60, 0], [60, R + T + 2], RED));
    shapes.push(d.seg([56, R + T + 5], [64, R + T - 3], RED, 1.2), d.seg([56, R + T - 3], [64, R + T + 5], RED, 1.2));
    return {
      shapes,
      notes: [
        { at: [-9.5, 32], say: "The face, the front you see" },
        { at: [B / 2, 32], say: "The box front" },
        { at: [32, 30], to: [32, R + T / 2], say: "The bottom, in its groove 13 mm (1/2 in) above the box's lower edge" },
        { at: [34, -8], to: [34, 9], say: "The locking device: flat on the bottom, its tab against the box front" },
        { at: [-12, 4], to: [6, 7], say: "Two screws through the tab into the box front, 75° from upright: nearly level, as the template sets them" },
        { at: [66, 34], to: [61, R + T + 1], say: "Not this: never a screw up into the bottom", red: true },
      ],
    };
  });
}

/** Section through one fixing. Schematic only, with no implied hole pattern. */
function faces(box: Box, frame: Frame): Shape[] {
  return frame(box, "Side view of the drawer front", [-16, -6], [47, 47], (d) => ({
    shapes: [
      d.r(0, 0, 13, 40, WOOD_DARK),
      d.r(13, 0, 33, 40, WOOD),
      d.r(0, 18, 13, 22, WHITE),
      ...screw(d, [0, 20], [27, 20]),
      d.seg([33, 0], [33, 40], INK, 1.4),
    ],
    notes: [
      { at: [-10, 29], to: [0, 22], say: "Drive the screw from inside the drawer." },
      { at: [6, 8], say: "The clearance hole goes through the box front." },
      { at: [23, 32], to: [25, 20], say: "The tip stops inside the finished face." },
      { at: [41, 13], to: [33, 13], say: "Outside. Keep this surface intact.", red: true },
    ],
  }));
}

/** The drawer's back from behind, its left corner: the side, the back standing on the bottom, and the 6 mm hook hole 7 mm in
 * from the side's inside face and 24 mm up from the bottom of the box (Blum). */
function hooks(box: Box, frame: Frame): Shape[] {
  return frame(box, "The back of the drawer, seen from behind, its left corner", [-16, -10], [56, 64], (d) => {
    const shapes: Shape[] = [
      d.r(-12.7, 0, 0, 60, WOOD_DARK),
      d.r(0, 13, 56, 19.35, WOOD),
      d.r(0, 19.35, 56, 60, WOOD),
      d.circle([7, 24], 3, PART),
      // 7 mm in, over the hole; 24 mm up, beside it, from the bottom of the box.
      d.seg([0, 34], [7, 34], INK, 0.5),
      d.seg([7, 28], [7, 36], GRAY, 0.4),
      d.small([3.5, 36.5], "7 mm"),
      d.seg([-12.7, 0], [56, 0], GRAY, 0.4, [2, 2]),
      d.seg([18, 0], [18, 24], INK, 0.5),
      d.seg([10, 24], [20, 24], GRAY, 0.4),
      d.small([20, 6], "24 mm", "left"),
    ];
    return {
      shapes,
      notes: [
        { at: [-6.35, 48], say: "The drawer's side" },
        { at: [38, 48], say: "The drawer's back" },
        { at: [40, 6], to: [40, 16], say: "The bottom: the back stands on it" },
        { at: [30, 30], to: [9.5, 25], say: "The 6 mm hole, 10 mm deep, that the runner's hook goes in" },
      ],
    };
  });
}

/** The drawing for a guide, in the box; none for an unknown id. `bare`: the picture alone, tagged for a phone (bareDrawing). */
export function guideDrawing(id: DrawingId, box: Box, bare = false): Shape[] {
  const frame = bare ? bareDrawing : framedDrawing;
  return id === "locks" ? locks(box, frame) : id === "faces" ? faces(box, frame) : id === "hooks" ? hooks(box, frame) : [];
}
