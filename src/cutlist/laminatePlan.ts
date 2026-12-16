// The laminate's cut plan in words and as a PDF: each size of piece with its number, what it covers and where it goes, then every
// sheet drawn with the numbers on it (src/cutlist/laminate.ts works the layout out). Loaded when the plan is opened.
import { lenU, type Units } from "../nesting/format";
import { fitSize } from "../nesting/diagram";
import { wrap } from "./documents";
import { sheetWords, tooBigText, type LaminateLayout } from "./laminate";
import { LETTER, PdfDoc, fit, type PdfPage } from "./pdf";

/** What to do with the pieces, said with the plan. */
export const PLAN_NOTE = "Cut each piece at its cut size. Glue the edge strips on first and trim them flush, then the faces over them.";

/** "Test blue, 0.9 mm: 8 sheets, 4 x 10 ft". */
export function planTitle(l: LaminateLayout, metric: boolean): string {
  const n = l.sheets.length;
  return `${l.name}, ${Math.round(l.thickness * 1e5) / 100} mm: ${n} ${n === 1 ? "sheet" : "sheets"}, ${sheetWords(l.stock, metric)}`;
}

/** How full the sheets are, and what the pieces' area alone would take. */
export function planFill(l: LaminateLayout): string {
  if (!l.sheets.length) return "";
  return `${Math.round(l.used * 100)}% of ${l.sheets.length === 1 ? "the sheet" : "the sheets"} used.${l.sheets.length > l.least ? ` The area alone asks for ${l.least}.` : ""} ${l.turns ? "Pieces may be turned." : "Every piece runs along the sheet."}`;
}

export interface PlanRow {
  no: number;
  what: string;
  /** As it ends up, along the sheet first. */
  finished: string;
  /** As it is cut. */
  cut: string;
  qty: number;
  on: string;
  tooBig: boolean;
}

/** The pieces as rows, numbered as the drawings number them. */
export function planRows(l: LaminateLayout, u: Units): PlanRow[] {
  const e = l.stock.extra;
  return l.needs.map((n, i) => ({
    no: i + 1,
    what: n.what,
    finished: `${lenU(n.along, u)} x ${lenU(n.across, u)}`,
    cut: `${lenU(n.along + e, u)} x ${lenU(n.across + e, u)}`,
    qty: n.qty,
    on: n.on.map((o) => `${o.name} (${o.qty})`).join(", "),
    tooBig: l.tooBig.includes(i),
  }));
}

/** The pieces of one sheet, counted: "1 (x3), 4 (x2)". */
export const sheetPieces = (sheet: LaminateLayout["sheets"][number]): string => {
  const by = new Map<number, number>();
  for (const p of sheet) by.set(p.need + 1, (by.get(p.need + 1) ?? 0) + 1);
  return [...by].sort((a, b) => a[0] - b[0]).map(([no, n]) => (n > 1 ? `${no} (x${n})` : `${no}`)).join(", ");
};

/** The cut plan as a PDF: the pieces, then every sheet drawn. */
export function laminatePdf(layouts: LaminateLayout[], title: string, u: Units, metric: boolean): Uint8Array {
  const doc = new PdfDoc({ title: `Laminate cut plan: ${title}`, creator: "Sawhorse" });
  const [W, H] = LETTER;
  const [left, right, bottom] = [48, W - 48, 56];
  for (const l of layouts) {
    const head = `${title}: ${planTitle(l, metric)}`;
    let p: PdfPage = doc.page();
    let y = H - 56;
    const next = () => {
      p = doc.page();
      y = H - 56;
      p.text(left, y, fit(`${head} (continued)`, 11, right - left, true), 11, { bold: true });
      y -= 22;
    };
    const need = (h: number) => void (y - h < bottom && next());
    const para = (s: string, size: number, gray = 0) => {
      for (const line of wrap(s, size, right - left)) {
        need(size + 3);
        p.text(left, y, line, size, { gray });
        y -= size + 3;
      }
    };
    for (const line of wrap(head, 15, right - left, true)) {
      p.text(left, y, line, 15, { bold: true });
      y -= 19;
    }
    if (l.error) para(`No plan: ${l.error}`, 10);
    para([planFill(l), tooBigText(l, (m) => lenU(m, u)) ?? "", PLAN_NOTE].filter(Boolean).join(" "), 9, 0.3);
    y -= 8;
    const cols: [string, number, boolean][] = [["No.", left + 18, true], ["Covers", left + 28, false], ["Cut at", left + 126, false], ["Finished", left + 240, false], ["Pieces", left + 376, true], ["On", left + 386, false]];
    const header = () => {
      for (const [label, x, r] of cols) p.text(x, y, label.toUpperCase(), 7.5, { bold: true, gray: 0.35, align: r ? "right" : "left" });
      y -= 4;
      p.line(left, y, right, y, 0.6);
      y -= 11;
    };
    header();
    for (const r of planRows(l, u)) {
      const on = wrap(r.on, 7.5, right - left - 386);
      const h = Math.max(12, on.length * 9 + 3);
      if (y - h < bottom) {
        next();
        header();
      }
      p.text(left + 18, y, String(r.no), 9, { bold: true, align: "right" });
      p.text(left + 28, y, r.what, 9);
      p.text(left + 126, y, r.tooBig ? "too big for a sheet" : r.cut, 9, { bold: true });
      p.text(left + 240, y, r.finished, 9);
      p.text(left + 376, y, String(r.qty), 9, { align: "right" });
      on.forEach((line, i) => p.text(left + 386, y - i * 9, line, 7.5));
      y -= h;
    }
    const scale = (right - left) / l.stock.length;
    const tall = l.stock.width * scale;
    l.sheets.forEach((sheet, i) => {
      if (i === 0 || y - tall - 40 < bottom) next();
      p.text(left, y, fit(`Sheet ${i + 1} of ${l.sheets.length}: pieces ${sheetPieces(sheet)}`, 9, right - left, true), 9, { bold: true });
      y -= 6 + tall;
      p.rect(left, y, right - left, tall, { stroke: 0, width: 1 });
      for (const q of sheet) {
        const [x, w, h] = [left + q.x * scale, q.w * scale, q.h * scale];
        const top = y + tall - q.y * scale;
        p.rect(x, top - h, w, h, { stroke: 0.25, width: 0.4, fill: 0.95 });
        const no = String(q.need + 1);
        const size = fitSize(w, h, no.length, 12);
        const cut = `${lenU(q.w, u)} x ${lenU(q.h, u)}`;
        const small = fitSize(w, h - 13, cut.length, 7);
        const both = size >= 9 && small >= 5;
        if (size > 0) p.text(x + w / 2, top - h / 2 - size * 0.35 + (both ? 4 : 0), no, size, { align: "center", bold: true });
        if (both) p.text(x + w / 2, top - h / 2 - 9, cut, small, { align: "center", gray: 0.25 });
      }
      y -= 22;
    });
  }
  return doc.bytes();
}
