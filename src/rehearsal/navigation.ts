import type { StockPiece } from "../kernel/types";
import type { Finding, Step } from "./review";

// Never infer a tag or cabinet from the displayed text. A user can put #, numbers
// and even another cabinet's full name in a part name.
export function navigation(steps: Step[], stock: StockPiece[], router: StockPiece[]) {
  const placed = new Map<string, StockPiece | null>();
  for (const board of stock) for (const p of board.placements) placed.set(p.tag, placed.has(p.tag) ? null : board);
  const first = new Map<number, number>(),
    byTag = new Map<string, number>();
  steps.forEach((s, i) => {
    if (s.cabinetId != null && !first.has(s.cabinetId)) first.set(s.cabinetId, i);
    if (s.tag && placed.get(s.tag)) byTag.set(s.tag, byTag.has(s.tag) ? -1 : i);
  });
  const sheets = new Map(router.map((s, i) => [s.index, i]));
  return {
    target(f: Finding) {
      if (f.tag) return byTag.get(f.tag) ?? -1;
      return f.cabinetId == null ? -1 : (first.get(f.cabinetId) ?? -1);
    },
    stock(tag?: string) {
      const board = tag && placed.get(tag);
      if (board) return (board.kind === "sheet" ? "S" : "B") + board.index + (board.saw ? " · Saw" : "");
    },
    sheet(tag?: string) {
      const board = tag && placed.get(tag);
      if (!board || board.kind !== "sheet" || board.saw) return;
      const index = sheets.get(board.index);
      // routerShare filters the full job and preserves its stock objects.
      if (index == null || router[index] !== board) return;
      return { index, number: board.index, tag };
    },
  };
}

export function containsWords(value: string, query: string) {
  const text = value.toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
