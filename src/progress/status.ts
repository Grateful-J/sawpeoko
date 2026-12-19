// What is cut, what is left and what no longer agrees: the cut record (record.ts) against the
// parts the model asks for now.
//
// - A cut part counts for a part of the model only when it is that cabinet's part of that name,
//   from that material, and the same shape to 0.1 mm. Nothing else is counted without the owner
//   saying so: not a part one size off, and not one that would fit another cabinet.
// - A sheet not cut yet is good only while every part on it is still wanted as drawn there. One
//   that changed, and its file is not to be cut.
import type { Item } from "../kernel/types";
import type { CutLog, LogPart, LogSheet } from "./record";
import { changeOf, SAME, sameShape, trimTo, type Change, type Shape, type Trim } from "./shape";

/** A part the model asks for. */
export interface Want {
  item: Item;
  /** Which strip, for a glue-up. */
  strip?: number;
  tag: string;
  name: string;
  cab: string | null;
  material: string | null;
  shape: Shape;
}

export interface Question {
  part: LogPart;
  sheet: LogSheet;
  /** The part it was cut as, as it is now; null: the model has no such part any more. */
  now: Want | null;
  change: Change | null;
  trim: Trim | null;
  /** Another part still to cut that it already is. */
  fits: Want | null;
}

export interface SheetState {
  sheet: LogSheet;
  /** Parts on it the model no longer asks for as drawn: do not cut it. */
  wrong: LogPart[];
  /** Parts on it that are already cut: good, but not needed. */
  spare: LogPart[];
  /** Its sheet goods' thickness in Stock now, when the file was made for another: do not cut it. */
  thickness: number | null;
  /** The emptiest of its stock, kept for last: a part that fails can still go on it. */
  room?: true;
  /** It is the last of its stock, and this many parts of that stock are on no sheet: they may fit on it. */
  short?: number;
}

export interface CabState {
  name: string;
  done: number;
  total: number;
  /** The sheets its missing parts are on. */
  sheets: number[];
  /** Missing parts on no sheet that can be cut. */
  unplanned: number;
}

export interface Status {
  total: number;
  /** Parts cut and good. */
  done: Want[];
  /** Still to cut, with the good uncut sheet each is on (null: on none). */
  left: { want: Want; sheet: number | null }[];
  /** Parts that failed and are not cut again yet. */
  failed: LogPart[];
  /** Cut parts that are no part of the model as it is: the owner says what to do with each. */
  questions: Question[];
  cut: LogSheet[];
  /** Uncut sheets that can be cut, in the order to cut them. */
  ready: SheetState[];
  /** Uncut sheets that must not be. */
  stale: SheetState[];
  cabs: CabState[];
  /** Minutes the ready router sheets take; `timed` of them have an estimate. */
  minutes: number;
  timed: number;
}

type Ident = { cab: string | null; name: string; material: string | null };
const ident = (p: Ident) => JSON.stringify([p.cab, p.name, p.material]);
const place = (p: Pick<Ident, "cab" | "name">) => JSON.stringify([p.cab, p.name]);

/** Wanted parts by a key, taken one at a time. */
class Pool {
  private by = new Map<string, Want[]>();
  constructor(
    wants: readonly Want[],
    private key: (w: Ident) => string,
  ) {
    for (const w of wants) {
      const k = key(w);
      const hit = this.by.get(k);
      if (hit) hit.push(w);
      else this.by.set(k, [w]);
    }
  }
  find(p: Ident, ok: (w: Want) => boolean, tag?: string): Want | null {
    const group = this.by.get(this.key(p));
    if (!group) return null;
    // A sibling with identical machining may still be on another saved sheet.
    // Prefer the printed copy only within the group and under the same fit checks.
    if (tag && group.length > 1) {
      const labelled = group.find((w) => w.tag === tag);
      if (labelled && ok(labelled)) return labelled;
    }
    return group.find(ok) ?? null;
  }
}

