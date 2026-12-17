import { labelBandingText } from "../cutlist/format";
import { shoppingList, type ShopRow } from "../cutlist/shopping";
import type { CutRow } from "../kernel/types";
import { assemblyIndex } from "../lib/assembly";
import { recordedSheets } from "../plans/recordedSheets";
import { itemKey } from "./nestLeft";
import type { BenchMark, CutLog } from "./record";
import type { Status, Want } from "./status";
import type { BenchSource } from "./useCuts";

const labels = new Intl.Collator(undefined, { numeric: true });

// Only defer known loose parts. Keep shelves, stretchers, unknown names and
// strips in the first check. A shelf can be fixed or trapped by the front.
function later(name: string) {
  return /^(?:(?:left |right )?door(?: \d+)?|(?:drawer|tray)(?: \d+)? (?:front|sub-front|side|bottom|back|left|right))$/i.test(name);
}

export async function identify(source: BenchSource, job: string) {
  const owner = assemblyIndex(source.graph);
  // One physical occurrence can have several nested strips. A cut-list row
  // can also span several cabinets. Split by owner before totaling hardware.
  const byOwner = new Map<number, CutRow[]>();
  for (const row of source.list.rows) {
    if (!row.bom?.length || row.qty <= 0) continue;
    for (const occurrence of row.occurrences) {
      const assembly = owner(occurrence.item);
      if (!assembly) continue;
      const rows = byOwner.get(assembly.id) ?? [];
      rows.push({ ...row, occurrences: [occurrence], qty: 1 });
      byOwner.set(assembly.id, rows);
    }
  }
  const nodes = new Map(source.graph.nodes.map(n => [n.id, n]));
  const items = new Map(source.list.rows.flatMap(row => row.occurrences.map(o => [itemKey(o.item), row] as const)));
  const groups = new Map<string, Want[]>();
  for (const w of source.wants) {
    const name = w.cab ?? "No cabinet";
    const group = groups.get(name) ?? [];
    group.push(w);
    groups.set(name, group);
  }
  const missing = new Set(source.unplaced.map(u => owner(u.item)?.name ?? "No cabinet"));
  const kits = await Promise.all([...groups].map(async ([name, group]) => {
    const ids = new Set(group.map(w => owner(w.item)?.id));
    const node = nodes.get(ids.values().next().value!);
    const pieces = group.map(w => {
      const row = items.get(itemKey(w.item));
      return { w, row, edge: row ? labelBandingText(row) : "", box: !later(w.name) };
    });
    if (!pieces.some(p => p.box)) pieces.forEach(p => { p.box = true; });
    const problem = !node || ids.size !== 1 || !name.trim() || group.some(w => !w.cab)
      ? "Give each assembly a unique name and group its pieces."
      : missing.has(name) ? "Resolve unplaced parts in Nesting."
      : pieces.some(p => !p.row || p.w.shape.u) ? "Check missing part data in the cut list." : "";
    // Stable across re-layouts and Save As. A different owner, rebuild, material,
    // edge treatment, placement or machining requires a fresh physical check.
    const data = pieces.map(({ w, row }) => JSON.stringify([itemKey(w.item), w.strip, w.name, w.material, w.shape, row?.bom])).sort();
    const bytes = new TextEncoder().encode(JSON.stringify([job, name, node?.id, node?.xform, data]));
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    const key = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("");
    const rows = node && ids.size === 1 ? byOwner.get(node.id) ?? [] : [];
    const shopping = shoppingList({ ...source.list, rows }, null);
    const hardware = shopping.rows.filter(h => h.category === "hardware");
    const hardwareText = hardware.map(h => [h.sku, h.name].join(" ")).join("\n").toLowerCase();
    return [name, { name, key, pieces, problem, hardware, hardwareText, check: shopping.check }] as const;
  }));
  return new Map(kits);
}

