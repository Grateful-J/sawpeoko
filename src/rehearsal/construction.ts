import type { Part } from "../../plugins/cabinet-generator/cabinet.js";
import type { CutRow, Placement } from "../kernel/types";
import type { ReviewInput } from "../review/packet";

// One cut-list occurrence per selectable wooden child, including copies
// grouped into the same row. A dropped row is still listed in the kernel.
export function inventory(input: ReviewInput) {
  const definitions = new Set(input.definitions.map(d => d.id));
  const rows = new Map<number, CutRow[]>();
  for (const row of input.cutList?.rows ?? []) for (const { item } of row.occurrences) {
    if ("node" in item) rows.set(item.node, [...(rows.get(item.node) ?? []), row]);
  }
  return (id: number, wood: Part[], bought: Part[], placed: Placement[]) => {
    const expected = [...wood, ...bought].flatMap(p => p.copies.map(c => ({ name: c.name ?? p.name, bought: !!p.bought })));
    const children = input.nodes.filter(n => n.parent === id);
    const errors: string[] = [];
    for (const child of children) {
      const name = child.name ?? child.label;
      const i = expected.findIndex(c => c.name === name);
      if (i < 0 || child.kind !== "instance" || child.definition == null || !definitions.has(child.definition)) {
        errors.push(`${name} needs a matching selectable component. Rebuild the cabinet.`);
        continue;
      }
      const [copy] = expected.splice(i, 1);
      const matches = placed.filter(p => "node" in p.item && p.item.node === child.id);
      const cuts = rows.get(child.id) ?? [];
      const [row] = cuts;
      if (copy.bought) {
        if (matches.length || cuts.some(r => r.included)) errors.push(`Exclude the purchased ${name} from cutting.`);
      } else if (cuts.length !== 1 || !row.included || row.uncounted || row.not_solid ||
          matches.length !== 1 || matches[0].strip || matches[0].not_solid || row.name !== matches[0].name ||
          row.size.some((v, k) => !(Math.abs(v - matches[0].size[k]) < 1e-6))) {
        errors.push(`Include ${name} once in the cut list and nest it as one solid blank.`);
      }
    }
    for (const c of expected) errors.push(`Restore the missing ${c.name} and rebuild the cabinet.`);
    if (input.objects?.some(o => o.parent === id)) errors.push("Make each loose solid a planned cabinet part.");
    return errors;
  };
}
