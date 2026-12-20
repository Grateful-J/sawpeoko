import type { Part, Sizes } from "./cabinet.js";
import type { Line } from "./voidplan.js";
/** One tray as planned, on a level whose deck's top is at 0: its parts, how tall its two strips are and how far apart, its inside, and where it goes when pulled right out. */
export interface Tray { parts: Part[]; strip: number; gap: number; inside: { wide: number; deep: number }; slide: { x0: number; x1: number; out: number } }
/** How far straight back a box from `x0` to `x1` goes before it comes to one of the lines (the space on their left). */
export function squareDepth(lines: Line[], x0: number, x1: number): number;
/** The tray for a level; throws what stops it. */
export function trayFor(s: Sizes, o: { width: number; deep: number; high: number; metric: boolean }): Tray;
/** The same tray on each of these levels. */
export function traysOn(tray: Tray, x: number, floors: number[]): Part[];