export type Kits = Awaited<ReturnType<typeof identify>>;
export const actions = ["Finish prep", "Confirm dry fit", "Confirm assembly", "Confirm test fit", "Mark installed"];

export const countable = (h: ShopRow) => (h.unit === "each" || h.unit === "pair") &&
  Number.isSafeInteger(h.need) && h.need > 0 && h.key.length <= 512;

export function boardOf(log: CutLog, s: Status, source: BenchSource, kits: Kits) {
  const assigned = recordedSheets(log, source.wants, source.stocks);
  const done = new Set(s.done);
  const left = new Map(s.left.map(l => [l.want, l.sheet]));
  const failed = new Set(s.failed.map(p => p.tag));
  const cut = new Map(s.cut.flatMap(sheet => sheet.parts.filter(p => !p.bad).map(p =>
    [p.tag, JSON.stringify([sheet.no, p.id, sheet.cut])] as const)));
  const entries = new Map(log.bench?.map(e => [e.cab, e]));
  const finishes = new Map<number, string[]>();
  const toPack = new Map<string, ShopRow>();
  const rows = s.cabs.map(c => {
    const kit = kits.get(c.name)!;
    const saved = entries.get(c.name);
    const parts = kit.pieces.map(({ w, edge, box }) => {
      const good = done.has(w);
      const sheet = left.get(w);
      const label = assigned.get(w.tag);
      const id = good && label ? cut.get(w.tag) : undefined;
      const state = good ? label ?? "Check label" : [
        failed.has(w.tag) ? "Failed" : "", sheet == null ? "Needs layout" : label ?? "Check label"
      ].filter(Boolean).join(" · ");
      return { tag: w.tag, name: w.name, edge, box, id, state, sheet, good, label };
    }).sort((a,b) => Number(b.box) - Number(a.box) || labels.compare(a.tag, b.tag));
    const problem = kit.problem || (parts.some(p => (p.good || p.sheet != null) && !p.label)
      ? "Check printed labels against the saved batch." : "");
    const availableEdges = new Set(parts.filter(p => p.edge && p.id).map(p => p.id));
    const proof = new Set(saved?.proof);
    const requiredBefore = parts.filter(p => saved?.stage && (saved.stage > 3 || p.box));
    const packed = new Map(saved?.packed?.map(p => [p.key, p]));
    const matched = kit.hardware.filter(h => countable(h) && packed.get(h.key)?.need === h.need);
    const changed = !!saved && (saved.key !== kit.key || matched.length !== packed.size || saved.edges.some(id => !availableEdges.has(id)) ||
      requiredBefore.length !== proof.size || requiredBefore.some(p => !p.id || !proof.has(p.id) || (p.edge && !saved.edges.includes(p.id))));
    const stage = changed ? 0 : saved?.stage ?? 0;
    const hardware = kit.hardware.map(h => {
      const qty = changed || problem ? 0 : packed.get(h.key)?.qty ?? 0;
      if (qty < h.need && countable(h)) {
        const total = toPack.get(h.key)?.need ?? 0;
        toPack.set(h.key, { ...h, need: total + h.need - qty });
      }
      return { ...h, qty };
    });
    const unpacked = hardware.filter(h => !countable(h) || h.qty < h.need).length;
    const edges = changed ? [] : saved?.edges ?? [];
    const needsEdge = parts.filter(p => p.edge && (!p.id || !edges.includes(p.id)));
    const missing = parts.filter(p => !p.id);
    const boxMissing = missing.filter(p => p.box);
    const required = stage < 3 ? boxMissing : missing;
    const prep = needsEdge.filter(p => stage >= 3 || p.box);
    const reason = problem || (changed ? "Recheck changed work" : saved?.hold ? "On hold" : "");
    const waiting = required.length ? required.some(p => p.sheet == null) ? "Needs layout" : "Waiting for cuts" : "";
    const blocked = reason || waiting;
    const next = blocked || (prep.length ? "Check edge prep" : actions[stage] ?? "Installed");
    if (!reason && stage < 3 && boxMissing.length) {
      const sheets = new Set(boxMissing.map(p => p.sheet));
      const no = boxMissing[0].sheet;
      if (sheets.size === 1 && no != null) finishes.set(no, [...(finishes.get(no) ?? []), kit.name]);
    }
    const boxSheets = [...new Set(boxMissing.flatMap(p => p.sheet ?? []))];
    return { ...c, log, boxSheets, key: kit.key, parts, stage, edges, needsEdge, saved, changed, problem, blocked, next,
      hardware, hardwareText: kit.hardwareText, unpacked, check: kit.check, canAdvance: !blocked && !prep.length && stage < 5 };
  });
  const best = s.ready.filter(r => finishes.has(r.sheet.no)).sort((a,b) =>
    finishes.get(b.sheet.no)!.length - finishes.get(a.sheet.no)!.length)[0]?.sheet;
  const closest = rows.filter(r => r.stage < 3 && r.blocked === "Waiting for cuts" && r.boxSheets.length)
    .sort((a,b) => a.boxSheets.length - b.boxSheets.length)[0];
  return { rows, best, closest, finishes: best ? finishes.get(best.no)! : [],
    toPack: [...toPack.values()],
    detached: log.bench?.filter(e => !kits.has(e.cab)) ?? [] };
}

