// Compare the saved records, never combine them. Two computers can reach the same revision
// independently. Both inputs have been normalised by readLog (including object key order).
import { batchCode } from "../io/batch";
import type { CutLog, LogSheet } from "./record";

export function competingMarks(file: CutLog, local: CutLog): boolean {
  if (file.id !== local.id) return false;
  if (JSON.stringify(file.remnants) !== JSON.stringify(local.remnants)) return true;
  if (JSON.stringify(file.places) !== JSON.stringify(local.places)) return true;
  if (file.interrupted !== local.interrupted) return true;
  if (file.rev === local.rev) return differences(file, local).length > 0;
  if (benchDifferences(file, local).length) return true;
  const incoming = new Map(file.sheets.map((s) => [s.no, s]));
  return local.sheets.some((s) => {
    const next = incoming.get(s.no);
    return s.cut && (!next?.cut || s.batch !== next.batch || layout(s) !== layout(next) || marks(s) !== marks(next));
  });
}

function marks(sheet?: LogSheet): string {
  if (!sheet) return "absent";
  if (!sheet.cut) return "uncut";
  const failed = sheet.parts.filter((p) => p.bad).map((p) => p.tag);
  return failed.length ? `cut, failed #${failed.join(", #")}` : "cut";
}

// Ignore when a mark was made. A change of stock, geometry, filename, or assigned part
// needs review even when both copies have the same marks.
function layout(s: LogSheet) {
  const { cut: _cut, parts, batch: _batch, ...sheet } = s;
  return JSON.stringify({ ...sheet, parts: parts.map(({ bad: _bad, ...p }) => p) });
}

export function differences(here: CutLog, other: CutLog): string[] {
  if (here.id !== other.id) return ["Different cut records. Choose a copy of the same tracked project."];
  const rows: string[] = [];
  const a = new Map(here.sheets.map((s) => [s.no, s]));
  const b = new Map(other.sheets.map((s) => [s.no, s]));
  for (const no of [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y)) {
    const x = a.get(no);
    const y = b.get(no);
    const kind = (x ?? y)?.kind === "board" ? "Board" : "Sheet";
    const changed = x && y && layout(x) !== layout(y);
    const batches = x && y && x.batch !== y.batch;
    if (changed || batches || marks(x) !== marks(y)) {
      const full = batches && x.batch && y.batch && batchCode(x.batch) === batchCode(y.batch);
      const code = (s?: LogSheet) => batches ? (s?.batch ? ` (batch ${full ? s.batch : batchCode(s.batch)})` : " (no batch ID)") : "";
      rows.push(`${kind} ${no} · here ${marks(x)}${code(x)} · other ${marks(y)}${code(y)}${changed ? ". Layout, file or part assignment differs." : ""}`);
    }
  }
  if (JSON.stringify(here.remnants) !== JSON.stringify(other.remnants)) rows.push("Remnant inventories differ. Check labels and consumed stock.");
  if (JSON.stringify(here.places) !== JSON.stringify(other.places)) rows.push("Rack or hardware locations differ.");
  if (here.interrupted !== other.interrupted) rows.push("Interrupted sheets differ. Review the stock before resuming.");
  if (JSON.stringify(here.first) !== JSON.stringify(other.first)) rows.push("Cabinet priorities differ.");
  return rows.concat(benchDifferences(here, other));
}

function benchDifferences(here: CutLog, other: CutLog) {
  const byName = (log: CutLog) => new Map(log.bench?.map(({ cab, key, stage, edges, proof, note, hold, packed }) =>
    [cab, { key, stage, edges, proof, note, hold, packed }]));
  const a = byName(here), b = byName(other);
  const label = (mark: ReturnType<typeof a.get>) => mark
    ? [BENCH_STAGES[mark.stage], mark.hold ? "hold" : "", mark.note, mark.edges.length + " edge checks",
      ...mark.packed?.map(p => `packed ${p.qty}/${p.need} ${p.key.replace(/^(sku|item)\|/, "").replace(/\|([^|]+)$/, " ($1)")}`) ?? []].filter(Boolean).join(" · ")
    : "no marks";
  return [...new Set([...a.keys(), ...b.keys()])].flatMap(name => {
    const x = a.get(name), y = b.get(name);
    if (JSON.stringify(x) === JSON.stringify(y)) return [];
    const reason = x && y && x.key !== y.key ? " Different assembly."
      : x && y && JSON.stringify(x.edges) !== JSON.stringify(y.edges) ? " Edge checks differ."
      : x && y && JSON.stringify(x.proof) !== JSON.stringify(y.proof) ? " Checked parts differ." : "";
    return [`Bench · ${name} · here ${label(x)} · other ${label(y)}.${reason}`];
  });
}

export const BENCH_STAGES = ["To prepare", "Prep done", "Dry fitted", "Assembled", "Test fitted", "Installed"];
