// A sheet's page, beside its Carbide Create file in the sheet's folder (src/io/jobFolder.ts): the
// sheet as it lies on the bed with every part's tag where it is (the tag its sticker carries), what
// to do first, the bits in order, the toolpaths and about how long. The run sheet (runsheet.ts)
// says the same sheet in words; this is the page to glance at by the machine.
import { LETTER, PdfDoc, textWidth, type PdfPage, type RGB } from "../cutlist/pdf";
import type { Nesting } from "../kernel/types";
import { minutesText } from "./cutTime";
import { dims, exactU, placedSize, sizeUnit, stripText, type Units } from "./format";
import { THICKNESS_TOLERANCE } from "./cnc";
import { HAND_DRILL } from "./jobsheet";
import { bitLine, countOf, inOrder, openingText, type RunSheet } from "./runsheet";

export interface SheetPage {
  run: RunSheet;
  n: Pick<Nesting, "settings">;
  units: Units;
  /** The job's name. */
  title: string;
  /** Its step in the cut order, of how many (src/io/jobFolder.ts cutSteps). */
  step: number;
  of: number;
  /** The export's batch code, as the stickers print it ("4187E52E"). */
  batch?: string;
  /** The folder has this sheet's stickers and Print labels.command. */
  labels: boolean;
}

/** A part's box as the file has it, mm from 0,0 at the sheet's lower-left corner (the near left
 * corner on the bed): X along the sheet's length, Y away from you. */
export interface MapPart {
  tag: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Every part where the file cuts it. The nesting measures y from the sheet's far edge; the file,
 * like the machine, from the near one. */
export function mapParts(run: RunSheet): MapPart[] {
  const { piece } = run;
  return piece.placements.map((q) => ({ tag: q.tag, x: q.x * 1000, y: (piece.width - q.y - q.dy) * 1000, w: q.dx * 1000, h: q.dy * 1000 }));
}

const [PAGE_W, PAGE_H] = LETTER;
const LEFT = 40;
const RIGHT = PAGE_W - 40;
const BOTTOM = 44;
// Colours 0-255, the app's teal (#075955) for headings.
const INK: RGB = [20, 40, 40];
const ACCENT: RGB = [7, 89, 85];
const MUTED: RGB = [95, 106, 106];
const TAB: RGB = [230, 107, 20];
const SHEET: RGB = [224, 232, 227];
const WHITE: RGB = [255, 255, 255];
const NOTE: RGB = [222, 240, 232];

/** Text lines that fit `width` points (Helvetica at `size`). */
function wrap(s: string, size: number, width: number, bold = false): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, bold) > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Where the writing is: the page and how far down it, a new page when a line will not fit. */
class Flow {
  page: PdfPage;
  y: number;
  constructor(private doc: PdfDoc, private head: string) {
    this.page = doc.page(LETTER);
    this.y = PAGE_H - 40;
  }
  need(h: number) {
    if (this.y - h >= BOTTOM) return;
    this.page = this.doc.page(LETTER);
    this.y = PAGE_H - 40;
    this.page.textRGB(LEFT, this.y, `${this.head} (continued)`, 9, { rgb: MUTED, bold: true });
    this.y -= 22;
  }
  /** Wrapped text at `x`, each line kept whole. */
  para(s: string, size: number, o: { x?: number; width?: number; bold?: boolean; rgb?: RGB; gap?: number } = {}) {
    const x = o.x ?? LEFT;
    for (const l of wrap(s, size, o.width ?? RIGHT - x, o.bold)) {
      this.need(size + 3);
      this.page.textRGB(x, this.y, l, size, { rgb: o.rgb ?? INK, bold: o.bold });
      this.y -= size + (o.gap ?? 3);
    }
  }
  heading(s: string) {
    this.y -= 8;
    this.need(40);
    this.page.textRGB(LEFT, this.y, s, 11, { rgb: ACCENT, bold: true });
    this.y -= 5;
    this.page.lineRGB(LEFT, this.y, RIGHT, this.y, 0.6, ACCENT);
    this.y -= 13;
  }
}

