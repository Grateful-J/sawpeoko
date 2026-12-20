// An assembly sheet's first page: the front view on the left; the parts and the hardware on the right; what is done by hand
// (the planner's own rows) across the bottom. The steps follow it (stepPages.ts). What does not fit goes on a continuation
// page, never smaller than MIN_PT. A cabinet the planner refuses gets its error and no drawing.
import type { Assembly, PartItem } from "./assembly";
import { frontView } from "./assemblyView";
import { finishOf } from "./finish";
import { labelsOf, type NestPiece } from "./nestmatch";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { GRAY, INK, MARGIN, text, wrap, type Page, type Shape } from "./shapes";
import { stepPages } from "./stepPages";
import type { GuideRefs } from "./steps";
import { layoutTable, SIZE, type Col } from "./tables";
import { oneUnit, squareText, type Lengths } from "./units";

const LEAD = SIZE + 2;
const LEFT_W = 300;
const RIGHT_X = MARGIN + LEFT_W + 20;
const RIGHT_W = WIDTH - LEFT_W - 20;
const HAND_MAX = 190;

/** A size no fraction writes ("19.27313") to the thousandth, the most a caliper reads: nothing is cut from the paper. */
const thousandths = (t: string) => t.replace(/(\d+\.\d{3})\d+/g, (_, d: string) => d.replace(/\.?0+$/, ""));

/** The planner's cut size as thickness x width x length: its thinnest side, its longest, the rest between. */
export const cutSize = (b: PartItem["blank"], L: Lengths): string => {
  const [t, w, l] = [...b].sort((x, y) => x - y);
  return [t, w, l].map((m) => thousandths(L.exact(m))).join(" × ");
};

const ID_W = 40;
/** The parts table's columns. With a nesting the first is each part's label, the number on its sticker and on every other
 * paper; with none, its letter in the front view. */
export const partCols = (L: Lengths, w: number, labelled = false): Col[] => [
  { head: labelled ? "Label" : "", w: ID_W },
  { head: "Part", w: 150 },
  { head: "Qty", w: 24, align: "right" },
  { head: `Cut size, T × W × L (${L.short})`, w: w - ID_W - 150 - 24 - 88 },
  { head: "Material", w: 88 },
];

/** What is written on each copy of each part: the labels of the pieces the nest gave it, else the part's letter. */
export const idsOf = (parts: readonly { letter: string; copies: readonly unknown[] }[], pieces?: NestPiece[][][]): string[][] =>
  parts.map((p, i) => p.copies.map((_, k) => { const tags = labelsOf(pieces?.[i]?.[k] ?? []); return tags === "-" ? p.letter : tags; }));

/** What is written on a piece of the cabinet, by its copy's name: for the labels on a step's picture. */
export function labelOf(parts: Assembly["parts"], pieces?: NestPiece[][][]): (p: { name: string; letter: string }) => string {
  const ids = idsOf(parts, pieces);
  const label = new Map(parts.flatMap((p, i) => p.copies.map((c, k) => [c.name, ids[i][k]] as const)));
  return (p) => label.get(p.name) ?? p.letter;
}

/** The parts table's rows: what is written on the part ("28a, 28b"; its letter with no nesting, or where the nest does not
 * place it), its name (and its copies' names when they differ), quantity, cut size and material. */
export function partRows(a: Pick<Assembly, "parts">, L: Lengths, ids: string[][] = idsOf(a.parts)): string[][] {
  return a.parts.map((p, i) => {
    const names = p.copies.map((c) => c.name);
    const alias = names.length > 1 || names[0] !== p.name ? ` (${names.join(", ")})` : "";
    return [[...new Set(ids[i])].join(", "), `${p.name}${alias}`, String(p.copies.length), cutSize(p.blank, L), p.material];
  });
}

/** The planner's rows a person with the parts in hand needs: not the glue-up, which is a step of its own, nor the ones that
 * only name a setting to change before cutting ("choose Dado ends > Through"). */
