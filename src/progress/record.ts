// The cut record: what was laid out, saved and really cut, kept with the project. It is what
// happened in the shop, so it is not part of the model: Undo does not un-cut a sheet, and a
// cabinet changed afterwards does not change what was cut. `status.ts` compares the two.
//
// Each change advances rev locally. Offline copies can reach the same rev independently.
import type { Nesting, StockPiece } from "../kernel/types";
import { isBatch } from "../io/batch";
import { unit, type Shape } from "./shape";

export interface LogPart {
  // The same design role can have several successive physical copies.
  originalTag?: string;
  proof?: string;
  shop?: { kit: string; part: string; link: string };
  /** Its own for good: "12:3b", the sheet's number and the part's tag on it. */
  id: string;
  /** What its label says. */
  tag: string;
  name: string;
  /** The cabinet it is for; null: none. */
  cab: string | null;
  material: string | null;
  /** Where it lies on its sheet, hundredths of a millimetre, from the far left corner as drawn. */
  at: [x: number, y: number, dx: number, dy: number];
  shape: Shape;
  /** It failed: not a part. */
  bad?: 1;
  /** What it was cut as, when the owner took it for this part instead. */
  was?: { name: string; cab: string | null; material: string | null; shape: Shape; how: Accept };
}
/** Used in another cabinet, cut down to the new size, or used as it is. */
export type Accept = "moved" | "trimmed" | "kept";

export interface RunStep {
  step: number;
  hash: string | null;
  grain: "length" | "none";
  tools: string[];
  labels: { tag: string; face: string; band: string; grain: string; turned: boolean }[];
}

export interface LogSheet {
  run?: RunStep;
  /** Its number: never used again for another sheet once anything is cut. */
  no: number;
  kind: "sheet" | "board";
  /** Cut on the track saw. */
  saw?: 1;
  stock: string;
  material: string | null;
  /** Thickness, width, length, hundredths of a millimetre. */
  size: [number, number, number];
  /** Its cut file, when one was saved. */
  file?: string;
  /** The export this piece came from, including retained sheets from earlier batches. */
  batch?: string;
  /** Minutes of cutting, estimated when its file was saved. */
  min?: number;
  /** When it was cut; absent: not yet. */
  cut?: string;
  parts: LogPart[];
}

/** Physical checks at the bench. These never count as a cut. */
export interface BenchMark {
  cab: string;
  key: string;
  stage: number;
  edges: string[];
  proof: string[];
  packed?: { key: string; need: number; qty: number }[];
  hold: boolean;
  note: string;
  at: string;
}

export interface Remnant {
  id:string;
  material:string;
  location:string;
  note:string;
  grain:"length"|"width"|"none";
  size:[number,number,number];
  used:boolean;
}
export interface CutLog {
  remnants?: Remnant[];
  v: 1;
  id: string;
  rev: number;
  /** The last change. */
  at: string;
  /** The highest number any sheet has had. */
  top: number;
  /** Cabinets to finish first, in order. */
  first: string[];
  bench?: BenchMark[];
  interrupted?: number;
  places?: Record<string,string>;
  sheets: LogSheet[];
}

export interface PlanInfo {
  run?: ReadonlyMap<number, RunStep>;
  assign?: (sheets:LogSheet[], previous:LogSheet[])=>void;
  shapes: ReadonlyMap<string, Shape>;
  cabOf: (q: StockPiece["placements"][number]) => string | null;
  materialOf: (q: StockPiece["placements"][number], p: StockPiece) => string | null;
  batch?: string;
  /** A saved sheet's file name and minutes, by its number. */
  files?: ReadonlyMap<number, { file: string; min?: number }>;
  now: Date;
  newId: () => string;
}

export const anyCut = (log: CutLog | null): boolean => !!log && log.sheets.some((s) => s.cut);

