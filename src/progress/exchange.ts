// Shared with the optional Worker. Wire data never contains names, geometry, file paths or credentials.
export type Mark = { id: string; key: string; value: string; prev: string[] };
export type Changes = { job: string; cursor: number; marks: Mark[] };
export const PAGE = 32;
const uuid = (v: unknown) => typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
export function valid(x: unknown): asserts x is Mark {
  const v = x as Mark;
  if (!v || !uuid(v.id) || typeof v.key !== "string" || !/^[0-9a-f]{64}\.(?:done|\d{1,5})$/.test(v.key) ||
    typeof v.value !== "string" || !(v.key.endsWith(".done") ? /^(?:![gf]{1,5000}|-)$/ : /^[gf-]$/).test(v.value) ||
    !Array.isArray(v.prev) || v.prev.length > 16 || !v.prev.every(uuid) || v.prev.includes(v.id) ||
    Object.keys(v).length !== 4) throw new Error("Invalid shop mark.");
}
export function check(x: unknown, limit = PAGE): asserts x is Changes {
  const r = x as Changes;
  if (!r || typeof r.job !== "string" || !/^[0-9a-f]{64}$/.test(r.job) ||
      !Number.isSafeInteger(r.cursor) || r.cursor < 0 || !Array.isArray(r.marks) || r.marks.length > limit) throw new Error("Invalid shop record.");
  r.marks.forEach(valid);
}
