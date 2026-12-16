// Build plans always nest the whole model. After a failed part, that layout may still say S2
// while the replacement is on S5. Only print a recorded sheet that Progress can account for.
import type { CutLog, LogPart, LogSheet } from "../progress/record";
import { sameShape, unit } from "../progress/shape";
import { statusOf, type Want } from "../progress/status";

export function recordedSheets(log: CutLog, wants: Want[], stocks: readonly { name: string; thickness: number }[]): Map<string, string> {
  const status = statusOf(log, wants, new Map(stocks.map((s) => [s.name, unit(s.thickness)])));
  const candidates = new Map<string, { sheet: LogSheet; part: LogPart } | null>();
  const remember = (sheet: LogSheet, part: LogPart) => {
    if (!part.bad) candidates.set(part.tag, candidates.has(part.tag) ? null : { sheet, part });
  };
  for (const sheet of status.cut) for (const p of sheet.parts) remember(sheet, p);
  for (const { sheet, spare } of status.ready) for (const p of sheet.parts) if (!spare.includes(p)) remember(sheet, p);

  const result = new Map<string, string>();
  const match = (w: Want, no: number | null) => {
    const hit = candidates.get(w.tag);
    if (!hit || (no === null ? !hit.sheet.cut : no !== hit.sheet.no)) return;
    const { sheet, part } = hit;
    if (part.cab !== w.cab || part.name !== w.name || part.material !== w.material || !sameShape(part.shape, w.shape)) return;
    result.set(w.tag, (sheet.kind === "sheet" ? "S" : "B") + sheet.no);
  };
  for (const w of status.done) match(w, null);
  for (const { want, sheet } of status.left) if (sheet !== null) match(want, sheet);
  return result;
}