/** What the map writes in an opening. */
const OPENING = "OPENING: CUT FREE, NO TABS";

/** The sheet seen from above as it lies on the machine, to scale, in the box `width` × `height`
 * points whose top is at `top`. Returns the height it took. */
function drawMap(p: PdfPage, run: RunSheet, top: number, width: number, height: number): number {
  const { piece, job, c2d, holes } = run;
  const L = piece.length * 1000;
  const W = piece.width * 1000;
  const s = Math.min(width / L, height / W);
  const [mw, mh] = [L * s, W * s];
  const mx = LEFT + (width - mw) / 2;
  const my = top - 12 - mh;
  p.textRGB(mx + mw / 2, top - 8, "BACK OF THE MACHINE", 7, { rgb: MUTED, bold: true, align: "center" });
  p.rectRGB(mx, my, mw, mh, { fill: SHEET, stroke: MUTED, width: 0.8 });
  for (const part of mapParts(run)) {
    const [x, y, w, h] = [mx + part.x * s, my + part.y * s, part.w * s, part.h * s];
    p.rectRGB(x, y, w, h, { fill: WHITE, stroke: INK, width: 0.7 });
    // Its openings, in the sheet's own colour with a dashed edge: the middle is waste, cut free.
    for (const { box: [x0, y0, x1, y1] } of (c2d.openings ?? []).filter((o) => o.tag === part.tag)) {
      const [ox, oy, ow, oh] = [mx + x0 * s, my + y0 * s, (x1 - x0) * s, (y1 - y0) * s];
      p.rectRGB(ox, oy, ow, oh, { fill: SHEET });
      for (const [ax, ay, bx, by] of [[ox, oy, ox + ow, oy], [ox + ow, oy, ox + ow, oy + oh], [ox + ow, oy + oh, ox, oy + oh], [ox, oy + oh, ox, oy]]) p.lineRGB(ax, ay, bx, by, 0.7, INK, [3, 2]);
      if (ow >= textWidth(OPENING, 6.5) + 6 && oh >= 16) p.textRGB(ox + ow / 2, oy + oh - 10, OPENING, 6.5, { rgb: MUTED, align: "center" });
    }
    // The tag as big as the box takes it; under it the cabinet, when there is room.
    const size = Math.max(4.5, Math.min(20, h * 0.42, (w - 4) / (0.62 * part.tag.length)));
    const cab = job.parts.find((q) => q.tag === part.tag)?.cabinet ?? "";
    const under = cab && h >= size + 16 && textWidth(cab, 6.5) <= w - 6;
    p.textRGB(x + w / 2, y + h / 2 - size / 3 + (under ? 4 : 0), part.tag, size, { rgb: INK, bold: true, align: "center" });
    if (under) p.textRGB(x + w / 2, y + h / 2 - size / 3 - 7, cab, 6.5, { rgb: MUTED, align: "center" });
  }
  // Tabs and screw holes, at the file's own mm.
  for (const t of c2d.tabs?.tabs ?? []) p.rectRGB(mx + t.at[0] * s - 2.2, my + t.at[1] * s - 2.2, 4.4, 4.4, { fill: TAB });
  for (const [x, y] of holes?.ok ? holes.holes.at : []) {
    const ring = Array.from({ length: 8 }, (_, k): [number, number] => [mx + x * s + 2.6 * Math.cos((k * Math.PI) / 4), my + y * s + 2.6 * Math.sin((k * Math.PI) / 4)]);
    p.polyRGB([ring], { fill: INK });
  }
  // 0,0 and the axes, at the lower-left corner: where X and Y are zeroed.
  p.arrow(mx, my, mx + 22, my, 0.9, 3.5);
  p.arrow(mx, my, mx, my + 22, 0.9, 3.5);
  p.textRGB(mx - 3, my - 9, "0,0", 7, { rgb: INK, bold: true, align: "right" });
  p.textRGB(mx + 25, my - 2.5, "X", 7, { rgb: INK, bold: true });
  p.textRGB(mx - 2.5, my + 25, "Y", 7, { rgb: INK, bold: true, align: "right" });
  p.textRGB(mx + mw / 2, my - 10, "FRONT: you stand here", 7, { rgb: MUTED, bold: true, align: "center" });
  return top - (my - 24);
}

