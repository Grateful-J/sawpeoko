import type { Part, Sizes } from "./cabinet.js";
export type BowlKind = "none" | "kwu110-36" | "kwu110-32" | "rvg2080" | "other";
export type SinkFinish = "stainless" | "gunmetal" | "black" | "gray" | "white" | "brown";
export type BowlSizes = {
  /** An undermount sink: none, one whose sheet was read, or another whose sizes are typed. */
  bowl: BowlKind;
  bowlFinish: SinkFinish;
  bowlWide: number;
  bowlDeep: number;
  bowlHigh: number;
  bowlBase: number;
};
export const BOWLS: Record<"kwu110-36" | "kwu110-32" | "rvg2080", { label: string; wide: number; deep: number; bowl: number[]; base: number; drain: (number | null)[]; finishes: SinkFinish[] }>;
export const BOWL_KINDS: readonly BowlKind[];
export const FINISHES: Record<SinkFinish, { label: string; color: [number, number, number, number] }>;
export const WALL: number;
export const BOWL: string;
export function bowlDefaults(): BowlSizes;
export function finishesOf(bowl: string): SinkFinish[];
export function normalizeBowl(s: Record<string, unknown>): BowlSizes;
export function bowlOn(s: { bowl?: string }): boolean;
export function bowlStretcher(s: Sizes, wide: number, narrowest: number, metric: boolean): number;
export function bowlWidth(s: Sizes, metric: boolean): number;
export function bowlIssue(s: Sizes, wide: number, metric: boolean, say: (m: number) => string): string | null;
export function bowlRows(s: Sizes, wide: number, asked: number, say: (m: number) => string): [string, string, string, string, string][];
export function bowlMaterials(s: Sizes): { name: string; color: [number, number, number, number] }[];
export function bowlShown(s: Sizes): Part[];
