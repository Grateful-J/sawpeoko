import type { Part, Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
import type { Frame } from "./row.js";
import type { V2 } from "./voidplan.js";
export interface VoidAsk {
  outline: V2[];
  wall: boolean[];
  width: number;
  frame: Frame;
  turn: { left: number; right: number };
  fillers: { left: number | null; right: number | null };
  shelves: number;
  hinge: "left" | "right" | null;
  replace: number | null;
}
/** What a planned filler is: its doors, the width between its posts, its depth, its floor (m²), whether it is wider behind than in front, its filler strips. */
export interface VoidInfo { doors: number; opening: number; deep: number; floor: number; before: boolean; strips: { left: number; right: number } }
export const VOID_NAME: string;
export const VOID_BOTTOM: string;
export const MAX_SHELVES: number;
export function wallGap(metric: boolean): number;
export function besideGap(metric: boolean): number;
export function readVoid(data: unknown): VoidAsk;
export function planVoid(ask: VoidAsk, at: { draft: Sizes; project: Project | null; metric: boolean; taken?: Set<string> }): { name: string; sizes: Sizes; parts: Part[]; frame: Frame; info: VoidInfo };
