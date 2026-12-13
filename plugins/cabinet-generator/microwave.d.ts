import type { Part, Sizes } from "./cabinet.js";
export type MicroKind = "gmbs3068-27" | "gmbs3068-30" | "wmbt7030" | "smbi24" | "other";
export type MicroFinish = "stainless" | "black";
export type MicroSizes = {
  /** The microwave a section holds (Inside: Built-in microwave): one whose sheet was read, or another whose sizes are typed. */
  micro: MicroKind;
  microFinish: MicroFinish;
  /** A typed one's opening and frame. */
  microWide: number;
  microHigh: number;
  microDeep: number;
  microTrimWide: number;
  microTrimHigh: number;
};
export interface Micro {
  label: string;
  wide: number[];
  high: number[];
  deep: number;
  trim: number[];
  over: number[] | null;
  doors: number[];
  cabinet: number;
  floor: number;
  load: number;
  proud: number;
  body: number[];
  strip: boolean;
  models: Partial<Record<MicroFinish, string>>;
  outlet: string;
}
export const MICROS: Record<Exclude<MicroKind, "other">, Micro>;
export const MICRO_KINDS: readonly MicroKind[];
export const MICRO_FINISHES: Record<MicroFinish, { label: string; color: [number, number, number, number] }>;
export function microDefaults(): MicroSizes;
export function microFinishes(micro: string): MicroFinish[];
export function normalizeMicro(s: Record<string, unknown>): MicroSizes;
export function microAt(s: Sizes): number;
export function microOn(s: Sizes): boolean;
export function microHigh(s: Sizes): number;
export function microRoom(s: Sizes): { up: number; down: number };
export function microRail(s: Sizes, room: number, between: number): number;
export function microStrip(s: Sizes): number;
export function microFloor(s: Sizes, all: { high: number }[], between: number): number;
export function microIssue(s: Sizes, all: { high: number }[], between: number, metric: boolean, say: (m: number) => string): string | null;
export function microLow(s: Sizes, all: { high: number }[], between: number, lift: number): { least: number; at: number } | null;
export function microFitted(s: Sizes, sectionsOf: (s: Sizes) => { high: number }[], between: number, metric: boolean): Sizes | null;
export function microRows(s: Sizes, floor: number, say: (m: number) => string): [string, string, string, string, string][];
export function microMaterials(s: Sizes): { name: string; color: [number, number, number, number] }[];
export function microShown(s: Sizes, floor: number): Part[];
