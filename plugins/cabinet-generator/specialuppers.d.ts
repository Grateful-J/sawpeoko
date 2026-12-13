import type { Sizes, Part } from "./cabinet.js";
export type Spice = "pullout" | "open" | "door" | "angled" | "rail" | "twin";
export type SpiceSizes = { spice?: Spice; spiceLevels?: number; spiceDepth?: number, jarHeight?: number, jarWidth?: number, spiceAngle?: number, spiceShort?: boolean }
export const SPECIAL_UPPERS: { id: string; label: string }[];
export function readSpice(v: Record<string, unknown>): SpiceSizes;
export function plainUpper(s: Sizes): Sizes;
export function spiceStyle(s: Sizes, style: Spice, metric: boolean): Sizes;
export function specialUpper(wall: Sizes, id: string, metric: boolean): Sizes;
export function spiceIssue(s: Sizes, insideDepth: number): string | null;
export function spiceShown(s: Sizes): Part[];
export const RACK: { name: string; color: [number, number, number, number] };
