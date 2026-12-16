// Which sheets "Try for fewer sheets" may lay out again. Small and on its own: the Nesting section
// asks it on screen, and the search (fewer.ts) loads only when it is wanted.
import type { Nesting, StockPiece } from "../../kernel/types";

/** A CNC sheet with no part kept together with others (matched fronts stay where they are). */
export const movable = (p: StockPiece) => p.kind === "sheet" && !p.saw && p.placements.length > 0 && p.placements.every((q) => !q.together && !q.strip);

/** Whether the search can do anything here: two CNC sheets or more of one stock in the tightest
 * layout, not shortened for a smaller blank and not laid out in straight cuts for the saw. */
export const canTryFewer = (n: Nesting): boolean => n.algorithm === "maxrects" && !n.settings.finishSaw && !n.settings.blank && n.totals.groups.some((g, i) => g.kind === "sheet" && n.pieces.filter((p) => p.group === i && movable(p)).length > 1);

/** Where the choice is kept: the project file's per-document stores, under a name no plugin has. */
export const FEWEST_STORE = "sawpeoko.nesting";
export const FEWEST_KEY = "fewest";
/** The choice in a project file's plugin-data.json: on only when it says exactly that. */
export function fewestIn(data: string | null | undefined): boolean {
  if (!data?.includes(FEWEST_STORE)) return false;
  try {
    return (JSON.parse(data) as { plugins?: Record<string, Record<string, unknown> | undefined> }).plugins?.[FEWEST_STORE]?.[FEWEST_KEY] === true;
  } catch {
    return false;
  }
}
