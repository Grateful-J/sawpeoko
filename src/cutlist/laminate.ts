// Laminate bought as sheets: every piece the model's parts ask for (plugins/cabinet-generator/laminate.js puts them on each part's
// shopping list), laid out on whole sheets, so the count is of a layout that can be cut and not of areas added up.
//
// - A piece is cut larger than what it covers, each way (`extra`, Wilsonart's 1/2 in to start), and trimmed flush once it is glued.
//   Between two pieces is the saw's kerf.
// - Every layout is made of cuts that go straight across what they cut (a guillotine layout), so a track saw can make it.
// - A piece runs along the sheet unless the laminate has no pattern; another laminate than the project's main one keeps its pattern.
// - The layout is tried in several orders and the one with the fewest sheets is kept: it is a good layout, not a proof that none is
//   better. `least` is what the area alone asks for, and no layout can use fewer.
// - checkLaminate works out again, from the pieces asked for, that each is there once, on the sheet, clear of every other by a kerf.
//   A layout that fails it is never shown as a count.
// Pure: no kernel, no DOM. Metres.
import type { CutList, Item } from "../kernel/types";
import { readPiece } from "../../plugins/cabinet-generator/laminate.js";

/** What the pieces are cut from, and how. */
export interface LaminateStock {
  /** The project's main laminate: the one `noGrain` speaks for. */
  name: string;
  width: number;
  length: number;
  extra: number;
  noGrain: boolean;
  kerf: number;
}

/** One size of piece: what it covers, finished, and how many. */
export interface LaminateNeed {
  what: string;
  along: number;
  across: number;
  qty: number;
  /** The parts it goes on, and how many on each. */
  on: { name: string; qty: number }[];
}
export interface PlacedPiece {
  /** Which of the layout's `needs`. */
  need: number;
  /** Its corner on the sheet: x along the length, y across. */
  x: number;
  y: number;
  /** Its size as cut, along the sheet's length and across. */
  w: number;
  h: number;
  turned: boolean;
}
export interface LaminateLayout {
  name: string;
  thickness: number;
  stock: LaminateStock;
  /** Whether its pieces may be turned. */
  turns: boolean;
  needs: LaminateNeed[];
  /** Needs (by index) that fit no sheet, however they lie: not in the count. */
  tooBig: number[];
  sheets: PlacedPiece[][];
  /** The fewest sheets the pieces' area alone asks for. */
  least: number;
  /** The share of the sheets' area the pieces take as cut, 0 to 1. */
  used: number;
  /** Why there is no count, or null. */
  error: string | null;
}

/** More pieces of one laminate than this is not a kitchen, and laying them out would stop the page. */
export const MAX_PIECES = 4000;
const EPS = 1e-9;