/** A nesting's sheets renumbered to follow `top`, so a new layout never has an old file's number. */
export function numberedFrom(n: Nesting, top: number): Nesting {
  return top ? { ...n, pieces: n.pieces.map((p) => ({ ...p, index: p.index + top })) } : n;
}

function sheetOf(p: StockPiece, o: PlanInfo): LogSheet {
  const saved = o.files?.get(p.index);
  return {
    no: p.index,
    kind: p.kind,
    ...(p.saw ? { saw: 1 as const } : {}),
    stock: p.stock,
    material: p.material,
    size: [unit(p.thickness), unit(p.width), unit(p.length)],
    ...(o.run?.has(p.index) ? { run: o.run.get(p.index) } : {}),
    ...(o.batch ? { batch: o.batch } : {}),
    ...(saved ? { file: saved.file, ...(saved.min !== undefined ? { min: Math.round(saved.min * 10) / 10 } : {}) } : {}),
    parts: p.placements.map((q) => {
      const shape = o.shapes.get(q.tag);
      if (!shape) throw new Error(`no shape for ${q.tag}`);
      return { id: `${p.index}:${q.tag}`, tag: q.tag, name: q.strip ? `${q.name}, strip ${q.strip.n} of ${q.strip.of}` : q.name, cab: o.cabOf(q), material: o.materialOf(q, p), at: [unit(q.x), unit(q.y), unit(q.dx), unit(q.dy)], shape };
    }),
  };
}

/**
 * This layout is the one to cut. What is cut stays. The sheets not cut yet are replaced, except
 * those in `keep` (their files still stand, and the layout is only what they do not have).
 */
export function recordPlan(log: CutLog | null, n: Nesting, o: PlanInfo, keep: ReadonlySet<number> = new Set()): CutLog {
  if (log?.interrupted) throw new Error("Review the interrupted sheet in Shop Mode before replacing its layout.");
  const stay = (log?.sheets ?? []).filter((s) => s.cut || keep.has(s.no));
  const taken = new Set(stay.map((s) => s.no));
  const sheets = n.pieces.map((p) => sheetOf(p, o));
  o.assign?.(sheets, log?.sheets ?? []);
  const twice = sheets.find((s) => taken.has(s.no));
  if (twice) throw new Error(`sheet ${twice.no} is already in the record`);
  // With nothing cut and nothing kept the numbers start over: no sheet carries an old one.
  const top = Math.max(0, stay.length ? (log?.top ?? 0) : 0, ...sheets.map((s) => s.no));
  return { v: 1, id: log?.id ?? o.newId(), rev: (log?.rev ?? 0) + 1, at: o.now.toISOString(), top, ...(log?.remnants ? { remnants: log.remnants } : {}), ...(log?.places ? { places: log.places } : {}), ...(log?.interrupted && taken.has(log.interrupted) ? { interrupted: log.interrupted } : {}), first: log?.first ?? [], ...(log?.bench ? { bench: log.bench } : {}), sheets: [...stay, ...sheets] };
}

const next = (log: CutLog, now: Date, sheets: LogSheet[]): CutLog => ({ ...log, rev: log.rev + 1, at: now.toISOString(), sheets });

/** The part as its sheet has it: not failed, not taken for another. */
function asLaid(p: LogPart): LogPart {
  const { bad: _b, was, ...q } = p;
  return was ? { ...q, name: was.name, cab: was.cab, material: was.material, shape: was.shape } : q;
}

/** A sheet is cut, or (`cut` false) was marked by mistake: then nothing on it failed or was taken for another part. */
export function markCut(log: CutLog, no: number, cut: boolean, now: Date): CutLog {
  // A pilot is physical inventory. It has no executable sheet to put back
  // into the queue. Withdrawing credit sends the pieces to re-layout.
  if (!cut && log.sheets.some(s => s.no===no && s.parts.some(p=>p.originalTag)))
    return next(log,now,log.sheets.filter(s=>s.no!==no));
  return next(cut && log.interrupted === no ? { ...log, interrupted: undefined } : log, now, log.sheets.map((s) => {
    if (s.no !== no) return s;
    if (cut) return s.cut ? s : { ...s, cut: now.toISOString() };
    const { cut: _, ...rest } = s;
    return { ...rest, parts: s.parts.map(asLaid) };
  }));
}

