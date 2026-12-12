import type { Room, Cab, FrameBox, V3 } from "./room.js";
export function reserveTrim<T extends Cab>(room: Room, cabs: T[], id: number, left: number, right: number, fmt: (m: number) => string, frames?: FrameBox[]): {
  room: Room; ids: number[]; supports: number[]; after: T[]; delta: number; translation: V3;
} | { error: string; target?: number };
export function returnGap(room: Room, cabs: Cab[], id: number): number;
