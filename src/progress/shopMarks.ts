import { check, valid, type Changes, type Mark } from "./exchange";
import { markBad, markCut, readLog, type CutLog, type LogSheet } from "./record";

async function digest(v: unknown) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(v)));
  return Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
}

// Normalize a fresh plan exactly like a reopened one. Bind each slot to the full
// saved sheet and batch. An unrelated layout reusing sheet 1 cannot inherit it.
export async function identity(log: CutLog) {
  const normalized = readLog(log);
  if (!normalized) throw new Error("Check the saved plan before unloading.");
  const job = await digest(["unload-v1", log.id]);
  const sheets = await Promise.all(normalized.sheets.map(async ({ cut: _cut, parts, ...sheet }) => {
    const key = await digest([job, sheet, parts.map(({ bad: _bad, ...p }) => p)]);
    return [sheet.no, key] as const;
  }));
  return { job, keys: new Map(sheets) };
}

export type Book = Changes & { pending: Mark[]; origin: string };
export const blank = (job: string): Book => ({ job, cursor: 0, marks: [], pending: [], origin: "" });

export function endpoint(value: string) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.pathname !== "/" || u.search || u.hash)
    throw new Error("Enter only the Worker’s HTTPS origin.");
  return u.origin;
}

// Independent edits survive in either order. A correction names the marks it saw.
// Two incompatible tips remain visible until a person chooses between them.
export function heads(b: Book) {
  const live = new Map<string, Map<string, string>>();
  const seen = new Map<string, string>();
  for (const m of [...b.marks, ...b.pending]) {
    if (seen.has(m.id) || !m.prev.every(id => seen.get(id) === m.key)) throw new Error("Inconsistent shop history.");
    const group = live.get(m.key) ?? new Map<string, string>();
    for (const id of m.prev) group.delete(id);
    group.set(m.id, m.value);
    seen.set(m.id, m.key);
    live.set(m.key, group);
  }
  return live;
}

export function value(h: ReturnType<typeof heads>, key: string) {
  const values = new Set(h.get(key)?.values());
  return values.size > 1 ? "?" : values.values().next().value ?? "-";
}

export function tick(b: Book, key: string, state: string): Book {
  const prev = [...(heads(b).get(key)?.keys() ?? [])];
  const mark = { id: crypto.randomUUID(), key, value: state, prev };
  valid(mark);
  return { ...b, pending: [...b.pending, mark] };
}

export function readBook(job: string, raw: string | null): Book {
  if (raw === null) return blank(job);
  const b: Book = JSON.parse(raw);
  check(b, 50000);
  if (b.job !== job || !Array.isArray(b.pending) || b.pending.length > 50000 ||
      typeof b.origin !== "string" || (b.origin && endpoint(b.origin) !== b.origin)) throw new Error("Invalid shop data.");
  b.pending.forEach(valid);
  heads(b);
  return b;
}

// A reply may race another local mark. Acknowledge only IDs actually read back.
export function receive(b: Book, input: unknown): Book {
  check(input);
  if (input.job !== b.job || (input.marks.length ? input.cursor <= b.cursor : input.cursor !== b.cursor))
    throw new Error("Unexpected shop reply.");
  const ack = new Map(input.marks.map(m => [m.id, m]));
  for (const m of b.pending) {
    const saved = ack.get(m.id);
    if (saved && (saved.key !== m.key || saved.value !== m.value || saved.prev.join() !== m.prev.join())) throw new Error("Shop mark differs.");
  }
  const next = { ...b, cursor: input.cursor, marks: b.marks.concat(input.marks), pending: b.pending.filter(m => !ack.has(m.id)) };
  heads(next);
  return next;
}

export function confirmSheet(log: CutLog, sheet: LogSheet, marks: string, now: Date): CutLog {
  if (!log.sheets.includes(sheet) || sheet.cut || marks.length !== sheet.parts.length || !/^[gf]+$/.test(marks)) throw new Error("Review this sheet again.");
  const bad = new Set(sheet.parts.filter((_, i) => marks[i] === "f").map(p => p.id));
  const cut = markCut(log, sheet.no, true, now);
  return bad.size ? markBad(cut, bad, true, now) : cut;
}
