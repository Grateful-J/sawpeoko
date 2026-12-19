// A lookup for this export only. Scene nodes can be reused after undo or replaced on rebuild.
import type { Item, Nesting } from "../kernel/types";
import type { Assembly } from "../lib/assembly";
import { sha256Hex } from "../lib/sha256";
import type { SavedSheets } from "../progress/useCuts";
import { batchCode } from "./batch";
import { jobPath, type JobFile } from "./jobFolder";

// Model names must stay on their own line in the printable list.
const line = (s: string) => s.replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim();
const encode = (s: string) => new TextEncoder().encode(s);

export function batchIndex(
  id: string, title: string, n: Nesting, files: readonly JobFile[], tracked: SavedSheets,
  owner: (item: Item) => Assembly | null,
): JobFile[] {
  const guide = files.find((f) => f.kind === "runSheet" || f.kind === "jobSheets");
  const text = [
    `Batch ${batchCode(id)}  |  ${line(title)}`,
    "Parts in this export only. Label each part with the batch, sheet and tag.",
    ...(guide ? [`For the CNC order, see ${jobPath(guide).join("/")}.`] : []),
    ...(n.unplaced.length ? [`Check Nesting. ${n.unplaced.length} unplaced, excluded below.`] : []),
    "", "SHEETS AND FILES",
  ];
  const groups = new Map<number | null, { heading: string; rows: string[] }>();
  const cnc = files.filter((f) => f.kind === "sheet");
  const pending = new Map(cnc.map((f) => [f.name, f]));
  const seen = new Set<number>();
  const mismatch = () => new Error("The batch index cannot match the sheets to their files. Check the layout and export again.");
  if (pending.size !== cnc.length || tracked.size !== cnc.length) throw mismatch();
  const sheets = n.pieces.map((p) => {
    const name = tracked.get(p.index)?.file;
    const file = name ? pending.get(name) : undefined;
    const method = p.kind === "board" ? "Hand" : p.saw ? "Track saw" : "CNC";
    if (seen.has(p.index) || (method === "CNC" ? !file : name !== undefined)) throw mismatch();
    seen.add(p.index);
    if (file) pending.delete(file.name);
    const path = file ? jobPath(file).join("/") : null;
    const ref = `${p.kind === "board" ? "B" : "S"}${p.index}`;
    text.push(`${ref}  ${path ?? method + " (no CNC file)"}  |  ${line(p.stock)}`);
    const tags = new Set<string>();
    const parts = p.placements.map((q) => {
      if (!q.tag || tags.has(q.tag)) throw mismatch();
      tags.add(q.tag);
      const cabinet = owner(q.item);
      const key = cabinet?.id ?? null;
      let group = groups.get(key);
      if (!group) {
        group = { heading: cabinet ? `${line(cabinet.name)} [N${cabinet.id}]` : "Loose parts", rows: [] };
        groups.set(key, group);
      }
      const strip = q.strip ? `, strip ${q.strip.n} of ${q.strip.of}` : "";
      group.rows.push(`[ ] ${ref}  #${line(q.tag)}  ${line(q.name)}${strip}`);
      return { tag: q.tag, name: q.name, strip: q.strip, item: q.item, cabinet };
    });
    return { no: p.index, kind: p.kind, stock: p.stock, material: p.material, method, path, sha256: file ? sha256Hex(file.bytes) : null, parts };
  });
  if (pending.size) throw mismatch();
  text.push("", "GATHER BY CABINET   (S = sheet, B = board)");
  for (const g of [...groups.values()].sort((a, b) => a.heading.localeCompare(b.heading, undefined, { numeric: true }))) {
    text.push("", g.heading, ...g.rows);
  }
  text.push("", `Batch ID  ${id}`, "");
  return [
    { kind: "index", name: "", bytes: encode(text.join("\n")) },
    { kind: "manifest", name: "", bytes: encode(JSON.stringify({ version: 1, id, title, unplaced: n.unplaced.length, sheets }, null, 2) + "\n") },
  ];
}

// Preserve the sequence separately. The layout and filenames stay in stock order.
export function captureRun(n: Nesting, files: JobFile[], tracked: SavedSheets,
  jobs: import("../nesting/jobsheet").JobSheet[], sequence?: number[], runs?: import("../nesting/runsheet").RunSheet[]) {
  const steps = new Map((sequence ?? n.pieces.map(p => p.index)).map((no, i) => [no, i + 1]));
  if (steps.size !== n.pieces.length || (sequence && sequence.length !== steps.size) || n.pieces.some(p => !steps.has(p.index)))
    throw new Error("Cut order changed. Check the layout and export again.");
  const cnc = new Map(files.filter(f => f.kind === "sheet").map(f => [f.name, f]));
  return new Map(n.pieces.map(p => {
    const file = cnc.get(tracked.get(p.index)?.file ?? "");
    const job = jobs.find(j => j.index === p.index);
    const cuts = runs?.find(r => r.piece.index === p.index)?.c2d.steps.filter(t => t.enabled) ?? [];
    const tools = cuts.filter((t, i) => !i || t.toolNumber !== cuts[i-1].toolNumber).map(t => "#" + t.toolNumber + " " + t.bit);
    const labels = p.placements.map(q => {
      const part = job?.parts.find(a => a.tag === q.tag);
      return { tag: q.tag, grain: q.grain, turned: q.turned, face: part?.faceUp ?? "", band: part?.banding ?? "" };
    });
    return [p.index, { step: steps.get(p.index)!, hash: file ? sha256Hex(file.bytes) : null, grain: p.grain, tools, labels }];
  }));
}