export type Row = ReturnType<typeof boardOf>["rows"][number];
type Check = { action: "advance" | "back" | "hold" | "reset" } | { action: "edge"; id: string }
  | { action: "pack"; key: string; qty: number } | { action: "note"; text: string };

export function checkBench(log: CutLog, row: Row, edit: Check, now: Date): CutLog {
  const old = row.saved;
  const rest = (log.bench ?? []).filter(e => e.cab !== row.name);
  if (row.log !== log || row.problem || (row.changed && edit.action !== "reset"))
    throw new Error("Check the current assembly.");
  const mark: BenchMark = { cab: row.name, key: row.key, stage: row.stage, edges: row.edges, proof: [],
    ...(old?.packed && edit.action !== "reset" ? { packed: old.packed } : {}),
    note: old?.note ?? "", hold: old?.hold ?? false, at: now.toISOString() };
  switch (edit.action) {
    case "pack": {
      const line = row.hardware.find(h => h.key === edit.key);
      if (!line || !countable(line) || !Number.isInteger(edit.qty) || edit.qty < 0 || edit.qty > line.need || mark.hold)
        throw new Error("Check the hardware quantity.");
      const packed = row.hardware.flatMap(({ key, need, qty }) => {
        const value = key === edit.key ? edit.qty : qty;
        return value ? [{ key, need, qty: value }] : [];
      }).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
      if (packed.length) mark.packed = packed;
      else delete mark.packed;
      break;
    }
    case "reset": mark.stage = 0; mark.edges = []; break;
    case "advance":
      if (!row.canAdvance) throw new Error("Finish the required parts first.");
      mark.stage++;
      break;
    case "back":
      if (!mark.stage) throw new Error("No earlier stage.");
      mark.stage--;
      break;
    case "edge": {
      const p = row.parts.find(p => p.id === edit.id && p.edge);
      if (!p || mark.hold) throw new Error("Check the cut piece first.");
      const checked = mark.edges.includes(edit.id);
      mark.edges = checked ? mark.edges.filter(id => id !== edit.id) : [...mark.edges, edit.id].sort();
      if (checked) mark.stage = Math.min(mark.stage, p.box ? 0 : 3);
      break;
    }
    case "note": mark.note = edit.text.trim().slice(0, 160); break;
    case "hold": mark.hold = !mark.hold; break;
  }
  mark.proof = row.parts.flatMap(p => p.id && mark.stage && (mark.stage > 3 || p.box) ? [p.id] : []).sort();
  return { ...log, rev: log.rev + 1, at: mark.at, bench: [mark, ...rest] };
}
