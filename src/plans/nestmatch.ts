// The nest's pieces matched to a cabinet's planner parts. The kernel names a placement by its PART
// ("Shelf", not "Shelf 1"), and its `row` is one cut-list row for one part's pieces (0-based), its
// `copy` the piece within that row (1-based). A cabinet's parts are built in plan order (the
// generator's import makes definition i from parts[i], each copy an instance of it), so a cabinet's
// rows of one name follow the planner's parts of that name in order. Read from cabinet.js
// (flatImportOp, the copies per part) and crates/kernel/src/cutlist.rs (rows per part, by first
// piece; the sort by sheet kind is stable). Not run against a real nest here.
import type { Placement } from "../kernel/types";
import { assemblyIndex } from "../lib/assembly";
import type { ReviewInput } from "../review/packet";

/** One nest placement, its sheet label ("S3", "B2") and the model object that owns it (null: none). */
export interface NestPiece {
  p: Placement;
  sheet: string;
  owner: { id: number; name: string } | null;
}

/** Every placement by the owner it belongs to, and the ones no owner holds. */
export function nestPieces(input: ReviewInput): { byOwner: Map<number, NestPiece[]>; orphans: NestPiece[] } {
  const ownerOf = assemblyIndex({ nodes: input.nodes, objects: input.objects ?? [] });
  const byOwner = new Map<number, NestPiece[]>();
  const orphans: NestPiece[] = [];
  for (const pc of input.nesting?.pieces ?? []) {
    const sheet = `${pc.kind === "sheet" ? "S" : "B"}${pc.index}`;
    for (const p of pc.placements) {
      const owner = ownerOf(p.item);
      const q: NestPiece = { p, sheet, owner: owner ? { id: owner.id, name: owner.name } : null };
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

/** A strip of a glue-up comes after its copy's first strip; a copy's pieces read in strip order, then by tag. */
const inCopy = (a: NestPiece, b: NestPiece) => (a.p.strip?.n ?? 1) - (b.p.strip?.n ?? 1) || a.p.tag.localeCompare(b.p.tag, undefined, { numeric: true });

/**
 * Each planner part's copies given their pieces. A part takes the rows of its own name in row order: the
 * k-th part of a name (in plan order) takes the k-th row of that name. Within a row, the piece numbers
 * (`copy`) in order go to the part's copies in order. A copy with strips has all of them; a copy the nest
 * does not place has none. Anything not given to a copy is `leftover`.
 */
export function matchPieces(parts: { name: string; copies: unknown[] }[], placed: NestPiece[]): { copies: NestPiece[][][]; leftover: NestPiece[] } {
  const copies = parts.map((p) => p.copies.map((): NestPiece[] => []));
  const names = new Set(parts.map((p) => p.name));
  // name -> row -> piece number -> pieces
  const rows = new Map<string, Map<number, Map<number, NestPiece[]>>>();
  for (const q of placed) {
    if (!names.has(q.p.name)) continue;
    const byRow = rows.get(q.p.name) ?? new Map<number, Map<number, NestPiece[]>>();
    rows.set(q.p.name, byRow);
    const byCopy = byRow.get(q.p.row) ?? new Map<number, NestPiece[]>();
    byRow.set(q.p.row, byCopy);
    const list = byCopy.get(q.p.copy) ?? [];
    byCopy.set(q.p.copy, list);
    list.push(q);
  }
  const taken = new Set<NestPiece>();
  for (const name of names) {
    const mine = parts.flatMap((p, i) => (p.name === name ? [i] : []));
    const ordered = [...(rows.get(name) ?? new Map()).entries()].sort(([a], [b]) => a - b).map(([, byCopy]) => byCopy);
    mine.forEach((i, k) => {
      const byCopy = ordered[k];
      if (!byCopy) return;
      const numbers = [...byCopy.keys()].sort((a, b) => a - b);
      numbers.forEach((n, j) => {
        if (j >= copies[i].length) return;
        const pieces = [...byCopy.get(n)!].sort(inCopy);
        copies[i][j] = pieces;
        pieces.forEach((q) => taken.add(q));
      });
    });
  }
  return { copies, leftover: placed.filter((q) => !taken.has(q)) };
}

/** The tags of some pieces, in order ("12a, 12a2"), or "-" when there are none. */
export const labelsOf = (pieces: NestPiece[]): string => pieces.map((q) => q.p.tag).join(", ") || "-";

/** Each planner part's label: the tags of its copies' pieces, in copy order ("28a, 28b"); "-" for a part the nest does not place. */
export function partLabels(parts: { name: string; copies: unknown[] }[], placed: NestPiece[]): string[] {
  const { copies } = matchPieces(parts, placed);
  return copies.map((c) => labelsOf(c.flat()));
}
