import type { Cab, Room, V2 } from "./room.js";
import type { Filler } from "./voidspace.js";
export interface Slab {
  name: string;
  poly: V2[];
  z0: number;
  z1: number;
}
export interface Edge {
  a: V2;
  b: V2;
  of: string;
  top: number;
}
export const FILL_NAME: string;
export function loops(edges: Edge[]): V2[][];
export function wallFills(room: Room, cabs: Cab[], slabs: Slab[], fillers?: Filler[]): Slab[];
