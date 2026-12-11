// The parts checklist: a printed list of every piece to tick off as it comes off the machine or the
// saw, in the order to assemble them. Sections: base frames first (they go in first); then each
// cabinet in install order (wall by wall, left to right); then the cabinets on no run; then parts
// that belong to none of these. Rows come from the planner's copies (one per copy), matched to the
// nesting's placements by part name, so a copy the nesting has not placed still has its row ("-").
// Pure: the pages are shapes; nothing here changes a cabinet or the model.
import type { Placement } from "../kernel/types";
import { assemblyIndex } from "../lib/assembly";
import type { ReviewInput } from "../review/packet";
import { assembly, byLabel } from "./assembly";
import { cutSize } from "./assemblyPages";
import { factsOf, type Fact, type Facts } from "./facts";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { FAINT, GRAY, INK, line, MARGIN, rect, text, wrap, type Page } from "./shapes";
import { rowLines, SIZE, tableWidth, type Col } from "./tables";
import { lengths, type Lengths } from "./units";
import { installPlan, type InstallPlan } from "./walls";

/** One piece to tick: its assembly letter ("-" for none), its nest label and part, its sheet, its size. */
export interface ChecklistRow {
  letter: string;
  tag: string;
  part: string;
  sheet: string;
  size: string;
}
export interface ChecklistSection {
  heading: string;
  /** Why there are no rows (a cabinet the planner refuses, or without settings). */
  note: string | null;
  rows: ChecklistRow[];
}