/** Parts of a cut sheet failed, or did not after all. */
export function markBad(log: CutLog, ids: ReadonlySet<string>, bad: boolean, now: Date): CutLog {
  return next(log, now, log.sheets.map((s) => (s.cut && s.parts.some((p) => ids.has(p.id)) ? {
    ...s,
    parts: s.parts.map((p) => {
      if (!ids.has(p.id)) return p;
      const { bad: _, ...q } = p;
      return bad ? { ...q, bad: 1 as const } : q;
    }),
  } : s)));
}

/** A part already cut is the one for `want` from now on: moved there, trimmed to it, or used as it is. */
export function accept(log: CutLog, id: string, want: { cab: string | null; name: string; material: string | null; shape: Shape }, how: Accept, now: Date): CutLog {
  return next(log, now, log.sheets.map((s) => (s.cut && s.parts.some((p) => p.id === id) ? {
    ...s,
    parts: s.parts.map((p) => (p.id === id ? { ...p, cab: want.cab, name: want.name, material: want.material, shape: want.shape, was: { ...(p.was ?? { name: p.name, cab: p.cab, material: p.material, shape: p.shape }), how } } : p)),
  } : s)));
}

/** Finish this cabinet first (again: no longer). */
export function setFirst(log: CutLog, cab: string, on: boolean, now: Date): CutLog {
  const rest = log.first.filter((c) => c !== cab);
  return { ...next(log, now, log.sheets), first: on ? [cab, ...rest] : rest };
}

// ---- reading it back ------------------------------------------------------------------------

/** More than any kitchen: past these the text is not a record. */
const MAX = { sheets: 5000, parts: 5000, rings: 4000, text: 3 * 1024 * 1024 };

/** A record from a file or this browser's storage, checked field by field, or null. Nothing is
 * mended: a record that is not whole is not one to cut by. */
export function readLog(v: unknown): CutLog | null {
  try {
    return log(v);
  } catch {
    return null;
  }
}