export const benchRows = (a: Pick<Assembly, "hand">): Assembly["hand"] =>
  a.hand.filter((r) => r.about !== "Assembly" && !(r.kind === "Check" && /: (choose [^.]* > |(a saw can finish it: )?no setting removes it|check the part's outline in the model)/.test(r.text)));

const hardwareCols = (w: number): Col[] => [
  { head: "Hardware", w: w - 100 },
  { head: "Part no.", w: 70 },
  { head: "Qty", w: 30, align: "right" },
];
export const hardwareRows = (a: Assembly): string[][] => a.hardware.map((h) => [h.item, h.sku ?? "", h.unit === "each" ? String(h.qty) : `${h.qty} ${h.unit}`]);

/** Paragraphs from (x, y) down: a gray tag column, then the wrapped text. Those that fit; the rest come back. */
function paragraphs(rows: { tag: string; text: string }[], x: number, y: number, w: number, maxH: number, force: boolean) {
  const shapes: Shape[] = [];
  let h = 0;
  let k = 0;
  for (; k < rows.length; k++) {
    const lines = wrap(rows[k].text, SIZE, w - 34);
    const need = lines.length * LEAD + 3;
    if (h + need > maxH && !(force && k === 0)) break;
    shapes.push(text(x, y + h + SIZE, rows[k].tag, { size: SIZE, bold: true, rgb: GRAY }));
    lines.forEach((l, i) => shapes.push(text(x + 34, y + h + SIZE + i * LEAD, l, { size: SIZE, rgb: INK })));
    h += need;
  }
  return { shapes, height: h, rest: rows.slice(k) };
}

/** Every page of one cabinet's sheet: the first page, then the steps. `pieces`: the nest's pieces for each copy of each part
 * (`matchPieces`); none when there is no nesting. `guide`: where the hardware guide's pages are, for the steps. */
export function assemblyPages(a: Assembly, where: string, title: string, now: Date, L: Lengths, pieces?: NestPiece[][][], guide: GuideRefs = {}): Page[] {
  const f = a.fact;
  const fin = f.sizes && !a.error ? finishOf(f.sizes, L) : { depth: "", width: "" };
  const sub = a.error ? where : `${L.len(a.width)} × ${L.len(a.height)} × ${L.len(a.depth)} (width × height × depth)${[fin.depth, fin.width].filter(Boolean).map((t) => `, ${t}`).join("")} · ${where}`;
  const first = framed(title, f.title, sub, now);
  if (a.error) {
    first.shapes.push(text(MARGIN, TOP + 14, "The planner refuses this cabinet, so there is nothing to draw.", { size: 11, bold: true }));
    wrap(a.error, 10, WIDTH).forEach((l, i) => first.shapes.push(text(MARGIN, TOP + 34 + i * 14, l, { size: 10 })));
    return [first];
  }
  const pages = [first];
  const ids = idsOf(a.parts, pieces);
  let parts = partRows(a, L, ids);
  let hw = hardwareRows(a).map(([item, ...rest]) => [oneUnit(item, L), ...rest]);
  let hand: { tag: string; text: string }[] = benchRows(a).map((r) => ({ tag: r.kind, text: oneUnit(`${r.about}: ${r.text}`, L) }));
  const head = (p: Page, x: number, y: number, s: string) => p.shapes.push(text(x, y + 8, s, { size: 9, bold: true }));
  // The right column, top down: parts, then the hardware once every part is placed.
  const right = (p: Page, x: number, w: number, y0: number, maxY: number) => {
    let y = y0;
    if (parts.length) {
      const t = layoutTable(partCols(L, w, !!pieces), parts, x, y, maxY - y, y === y0 && p !== first);
      p.shapes.push(...t.shapes);
      parts = t.rest;
      y += t.height + 8;
    }
    if (!parts.length && hw.length) {
      const t = layoutTable(hardwareCols(w), hw, x, y, maxY - y, false);
      p.shapes.push(...t.shapes);
      hw = t.rest;
      y += t.height + 8;
    }
  };
  // The first page: the view, the right column, the planner's rows along the bottom.
  const handNeed = hand.reduce((n, r) => n + wrap(r.text, SIZE, WIDTH - 34).length * LEAD + 3, 18);
  const handH = hand.length ? Math.min(HAND_MAX, handNeed) : 0;
  const upper = BOTTOM - TOP - handH - (handH ? 10 : 0);
  const view = frontView(a, L, { x: MARGIN, y: TOP, w: LEFT_W, h: upper - 18 }, (p, k) => ids[a.parts.indexOf(p)][k]);
  const stacked = a.parts.some((p) => p.copies.some((c) => /^Box \d+ /.test(c.name)));
  // Right under the view, however much of its box the cabinet fills.
  const under = Math.max(...view.shapes.map((s) => (s.k === "line" ? Math.max(s.y1, s.y2) : s.k === "rect" ? s.y + s.h : s.k === "text" ? s.y : 0)));
  first.shapes.push(...view.shapes, text(MARGIN + LEFT_W / 2, under + 14, stacked ? "From the front. Each box has its own check for square, at its step." : `From the front. Square when both diagonals across the back read ${squareText(a, L)}.`, { size: SIZE, align: "center", rgb: GRAY, tag: "square" }));
  right(first, RIGHT_X, RIGHT_W, TOP, TOP + upper);
  if (hand.length) {
    const y = BOTTOM - handH;
    head(first, MARGIN, y, "By hand");
    const r = paragraphs(hand, MARGIN, y + 14, WIDTH, handH - 14, true);
    first.shapes.push(...r.shapes);
    hand = r.rest;
  }
  // Whatever did not fit: continuation pages, two columns.
  for (let guard = 0; (parts.length || hw.length || hand.length) && guard < 20; guard++) {
    const p = framed(title, `${f.title} (continued)`, sub, now);
    pages.push(p);
    right(p, MARGIN, LEFT_W, TOP, BOTTOM);
    if (hand.length) {
      head(p, RIGHT_X, TOP, "By hand");
      const r = paragraphs(hand, RIGHT_X, TOP + 14, RIGHT_W, BOTTOM - TOP - 14, true);
      p.shapes.push(...r.shapes);
      hand = r.rest;
    }
  }
  const byName = new Map(a.parts.flatMap((p, i) => p.copies.map((c, k) => [c.name, ids[i][k]])));
  return [...pages, ...stepPages(a, where, title, now, L, (p) => byName.get(p.name) ?? p.letter, guide)];
}
