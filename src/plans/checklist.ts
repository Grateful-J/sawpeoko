// The parts checklist: a printed list of every piece to tick off as it comes off the machine or the
// saw, in the order to assemble them. Sections: base frames first (they go in first); then each
// cabinet in install order (wall by wall, left to right); then the cabinets on no run; then parts
// that belong to none of these. Rows come from the planner's copies (one per copy), matched to the
// nesting's placements by part name, so a copy the nesting has not placed still has its row ("-").
// Pure: the pages are shapes; nothing here changes a cabinet or the model.
import { batchCode } from "../io/batch";
import type { LogSheet } from "../progress/record";
import type { ReviewInput } from "../review/packet";
import { assembly, byLabel } from "./assembly";
import { labelsOf, matchPieces, nestPieces, type NestPiece } from "./nestmatch";
import { frameChecks, type FrameCheck } from "./frames";
import { cutSize } from "./assemblyPages";
import { factsOf, type Fact, type Facts } from "./facts";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { FAINT, GRAY, INK, line, MARGIN, rect, text, wrap, type Page } from "./shapes";
import { rowLines, SIZE, tableWidth, type Col } from "./tables";
import { lengths, type Lengths } from "./units";
import { installPlan, type InstallPlan } from "./walls";
import { voidFacts } from "./voids";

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
  /** A stale base frame's line, under the heading (the first page only). */
  warning?: string | null;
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

const SHAPE = (s: unknown) => (Array.isArray(s) ? (s as [number, number, number]) : ([0, 0, 0] as [number, number, number]));