/** The PDF for one sheet's folder: its first page is the overview, the parts and the cuts follow
 * on as many pages as they need. */
export function sheetPdf(o: SheetPage): Uint8Array {
  const { run, n, units } = o;
  const { piece, job, c2d, holes } = run;
  const doc = new PdfDoc({ title: c2d.name, creator: "Sawhorse" });
  const f = new Flow(doc, `${c2d.name} · step ${o.step} of ${o.of}`);
  const p = f.page;
  const metric = sizeUnit(units) === "mm";
  const thick = `${Number(c2d.thickness.toFixed(2))} mm${metric ? "" : ` (${exactU(piece.thickness, units)})`}`;
  const finish = n.settings.finishSaw === true;

  // The top: the job, the step, the file, and what the sheet is.
  p.textRGB(LEFT, f.y, `${o.title}${o.batch ? `  ·  BATCH ${o.batch}` : ""}`.toUpperCase(), 8, { rgb: ACCENT, bold: true });
  p.textRGB(RIGHT, f.y, `STEP ${o.step} OF ${o.of}  ·  ${job.number.toUpperCase()}`, 8, { rgb: ACCENT, bold: true, align: "right" });
  f.y -= 6;
  p.lineRGB(LEFT, f.y, RIGHT, f.y, 1, ACCENT);
  f.y -= 24;
  f.para(c2d.name, 18, { bold: true });
  f.y -= 2;
  const parts = piece.placements.length;
  f.para(`${piece.stock} · file set to ${thick} · ${parts} ${parts === 1 ? "part" : "parts"} · ${minutesText(c2d.time.total)} of cutting`, 10, { rgb: MUTED });
  // The bits, in the order they go in.
  const on = c2d.steps.filter((x) => x.enabled);
  const bits = on.filter((x, i) => i === 0 || on[i - 1].toolNumber !== x.toolNumber).map((x) => `#${x.toolNumber} ${x.bit}`);
  if (bits.length) f.para(`Bits: ${bits.join(", then ")}`, 10, { bold: true });
  f.para(`${o.labels ? "Double-click Print labels for this sheet's B1 Pro stickers. " : ""}Once the sheet is cut, double-click Mark done.`, 8.5, { rgb: MUTED });

  // What comes first, when anything does.
  const tol = `${Number((THICKNESS_TOLERANCE * 1000).toFixed(2))} mm`;
  const first = [`Measure the sheet at four spots. The file is set to ${thick}: more than ${tol} off, set the stock in Sawhorse and export again.`];
  if (holes?.ok) first.push(`Run "${holes.holes.name}" first, then screw the sheet down (the dots on the map).`);
  if (job.parts.some((q) => q.faceUp.startsWith("Back face up"))) first.push("Lay the sheet show face DOWN: the hinge cups are cut in the back of the doors.");
  for (const x of c2d.openings ?? []) first.push(openingText(x, units));
  if (finish) first.push("The router scores the outlines: finish the parts on the saw.");
  first.push("Open the file in Carbide Create and watch the simulation before cutting. Times here are Sawhorse's estimate.");
  {
    f.y -= 4;
    const lines = first.flatMap((t) => wrap(t, 9.5, RIGHT - LEFT - 20));
    const h = lines.length * 12.5 + 8;
    p.rectRGB(LEFT, f.y - h + 10, RIGHT - LEFT, h, { fill: NOTE });
    p.rectRGB(LEFT, f.y - h + 10, 3, h, { fill: ACCENT });
    for (const l of lines) {
      p.textRGB(LEFT + 12, f.y, l, 9.5, { rgb: INK });
      f.y -= 12.5;
    }
    f.y -= 6;
  }

  // The map, as large as the page leaves room for.
  f.y -= 4;
  f.y -= drawMap(p, run, f.y, RIGHT - LEFT, Math.min(330, f.y - 300));
  const legend = [c2d.tabs ? "orange: tabs" : "", holes?.ok ? "dots: screw holes" : "", c2d.openings ? "dashed: an opening, its middle is waste" : "", "zero X and Y at 0,0, Z on the top of the sheet"].filter(Boolean).join(" · ");
  f.para(legend.charAt(0).toUpperCase() + legend.slice(1) + ".", 8, { rgb: MUTED });

  // The parts, front row first, left to right: the order they come off.
  f.heading(`Parts (${parts}): label each as it comes off`);
  for (const q of inOrder(piece)) {
    const jp = job.parts.find((x) => x.tag === q.tag);
    const [w, l] = placedSize(q);
    const size = jp?.size ?? dims(w, l, units);
    f.need(13);
    f.page.textRGB(LEFT, f.y, q.tag, 10, { rgb: INK, bold: true });
    f.page.textRGB(RIGHT, f.y, size, 9, { rgb: INK, align: "right" });
    const name = `${jp?.cabinet ? `${jp.cabinet} · ` : ""}${q.name}${stripText(q)}`;
    const room = RIGHT - LEFT - 52 - textWidth(size, 9) - 10;
    const lines = wrap(name, 9.5, room);
    lines.forEach((t, i) => {
      if (i) f.need(12);
      f.page.textRGB(LEFT + 52, f.y, t, 9.5, { rgb: INK });
      if (i < lines.length - 1) f.y -= 12;
    });
    f.y -= 12;
    const notes = [jp?.holdDown && !finish ? "Narrow: hold it down most." : "", jp?.faceUp.startsWith("Back face up") ? jp.faceUp : "", jp?.banding ? `Edge band: ${jp.banding}` : ""].filter(Boolean);
    for (const t of notes) f.para(t, 8, { x: LEFT + 52, rgb: MUTED, gap: 2 });
    f.y -= 2;
  }

  // The toolpaths in the file's order, a line where the bit changes.
  f.heading(`Cuts, already set up in the file (${minutesText(c2d.time.total)})`);
  on.forEach((x, i) => {
    if (i === 0 || on[i - 1].toolNumber !== x.toolNumber) {
      f.y -= 2;
      f.para(`${i === 0 ? (job.keeps ? `Still in after sheet #${job.keeps}:` : "Load") : "Change to"} ${bitLine(x).replace(/^BIT /, "bit #")}`, 9.5, { bold: true, rgb: ACCENT });
    }
    const right = `${countOf(x)}, ${x.minutes < 1 ? "<1" : Math.round(x.minutes)} min`;
    const lines = wrap(x.name, 9.5, RIGHT - LEFT - 18 - textWidth(right, 9) - 10);
    f.need(12 * lines.length);
    f.page.rectRGB(LEFT + 2, f.y - 1, 7, 7, { stroke: INK, width: 0.6 });
    f.page.textRGB(RIGHT, f.y, right, 9, { rgb: MUTED, align: "right" });
    lines.forEach((t, k) => {
      f.page.textRGB(LEFT + 18, f.y, t, 9.5, { rgb: INK });
      if (k < lines.length - 1) f.y -= 12;
    });
    f.y -= 13;
  });
  if (finish) f.para("Stop: the router is done. Finish on the saw.", 9.5, { bold: true });
  for (const x of c2d.steps.filter((s) => !s.enabled)) f.para(`"${x.name}" is in the file switched off: ${x.off}.`, 8.5, { rgb: MUTED });
  for (const w of c2d.check.warnings.filter((x) => x.layer !== "PROFILE_THRU" || !finish)) f.para(`Check: ${w.layer ? `${w.layer}: ` : ""}${w.text}. ${w.fix}.`, 8.5, { bold: true });
  for (const note of job.notes.filter((x) => x.startsWith(HAND_DRILL))) f.para(note, 8.5, { bold: true });

  return doc.bytes();
}
