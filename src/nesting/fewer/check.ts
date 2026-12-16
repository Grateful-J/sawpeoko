// A new layout measured against the one it replaces, from the placements alone. It shares no code
// with the search (pack.ts) or with what puts its answer in the nesting (fewer.ts).
import type { Placement, StockPiece } from "../../kernel/types";

/** Rounding only: a hundredth of a micron. */
const SLACK = 1e-8;
const name = (q: Placement) => `${q.tag} ${JSON.stringify(q.item)} ${q.row}.${q.copy}`;

/** What is wrong with `after`, the sheets that take the place of `before`; null when nothing is:
 * every part once and no other, at its own size, its grain along the sheet's, inside the margin,
 * and the full gap from every other part. */
export function whatIsWrong(before: readonly StockPiece[], after: readonly StockPiece[]): string | null {
  const was = new Map<string, Placement>();
  for (const q of before.flatMap((p) => p.placements)) was.set(name(q), q);
  let seen = 0;
  for (const p of after) {
    const like = before[0];
    if (p.stock !== like.stock || p.length !== like.length || p.width !== like.width || p.thickness !== like.thickness || p.kerf !== like.kerf || p.trim !== like.trim) return `sheet ${p.index} is another sheet`;
    for (const [i, q] of p.placements.entries()) {
      const old = was.get(name(q));
      if (!old) return `${q.tag} is there twice, or is not a part of the job`;
      was.delete(name(q));
      seen++;
      const [, w, l] = q.size;
      if (w !== old.size[1] || l !== old.size[2]) return `${q.tag} changed size`;
      if (q.dx !== (q.turned ? w : l) || q.dy !== (q.turned ? l : w)) return `${q.tag} is not its own size on the sheet`;
      if (q.turned !== old.turned && p.grain !== "none" && q.grain !== "none") return `${q.tag} is across its grain`;
      if (q.x < p.trim - SLACK || q.y < p.trim - SLACK || q.x + q.dx > p.length - p.trim + SLACK || q.y + q.dy > p.width - p.trim + SLACK) return `${q.tag} is over the sheet's margin`;
      for (const o of p.placements.slice(i + 1)) {
        const apart = Math.max(o.x - (q.x + q.dx), q.x - (o.x + o.dx), o.y - (q.y + q.dy), q.y - (o.y + o.dy));
        if (!(apart >= p.kerf - SLACK)) return `${q.tag} and ${o.tag} are too close`;
      }
    }
  }
  return was.size ? `${[...was.values()][0].tag} is missing` : seen ? null : "there are no parts";
}
