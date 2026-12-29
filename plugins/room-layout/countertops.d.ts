import type { V2 } from "./room.js";
export interface Top {
  name: string;
  poly: V2[];
  z0: number;
  z1: number;
  /** Its outline with a farmhouse sink's gap, and its solid's name: only a top with a sink. */
  shape?: V2[];
  solid?: string;
}
export const SQ_FT: number;
export function unionArea(polys: V2[][]): number;
export function topAreas(list: Top[]): { lines: { name: string; area: number }[]; sum: number; total: number };
export function sayArea(m2: number, metric: boolean): string;
export function topsStale(want: Top[], solids: { name: string | null; min: number[]; max: number[] }[]): boolean;
export interface TopFinish {
  name: string;
  perSqFt: number | null;
  color: [number, number, number, number];
  texture: { path: string; mime: string; size: [number, number]; data: string };
}
export function topFinish(f: unknown): TopFinish | null;
export const WASTE: number;
export interface Estimate {
  waste: number;
  price: number | null;
}
export function readEstimate(raw: unknown): Estimate;
export function withWaste(m2: number, waste: number): number;
export function topCost(m2: number, waste: number, price: number | null | undefined, name?: string): string | null;
