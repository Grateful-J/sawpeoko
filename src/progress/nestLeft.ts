// A layout of only some of the model's parts: what is still to cut. Runs in the kernel's worker
// on a copy of the document (as sheetOrder.ts), so the model, its undo history and its own
// nesting are untouched. Parts keep the tags the whole job gives them: the label on a part and
// its row in the cut list say the same before and after something is cut.
//
// Parts on one stock share its sheets here whatever the project says (Share sheets): a few parts are
// left, and a failed side goes in the empty area of a sheet of doors. The grain stays the project's.
import type { DocState, Item, KernelOp, Nesting, NestOptions, Placement, WasmDoc } from "../kernel/types";

export const itemKey = (i: Item) => ("object" in i ? `o${i.object}` : `n${i.node}`);
const partKey = (q: Pick<Placement, "item" | "strip">) => `${itemKey(q.item)}${q.strip ? `.${q.strip.n}` : ""}`;

export function nestLeft(doc: WasmDoc, options: NestOptions, items: readonly Item[]): Nesting {
  const keep = new Set(items.map(itemKey));
  const nest = (o: NestOptions) => JSON.parse(doc.nest(JSON.stringify(o))) as Nesting;
  // The tags are those of the nesting on screen; what is hidden below is everything in the model.
  const whole = nest(options);
  const all = options.visible_only ? nest({ ...options, visible_only: false }) : whole;
  const every = new Map<string, Item>();
  for (const q of [...all.pieces.flatMap((p) => p.placements), ...all.unplaced]) every.set(itemKey(q.item), q.item);
  for (const k of keep) if (!every.has(k)) throw new Error("A part to cut is not in the model any more. Open Progress again.");
  // A part inside a cabinet cannot be deleted from outside it, so the rest are hidden and only what
  // is drawn is laid out. A part to cut that the person has hidden is shown for it, with what holds it.
  const { graph, tags: shown } = JSON.parse(doc.state_json()) as DocState;
  const ops: KernelOp[] = [
    ...Object.keys(shown).filter((tag) => !shown[tag]).map((tag): KernelOp => ({ op: "set_tag_visible", tag, visible: true })),
    { op: "set_hidden", items: [...graph.nodes.map((g): Item => ({ node: g.id })), ...graph.objects.map((o): Item => ({ object: o.id }))], hidden: false },
  ];
  const gone = [...every].filter(([k]) => !keep.has(k)).map(([, i]) => i);
  if (gone.length) ops.push({ op: "set_hidden", items: gone, hidden: true });
  const own = whole.library.settings;
  if (!own.share && !own.mix) ops.push({ op: "set_nest_settings", settings: { ...own, share: true } });
  doc.apply_op(JSON.stringify({ op: "batch", ops }));
  const n = nest({ ...options, visible_only: true });
  // Exactly the parts asked for, once each: a part that went with another, or stayed, and there is no layout.
  const got = [...n.pieces.flatMap((p) => p.placements).map((q) => (q.strip && q.strip.n > 1 ? null : itemKey(q.item))), ...n.unplaced.map((u) => itemKey(u.item))].filter((k) => k !== null);
  if (got.length !== keep.size || got.some((k) => !keep.has(k))) throw new Error("What is left could not be laid out on its own: some parts are copies of one another. Make the cabinets unique and try again.");
  const was = new Map(whole.pieces.flatMap((p) => p.placements).map((q) => [partKey(q), q]));
  for (const q of n.pieces.flatMap((p) => p.placements)) {
    const w = was.get(partKey(q));
    if (w) Object.assign(q, { tag: w.tag, row: w.row, copy: w.copy });
  }
  const un = new Map(whole.unplaced.map((u) => [itemKey(u.item), u]));
  for (const u of n.unplaced) {
    const w = un.get(itemKey(u.item));
    if (w) Object.assign(u, { tag: w.tag, row: w.row, copy: w.copy });
  }
  const glued = new Map((whole.glue_ups ?? []).map((g) => [itemKey(g.item), g]));
  for (const g of n.glue_ups ?? []) {
    const w = glued.get(itemKey(g.item));
    if (w) Object.assign(g, { tag: w.tag, row: w.row, copy: w.copy });
  }
  const tags = n.pieces.flatMap((p) => p.placements).map((q) => q.tag);
  if (new Set(tags).size !== tags.length) throw new Error("What is left could not be laid out: two parts have one tag.");
  // The settings shown are the project's own, not this copy's.
  return { ...n, library: whole.library };
}