/** The checklist's sections, in print order. */
export function checklistSections(input: ReviewInput, f: Facts = factsOf(input), plan: InstallPlan = installPlan(input, f), L: Lengths = lengths(input), checks: FrameCheck[] = frameChecks(input, f, plan, L)): ChecklistSection[] {
  const { byOwner, orphans } = nestPieces(input);
  const factIds = new Set(f.facts.map((x) => x.id));
  const placedRow = (q: NestPiece, letter: string): ChecklistRow => ({ letter, tag: q.p.tag, part: q.p.name, sheet: q.sheet, size: cutSize(SHAPE(q.p.size), L) });
  const sortRows = (rows: ChecklistRow[]) => rows.sort(byRow);
  const sections: ChecklistSection[] = [];

  // 1. Base frames, by label: each frame of the model (its header says which cabinets stand on it, and a warning if it
  // is stale), then any frame the nest has that the model's frame check does not name. Their parts are the nest's
  // placements (the planner keeps no parts for a frame). A frame with no placement still gets its header.
  const frameRows = (id: number) => sortRows((byOwner.get(id) ?? []).map((q) => placedRow(q, "-")));
  const frameNote = (rows: ChecklistRow[]) => (rows.length ? null : "No nest pieces for this frame, so no parts to tick.");
  const checked = new Set(checks.map((c) => c.id));
  for (const c of checks) {
    const rows = frameRows(c.id);
    sections.push({ heading: c.heading, note: frameNote(rows), warning: c.warning, rows });
  }
  const unchecked = [...byOwner].filter(([id, qs]) => !factIds.has(id) && !checked.has(id) && qs[0].owner!.name.startsWith("Base frame"));
  unchecked.sort(([, a], [, b]) => a[0].owner!.name.localeCompare(b[0].owner!.name, undefined, { numeric: true }) || a[0].owner!.id - b[0].owner!.id);
  for (const [id, qs] of unchecked) sections.push({ heading: `${qs[0].owner!.name} — put in first`, note: null, rows: frameRows(id) });

  // 2. The void fillers: most go in before the cabinets beside them, so they come first.
  const voids = voidFacts(input);
  for (const v of voids) {
    factIds.add(v.id);
    const m = matchPieces(v.parts, byOwner.get(v.id) ?? []);
    const rows = v.parts.flatMap((part, i) => part.copies.map((c, j): ChecklistRow => ({ letter: part.letter, tag: labelsOf(m.copies[i][j]), part: c.name ?? part.name, sheet: m.copies[i][j][0]?.sheet ?? "-", size: cutSize(part.nestBlank && m.copies[i][j][0] ? m.copies[i][j][0].p.size : part.blank, L) })));
    sections.push({ heading: `${v.name}${v.goes ? ` — ${v.goes[0].toLowerCase()}${v.goes.slice(1).replace(/\.$/, "")}` : ""}`, note: null, rows: sortRows([...rows, ...m.leftover.map((q) => placedRow(q, "-"))]) });
  }

  // 3. The cabinets in install order: wall by wall, each left to right.
  const cabRows = (fact: Fact, placed: NestPiece[]): { note: string | null; rows: ChecklistRow[] } => {
    // The sheet's own parts (their letters and copies), each copy with the pieces the nest gives it.
    const parts = assembly(fact).parts;
    const m = matchPieces(parts, placed);
    const rows: ChecklistRow[] = [];
    parts.forEach((part, i) =>
      part.copies.forEach((c, j) => {
        const pieces = m.copies[i][j];
        rows.push({ letter: part.letter, tag: labelsOf(pieces), part: c.name, sheet: pieces[0]?.sheet ?? "-", size: cutSize(part.blank, L) });
      }),
    );
    // A piece no copy of the plan takes: its own row, no letter.
    for (const q of m.leftover) rows.push(placedRow(q, "-"));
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

  // 4. The cabinets on no run.
  for (const fact of [...plan.loose].sort(byLabel)) cabinet(`${fact.title} — on no run: put it on a run to place it`, fact);

  // 5. Parts that belong to none of the above.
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
export function checklistPages(...args: Parameters<typeof buildChecklist>): Page[] {
  return buildChecklist(...args).pages;
}

export function buildChecklist(input: ReviewInput, f: Facts = factsOf(input), plan: InstallPlan = installPlan(input, f), checks?: FrameCheck[], sheets?: ReadonlyMap<string, string>, recorded?: readonly Pick<LogSheet, "no" | "kind" | "batch">[]) {
  const L = lengths(input);
  const sections = checklistSections(input, f, plan, L, checks);
  // The label names the part on every paper. The letter (on the assembly sheet's front view) stands in only with no nesting.
  const lettered = !input.nesting;
  // Only look up a batch after Progress has verified the label and sheet. A new
  // nesting can reuse numbers, and a recut can keep the original label.
  const batches = new Map<string, string>();
  const codes = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const s of recorded ?? []) {
    if (!sheets || !s.batch) continue;
    const code = batchCode(s.batch);
    if (codes.has(code) && codes.get(code) !== s.batch) ambiguous.add(code);
    codes.set(code, s.batch);
    batches.set((s.kind === "sheet" ? "S" : "B") + s.no, code);
  }
  const batchWidth = batches.size ? 58 : 0;
  const cols: Col[] = [
    { head: "", w: 18 },
    { head: "Label", w: 44 },
    { head: "Part", w: WIDTH - 18 - 44 - 40 - 150 - batchWidth - (lettered ? 60 : 0) },
    { head: "Sheet", w: 40 },
    ...(batchWidth ? [{ head: "Batch", w: batchWidth }] : []),
    { head: `Size, T × W × L (${L.short})`, w: 150 },
    ...(lettered ? [{ head: "Letter", w: 60 }] : []),
  ];
  const at = (i: number) => MARGIN + cols.slice(0, i).reduce((n, c) => n + c.w, 0);
  const cells = new Map<ChecklistRow, string[]>();
  let unmatched = 0;
  let collision = false;
  for (const row of sections.flatMap((sec) => sec.rows)) {
    const ids = sheets ? row.tag.split(", ").map((tag) => sheets.get(tag)) : [row.sheet];
    const verified = ids.every((id): id is string => !!id && id !== "-");
    const refs = verified ? [...new Set(ids)] : [];
    const batch = refs.map((id) => {
      const code = batches.get(id);
      if (code && ambiguous.has(code)) {
        collision = true;
        return "Check";
      }
      return code ?? "No ID";
    });
    if (!verified) unmatched++;
    const sheet = verified ? refs.join(", ") : sheets || input.nesting ? "Check" : "-";
    cells.set(row, ["", row.tag, row.part, sheet, ...(batchWidth ? [batch.join(", ") || "-"] : []), row.size, ...(lettered ? [row.letter] : [])]);
  }
  const rowH = (r: ChecklistRow) => rowLines(cols, cells.get(r)!) * LEAD + ROW;
  const pieces = cells.size;
  const missing = input.nesting?.unplaced?.length ?? 0;
  const warning = missing ? `Draft · ${missing} ${missing === 1 ? "part has" : "parts have"} no sheet or board. Resolve in Nesting before building.`
    : !pieces ? "Draft · No parts to build. Check the model and cabinet settings."
    : !input.nesting ? "Draft · Nest the parts before using this list."
    : collision ? "Draft · Two batches share a short code. Compare full IDs in Progress."
    : unmatched ? `Draft · ${unmatched} ${unmatched === 1 ? "row needs" : "rows need"} a sheet check. Compare with ${sheets ? "Progress" : "Nesting"} before building.`
    : sections.some((s) => s.note || s.warning) ? "Draft · Review the cabinet and frame notes before building." : null;
  const pages: Page[] = [];
  const sub = warning ?? (sheets ? "Sheets from Progress. Check the sheet against the saved job before using the part." : CHECKLIST_SUB);
  let page = framed(input.title, "Parts checklist", sub, input.now);
  pages.push(page);
  let y = TOP;
  const newPage = () => {
    page = framed(input.title, "Parts checklist", sub, input.now);
    pages.push(page);
    y = TOP;
  };
  // Page 1's first lines: the count, and the key to the sheet labels.
  page.shapes.push(text(MARGIN, y + 9, warning ? `${pieces} checklist rows. Verify the draft before marking parts.` : `${pieces} ${pieces === 1 ? "piece" : "pieces"}: tick each as it comes off the machine or the saw.`, { size: 9, bold: true }));
  y += 16;
  page.shapes.push(text(MARGIN, y + 8, batchWidth ? "S = sheet, B = board. Match each batch to its folder. No ID means the sheet has no recorded batch." : sheets ? "S = sheet, B = board. Match the number to the recorded file." : input.nesting ? NOTE : NEST_FIRST, { size: 8, rgb: GRAY }));
  y += 18;
  if (!sections.length) {
    page.shapes.push(text(MARGIN, y + 9, "There are no cabinets and no nested parts in this document, so there is nothing to tick.", { size: 9 }));
    return { pages, warning };
  }

  for (const sec of sections) {
    let rows = sec.rows;
    let cont = false;
    // A stale frame's line goes under its header, on the section's first page only.
    let warn = sec.warning ? wrap(sec.warning, 8, WIDTH, true) : [];
    for (;;) {
      const heading = `${sec.heading}${cont ? " (continued)" : ""}`;
      // The header, the table's head and its first row must fit together, or the section starts a new page.
      const need = 14 + warn.length * 10 + HEAD + (rows.length ? rowH(rows[0]) : 14);
      if (y > TOP && y + need > BOTTOM) newPage();
      page.shapes.push(text(MARGIN, y + 9, heading, { size: 9, bold: true }));
      y += 14;
      warn.forEach((l, i) => page.shapes.push(text(MARGIN, y + 8 + i * 10, l, { size: 8, bold: true })));
      y += warn.length * 10;
      warn = [];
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
        cells.get(rows[k])!.forEach((c, i) => {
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
  return { pages, warning };
}
