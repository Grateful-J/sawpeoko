import { madeWith, validFrame } from "../../plugins/cabinet-generator/keep.js";
import { compose, invert, rigid, planBase, type Cab, type BaseSizes, type Frame } from "../../plugins/cabinet-generator/row.js";
import { partMesh } from "../../plugins/cabinet-generator/mesh.js";
import { agreesWithPlan, type MeasuredJob } from "./solids";
import type { StockPiece } from "../kernel/types";
import { boxUnder } from "../review/cabinets";
import type { ReviewInput } from "../review/packet";

export type Member = {
  id: number;
  label: string;
  frame: string;
  tag: string;
  board: number;
  x: number;
  y: number;
  w: number;
  d: number;
  length: number;
  z: number;
  height: number;
};
export type Ladder = { frameId: number; world: Frame; butt: boolean; name: string; front: Member; back: Member; sleepers: Member[]; thickness: number; height: number };
export type Stick = { stock: StockPiece; cuts: Member[] };
export type Ladders = { faults: Map<number, string[]>; ladders: Ladder[]; sticks: Stick[]; errors: string[]; ids: number[] };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// Reconstruct the drawn members in the frame's axes, including turned rows. Never
// use the outside extent of a row as a substitute for a sleeper or rail length.
export function laddersOf(input: ReviewInput, bases: unknown, rows?: Map<number, Cab[]>, measured?: MeasuredJob): Ladders {
  const result: Ladders = { faults: new Map(), ladders: [], sticks: [], errors: [], ids: [] };
  const stock = input.nesting?.pieces ?? [];
  const members = new Map<number, Member>();
  const defs = new Map(input.definitions.map((d) => [d.id, d]));
  for (const frame of input.nodes.filter((n) => n.parent == null && /^Base frame\b/.test(n.label))) {
    result.ids.push(frame.id);
    // Only attach a fault where a check identifies specific wood. A cabinet
    // footprint or a missing board is not evidence of a bad joint.
    const fail = (why: string, ...ids: number[]) => {
      result.errors.push(frame.label + " · " + why);
      for (const id of ids) result.faults.set(id, [...(result.faults.get(id) ?? []), why]);
    };
    const children = input.nodes.filter((n) => n.parent === frame.id);
    const kept = record(record(bases)["n" + frame.id]);
    const saved = validFrame(kept.frame);
    const b = record(kept.sizes) as Partial<BaseSizes>;
    if (
      !["lumber", "plywood", "saw"].includes(b.stock ?? "") ||
      !saved ||
      !rigid(saved) ||
      !rigid(frame.xform) ||
      !children.length ||
      (typeof kept.p === "number" && children.some((n) => !madeWith(kept, n.id))) ||
      ![b.setback, b.backInset].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0) ||
      !["none", "left", "right", "both"].includes(b.ends ?? "") ||
      !["none", "carcass", "doors", "back", "facing"].includes(b.skin ?? "") ||
      (typeof kept.p === "number" && (Array.isArray(kept.k) ? kept.k.length : kept.n) !== children.length) ||
      ![b.thickness, b.height, b.spacing, b.maxLength].every((n) => typeof n === "number" && Number.isFinite(n) && n > 0)
    ) {
      fail("Verify the saved frame settings and rebuild the frame.");
      continue;
    }
    // Where the frame stands now. A node's transform takes its definition to the model, never to its parent
    // (crates/kernel/src/nodes.rs): a frame moved with the Move tool keeps the move in its own transform, and each
    // member's transform already holds it. So a member is read by its own transform alone, against the moved frame.
    const world = compose(frame.xform, saved);
    const t = b.thickness!,
      h = b.height!;
    const pieces = new Map<string, Member>();
    const byName = new Set<string>();
    for (const child of children) {
      const label = child.label;
      if (/^Toe kick skin /.test(label)) continue;
      const rail = /^(Front|Back) rail [A-Z]+$/.test(label);
      if ((!rail && !/^Sleeper [A-Z]+\d+$/.test(label)) || pieces.has(label)) {
        fail("Check member " + label);
        continue;
      }
      const def = defs.get(child.definition!);
      const local = compose(invert(world), child.xform);
      if (!def || !rigid(local) || local.linear.some((r, i) => r.some((v, j) => !near(v, i === j ? 1 : 0)))) {
        fail("Check orientation of " + label);
        continue;
      }
      const { min, max } = boxUnder(local, def.min, def.max);
      const [x, y, z] = min,
        w = max[0] - x,
        d = max[1] - y,
        length = rail ? w : d;
      if (!near(max[2] - z, h) || !near(z, 0) || !near(rail ? d : w, t) || !(length > 0 && length <= b.maxLength! + 1e-6))
        fail("Check height, thickness or length of " + label, child.id);
      const hits = stock.flatMap((s) => s.placements.filter((p) => "node" in p.item && p.item.node === child.id).map((p) => ({ s, p })));
      if (hits.length !== 1 || hits[0].p.strip || hits[0].p.not_solid) {
        fail("Nest one solid piece for " + label);
        continue;
      }
      const [{ s, p }] = hits;
      if (
        measured &&
        (Math.min(w, d, h) <= 0 ||
          !Number.isFinite(w + d + h) ||
          !measured.axes?.has(p.tag) ||
          measured.features.has(p.tag) ||
          !agreesWithPlan(partMesh(label, [w, d, h]), child.xform, measured.solids.get(child.id)))
      )
        fail(label + " · verify the solid. A crosscut sheet requires a plain rectangular member.", child.id);
      if ((b.stock === "lumber") !== (s.kind === "board")) byName.add("Saved " + b.stock + " disagrees with " + s.stock + ". Refit and nest again.");
      if (s.kind !== "board") byName.add("Sheet frames need a separate rip and joinery plan.");
      if (!near(s.thickness, t) || !near(p.size[0], t) || !near(p.size[1], h) || !near(p.size[2], length))
        fail(label + " · check stock thickness and blank size.", child.id);
      if (s.kind === "board" && (p.turned || !near(h, s.width) || !near(p.dx, length) || !near(p.dy, h) || !near(p.y, 0)))
        fail(label + " · needs a rip or another board. Only full-width crosscuts can use the stick diagram.", child.id);
      const m = { id: child.id, label, frame: frame.label, tag: p.tag, board: s.index, x, y, w, d, length, z, height: max[2] - z };
      members.set(child.id, m);
      pieces.set(label, m);
    }
    // Re-plan the run in cabinet coordinates. The outer rectangle alone
    // would not catch a shifted sleeper, setback or depth change.
    const row = rows?.get(frame.id);
    if (rows && !row?.length) fail("Match the frame to the cabinets standing on it.");
    if (row?.length) {
      const planned = planBase(row, { ...b, skin: "none" } as BaseSizes);
      const actual = compose(invert(row[0].world), world);
      const layout = planned.parts.flatMap((part) => part.copies.map((c) => ({ part, c })));
      if (
        planned.error ||
        layout.length !== pieces.size ||
        actual.linear.some((r, i) => r.some((v, j) => !near(v, i === j ? 1 : 0))) ||
        actual.translation.some((v, i) => !near(v, i === 2 ? -h : planned.at[i])) ||
        layout.some(({ part, c }) => {
          const a = pieces.get(c.name ?? "");
          return !a || !near(a.x, c.at[0]) || !near(a.y, c.at[1]) || !near(a.w, part.blank[0]) || !near(a.d, part.blank[1]);
        })
      )
        fail(planned.error ?? "Refit the supports and setback to the current cabinets.");
    }
    byName.forEach(reason => fail(reason));
    if (b.joints !== "butt") fail("Dado joints require a separate groove and tongue check. Use the joinery plan.");
    const used = new Set<Member>();
    for (const front of pieces.values()) {
      if (!front.label.startsWith("Front rail ")) continue;
      const key = front.label.slice(11),
        back = pieces.get("Back rail " + key);
      const sleepers = [...pieces.values()].filter((m) => m.label.match(/^Sleeper ([A-Z]+)\d+$/)?.[1] === key).sort((a, b) => a.x - b.x);
      if (!back || !near(front.x, back.x) || !near(front.w, back.w) || sleepers.length < 2) {
        fail(key + " · check both rails and end sleepers.");
        continue;
      }
      const ends = [sleepers[0], sleepers.at(-1)!].filter((m, i) => i ? !near(m.x + t, front.x + front.w) : !near(m.x, front.x));
      if (ends.length) fail(key + " · end sleepers do not close the frame.", ...ends.map(m => m.id));
      sleepers.forEach((m, i) => {
        if (b.joints === "butt" && (!near(m.y, front.y + t) || !near(m.y + m.d, back.y))) fail(m.label + " does not meet both inside rail faces.", m.id);
        const pitch = i ? m.x - sleepers[i - 1].x : 0;
        if (i && (pitch < t - 1e-6 || pitch > b.spacing! + 1e-6)) fail(m.label + " · check overlap or spacing.", sleepers[i - 1].id, m.id);
      });
      for (const m of [front, back, ...sleepers]) used.add(m);
      result.ladders.push({ frameId: frame.id, world, butt: b.joints === "butt", name: frame.label + " / " + key, front, back, sleepers, thickness: t, height: h });
    }
    if (!pieces.size || used.size !== pieces.size) fail("Match all rails and sleepers before cutting.");
  }
  for (const s of stock.filter((p) => p.kind === "board")) {
    const cuts = [...s.placements].sort((a, b) => a.x - b.x).flatMap((p) => ("node" in p.item ? (members.get(p.item.node) ?? []) : []));
    if (!cuts.length) continue;
    if (cuts.length !== s.placements.length || !Number.isFinite(s.length) || !Number.isFinite(s.trim) || s.trim < 0)
      result.errors.push("B" + s.index + " · verify mixed stock and end trims.");
    result.sticks.push({ stock: s, cuts });
  }
  const tags = [...members.values()].map((m) => m.tag);
  if (new Set(tags).size !== tags.length || new Set(result.sticks.map((s) => s.stock.index)).size !== result.sticks.length)
    result.errors.push("Check repeated board numbers or member tags.");
  return result;
}