/** `stock`: each stock's thickness now, by name (hundredths of a millimetre). One that is not there says nothing. */
export function statusOf(log: CutLog, wants: readonly Want[], stock: ReadonlyMap<string, number> = new Map()): Status {
  const cut = log.sheets.filter((s) => s.cut);
  const uncut = log.sheets.filter((s) => !s.cut);
  const pool = new Pool(wants, ident);
  const done = new Set<Want>();
  const over: { part: LogPart; sheet: LogSheet }[] = [];
  const failed: LogPart[] = [];
  for (const sheet of cut) for (const part of sheet.parts) {
    if (part.bad) {
      failed.push(part);
      continue;
    }
    const w = pool.find(part, (x) => !done.has(x) && sameShape(part.shape, x.shape), part.tag);
    if (w) done.add(w);
    else over.push({ part, sheet });
  }

  // The uncut sheets: each part takes a wanted one; what finds none is already cut or changed.
  const on = new Map<Want, number>();
  const ready: SheetState[] = [];
  const stale: SheetState[] = [];
  for (const sheet of uncut) {
    const took: Want[] = [];
    const t = stock.get(sheet.stock);
    const s: SheetState = { sheet, wrong: [], spare: [], thickness: t !== undefined && Math.abs(t - sheet.size[0]) > SAME ? t : null };
    for (const part of sheet.parts) {
      const fits = (x: Want) => sameShape(part.shape, x.shape);
      const w = pool.find(part, (x) => !done.has(x) && !on.has(x) && fits(x), part.tag);
      if (w) {
        on.set(w, sheet.no);
        took.push(w);
      } else if (pool.find(part, fits)) s.spare.push(part);
      else s.wrong.push(part);
    }
    if (!s.wrong.length && s.thickness === null) ready.push(s);
    else {
      // Nothing on a sheet that is not to be cut is planned.
      for (const w of took) on.delete(w);
      stale.push(s);
    }
  }

  // A cut part left over: what it was cut as, as that is now, and whether it is another part still to cut.
  const places = new Pool(wants, place);
  const asked = new Set<Want>();
  const offered = new Set<Want>();
  const questions = over.map(({ part, sheet }): Question => {
    const now = places.find(part, (x) => !done.has(x) && !asked.has(x));
    if (now) asked.add(now);
    const fits = wants.find((x) => !done.has(x) && !offered.has(x) && x !== now && x.material === part.material && sameShape(part.shape, x.shape)) ?? null;
    if (fits) offered.add(fits);
    const same = !!now && now.material === part.material;
    return { part, sheet, now, change: now ? changeOf(part.shape, now.shape) : null, trim: same ? trimTo(part.shape, now.shape) : null, fits };
  });

  const left = wants.filter((w) => !done.has(w)).map((want) => ({ want, sheet: on.get(want) ?? null }));
  // Keep just the latest failure of each outstanding label. A sibling still on
  // another sheet is not a reason to ask for a successful replacement again.
  const recut: LogPart[] = [];
  if (failed.length) {
    const outstanding = new Map(left.map(({ want }) => [want.tag, want]));
    for (const p of failed.reverse()) {
      const w = outstanding.get(p.tag);
      if (!w || ident(w) !== ident(p) || !sameShape(p.shape, w.shape)) continue;
      recut.push(p);
      outstanding.delete(p.tag);
    }
  }

  const cabs = cabinets(wants, done, on);
  keepRoom(ready, on, log.first);
  for (const s of ready) {
    if (s.sheet.kind !== "sheet" || s.sheet.saw || ready.some((r) => r !== s && r.sheet.stock === s.sheet.stock && !r.sheet.saw)) continue;
    const of = new Set(log.sheets.filter((x) => x.stock === s.sheet.stock).flatMap((x) => x.parts.map((p) => p.material)));
    const n = left.filter((l) => l.sheet === null && of.has(l.want.material)).length;
    if (n) s.short = n;
  }
  const order = cutOrder(ready, cabs, log.first);
  const timed = order.filter((s) => s.sheet.min !== undefined);
  return { total: wants.length, done: [...done], left, failed: recut, questions, cut, ready: order, stale, cabs, minutes: timed.reduce((m, s) => m + s.sheet.min!, 0), timed: timed.length };
}

