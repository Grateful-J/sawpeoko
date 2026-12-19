import { cutMatch } from "../lib/assembly";
import type { Row } from "./bench";

type Hit = { row: Row; part?: Row["parts"][number] };

// Keep the usual cabinet, note and SKU search separate from label lookup. A
// sheet on a printed label must agree with Progress, including after a recut.
export function benchIndex(rows: Row[]) {
  const terms = rows.map((row) => ({
    row,
    name: row.name.toLowerCase(),
    note: row.saved?.note.toLowerCase(),
  }));
  const tags = new Map<string, Hit[]>();
  for (const row of rows)
    for (const part of row.parts) {
      const key = part.tag.toLowerCase();
      const group = tags.get(key) ?? [];
      group.push({ row, part });
      tags.set(key, group);
    }
  return (query: string): Hit[] => {
    const term = query.trim().toLowerCase();
    const label = /^(?:([sb]\d+)\s*)?#\s*([a-z0-9.+-]+)$/.exec(term);
    if (label) {
      const hits = tags.get(label[2]);
      if (hits?.length !== 1 || (label[1] && hits[0].part?.label?.toLowerCase() !== label[1])) return [];
      return hits;
    }
    const exact: Hit[] = [],
      rest: Hit[] = [];
    for (const { row, name, note } of terms) {
      if (term && !cutMatch(name, term) && !note?.includes(term) && !row.hardwareText.includes(term)) continue;
      if (term && (name === term || name.startsWith(term + " "))) exact.push({ row });
      else rest.push({ row });
    }
    return exact.concat(rest);
  };
}
