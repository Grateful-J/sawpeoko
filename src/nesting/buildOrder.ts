// Schedule whole stock pieces after packing. A shared sheet counts once for every
// cabinet on it. Keep the original objects, global file numbers and stock sequences.
import { installationTrim } from "./cnc";
import type { Item, Nesting, Placement, StockPiece } from "../kernel/types";
import type { Assembly } from "../lib/assembly";

interface Box {
  name: string;
  pieces: Set<StockPiece>;
  parts: Set<string>;
}

interface Choice {
  label: string;
  boxes: Box[];
  complete?: () => { pieces: StockPiece[]; target: Set<Placement> };
}

// Generator row names, not individual copy names ("Drawer 1 left", etc.).
// Count shelves (a divider can be structural), backs, trim and unfamiliar parts
// conservatively. Never infer an upper from its depth or treat a pantry as a base.
const separate = /^(?:Left door|Right door|Door|Drawer front|Drawer side|Drawer back|Drawer sub-front|Drawer bottom|Tray side|Tray back|Tray bottom|Tray front|Bin frame|Drawer shelf|Drawer rail)$/;
const lower = /^(?:(?:Drawer |Blind |Sink |Pan )?base|Trash|Lower)(?: \d+)?$/i;
const upper = /^(?:Wall|Upper|Spice rack|Corner upper (?:left|right))(?: \d+)?$/i;
const position = /^(([A-Z]{1,2})\d{1,3}) · /;

// Separate frames and trim can only be linked by an explicit, unique run position.
// Never guess which cabinet owns a numbered frame like "Base frame 1".
function completeParts(n: Nesting, assemblyOf: (item: Item) => Assembly | null, id: number, code?: string) {
  const target = new Set<Placement>();
  const boards: StockPiece[] = [], left: StockPiece[] = [], right: StockPiece[] = [], body: StockPiece[] = [], fronts: StockPiece[] = [];
  for (const p of n.pieces) {
    const parts = p.placements.filter(q => {
      const a = assemblyOf(q.item);
      if (!a) return false;
      if (a.id === id) return true;
      if (!code) return false;
      const frame = /^Base frame ([A-Z]{1,2}\d{1,3})(?: to ([A-Z]{1,2}\d{1,3}))?$/.exec(a.name);
      if (frame) return frame[1] === code || frame[2] === code;
      return installationTrim(a.name) && q.name.startsWith(code + " ");
    });
    if (!parts.length) continue;
    for (const q of parts) target.add(q);
    // A mixed sheet stays intact. Leave finished fronts until the rest is ready.
    if (parts.some(q => /^(?:(?:Left |Right )?door|Drawer front)$/i.test(q.name))) fronts.push(p);
    else if (p.kind === "board") boards.push(p);
    else if (parts.some(q => q.name === "Left side")) left.push(p);
    else if (parts.some(q => q.name === "Right side")) right.push(p);
    else body.push(p);
  }
  return { pieces: [...boards, ...left, ...right, ...body, ...fronts], target };
}

export function buildChoices(n: Nesting, assemblyOf: (item: Item) => Assembly | null): Map<string, Choice> {
  const groups = new Map<number, Box>();
  const choices = new Map<string, Choice>();
  if (n.visible_only || n.unplaced.length || n.pieces.length < 2) return choices;
  for (const piece of n.pieces) {
    for (const q of piece.placements) {
      if (separate.test(q.name)) continue;
      const a = assemblyOf(q.item);
      if (!a) continue;
      let box = groups.get(a.id);
      if (!box) {
        box = { name: a.name, pieces: new Set(), parts: new Set() };
        groups.set(a.id, box);
      }
      box.parts.add(q.name);
      box.pieces.add(piece);
    }
  }
  function add(key: string, label: string, box: Box) {
    if (!choices.has(key)) choices.set(key, { label, boxes: [] });
    choices.get(key)!.boxes.push(box);
  }
  const boxes = [...groups].filter(([, b]) => ["Left side", "Right side", "Bottom"].every(p => b.parts.has(p)));
  const byName = new Intl.Collator("en", { numeric: true });
  boxes.sort(([, a], [, b]) => byName.compare(a.name, b.name));
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const [, b] of boxes) {
    if (names.has(b.name)) duplicates.add(b.name);
    names.add(b.name);
  }
  for (const [id, box] of boxes) {
    const name = box.name.replace(position, "");
    if (duplicates.has(box.name)) box.name += ` (#${id})`;
    add("all", "Group carcasses", box);
    if (lower.test(name)) add("lowers", "Lowers first", box);
    if (upper.test(name)) add("uppers", "Uppers first", box);
  }
  for (const [, box] of boxes) {
    const run = box.name.match(position)?.[2];
    if (run) add("run-" + run, "Run " + run + " first", box);
  }
  const codes = new Map<string, number>();
  for (const [, box] of groups) {
    const code = box.name.match(position)?.[1];
    if (code) codes.set(code, (codes.get(code) ?? 0) + 1);
  }
  for (const [id, box] of boxes) {
    add("box-" + id, box.name, box);
    const code = box.name.match(position)?.[1];
    choices.set("complete-" + id, {
      label: box.name, boxes: [box],
      complete: () => completeParts(n, assemblyOf, id, code && codes.get(code) === 1 ? code : undefined),
    });
  }
  return choices;
}