class Bad extends Error {}
const need = (ok: boolean) => {
  if (!ok) throw new Bad();
};
const obj = (v: unknown): Record<string, unknown> => {
  need(!!v && typeof v === "object" && !Array.isArray(v));
  return v as Record<string, unknown>;
};
const list = (v: unknown, max: number): unknown[] => {
  need(Array.isArray(v) && v.length <= max);
  return v as unknown[];
};
const text = (v: unknown, max = 400): string => {
  need(typeof v === "string" && v.length <= max);
  return v as string;
};
const maybe = (v: unknown): string | null => (v === null ? null : text(v));
const int = (v: unknown, lo = -1e9, hi = 1e9): number => {
  need(Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi);
  return v as number;
};
const ints = (v: unknown, n: number, lo?: number): number[] => {
  const a = list(v, n);
  need(a.length === n);
  return a.map((x) => int(x, lo));
};
const ringOf = (v: unknown): number[] => {
  const a = list(v, MAX.rings);
  need(a.length >= 6 && a.length % 2 === 0);
  return a.map((x) => int(x));
};
const when = (v: unknown): string => {
  const t = text(v, 40);
  need(Number.isFinite(Date.parse(t)));
  return t;
};
function cuts(v: Record<string, unknown>): Pick<Shape, "p" | "h"> {
  return {
    ...(v.p !== undefined ? { p: list(v.p, MAX.rings).map((x) => ({ d: int(obj(x).d, 0), r: ringOf(obj(x).r) })) } : {}),
    ...(v.h !== undefined ? { h: list(v.h, MAX.rings).map((x) => ints(x, 4) as [number, number, number, number]) } : {}),
  };
}
function shape(v: unknown): Shape {
  const o = obj(v);
  return {
    s: ints(o.s, 3, 1) as [number, number, number],
    ...cuts(o),
    ...(o.o !== undefined ? { o: ringOf(o.o) } : {}),
    ...(o.c !== undefined ? { c: list(o.c, MAX.rings).map(ringOf) } : {}),
    ...(o.f !== undefined ? { f: cuts(obj(o.f)) } : {}),
    ...(o.u !== undefined ? { u: 1 as const } : {}),
  };
}
function shopId(v: unknown) {
  const s = obj(v);
  need(isBatch(s.kit) && isBatch(s.part));
  return {kit:text(s.kit),part:text(s.part),link:text(s.link,100)};
}
export function readRemnants(v:unknown):Remnant[] {
  const rows=list(v,MAX.parts).map(item=>{
    const r=obj(item);
    const id=text(r.id,40).trim(), material=text(r.material).trim(), location=text(r.location,60).trim();
    need(!!id && !!material && !!location && typeof r.used==="boolean");
    need(r.grain==="none" || r.grain==="length" || r.grain==="width");
    return {id,material,location,used:r.used===true,note:text(r.note,160),grain:r.grain as Remnant["grain"],size:ints(r.size,3,1) as Remnant["size"]};
  });
  need(new Set(rows.map(r=>r.id.toUpperCase())).size===rows.length);
  return rows;
}
function places(v: unknown) {
  const pairs = Object.entries(obj(v));
  need(pairs.length <= MAX.parts * 3);
  return Object.fromEntries(pairs.map(([k,x])=>{
    need(/^[0-9a-f]{64}$/.test(k));
    return [k,text(x,60)];
  }));
}
function part(v: unknown): LogPart {
  const o = obj(v);
  if (o.proof !== undefined) need(/^[a-f0-9]{64}$/.test(text(o.proof)));
  const was = o.was === undefined ? null : obj(o.was);
  if (was) need(was.how === "moved" || was.how === "trimmed" || was.how === "kept");
  return {
    ...(o.originalTag !== undefined ? { originalTag: text(o.originalTag) } : {}),
    ...(o.proof !== undefined ? { proof: text(o.proof) } : {}),
    ...(o.shop !== undefined ? { shop: shopId(o.shop) } : {}),
    id: text(o.id),
    tag: text(o.tag),
    name: text(o.name),
    cab: maybe(o.cab),
    material: maybe(o.material),
    at: ints(o.at, 4) as LogPart["at"],
    shape: shape(o.shape),
    ...(o.bad !== undefined ? { bad: 1 as const } : {}),
    ...(was ? { was: { name: text(was.name), cab: maybe(was.cab), material: maybe(was.material), shape: shape(was.shape), how: was.how as Accept } } : {}),
  };
}
function step(v: unknown): RunStep {
  const o = obj(v);
  const hash = maybe(o.hash);
  need(hash === null || /^[a-f0-9]{64}$/.test(hash));
  need(o.grain === "length" || o.grain === "none");
  return { step: int(o.step, 1, MAX.sheets), hash, grain: o.grain as RunStep["grain"],
    tools: list(o.tools, MAX.parts).map(x => text(x)),
    labels: list(o.labels, MAX.parts).map(x => {
      const l = obj(x);
      need(typeof l.turned === "boolean" && ["length","width","none"].includes(text(l.grain)));
      return { tag: text(l.tag), face: text(l.face, 2000), band: text(l.band, 2000), grain: text(l.grain), turned: l.turned === true };
    }) };
}
function sheet(v: unknown): LogSheet {
  const o = obj(v);
  need(o.kind === "sheet" || o.kind === "board");
  if (o.min !== undefined) need(typeof o.min === "number" && Number.isFinite(o.min) && o.min >= 0);
  return {
    no: int(o.no, 1),
    kind: o.kind as LogSheet["kind"],
    ...(o.saw !== undefined ? { saw: 1 as const } : {}),
    stock: text(o.stock),
    material: maybe(o.material),
    size: ints(o.size, 3, 1) as LogSheet["size"],
    ...(o.run !== undefined ? { run: step(o.run) } : {}),
    ...(isBatch(o.batch) ? { batch: o.batch } : {}),
    ...(o.file !== undefined ? { file: text(o.file) } : {}),
    ...(o.min !== undefined ? { min: o.min as number } : {}),
    ...(o.cut !== undefined ? { cut: when(o.cut) } : {}),
    parts: list(o.parts, MAX.parts).map(part),
  };
}
function benchMarks(v: unknown): BenchMark[] {
  const rows = list(v, MAX.parts).map((item) => {
    const o = obj(item);
    const key = text(o.key, 64);
    need(/^[a-f0-9]{64}$/.test(key) && typeof o.hold === "boolean");
    const ids = (values: unknown) => list(values, MAX.parts).map(x => text(x, 512));
    const packed = o.packed === undefined ? [] : list(o.packed, MAX.parts).map(entry => {
      const line = obj(entry);
      const need = int(line.need, 1, Number.MAX_SAFE_INTEGER);
      return { key: text(line.key, 512), need, qty: int(line.qty, 1, need) };
    });
    need(new Set(packed.map(p => p.key)).size === packed.length);
    return { cab: text(o.cab), key, stage: int(o.stage, 0, 5), edges: ids(o.edges), proof: ids(o.proof),
      ...(packed.length ? { packed } : {}),
      hold: o.hold === true, note: text(o.note, 160), at: when(o.at) };
  });
  need(new Set(rows.map(x => x.cab)).size === rows.length);
  return rows;
}

