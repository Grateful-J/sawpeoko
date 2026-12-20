import type { Room, Cab, Frame, V3 } from "./room.js";
export function sideDepth(axes: number[][], side?: { min: number[], max: number[] }): number | undefined;
/** What stands out in front of a cabinet's sides, in the cabinet's own axes, with the laminate glued on it. */
export function ahead(f: { world: Frame; min: V3; max: V3 }, deep: number | undefined, parts: { min: V3; max: V3 }[], glued?: readonly number[]): { min: V3; max: V3 }[];
export function barMeasure(room: Room, cabs: Cab[], wall: string): {
  width: number; depth: number; height: number; clear: number | null; lip: number | null; complete: boolean;
  paired?: { depth: number; single: number };
  limiting?: { label: string; partner: string | null; single: number; over: number; limit: number; depth: number; margin: number };
} | null;
