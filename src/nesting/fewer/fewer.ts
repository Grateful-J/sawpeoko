// A nesting on fewer CNC sheets, when the search finds one ("Try for fewer sheets"). The kernel's
// nesting comes in and the same nesting goes out, with the sheets of a stock laid out again only
// where that takes fewer of them. Everything else is the kernel's, untouched: boards, the track
// saw's sheets, and every sheet with a part that is kept together with others (matched fronts).
import type { Nesting, Placement, StockPiece } from "../../kernel/types";
import { canTryFewer, movable } from "./can";
import { whatIsWrong } from "./check";
import { straightCuts } from "./cuts";
import { fewerThan, fewest, type Item, type Put } from "./pack";

/** Parts' areas against their stock's: rounding never shows a sheet over 100% (the kernel's `up_to_stock`). */
const upTo = (parts: number, stock: number, terms: number) => (parts > stock && parts - stock <= (terms + 2) * Number.EPSILON * stock ? stock : parts);

/** One stock's movable sheets laid out on fewer (null: not found), and the fewest its parts could take. */
function fewerOf(old: readonly StockPiece[]): { next: StockPiece[] | null; least: number } {
  const { kerf, usable, grain, stock_area } = old[0];
  if (old.some((p) => p.kerf !== kerf || p.trim !== old[0].trim || p.length !== old[0].length || p.width !== old[0].width)) return { next: null, least: 1 };
  const parts: Placement[] = [];
  const items: Item[] = [];
  // Each part is a kerf bigger and so is the sheet: two parts side by side are then a kerf apart.
  const start = old.map((p) =>
    p.placements.map((q): Put => {
      const id = parts.push(q) - 1;
      const w = q.dx + kerf;
      const h = q.dy + kerf;
      items.push({ id, w, h, turn: (grain === "none" || q.grain === "none") && q.dx !== q.dy });
      return { id, x: q.x - usable[0], y: q.y - usable[1], w, h, turned: false };
    }),
  );
  const [W, H] = [usable[2] - usable[0] + kerf, usable[3] - usable[1] + kerf];
  const least = fewest(items, W, H);
  const found = fewerThan(items, start, W, H);
  if (!found) return { next: null, least };
  const trims = old[0].cuts.filter((c) => c.trim);
  const next = found.map((puts, i): StockPiece => {
    const placements = puts
      .map((u): Placement => {
        const q = parts[u.id];
        return { ...q, x: usable[0] + u.x, y: usable[1] + u.y, dx: u.turned ? q.dy : q.dx, dy: u.turned ? q.dx : q.dy, turned: q.turned !== u.turned };
      })
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const { cuts, frees } = straightCuts(usable, placements, kerf, trims.length + 1);
    const parts_area = upTo(placements.reduce((s, q) => s + q.dx * q.dy, 0), stock_area, placements.length);
    return { ...old[0], index: i + 1, placements, cuts: [...trims, ...cuts], guillotine: frees, parts_area, waste_area: stock_area - parts_area, efficiency: parts_area / stock_area };
  });
  return { next: whatIsWrong(old, next) ? null : next, least };
}

/** The job on fewer sheets where that was found. `fewer`: how many sheets the usual layout takes,
 * and the number no layout of these parts can go under. */
export function fewerSheets(n: Nesting): Nesting {
  const was = n.totals.sheets;
  if (!canTryFewer(n)) return { ...n, fewer: { was } };
  let changed = false;
  let floor = 0;
  const byGroup = n.totals.groups.map((g, i) => {
    const all = n.pieces.filter((p) => p.group === i);
    const old = all.filter(movable);
    if (g.kind !== "sheet") return all;
    const { next, least } = old.length > 1 ? fewerOf(old) : { next: null, least: old.length };
    floor += all.length - old.length + least;
    if (!next) return all;
    changed = true;
    return [...all.filter((p) => !movable(p)), ...next];
  });
  const fewer = { was, least: floor };
  if (!changed) return { ...n, fewer };
  const pieces = byGroup.flatMap((all) => all.map((p, seq) => ({ ...p, seq: seq + 1, count: all.length }))).map((p, i) => ({ ...p, index: i + 1 }));
  const groups = n.totals.groups.map((g, i) => {
    const all = byGroup[i];
    if (all.length === g.count) return g;
    const stock_area = (g.stock_area / g.count) * all.length;
    const parts_area = upTo(all.reduce((s, p) => s + p.parts_area, 0), stock_area, all.length);
    return { ...g, count: all.length, stock_area, parts_area, efficiency: parts_area / stock_area, board_feet: (g.board_feet / g.count) * all.length };
  });
  const parts_area = pieces.reduce((s, p) => s + p.parts_area, 0);
  const stock_area = pieces.reduce((s, p) => s + p.stock_area, 0);
  const sheets = groups.reduce((s, g) => s + (g.kind === "sheet" ? g.count : 0), 0);
  return { ...n, pieces, totals: { ...n.totals, sheets, groups, parts_area, stock_area, efficiency: parts_area / stock_area }, fewer, hash: layoutHash(n.hash, pieces) };
}

/** Another layout is another hash (what is kept per layout is worked out again): the kernel's hash
 * carried on over where every part lies (FNV-1a). */
function layoutHash(hash: string, pieces: readonly StockPiece[]): string {
  let a = 0x811c9dc5;
  for (const ch of `${hash} ${pieces.map((p) => p.placements.map((q) => `${q.tag},${q.x},${q.y},${q.turned ? 1 : 0}`).join(";")).join("|")}`) a = Math.imul(a ^ ch.charCodeAt(0), 0x01000193);
  return hash.slice(0, 8) + (a >>> 0).toString(16).padStart(8, "0");
}
