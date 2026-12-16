// A router sheet's holding tabs, from the shapes of its own DXF: what the placer (tabs.ts) needs to
// know of the sheet, how thick the tabs can be under this bit, and what the person is told.
import { layerJob } from "../cam/layers";
import { pastUpcut, type Tool } from "../cam/tools";
import type { WriteShape } from "../c2d/write";
import type { Placement, StockPiece } from "../kernel/types";
import { allEdges, type EdgeUses } from "./tabEdges";
import { placeTabs, TAB_LEAST, TAB_WIDTH, TAB_WOOD, type Box, type P2, type Tab, type TabPart } from "./tabs";

/** Up to this thick (mm) a sheet is a "1/4 in" one: backs and drawer bottoms, whose edges sit in
 * grooves. A compression bit's up-cut part is as long as it is thick. */
const THIN = 6.5;
/** A thin sheet's tabs, mm: as `TAB_LEAST` or a little more, half the sheet at most. */
const THIN_WOOD = 1.5;
/** An outline this near a part's place on the sheet is that part's (mm). */
const SAME = 0.05;

export interface SheetTabs {
  /** The sheet's shapes, the outlines with their tabs. */
  shapes: WriteShape[];
  /** As the toolpath has them, mm: the height is measured from the bottom of the cut. */
  size: { width: number; height: number };
  /** The wood each one is thick, mm. */
  wood: number;
  tabs: (Tab & { tag: string; name: string })[];
  /** The up-cut part of the bit reaches the top face over each tab (a thin sheet). */
  chips: boolean;
}

/** How thick the tabs can be under `tool`, mm: the bit rises to the top of the tab, and there a
 * compression bit's up-cut part must still be below the top face, or it chips it. */
export function tabWood(thickness: number, tool: Pick<Tool, "name" | "type" | "upcut" | "upcutTol">): { wood: number; chips: boolean } | { why: string } {
  const past = (pastUpcut(tool) ?? 0) * 1000;
  const wood = Math.floor(Math.min(TAB_WOOD, thickness / 2, thickness - past) * 100 + 1e-6) / 100;
  if (wood >= TAB_LEAST) return { wood, chips: false };
  if (thickness <= THIN && thickness / 2 >= THIN_WOOD) return { wood: THIN_WOOD, chips: true };
  return { why: `PROFILE_THRU: ${tool.name} leaves room for tabs only ${Math.max(0, wood).toFixed(1)} mm thick in this sheet before its up-cut part chips the top face. Pick a smaller compression bit for the outlines (CNC setup > Bits), or hold this sheet another way.` };
}

const boxOf = (s: WriteShape): Box => {
  if (s.kind === "circle") return { x0: s.center[0] - s.radius, y0: s.center[1] - s.radius, x1: s.center[0] + s.radius, y1: s.center[1] + s.radius };
  const [xs, ys] = [s.points.map((p) => p[0]), s.points.map((p) => p[1])];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const short = (layer: string) => layer.split("__")[0];

export function tabSheet(piece: StockPiece, shapes: readonly WriteShape[], tool: Tool, through: number, edges?: (q: Placement) => EdgeUses): { ok: true; held: SheetTabs } | { ok: false; why: string[] } {
  const thickness = piece.thickness * 1000;
  const size = tabWood(thickness, tool);
  if ("why" in size) return { ok: false, why: [size.why] };
  const H = piece.width * 1000;
  const places = piece.placements.map((q) => ({ q, box: { x0: q.x * 1000, y0: H - (q.y + q.dy) * 1000, x1: (q.x + q.dx) * 1000, y1: H - q.y * 1000 } }));
  const parts: (TabPart & { shape: number })[] = [];
  const cuts: { box: Box; depth: number | null }[] = [];
  const why: string[] = [];
  shapes.forEach((s, k) => {
    const name = short(s.layer);
    const box = boxOf(s);
    if (name === "STOCK") return;
    if (name !== "PROFILE_THRU") {
      const depth = layerJob(name)?.depth ?? null;
      cuts.push({ box, depth: depth === null ? null : depth * 1000 });
      return;
    }
    // A notch can leave an outline short of its blank on one side, never outside it.
    const own = places.filter((p) => Math.abs(p.box.x0 - box.x0) + Math.abs(p.box.y0 - box.y0) + Math.abs(p.box.x1 - box.x1) + Math.abs(p.box.y1 - box.y1) < SAME);
    if (s.kind !== "poly" || own.length !== 1) why.push("PROFILE_THRU: an outline is not one of this sheet's parts, so its tabs cannot be placed.");
    else parts.push({ tag: own[0].q.tag, name: own[0].q.name, ring: s.points as P2[], uses: edges?.(own[0].q) ?? allEdges("unknown"), shape: k });
  });
  if (why.length) return { ok: false, why: [...new Set(why)] };
  const plan = placeTabs({ width: piece.length * 1000, height: H, thickness, bit: tool.diameter! * 1000, parts, cuts, wood: size.wood });
  if (!plan.ok) return { ok: false, why: plan.why.map((w) => `PROFILE_THRU: ${w} Hold this sheet with tape, screws or vacuum (Project setup > Router > Parts held by).`) };
  const at = new Map<number, P2[]>();
  for (const t of plan.tabs) at.set(parts[t.part].shape, [...(at.get(parts[t.part].shape) ?? []), t.at]);
  return {
    ok: true,
    held: {
      shapes: shapes.map((s, k) => (s.kind === "poly" && at.has(k) ? { ...s, tabs: at.get(k) } : s)),
      size: { width: TAB_WIDTH, height: Number((size.wood + through).toFixed(3)) },
      wood: size.wood,
      tabs: plan.tabs.map((t) => ({ ...t, tag: parts[t.part].tag, name: parts[t.part].name })),
      chips: size.chips,
    },
  };
}