export function sawKerf(text: string): number | null {
  const v = text.trim().replace(",", ".");
  if (!v) return null;
  return /^(?:[0-9]+(?:[.][0-9]{0,3})?|[.][0-9]{1,3})$/.test(v) ? Number(v) / 1000 : NaN;
}

// Start from a squared end, measure each kept piece afresh. Reserve a full
// blade width after every cut, including the last. Never use CNC spacing as kerf.
export function crosscuts(plan: Ladders, kerf: number | null) {
  if (plan.errors.length) throw new Error(plan.errors[0]);
  if (!plan.sticks.length) throw new Error("No full-width ladder boards in this layout.");
  if (kerf !== null && (!Number.isFinite(kerf) || kerf <= 0)) throw new Error("Enter a positive saw kerf in mm with up to three decimal places.");
  return plan.sticks.map(({ stock, cuts }) => {
    let cursor = stock.trim;
    const parts = cuts.map((m) => {
      const start = cursor;
      cursor += m.length + (kerf ?? 0);
      return { ...m, start };
    });
    const left = stock.length - stock.trim - cursor;
    if ((kerf === null && left <= 0) || !(left >= -1e-8) || !Number.isFinite(left))
      throw new Error("B" + stock.index + " · too short for the kerf and end trims. Replan the stick.");
    return { stock, parts, left: Math.max(0, left) };
  });
}
