// Where a kitchen stands: the shop's path as steps, each with what there is of it so far. Read from what the document keeps
// (the room's and the cabinets' own records), so it costs a look-up, not a plan.
import type { CutLog } from "../progress/record";

export type PlanStepId = "setup" | "room" | "cabinet" | "sheets" | "cut" | "plans";
export interface PlanStep {
  id: PlanStepId;
  label: string;
  /** What the step is for, and what a click does: the tooltip. */
  title: string;
  done: boolean;
}

/** What the steps are read from. */
export interface KitchenState {
  setup: boolean;
  rooms: unknown;
  cabinets: unknown;
  /** The cabinet generator's cabinets cut to a space (its "voids" record): corner uppers and void fillers. */
  voids?: unknown;
  /** The model's groups and components. */
  nodes: readonly { id: number }[];
  /** The layout of the model as it is now; null with none, or with an older one. */
  sheets: { sheets: number; boards: number; unplaced: number } | null;
  /** Only a current comparison with all requested parts can confirm completion. */
  partsComplete?: boolean;
  log: Pick<CutLog, "sheets"> | null;
}

/** The kept records whose group is still in the model: a record outlives its deleted cabinet. Keys are "n12" (a cabinet) or "g12" (a room). */
function standing(kept: unknown, nodes: ReadonlySet<number>): unknown[] {
  if (!kept || typeof kept !== "object") return [];
  return Object.entries(kept).flatMap(([k, v]) => {
    const id = /^[a-z](\d+)$/.exec(k)?.[1];
    return id !== undefined && nodes.has(Number(id)) && v && typeof v === "object" ? [v] : [];
  });
}

const hasWalls = (room: unknown): boolean => {
  const { walls, halves } = room as { walls?: { pts?: unknown }; halves?: unknown };
  return (Array.isArray(walls?.pts) && walls.pts.length >= 2) || (Array.isArray(halves) && halves.length > 0);
};
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The steps in the order of the work. Null when the document has no room and no cabinets: it is not a kitchen. */
export function kitchenPlan(k: KitchenState): PlanStep[] | null {
  const nodes = new Set(k.nodes.map((n) => n.id));
  const room = standing(k.rooms, nodes).some(hasWalls);
  const cabinets = standing(k.cabinets, nodes).length + standing(k.voids, nodes).length;
  if (!room && !cabinets) return null;
  const cut = k.log ? k.log.sheets.filter((s) => s.cut).length : 0;
  const off = k.sheets?.unplaced ?? 0;
  const laid = k.sheets ? (k.sheets.sheets ? count(k.sheets.sheets, "sheet") : k.sheets.boards ? count(k.sheets.boards, "board") : null) : null;
  return [
    { id: "setup", label: "Setup", done: k.setup, title: "Your sheets, bits and heights: Project setup" },
    { id: "room", label: "Room", done: room, title: "Walls, doors, windows and runs" },
    { id: "cabinet", label: cabinets ? count(cabinets, "cabinet") : "Cabinets", done: cabinets > 0, title: "Fill a run, or make one cabinet" },
    {
      id: "sheets",
      label: off ? `${off} left off` : (laid ?? "Sheets"),
      done: !!laid && !off,
      title: off ? `${count(off, "part")} on no sheet: the Nesting section says why` : "Lay the parts on sheets and save the files to cut",
    },
    { id: "cut", label: k.log ? `Cut ${cut} of ${k.log.sheets.length}` : "Cut", done: !!k.partsComplete && !!k.log?.sheets.length && cut === k.log.sheets.length, title: "Tick off each sheet as you cut it, and what to cut next" },
    { id: "plans", label: "Plans", done: false, title: "Save the PDFs: how to build each cabinet, where each one hangs, and a list of every part" },
  ];
}

/** The step to do next: the first not done. Plans can be saved at any time, so it is next only once there is nothing else. */
export const nextStep = (steps: readonly PlanStep[]): PlanStepId | null => steps.find((s) => !s.done)?.id ?? null;
