import type { BomItem } from "./cabinet.js";
import type { Line, V2 } from "./voidplan.js";
/** Something standing in the cabinet, in plan. */
export interface Box { x0: number; x1: number; y0: number; y1: number }
export const TURNTABLE: string;
export const LEAST: number;
export const MOST: number;
export const BEARING: number;
export const ROUND: number;
export const PASS: number;
export const HINGE: { in: number; back: number };
export function bearingFor(wide: number): { size: number; least: number; most: number; load: number };
/** How far a place is from what stands nearest: the lines (the space on their left) and the boxes. */
export function clearAt(p: V2, lines: Line[], boxes: Box[]): number;
/** The middle of the largest circle in there, and its radius (0: none). */
export function largestCircle(lines: Line[], boxes: Box[], span: Box): { at: V2; r: number };
/** The widest disc `t` thick that goes edge first through an opening. */
export function passes(width: number, height: number, t: number): number;
/** The turntable for each level, from the bottom: its middle, and its width (0: none). */
export function turntables(o: { lines: Line[]; boxes: Box[]; span: Box; opening: number; hinges: number; heights: number[]; t: number; metric: boolean }): { at: V2; wide: number[] };
export function disc(at: V2, wide: number): V2[];
/** What is bought for one. */
export function turntableItems(wide: number): BomItem[];
