// The Outliner's Doors off: every cabinet's doors, drawer faces and pulls hidden in one step, to
// see what is inside, and shown again. They are known by the names the cabinet generator gives
// them (plugins/cabinet-generator/hidden.js). Hidden parts stay in the cut list and the files.
import { frontKind } from "../../plugins/cabinet-generator/hidden.js";
import type { DocState } from "../kernel/types";
import { graphOf } from "./scope";

/** The fronts in the model, or in the groups and cabinets named (`within`): their node ids, and
 * whether every one of them is hidden itself (none in an empty list). */
export function frontsIn(state: DocState | null, within?: ReadonlySet<number>): { nodes: number[]; off: boolean } {
  const g = graphOf(state);
  const fronts = g.nodes.filter((n) => n.kind === "instance" && n.parent !== null && frontKind(n.label));
  if (within && fronts.length) {
    const parent = new Map(g.nodes.map((n) => [n.id, n.parent]));
    const inside = (id: number) => {
      for (let n: number | null | undefined = id; n != null; n = parent.get(n)) if (within.has(n)) return true;
      return false;
    };
    const mine = fronts.filter((n) => inside(n.id));
    return { nodes: mine.map((n) => n.id), off: mine.length > 0 && mine.every((n) => n.hidden) };
  }
  return { nodes: fronts.map((n) => n.id), off: fronts.length > 0 && fronts.every((n) => n.hidden) };
}
