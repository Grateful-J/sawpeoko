import type { Mat } from "./appmodels.js";
import type { Cab, Room, V3 } from "./room.js";
export interface Item {
  name: string;
  tag: "walls" | "runs" | "tops" | "appliances";
  mat: "wall" | "wall_run" | "top" | "base" | "tall" | "appliance" | "appliance_door" | Mat;
  positions: V3[];
  faces: number[][][];
  /** Edges drawn round, not as lines (drawn.js). */
  edge_flags?: [number, number, number][];
}
import type { V2 } from "./room.js";
export function roomItems(room: Room, cabs?: Cab[], more?: { name: string; poly: V2[]; z0: number; z1: number }[]): Item[];
