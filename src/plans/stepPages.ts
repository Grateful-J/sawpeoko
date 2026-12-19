// The build steps on paper: six to a page, read left to right, each with its picture, its number, what goes in and one or two
// short lines (src/plans/steps.ts, stepView.ts). A step never splits over two pages.
import type { Piece } from "../fit/pieces";
import type { Assembly } from "./assembly";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { GRAY, INK, MARGIN, poly, text, wrap, type Page } from "./shapes";
import { buildSteps, type BuildStep, type GuideRefs } from "./steps";
import { stepView } from "./stepView";
import type { Lengths } from "./units";

const COLS = 3;
const ROWS = 2;
const GAP = 14;
const CELL_W = (WIDTH - GAP * (COLS - 1)) / COLS;
const CELL_H = (BOTTOM - TOP - GAP * (ROWS - 1)) / ROWS;
const SIZE = 8.5;
const LEAD = SIZE + 2;

/** Which pieces a step drawn once for several drawers takes: "Drawer 1: 31 · Drawer 3: 41". Null when the picture says it. */
export const takes = (step: BuildStep, idOf: (p: Piece) => string): string | null =>
  step.each ? step.each.map((same) => same.map((p) => `${/^(Drawer|Tray) \d+/.exec(p.name)![0]}: ${idOf(p)}`).join(" · ")).join(" · ") : null;

/** The pages of one cabinet's steps; none when the plan is refused. `idOf`: what is written on a piece (its nest label, else its letter).
 * `guide`: where the hardware guide's pages are, for the steps that fit hardware. */
export function stepPages(a: Assembly, where: string, title: string, now: Date, L: Lengths, idOf: (p: Piece) => string, guide: GuideRefs = {}): Page[] {
  const { steps, error } = buildSteps(a, L, guide);
  if (a.error) return [];
  const head = `${a.fact.title} · put it together`;
  const sub = `${steps.length} steps, left to right. What goes in is amber, with its label. ${where}`;
  if (error) {
    const p = framed(title, head, where, now);
    p.shapes.push(text(MARGIN, TOP + 14, `No steps: ${error}`, { size: 10 }));
    return [p];
  }
  const pages: Page[] = [];
  steps.forEach((s, i) => {
    const slot = i % (COLS * ROWS);
    if (slot === 0) pages.push(framed(title, head, sub, now));
    const page = pages[pages.length - 1];
    const x = MARGIN + (slot % COLS) * (CELL_W + GAP);
    const y = TOP + Math.floor(slot / COLS) * (CELL_H + GAP);
    page.shapes.push(poly([[[x, y], [x + CELL_W, y], [x + CELL_W, y + CELL_H], [x, y + CELL_H]]], { stroke: [215, 215, 212], width: 0.5 }));
    const ids = takes(s, idOf);
    const lines = [...(ids ? wrap(ids, SIZE, CELL_W - 16) : []), ...s.text.flatMap((t) => wrap(t, SIZE, CELL_W - 16))];
    const textH = 20 + lines.length * LEAD + 4;
    page.shapes.push(...stepView(s, { x: x + 4, y: y + 14, w: CELL_W - 8, h: CELL_H - textH - 16 }, idOf));
    page.shapes.push(text(x + 8, y + 11, s.stage, { size: 7.5, bold: true, rgb: GRAY, tag: "stage" }));
    const ty = y + CELL_H - textH + 12;
    page.shapes.push(text(x + 8, ty, `${i + 1}  ${s.title}`, { size: 11, bold: true, rgb: INK, tag: "step" }));
    lines.forEach((l, k) => page.shapes.push(text(x + 8, ty + 12 + k * LEAD, l, { size: SIZE, tag: "line" })));
  });
  return pages;
}
