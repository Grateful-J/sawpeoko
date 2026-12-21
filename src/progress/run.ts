import { batchCode, isBatch } from "../io/batch";
import { sha256Hex } from "../lib/sha256";
import type { CutLog, LogSheet } from "./record";

// Kept sheets precede replacement batches. Never mix two batches' step numbers.
export function exportedRun(log: CutLog) {
  const groups = new Map<string, LogSheet[]>();
  for (const sheet of log.sheets) {
    if (!sheet.run || !sheet.batch) {
      if (!sheet.cut) return [];
      continue;
    }
    const group = groups.get(sheet.batch) ?? [];
    group.push(sheet);
    groups.set(sheet.batch, group);
  }
  const ordered: LogSheet[] = [];
  for (const group of groups.values()) {
    if (new Set(group.map(s => s.run!.step)).size !== group.length) return [];
    ordered.push(...group.sort((a,b) => a.run!.step - b.run!.step));
  }
  return ordered;
}

export async function inspectFolder(log: CutLog, input: File[]) {
  const files = new Map<string, File>();
  const root = input[0]?.webkitRelativePath.split("/")[0];
  for (const f of input) {
    const [folder, ...path] = f.webkitRelativePath.split("/");
    const key = path.join("/");
    if (!root || root !== folder || files.has(key) || key.endsWith("/Batch.json"))
      throw new Error("Select one folder containing Batch.json.");
    files.set(key, f);
  }
  const manifest = files.get("Batch.json");
  if (!manifest || manifest.size > 16 * 1024 * 1024) throw new Error("Choose the exported folder with Batch.json at its top.");
  const data = JSON.parse(new TextDecoder().decode(await manifest.arrayBuffer()));
  const expected = log.sheets.filter(s => s.batch === data?.id && s.file);
  if (data?.version !== 1 || !isBatch(data?.id) || !expected.length) throw new Error("Wrong batch. Choose the folder saved with this project.");
  const rows: string[] = [];
  for (const s of expected) {
    // In CNC/, or in the sheet's own folder there, whatever that folder is called now (Mark done.command renames it).
    const keys = [...files.keys()].filter(k => {
      const at = k.split("/");
      return at[0] === "CNC" && at[at.length - 1] === s.file && (at.length === 2 || at.length === 3);
    });
    const f = keys.length === 1 ? files.get(keys[0]) : undefined;
    for (const k of keys) files.delete(k);
    // Trust only the digest saved in the project, never one supplied by this folder.
    const state = keys.length > 1 ? "In " + keys.length + " folders · keep one" : !f ? "Missing" : !s.run?.hash ? "No saved checksum" : f.size > 64 * 1024 * 1024 ? "Too large to check"
      : sha256Hex(new Uint8Array(await f.arrayBuffer())) === s.run.hash ? "Original" : "Changed · review CAM edits";
    rows.push(s.file + " · " + state);
  }
  for (const key of files.keys()) if (/\.(c2d|dxf)$/i.test(key)) rows.push(key + " · Outside active plan");
  return { code: batchCode(data.id), rows };
}
