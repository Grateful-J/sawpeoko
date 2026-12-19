import { checkBench, type Row } from "./bench";
import type { CutLog } from "./record";

// Only the open phone board owns these drafts. No browser storage, timestamps,
// undo entries or project writes on each keystroke.
type Draft = { job: string; key: string; original: string; text: string };

export class BenchNotes {
  private drafts = new Map<string, Draft>();
  private rows?: Row[];
  private changed: (count: number) => void;

  constructor(changed: (count: number) => void) {
    this.changed = changed;
  }

  attach(rows: Row[]) {
    this.rows = rows;
    return () => {
      if (this.rows === rows) this.rows = undefined;
    };
  }

  value(row: Row) {
    const d = this.drafts.get(row.name);
    return d && d.job === row.log.id && d.key === row.key && d.original === (row.saved?.note ?? "") ? d.text : undefined;
  }

  type(row: Row, text: string) {
    const original = row.saved?.note ?? "";
    const count = this.drafts.size;
    if (text.trim() === original) this.drafts.delete(row.name);
    else this.drafts.set(row.name, { job: row.log.id, key: row.key, original, text });
    if (count !== this.drafts.size) this.changed(this.drafts.size);
  }

  // Resolve even collapsed and filtered assemblies against the current board.
  // Each mark is checked against the same log, then committed as one edit.
  apply(log: CutLog, now: Date) {
    if (!this.drafts.size) return log;
    const marks = Array.from(this.drafts, ([name]) => {
      const matches = this.rows?.filter(row => row.name === name);
      const row = matches?.length === 1 ? matches[0] : null;
      const text = row && this.value(row);
      if (!row || text == null) throw Error("The assembly changed. Review the note for " + name + ".");
      return checkBench(log, row, { action: "note", text }, now).bench![0];
    });
    const rest = (log.bench ?? []).filter(mark => !this.drafts.has(mark.cab));
    return { ...log, rev: log.rev + 1, at: now.toISOString(), bench: [...marks.reverse(), ...rest] };
  }

  clear() {
    this.drafts.clear();
    this.changed(0);
  }
}