const byName = new Intl.Collator("en", { numeric: true });

function cabinets(wants: readonly Want[], done: ReadonlySet<Want>, on: ReadonlyMap<Want, number>): CabState[] {
  const out = new Map<string, CabState & { at: Set<number> }>();
  for (const w of wants) {
    const name = w.cab ?? "No cabinet";
    let c = out.get(name);
    if (!c) out.set(name, (c = { name, done: 0, total: 0, sheets: [], unplanned: 0, at: new Set() }));
    c.total++;
    if (done.has(w)) c.done++;
    else if (on.has(w)) c.at.add(on.get(w)!);
    else c.unplanned++;
  }
  return [...out.values()].sort((a, b) => byName.compare(a.name, b.name)).map(({ at, ...c }) => ({ ...c, sheets: [...at].sort((a, b) => a - b) }));
}

/** Marks each stock's emptiest router sheet, when one is emptier than the rest. Not one that a
 * cabinet asked for first is waiting for. */
function keepRoom(ready: SheetState[], on: ReadonlyMap<Want, number>, first: string[]): void {
  const wanted = new Set([...on].filter(([w]) => first.includes(w.cab ?? "No cabinet")).map(([, no]) => no));
  const full = (s: LogSheet) => s.parts.reduce((a, p) => a + p.at[2] * p.at[3], 0) / (s.size[1] * s.size[2]);
  const by = new Map<string, SheetState[]>();
  for (const s of ready) if (s.sheet.kind === "sheet" && !s.sheet.saw) by.set(s.sheet.stock, [...(by.get(s.sheet.stock) ?? []), s]);
  for (const of of by.values()) {
    const [a, b] = [...of].sort((x, y) => full(x.sheet) - full(y.sheet));
    if (b && full(a.sheet) < full(b.sheet) && !wanted.has(a.sheet.no)) a.room = true;
  }
}

/** The cabinets asked for first, in order; then whichever needs the fewest more sheets, a sheet
 * other cabinets wait for breaking a tie. The sheets kept for their room are last. */
function cutOrder(ready: SheetState[], cabs: CabState[], first: string[]): SheetState[] {
  const waiting = new Map(cabs.filter((c) => c.sheets.length).map((c) => [c.name, new Set(c.sheets)]));
  const order: number[] = [];
  const take = (name: string) => {
    const demand = (no: number) => [...waiting.values()].filter((s) => s.has(no)).length;
    const sheets = [...(waiting.get(name) ?? [])].sort((a, b) => demand(b) - demand(a) || a - b);
    order.push(...sheets);
    for (const s of waiting.values()) for (const no of sheets) s.delete(no);
    for (const [k, s] of waiting) if (!s.size) waiting.delete(k);
  };
  for (const c of first) take(c);
  while (waiting.size) {
    const [name] = [...waiting].reduce((best, c) => (c[1].size < best[1].size ? c : best));
    take(name);
  }
  const rank = new Map(order.map((no, i) => [no, i]));
  return [...ready].sort((a, b) => Number(!!a.room) - Number(!!b.room) || (rank.get(a.sheet.no) ?? Infinity) - (rank.get(b.sheet.no) ?? Infinity) || a.sheet.no - b.sheet.no);
}

/** The cabinets a ready sheet is the last one for. */
export function finishes(s: Status): Map<number, string[]> {
  const at = new Map(s.ready.map((r, i) => [r.sheet.no, i]));
  const out = new Map<number, string[]>();
  for (const c of s.cabs) {
    if (!c.sheets.length || c.unplanned) continue;
    const last = c.sheets.reduce((a, b) => (at.get(b)! > at.get(a)! ? b : a));
    out.set(last, [...(out.get(last) ?? []), c.name]);
  }
  return out;
}
