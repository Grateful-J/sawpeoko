// Lock and Unlock for what is selected: one command, named for what it would do (the Edit menu, the
// view's right-click menu, Ctrl+L and the button over the view all read it from here).
import type { Item, SceneGraph } from "../kernel/types";

export interface LockChoice {
  /** What the command does: a selection with anything locked in it is unlocked first. */
  locked: boolean;
  label: "Lock" | "Unlock";
  /** "Room" for one named group or component, "3 items" for several, "" for one with no name. */
  what: string;
}

/** What Lock would do to `items`, or null when nothing is selected that can be locked. */
export function lockChoice(graph: SceneGraph | null | undefined, items: Item[]): LockChoice | null {
  if (!graph || !items.length) return null;
  const nodes = new Set<number>();
  const objects = new Set<number>();
  for (const it of items) if ("node" in it) nodes.add(it.node); else objects.add(it.object);
  const locked = graph.nodes.some((n) => n.locked && nodes.has(n.id)) || graph.objects.some((o) => o.locked && objects.has(o.id));
  const one = items.length === 1 && "node" in items[0] ? graph.nodes.find((n) => nodes.has(n.id)) : undefined;
  return { locked, label: locked ? "Unlock" : "Lock", what: items.length > 1 ? `${items.length} items` : (one?.name ?? "") };
}
