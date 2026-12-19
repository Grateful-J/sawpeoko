// Problems that say the same thing said once: seven sheets refused for one bit are one line with seven sheet numbers, not the
// paragraph seven times (a person stops reading, and misses the one that is different).
import type { NestProblem } from "./cnc";

export interface ProblemGroup {
  kind: NestProblem["kind"];
  text: string;
  detail?: string;
  /** What it is about: each problem's tag and name, in their order. */
  items: { tag: string; name: string }[];
}

/** One group per thing said, in the order first said. */
export function sameProblem(problems: readonly NestProblem[]): ProblemGroup[] {
  const groups = new Map<string, ProblemGroup>();
  for (const { kind, tag, name, text, detail } of problems) {
    const key = JSON.stringify([kind, text, detail ?? ""]);
    const g = groups.get(key);
    if (!g) groups.set(key, { kind, text, ...(detail ? { detail } : {}), items: [{ tag, name }] });
    else if (!g.items.some((i) => i.tag === tag && i.name === name)) g.items.push({ tag, name });
  }
  return [...groups.values()];
}

/** 1, 2, 3, 5 as "1 to 3, 5"; two in a row stay "1, 2". */
export function spans(numbers: readonly number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (sorted[j + 1] === sorted[j] + 1) j++;
    out.push(...(j - i >= 2 ? [`${sorted[i]} to ${sorted[j]}`] : sorted.slice(i, j + 1).map(String)));
    i = j + 1;
  }
  return out.join(", ");
}

/** Sheets by number, when that is what a group names: "Sheets 1 to 3, 5 of 26". Null for parts, or sheets and boards mixed. */
export function sheetsOf(items: ProblemGroup["items"]): string | null {
  const m = items.map((i) => (i.tag ? null : /^(Sheet|Board) (\d+) of (\d+)$/.exec(i.name)));
  const first = m[0];
  if (items.length < 2 || !first || !m.every((x) => x && x[1] === first[1] && x[3] === first[3])) return null;
  return `${first[1]}s ${spans(m.map((x) => Number(x![2])))} of ${first[3]}`;
}