/** 1 -> "1st", 12 -> "12th", 23 -> "23rd". */
export function ordinal(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** Letters A, B ... then AA; "-" (no letter) last. */
const byLetter = (a: string, b: string) => (a === "-" ? 1 : b === "-" ? -1 : a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
const byRow = (a: ChecklistRow, b: ChecklistRow) => byLetter(a.letter, b.letter) || a.tag.localeCompare(b.tag, undefined, { numeric: true }) || a.part.localeCompare(b.part);

/** A nest placement and who holds it (null: a part on its own). */
interface Owned {
  p: Placement;
  sheet: string;
  owner: { id: number; name: string } | null;
}

const SHAPE = (s: unknown) => (Array.isArray(s) ? (s as [number, number, number]) : ([0, 0, 0] as [number, number, number]));

/** Every nest placement with the cabinet, base frame or other owner it belongs to (by the model's tree). */
function placedOf(input: ReviewInput): { byOwner: Map<number, Owned[]>; orphans: Owned[] } {
  const ownerOf = assemblyIndex({ nodes: input.nodes, objects: input.objects ?? [] });
  const byOwner = new Map<number, Owned[]>();
  const orphans: Owned[] = [];
  for (const pc of input.nesting?.pieces ?? []) {
    const sheet = `${pc.kind === "sheet" ? "S" : "B"}${pc.index}`;
    for (const p of pc.placements) {
      const owner = ownerOf(p.item);
      const q: Owned = { p, sheet, owner: owner ? { id: owner.id, name: owner.name } : null };
      if (!owner) orphans.push(q);
      else {
        const list = byOwner.get(owner.id);
        if (list) list.push(q);
        else byOwner.set(owner.id, [q]);
      }
    }
  }
  return { byOwner, orphans };
}

/** The nest labels of each cabinet's placed parts: owner id -> copy name -> its tags, in the nest's order.
 * The assembly sheet's Labels column reads it (the same owner lookup as the checklist). */
export function nestTags(input: ReviewInput): Map<number, Map<string, string[]>> {
  const out = new Map<number, Map<string, string[]>>();
  for (const [id, qs] of placedOf(input).byOwner) {
    const byName = new Map<string, string[]>();
    for (const q of qs) {
      const list = byName.get(q.p.name);
      if (list) list.push(q.p.tag);
      else byName.set(q.p.name, [q.p.tag]);
    }
    out.set(id, byName);
  }
  return out;
}

/** The checklist's sections, in print order. */
export function checklistSections(input: ReviewInput, f: Facts = factsOf(input), plan: InstallPlan = installPlan(input, f), L: Lengths = lengths(input)): ChecklistSection[] {
  const { byOwner, orphans } = placedOf(input);
  const factIds = new Set(f.facts.map((x) => x.id));
  const placedRow = (q: Owned, letter: string): ChecklistRow => ({ letter, tag: q.p.tag, part: q.p.name, sheet: q.sheet, size: cutSize(SHAPE(q.p.size), L) });
  const sortRows = (rows: ChecklistRow[]) => rows.sort(byRow);
  const sections: ChecklistSection[] = [];

  // 1. Base frames, by name: their parts are the nest's placements (the planner keeps no parts for a frame).
  const frames = [...byOwner].filter(([id, qs]) => !factIds.has(id) && qs[0].owner!.name.startsWith("Base frame"));
  frames.sort(([, a], [, b]) => a[0].owner!.name.localeCompare(b[0].owner!.name, undefined, { numeric: true }) || a[0].owner!.id - b[0].owner!.id);
  for (const [, qs] of frames) sections.push({ heading: `${qs[0].owner!.name} — put in first`, note: null, rows: sortRows(qs.map((q) => placedRow(q, "-"))) });

  // 2. The cabinets in install order: wall by wall, each left to right.
  const cabRows = (fact: Fact, placed: Owned[]): { note: string | null; rows: ChecklistRow[] } => {
    // The sheet's own parts (not partLetters: a by-name map loses a letter when two parts share a name).
    const pool = [...placed];
    const rows: ChecklistRow[] = [];
    for (const part of assembly(fact).parts)
      for (const c of part.copies) {
        const at = pool.findIndex((q) => q.p.name === c.name);
        const hit = at >= 0 ? pool.splice(at, 1)[0] : null;
        rows.push({ letter: part.letter, tag: hit ? hit.p.tag : "-", part: c.name, sheet: hit ? hit.sheet : "-", size: cutSize(part.blank, L) });
      }
    // A placement of this cabinet that no copy of the planner's plan names: its own row, no letter.
    for (const q of pool) rows.push(placedRow(q, "-"));
    const note = rows.length ? null : fact.plan?.error ?? fact.entry.note ?? "No settings were kept for this cabinet, so its parts are not listed.";
    return { note, rows: sortRows(rows) };
  };
  const cabinet = (heading: string, fact: Fact) => {
    const { note, rows } = cabRows(fact, byOwner.get(fact.id) ?? []);
    sections.push({ heading, note, rows });
  };
  for (const w of plan.walls) {
    const sorted = [...w.cabinets].sort((a, b) => a.x0 - b.x0 || byLabel(a.fact, b.fact));
    const at = new Map<string, number>();
    for (const c of sorted) {
      const k = (at.get(c.run) ?? 0) + 1;
      at.set(c.run, k);
      const dist = `${L.len(c.x0)} ${L.short} from the wall's left end`;
      cabinet(`${c.fact.title} — ${w.title}, run ${c.run}, ${ordinal(k)} from the left, ${dist}`, c.fact);
    }
  }

  // 3. The cabinets on no run.
  for (const fact of [...plan.loose].sort(byLabel)) cabinet(`${fact.title} — on no run: put it on a run to place it`, fact);

  // 4. Parts that belong to none of the above.
  const rest = [...orphans, ...[...byOwner].filter(([id, qs]) => !factIds.has(id) && !qs[0].owner!.name.startsWith("Base frame")).flatMap(([, qs]) => qs)];
  if (rest.length) sections.push({ heading: "Other parts — not in a cabinet or a base frame", note: null, rows: sortRows(rest.map((q) => placedRow(q, "-"))) });
  return sections.filter((s) => s.rows.length || s.note);
}

export const CHECKLIST_SUB = "Tick each piece as it comes off the machine or the saw. Base frames first, then the cabinets in install order.";
const LEAD = SIZE + 1.5;
const PAD = 3;
const ROW = 2;
const HEAD = LEAD + 4;
const NOTE = "S = sheet, B = board, as numbered in the nesting";
const NEST_FIRST = "Nest the parts first to get their labels and sheets.";

/** The checklist's pages: one table per section, a section never parted from its first row. */
export function checklistPages(input: ReviewInput, f: Facts = factsOf(input), plan: InstallPlan = installPlan(input, f)): Page[] {
  const L = lengths(input);
  const sections = checklistSections(input, f, plan, L);
  const cols: Col[] = [
    { head: "", w: 18 },
    { head: "Label", w: 44 },
    { head: "Part", w: WIDTH - 18 - 44 - 40 - 150 - 60 },
    { head: "Sheet", w: 40 },
    { head: `Size, T × W × L (${L.short})`, w: 150 },
    { head: "Assembly", w: 60 },
  ];
  const at = (i: number) => MARGIN + cols.slice(0, i).reduce((n, c) => n + c.w, 0);
  const cellsOf = (r: ChecklistRow) => ["", r.tag, r.part, r.sheet, r.size, r.letter];
  const rowH = (r: ChecklistRow) => rowLines(cols, cellsOf(r)) * LEAD + ROW;
  const pieces = sections.reduce((n, s) => n + s.rows.length, 0);

  const pages: Page[] = [];
  let page = framed(input.title, "Parts checklist", CHECKLIST_SUB, input.now);
  pages.push(page);
  let y = TOP;
  const newPage = () => {
    page = framed(input.title, "Parts checklist", CHECKLIST_SUB, input.now);
    pages.push(page);
    y = TOP;
  };
  // Page 1's first lines: the count, and the key to the sheet labels.
  page.shapes.push(text(MARGIN, y + 9, `${pieces} ${pieces === 1 ? "piece" : "pieces"}: tick each as it comes off the machine or the saw.`, { size: 9, bold: true }));
  y += 16;
  page.shapes.push(text(MARGIN, y + 8, input.nesting ? NOTE : NEST_FIRST, { size: 8, rgb: GRAY }));
  y += 18;
  if (!sections.length) {
    page.shapes.push(text(MARGIN, y + 9, "There are no cabinets and no nested parts in this document, so there is nothing to tick.", { size: 9 }));
    return pages;
  }

  for (const sec of sections) {
    let rows = sec.rows;
    let cont = false;
    for (;;) {
      const heading = `${sec.heading}${cont ? " (continued)" : ""}`;
      // The header, the table's head and its first row must fit together, or the section starts a new page.
      const need = 14 + HEAD + (rows.length ? rowH(rows[0]) : 14);
      if (y > TOP && y + need > BOTTOM) newPage();
      page.shapes.push(text(MARGIN, y + 9, heading, { size: 9, bold: true }));
      y += 14;
      if (!rows.length) {
        page.shapes.push(text(MARGIN, y + SIZE, sec.note ?? "", { size: 8, rgb: GRAY }));
        y += 14;
        break;
      }
      cols.forEach((c, i) => wrap(c.head, SIZE, c.w - PAD, true).forEach((l, k) => page.shapes.push(text(at(i), y + SIZE + k * LEAD, l, { size: SIZE, bold: true, rgb: GRAY }))));
      page.shapes.push(line(MARGIN, y + HEAD, MARGIN + tableWidth(cols), y + HEAD, { width: 0.8, rgb: INK }));
      y += HEAD + 2;
      let k = 0;
      for (; k < rows.length; k++) {
        const h = rowH(rows[k]);
        if (y + h > BOTTOM && y > TOP) break;
        const cells = cellsOf(rows[k]);
        cells.forEach((c, i) => {
          if (i === 0) page.shapes.push(rect(at(0) + 4, y + 1.5, 9, 9, { stroke: INK, width: 0.6 }));
          else wrap(c, SIZE, cols[i].w - PAD).forEach((l, j) => page.shapes.push(text(at(i), y + SIZE + j * LEAD, l, { size: SIZE, rgb: INK })));
        });
        y += h;
        page.shapes.push(line(MARGIN, y - 1, MARGIN + tableWidth(cols), y - 1, { width: 0.3, rgb: FAINT }));
      }
      rows = rows.slice(k);
      y += 8;
      if (!rows.length) break;
      newPage();
      cont = true;
    }
  }
  return pages;
}
