// The assembly's pictures for a phone card (packages/shop-server/parts.mjs): the same drawings as Assembly sheets.pdf
// (stepView.ts), each shape as one short string: a letter for how it is drawn, then its outline in whole numbers on a
// 680 x 600 sheet. The box draws them itself from those numbers, so nothing sent is ever markup. Labels travel apart from
// the picture, for the card to mark the piece in the hand. Nothing is cut from them. Pure and read only.
import type { Piece } from "../fit/pieces";
import type { Shape } from "./shapes";
import { guideDrawing } from "./guideDrawings";
import type { DrawingId } from "./hardwareGuide";
import { faceView, placeView, stepView, type Look, type Trim } from "./stepView";
import type { Spot } from "./hardwareSpots";
import type { BuildStep } from "./steps";

/** The drawing's box, and how many whole steps the sheet has to each of its units: fine enough that no edge is seen to move. */
const BOX = { x: 0, y: 0, w: 340, h: 300 };
const FINE = 2;
/** The sheet the box draws on (parts.mjs, PIC_W and PIC_H). */
export const PIC_W = BOX.w * FINE;
export const PIC_H = BOX.h * FINE;
/** Letters a phone shows about as large as the card's own words, where the paper's would be too small to read. */
const LOOK: Look = { mark: 15, arrow: 2.2 };

/** A shape's letter, by its tag and which way its face looks (the top, the front, the side): parts.mjs, PIC_STYLE. */
const FACES: Record<string, string> = { there: "abc", new: "efg" };
const LETTER: Record<string, string> = { "there-under": "d", "new-under": "h", diagonal: "i", fit: "f", band: "g", faced: "o", hole: "l", wood: "b", "wood-dark": "c", gap: "n", ink: "m" };
/** The faces' greys and ambers, lightest first, as stepView.ts fills them: the top, the front, the side. */
const tone = (fill: readonly number[] | undefined, tag: string): number => {
  const red = fill?.[0] ?? 0;
  return tag === "new" ? (red >= 255 ? 0 : red >= 250 ? 1 : 2) : red >= 248 ? 0 : red >= 232 ? 1 : 2;
};

/** How far from a straight line a point may be and still be left out, in whole steps. */
const STRAIGHT = 0.6;

/** A closed ring in whole numbers, each point from the one before: no point twice, none along a straight edge. "" for one too small to see. */
function ring(points: readonly (readonly [number, number])[]): string {
  const at: [number, number][] = [];
  for (const [x, y] of points) {
    const p: [number, number] = [Math.round(x * FINE), Math.round(y * FINE)];
    const last = at[at.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) at.push(p);
  }
  while (at.length > 1 && at[0][0] === at[at.length - 1][0] && at[0][1] === at[at.length - 1][1]) at.pop();
  for (let i = 0; at.length > 3 && i < at.length; ) {
    const [a, b, c] = [at[(i + at.length - 1) % at.length], at[i], at[(i + 1) % at.length]];
    const off = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
    const between = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) >= 0;
    if (off <= STRAIGHT && between) at.splice(i, 1);
    else i++;
  }
  if (at.length < 3) return "";
  const rest = at.slice(1).map(([x, y], i) => `${x - at[i][0]} ${y - at[i][1]}`);
  return `M${at[0][0]} ${at[0][1]}l${rest.join(" ").replace(/ -/g, "-")}z`;
}

/** One picture: its shapes from the back forward, each a letter and an outline. Labels are left out (`marksOf`). */
export function pictureOf(shapes: readonly Shape[]): string[] {
  const out: string[] = [];
  for (const s of shapes) {
    const tag = s.tag ?? "";
    if (s.k === "poly") {
      const letter = tag === "arrow" ? "k" : (FACES[tag]?.[tone(s.fill, tag)] ?? LETTER[tag]);
      const d = s.rings.map(ring);
      // A face whose outline is too small to see takes its holes with it.
      if (letter && d[0]) out.push(letter + d.join(""));
    } else if (s.k === "line" && (tag === "arrow" || LETTER[tag])) {
      const [x1, y1, x2, y2] = [s.x1, s.y1, s.x2, s.y2].map((v) => Math.round(v * FINE));
      out.push(`${LETTER[tag] ?? "j"}M${x1} ${y1}L${x2} ${y2}`);
    } else if (s.k === "rect" && !tag) {
      // The back of the box, for its diagonals; what the two read is a label.
      const [x, y, w, h] = [s.x, s.y, s.w, s.h].map((v) => Math.round(v * FINE));
      if (h > 60) out.push(`bM${x} ${y}h${w}v${h}h${-w}z`);
    }
  }
  return out;
}

/** A label on a picture: the middle of it, and what it says. */
export type Mark = [x: number, y: number, label: string];

/** The picture's labels, where the drawing puts them. */
function marksOf(shapes: readonly Shape[]): Mark[] {
  return shapes.flatMap((s): Mark[] =>
    s.k === "text" && (s.tag?.startsWith("id:") || s.tag === "square") ? [[Math.round(s.x * FINE), Math.round((s.y - s.size * 0.36) * FINE), s.s]] : [],
  );
}

/** A step's picture and its labels. No picture for a step that draws nothing. */
export function stepPicture(step: BuildStep, idOf: (p: Piece) => string): { pic: string[]; marks: Mark[] } {
  const shapes = stepView(step, BOX, idOf, LOOK);
  return { pic: pictureOf(shapes), marks: marksOf(shapes) };
}

/** One face of a piece with what goes on it: the hardware in amber, its drilled holes black, its labels. */
export function fitPicture(p: Piece, spots: readonly Spot[]): { pic: string[]; marks: Mark[] } {
  const shapes = faceView(p, spots, BOX, LOOK.mark);
  return { pic: pictureOf(shapes), marks: marksOf(shapes) };
}

/** One face of a piece with its banded edges, and the face itself when it is laminated, in amber. */
export function trimPicture(p: Piece, trim: Trim): { pic: string[]; marks: Mark[] } {
  const shapes = faceView(p, [], BOX, LOOK.mark, trim);
  return { pic: pictureOf(shapes), marks: marksOf(shapes) };
}

/** A hardware guide's drawing: its numbered labels, what each number is, and the numbers that show what not to do. */
export function guidePicture(id: DrawingId): { pic: string[]; marks: Mark[]; key: string[]; wrong: number[] } {
  const shapes = guideDrawing(id, BOX, true);
  const key = shapes.flatMap((s) => (s.k === "text" && s.tag?.startsWith("key:") ? [s] : []));
  return { pic: pictureOf(shapes), marks: marksOf(shapes), key: key.map((s) => s.s), wrong: key.flatMap((s, i) => (s.tag === "key:no" ? [i + 1] : [])) };
}

/** The whole cabinet, and for each of its pieces the outline to lay over it in amber with the middle of it. */
export function placePictures(all: Piece[]): { pic: string[]; of: (p: Piece) => { pic: string[]; at: [number, number] } } {
  const view = placeView(all, BOX);
  return {
    pic: pictureOf(view.shapes),
    of: (p) => {
      const { shapes, mid } = view.of(p);
      return { pic: pictureOf(shapes), at: [Math.round(mid[0] * FINE), Math.round(mid[1] * FINE)] };
    },
  };
}
