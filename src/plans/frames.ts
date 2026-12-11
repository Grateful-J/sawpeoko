// The base frames (ladders) of the model, and the cabinets that stand on each. A frame's header says
// which cabinets stand on it (and where: wall and run); a warning says when it no longer fits them.
// Read from the review input only. A frame is one instance with one box, so its ladders' own extents
// are not in the input: the stale check compares the frame's overall start and end with the cabinets'
// union, and says so. Pure: nothing is changed.
import { isMetric } from "../../plugins/cabinet-generator/cabinet.js";
import { apply, invert } from "../../plugins/cabinet-generator/row.js";
import type { V3 } from "../kernel/types";
import { boxUnder, cabinetsOf } from "../review/cabinets";
import type { ReviewInput } from "../review/packet";
import type { Fact, Facts } from "./facts";
import type { InstallPlan, WallPlan } from "./walls";
import type { Lengths } from "./units";
import type { WallKey } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
/** A cabinet's bottom may be off a frame's top, and a frame's end off the cabinets', by 1/8 in (ON_FRAME, room.js). */
const TOL = 0.125 * IN;
/** A cabinet stands on a frame when they overlap in plan by more than 1 mm each way. */
const OVERLAP = 0.001;

/** A cabinet on a frame: its name, its place along the frame (the frame's own x, from its origin), and where it is. */
export interface Under {
  name: string;
  fact: Fact | null;
  /** The wall and run it stands on, when the install plan has it on one. */
  wall: WallKey | null;
  x0: number;
  x1: number;
}
export interface FrameCheck {
  /** The frame's node id (the nest's owner). */
  id: number;
  label: string;
  /** Left to right along the frame. */
  under: Under[];
  /** "Base frame 1 — under A1 · Pantry 47, Pantry 48 (wall 1, run A); put in first", or "... — under no cabinet; put in first". */
  heading: string;
  /** The stale line, or null when the frame fits its cabinets (or none stand on it). */
  warning: string | null;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Every base frame of the model with the cabinets on it, and whether it is stale. */
export function frameChecks(input: ReviewInput, f: Facts, plan: InstallPlan, L: Lengths): FrameCheck[] {
  const defs = new Map(input.definitions.map((d) => [d.id, d]));
  const frames = input.nodes.filter((n) => n.kind === "instance" && n.parent == null && /^Base frame\b/.test(n.label) && n.definition != null && defs.has(n.definition));
  if (!frames.length) return [];
  const { made } = cabinetsOf(input.nodes, input.definitions, input.cabinetStore, isMetric(input.units));
  const facts = new Map(f.facts.map((x) => [x.id, x]));
  const walls = new Map<number, { wall: WallPlan; run: string }>();
  for (const w of plan.walls) for (const c of w.cabinets) walls.set(c.fact.id, { wall: w, run: c.run });
  const cabs = made.flatMap((m) => (m.box ? [{ id: m.id, name: m.name, box: m.box }] : []));
  return frames
    .map((fr): FrameCheck => {
      const def = defs.get(fr.definition!)!;
      const fb = boxUnder(fr.xform, def.min, def.max);
      // Along the frame's own x (its length, however it is turned): each point in the frame's axes, x only.
      // Depth is never compared: a frame is shallower than the cabinets on it by design (the toe setback).
      const inv = invert(fr.xform);
      const along = (p: V3) => apply(inv, p)[0];
      const standing = cabs.filter((c) => Math.abs(c.box.min[2] - fb.max[2]) <= TOL && Math.min(c.box.max[0], fb.max[0]) - Math.max(c.box.min[0], fb.min[0]) > OVERLAP && Math.min(c.box.max[1], fb.max[1]) - Math.max(c.box.min[1], fb.min[1]) > OVERLAP);
      const under: Under[] = standing
        .map((c) => {
          const { min: a, max: b } = c.box;
          const xs = [a[0], b[0]].flatMap((x) => [a[1], b[1]].flatMap((y) => [a[2], b[2]].map((z) => along([x, y, z]))));
          const fact = facts.get(c.id) ?? null;
          return { name: fact ? fact.title : c.name, fact, wall: walls.get(c.id)?.wall.key ?? null, x0: Math.min(...xs), x1: Math.max(...xs) };
        })
        .sort((a, b) => a.x0 - b.x0);
      // Where they stand, as the header says it: "wall 1, run A" for each run; none for a cabinet on no run.
      const where = [...new Set(under.flatMap((x) => {
        const at = walls.get(x.fact?.id ?? -1);
        return at ? [`${lowerFirst(at.wall.title)}, run ${at.run}`] : [];
      }))].join("; ");
      const names = under.map((x) => x.name).join(", ");
      const heading = `${fr.label} — ${under.length ? `under ${names}${where ? ` (${where})` : ""}` : "under no cabinet"}; put in first`;
      // The stale check: the frame's ends against the cabinets' union along it (gaps kept, for the message).
      let warning: string | null = null;
      if (under.length) {
        const ranges: [number, number][] = [];
        for (const x of under) {
          const last = ranges[ranges.length - 1];
          if (last && x.x0 <= last[1] + TOL) last[1] = Math.max(last[1], x.x1);
          else ranges.push([x.x0, x.x1]);
        }
        const [f0, f1] = [def.min[0], def.max[0]];
        const stale = Math.abs(f0 - ranges[0][0]) > TOL || Math.abs(f1 - ranges[ranges.length - 1][1]) > TOL || under.some((x) => x.x0 < f0 - TOL || x.x1 > f1 + TOL);
        if (stale) {
          const at = (m: number) => L.len(m);
          warning = `This frame no longer fits the cabinets on it (it runs ${at(f0)} to ${at(f1)} ${L.short}; they need ${ranges.map(([a, b]) => `${at(a)} to ${at(b)} ${L.short}`).join(" and ")}). Select one of them, Rows and base frames, Fit the ladder to the row, then nest again.`;
        }
      }
      return { id: fr.id, label: fr.label, under, heading, warning };
    })
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.id - b.id);
}

/** The stale lines to show on one wall's page: every frame's warning with a cabinet on that wall. */
export const wallWarnings = (checks: FrameCheck[], wall: WallKey): string[] => checks.filter((c) => c.warning && c.under.some((x) => x.wall === wall)).map((c) => c.warning!);
