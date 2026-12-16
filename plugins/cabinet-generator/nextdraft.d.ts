import type { Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
export const CARRIED: string[];
export const RESET: string[];
export function nextDraft(typed: Sizes, project: Project | null, metric: boolean): Sizes;
export function fitOf(project: Project | null): { base: "toekick" | "frame"; heights: unknown; grid: number; shopStep: number; stocks: { name: string; thickness: number }[]; box: number | null; back: number | null; roll: unknown } | null;
export function fitDraft(s: Sizes, project: Project | null, was: unknown, metric: boolean): Sizes;