/** The pieces asked for, by laminate, sizes alike together. `ownerOf` names the cabinet a part is in. */
export function laminateNeeds(list: CutList | null, countLeftOut = true, ownerOf?: (item: Item) => string | null): { name: string; thickness: number; needs: LaminateNeed[] }[] {
  const by = new Map<string, { name: string; thickness: number; needs: Map<string, LaminateNeed> }>();
  for (const row of list?.rows ?? []) {
    if (row.qty <= 0 || !row.bom?.length || (row.included === false && !countLeftOut)) continue;
    for (const b of row.bom) {
      const p = readPiece(b.item);
      if (!p || !(b.qty > 0)) continue;
      const key = `${p.name}|${Math.round(p.thickness * 1e6)}`;
      const lam = by.get(key) ?? { name: p.name, thickness: p.thickness, needs: new Map<string, LaminateNeed>() };
      by.set(key, lam);
      const size = `${p.what}|${Math.round(p.along * 1e5)}|${Math.round(p.across * 1e5)}`;
      const need = lam.needs.get(size) ?? { what: p.what, along: p.along, across: p.across, qty: 0, on: [] };
      lam.needs.set(size, need);
      need.qty += b.qty * row.qty;
      const add = (name: string, qty: number) => {
        const had = need.on.find((o) => o.name === name);
        if (had) had.qty += qty;
        else need.on.push({ name, qty });
      };
      // By cabinet only when every piece of the row is one of its copies: else by the part, so the numbers add up.
      if (ownerOf && row.occurrences.length === row.qty) for (const o of row.occurrences) add([ownerOf(o.item), row.name].filter(Boolean).join(": "), b.qty);
      else add(row.name, b.qty * row.qty);
    }
  }
  return [...by.values()]
    .map((l) => ({ ...l, needs: [...l.needs.values()].sort((a, b) => b.along * b.across - a.along * a.across || b.along - a.along || a.what.localeCompare(b.what)) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.thickness - b.thickness);
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** One piece to place, its sizes a kerf larger. */
interface Todo {
  need: number;
  w: number;
  h: number;
}
interface Rule {
  order: (a: Todo, b: Todo) => number;
  fit: (free: Box, w: number, h: number) => number;
  /** Cut the shorter leftover off first, or the longer. */
  short: boolean;
  /** The first sheet with room, or the best place on any. */
  first: boolean;
}

const ORDERS: Rule["order"][] = [
  (a, b) => b.w * b.h - a.w * a.h || b.w - a.w,
  (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  (a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h) || Math.max(b.w, b.h) - Math.max(a.w, a.h),
  (a, b) => b.h - a.h || b.w - a.w,
];
const FITS: Rule["fit"][] = [(f, w, h) => f.w * f.h - w * h, (f, w, h) => Math.min(f.w - w, f.h - h), (f, w, h) => Math.max(f.w - w, f.h - h)];
const RULES: Rule[] = ORDERS.flatMap((order) => FITS.flatMap((fit) => [true, false].flatMap((short) => [true, false].map((first) => ({ order, fit, short, first })))));

/** Lay pieces on sheets by one rule, or null once it takes more than `most` sheets. */
function pack(todo: Todo[], W: number, H: number, turns: boolean, rule: Rule, most: number): (Todo & { sheet: number; x: number; y: number; turned: boolean })[] | null {
  const free: Box[][] = [];
  const out: (Todo & { sheet: number; x: number; y: number; turned: boolean })[] = [];
  for (const t of [...todo].sort(rule.order)) {
    let best: { sheet: number; i: number; w: number; h: number; turned: boolean; score: number } | null = null;
    const look = (sheet: number) =>
      free[sheet].forEach((f, i) => {
        for (const turned of turns ? [false, true] : [false]) {
          const [w, h] = turned ? [t.h, t.w] : [t.w, t.h];
          if (w > f.w + EPS || h > f.h + EPS) continue;
          const score = rule.fit(f, w, h);
          if (!best || score < best.score - EPS) best = { sheet, i, w, h, turned, score };
        }
      });
    for (let s = 0; s < free.length && !(rule.first && best); s++) look(s);
    if (!best) {
      if (free.length >= most) return null;
      free.push([{ x: 0, y: 0, w: W, h: H }]);
      look(free.length - 1);
    }
    const b = best as { sheet: number; i: number; w: number; h: number; turned: boolean } | null;
    if (!b) return null;
    const boxes = free[b.sheet];
    const f = boxes.splice(b.i, 1)[0];
    out.push({ need: t.need, w: b.w, h: b.h, sheet: b.sheet, x: f.x, y: f.y, turned: b.turned });
    const [dw, dh] = [f.w - b.w, f.h - b.h];
    // The first cut goes right across the box: either beside the piece, or above it.
    const beside = rule.short ? dw <= dh : dw > dh;
    const right = { x: f.x + b.w, y: f.y, w: dw, h: beside ? b.h : f.h };
    const top = { x: f.x, y: f.y + b.h, w: beside ? f.w : b.w, h: dh };
    for (const r of [right, top]) if (r.w > EPS && r.h > EPS) boxes.push(r);
  }
  return out;
}

/** One laminate's pieces on its sheets. */
export function layLaminate(lam: { name: string; thickness: number; needs: LaminateNeed[] }, stock: LaminateStock): LaminateLayout {
  const turns = stock.noGrain && lam.name === stock.name;
  const { width, length, extra, kerf } = stock;
  const cut = lam.needs.map((n) => ({ w: n.along + extra, h: n.across + extra }));
  const fits = (c: { w: number; h: number }) => (c.w <= length + EPS && c.h <= width + EPS) || (turns && c.h <= length + EPS && c.w <= width + EPS);
  const tooBig = cut.flatMap((c, i) => (fits(c) ? [] : [i]));
  const base: LaminateLayout = { name: lam.name, thickness: lam.thickness, stock, turns, needs: lam.needs, tooBig, sheets: [], least: 0, used: 0, error: null };
  const count = lam.needs.reduce((n, x) => n + x.qty, 0);
  if (lam.needs.some((n) => !Number.isInteger(n.qty))) return { ...base, error: `${lam.name}: a part asks for part of a piece. Rebuild its cabinet.` };
  if (count > MAX_PIECES) return { ...base, error: `${lam.name}: ${count} pieces is more than can be laid out.` };
  const todo: Todo[] = cut.flatMap((c, need) => (tooBig.includes(need) ? [] : Array.from({ length: lam.needs[need].qty }, () => ({ need, w: c.w + kerf, h: c.h + kerf }))));
  if (!todo.length) return base;
  const area = todo.reduce((a, t) => a + (t.w - kerf) * (t.h - kerf), 0);
  const least = Math.ceil(area / (width * length) - 1e-6);
  // A kerf is lost between pieces, not at the sheet's edge: the sheet is a kerf larger each way, as the pieces are.
  let best: ReturnType<typeof pack> = null;
  let sheets = Infinity;
  for (const rule of RULES) {
    const got = pack(todo, length + kerf, width + kerf, turns, rule, sheets === Infinity ? todo.length : sheets - 1);
    if (!got) continue;
    best = got;
    sheets = Math.max(...got.map((p) => p.sheet)) + 1;
    if (sheets <= least) break;
  }
  if (!best) return { ...base, least, error: `${lam.name}: the pieces could not be laid out.` };
  const out: PlacedPiece[][] = Array.from({ length: sheets }, () => []);
  for (const p of best) out[p.sheet].push({ need: p.need, x: p.x, y: p.y, w: p.w - kerf, h: p.h - kerf, turned: p.turned });
  const full = (s: PlacedPiece[]) => s.reduce((a, p) => a + p.w * p.h, 0);
  out.sort((a, b) => full(b) - full(a));
  const layout = { ...base, sheets: out, least, used: area / (sheets * width * length) };
  const wrong = checkLaminate(layout);
  return wrong ? { ...base, least, error: `${lam.name}: ${wrong}` } : layout;
}

/** What is wrong with a layout, worked out again from the pieces asked for, or null. */
export function checkLaminate(l: LaminateLayout): string | null {
  const { width, length, extra, kerf } = l.stock;
  const left = l.needs.map((n, i) => (l.tooBig.includes(i) ? 0 : n.qty));
  for (const sheet of l.sheets) {
    for (const [i, p] of sheet.entries()) {
      const n = l.needs[p.need];
      if (!n) return "a piece on a sheet is not one the parts ask for.";
      left[p.need]--;
      const [w, h] = p.turned ? [n.across, n.along] : [n.along, n.across];
      if (Math.abs(p.w - w - extra) > 1e-6 || Math.abs(p.h - h - extra) > 1e-6) return "a piece is drawn at another size than its part asks for.";
      if (p.turned && !(l.stock.noGrain && l.name === l.stock.name)) return "a piece is turned across the pattern.";
      if (p.x < -1e-6 || p.y < -1e-6 || p.x + p.w > length + 1e-6 || p.y + p.h > width + 1e-6) return "a piece runs off its sheet.";
      for (const q of sheet.slice(i + 1)) if (p.x < q.x + q.w + kerf - 1e-6 && q.x < p.x + p.w + kerf - 1e-6 && p.y < q.y + q.h + kerf - 1e-6 && q.y < p.y + p.h + kerf - 1e-6) return "two pieces are closer than a saw cut.";
    }
  }
  return left.every((n) => n === 0) ? null : "not every piece is on a sheet.";
}

/** Every laminate in the cut list on its sheets. */
export function laminateLayouts(list: CutList | null, stock: LaminateStock, countLeftOut = true, ownerOf?: (item: Item) => string | null): LaminateLayout[] {
  return laminateNeeds(list, countLeftOut, ownerOf).map((l) => layLaminate(l, stock));
}

/** A sheet's size in words: "4 x 10 ft" when it is whole feet, else inches or millimetres. */
export function sheetWords(s: Pick<LaminateStock, "width" | "length">, metric: boolean): string {
  if (metric) return `${Math.round(s.width * 1000)} x ${Math.round(s.length * 1000)} mm`;
  const ft = [s.width, s.length].map((m) => m / 0.3048);
  if (ft.every((f) => Math.abs(f - Math.round(f)) < 1e-4)) return `${Math.round(ft[0])} x ${Math.round(ft[1])} ft`;
  return `${[s.width, s.length].map((m) => Math.round((m / 0.0254) * 100) / 100).join(" x ")} in`;
}

/** The pieces that fit no sheet, in one line, or null. */
export function tooBigText(l: LaminateLayout, say: (m: number) => string): string | null {
  if (!l.tooBig.length) return null;
  const n = l.tooBig.reduce((t, i) => t + l.needs[i].qty, 0);
  const names = l.tooBig.slice(0, 3).map((i) => `${l.needs[i].what} ${say(l.needs[i].along)} x ${say(l.needs[i].across)}`);
  return `${n} ${n === 1 ? "piece" : "pieces"} of ${l.name} ${n === 1 ? "is" : "are"} larger than the sheet and not counted: ${names.join(", ")}${l.tooBig.length > 3 ? "…" : ""}. Use a bigger sheet, or plan a seam.`;
}
