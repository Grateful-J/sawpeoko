// A document just opened: the cabinet generator's records of what is no longer in it are dropped, before any plugin reads
// them (records.js onlyStanding says why). Only the app's own cabinet plugin: another plugin's keys mean what it says they mean.
import { onlyStanding } from "../../plugins/cabinet-generator/records.js";
import { CABINET_PLUGIN } from "../cam/project";
import type { DocStore } from "./store";

const RECORDS = ["cabinets", "bases", "voids"] as const;

export function dropOldRecords(doc: DocStore, nodes: readonly { id: number; parent: number | null }[]): void {
  const had: Record<string, Record<string, unknown>> = {};
  for (const name of RECORDS) {
    const all = doc.get(CABINET_PLUGIN, name);
    if (all && typeof all === "object" && !Array.isArray(all)) had[name] = all as Record<string, unknown>;
  }
  const now = onlyStanding(had, nodes);
  for (const name of Object.keys(had)) if (Object.keys(now[name]).length !== Object.keys(had[name]).length) doc.set(CABINET_PLUGIN, name, now[name]);
}
