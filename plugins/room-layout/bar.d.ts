import type { Room, Cab } from "./room.js";
export function sideDepth(axes: number[][], side?: { min: number[], max: number[] }): number | undefined;
export function barMeasure(room: Room, cabs: Cab[], wall: string): {
  width: number; depth: number; height: number; clear: number | null; complete: boolean;
  limiting?: { label: string; over: number; limit: number; depth: number; margin: number };
} | null;