function log(v: unknown): CutLog {
  const o = obj(v);
  need(o.v === 1);
  const sheets = list(o.sheets, MAX.sheets).map(sheet);
  need(new Set(sheets.map((s) => s.no)).size === sheets.length);
  const ids = sheets.flatMap((s) => s.parts.map((p) => p.id));
  need(new Set(ids).size === ids.length);
  const top = int(o.top, 0);
  need(sheets.every((s) => s.no <= top));
  if (o.interrupted !== undefined) need(sheets.some(s => !s.cut && s.no === o.interrupted));
  return { v: 1, ...(o.remnants !== undefined ? { remnants: readRemnants(o.remnants) } : {}), ...(o.places !== undefined ? { places: places(o.places) } : {}), ...(o.interrupted !== undefined ? { interrupted: int(o.interrupted, 1) } : {}), id: text(o.id, 64), rev: int(o.rev, 1), at: when(o.at), top, first: list(o.first, MAX.parts).map((x) => text(x)), ...(o.bench === undefined ? {} : { bench: benchMarks(o.bench) }), sheets };
}

// ---- in the project file --------------------------------------------------------------------

/** The plugins' stores with the cut record beside them, as plugin-data.json holds it. Without a
 * record the text is exactly what it was. */
export function withLog(plugins: string | null, l: CutLog | null): string {
  if (!l) return plugins ?? "";
  return JSON.stringify({ ...(plugins ? (JSON.parse(plugins) as object) : { version: 1, plugins: {} }), cuts: l });
}

/** The record in a project file: "none", one that cannot be read, or the record. */
export function logIn(data: string | null | undefined): CutLog | "none" | "unreadable" {
  if (!data || !data.includes('"cuts"')) return "none";
  if (data.length > MAX.text + 4 * 1024 * 1024) return "unreadable";
  try {
    const o = JSON.parse(data) as { cuts?: unknown };
    return o.cuts === undefined ? "none" : (readLog(o.cuts) ?? "unreadable");
  } catch {
    return "unreadable";
  }
}