export interface BuildOrder {
  label: string;
  pieces: StockPiece[];
  steps: Map<StockPiece, { number: number; finishes: string[] }>;
  first: number;
  last: number;
  beforeFirst: number;
  beforeLast: number;
  count: number;
  target?: Set<Placement>;
}

export function buildOrder(n: Nesting, choices: Map<string, Choice>, key: string): BuildOrder | undefined {
  const choice = choices.get(key);
  if (!choice) return;
  const all = choices.get("all")!.boxes;
  const ordered = new Set<StockPiece>();
  // Finish the closest box. Break ties in favour of sheets shared by other
  // waiting boxes, then cabinet name. No lookahead over permutations.
  function schedule(boxes: Box[]) {
    const demand = new Map<StockPiece, number>();
    for (const box of boxes) for (const p of box.pieces) if (!ordered.has(p)) demand.set(p, (demand.get(p) ?? 0) + 1);
    while (demand.size) {
      let best = Infinity;
      let shared = 0;
      let next: Box | undefined;
      for (const box of boxes) {
        let needed = 0;
        let score = 0;
        for (const p of box.pieces) {
          if (ordered.has(p)) continue;
          needed++;
          score += demand.get(p)!;
        }
        if (needed && (needed < best || (needed === best && score > shared))) {
          best = needed;
          shared = score;
          next = box;
        }
      }
      if (!next) break;
      for (const p of next.pieces) {
        ordered.add(p);
        demand.delete(p);
      }
    }
  }
  const complete = choice.complete?.();
  if (complete) for (const p of complete.pieces) ordered.add(p);
  else schedule(choice.boxes);
  const last = ordered.size;
  if (!complete && key !== "all") schedule(all);
  for (const p of n.pieces) ordered.add(p);
  const pieces = [...ordered];
  const steps: BuildOrder["steps"] = new Map(pieces.map((p, i) => [p, { number: i + 1, finishes: [] }]));
  for (const b of all) {
    let end = 0;
    for (const p of b.pieces) end = Math.max(end, steps.get(p)!.number);
    steps.get(pieces[end - 1])!.finishes.push(b.name);
  }
  if (complete) {
    const before = complete.pieces.reduce((end, p) => Math.max(end, p.index), 0);
    return { label: choice.label, pieces, steps, first: last, last, beforeFirst: before, beforeLast: before, count: 1, target: complete.target };
  }
  let first = Infinity;
  let beforeFirst = Infinity;
  let beforeLast = 0;
  for (const b of choice.boxes) {
    first = Math.min(first, b.pieces.size);
    let end = 0;
    for (const p of b.pieces) end = Math.max(end, p.index);
    beforeFirst = Math.min(beforeFirst, end);
    beforeLast = Math.max(beforeLast, end);
  }
  return { label: choice.label, pieces, steps, first, last, beforeFirst, beforeLast, count: choice.boxes.length };
}

// The numbered files still match the diagrams, PDF and part labels.
export function orderText(order: BuildOrder): string {
  const lines = [
    "CUT ORDER · " + (order.target ? "Complete cabinet first · " : "") + order.label,
    "Match # to the original job number. Each step uses one whole sheet or board.",
    "Carcass milestones count nested parts only, including backs and shelves.",
  ];
  for (const p of order.pieces) {
    const step = order.steps.get(p)!;
    const stock = [p.stock, p.material].filter(Boolean).join(" · ");
    const route = p.kind === "board" ? "Board" : p.saw ? "Track saw" : "Sheet";
    lines.push(`[ ] Step ${step.number} · #${p.index} · ${route} ${p.seq} of ${p.count} · ${stock}`);
    if (order.target && step.number <= order.last) {
      lines.push("    " + p.placements.filter(q => order.target!.has(q)).map(q => "#" + q.tag + " " + q.name).join(", "));
    }
    if (step.finishes.length) lines.push("    Last carcass parts for " + step.finishes.join(", "));
  }
  return lines.map(line => line.replace(/[\r\n\f\u2028\u2029]/g, " ")).join("\n");
}
