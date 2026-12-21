import type { Leaf } from "./cornerfit.js";
import type { Cab, Room, V2 } from "./room.js";
/** What stands beside a space: its outline anticlockwise, its front as someone facing it sees it (null: a half wall), whether it is scribed to as a wall is, and
 * how high a base cabinet's top is above the floor. */
export interface Beside { name: string; poly: V2[]; front: { left: V2; right: V2; out: V2 } | null; solid: boolean; top?: number }
/** A filler in the model, as the Cabinet generator lists it. */
export interface Filler {
  id: number; name: string; by: string; outline: V2[]; wall: boolean[]; width: number; at: V2; dir: V2;
  turn: { left: number; right: number }; fillers: { left: number | null; right: number | null }; shelves: number; hinge: "left" | "right" | null;
  /** Its top above the floor, and how far its doors stand in front of its box. */
  height: number; proud: number;
  /** Its bottom above the floor, when it hangs on the wall. */
  bottom?: number;
  /** Then how tall it is, whether its front is open, and its doors as they swing. */
  tall?: number; open?: boolean; leaves?: Leaf[];
  /** What is on each of its levels, the bottom's first; left out, nothing on any. */
  inside?: ("shelf" | "turntable" | "tray" | "pullout")[];
  /** Where its trays go when pulled right out: from `x0` to `x1` across its front, `out` in front of it. Left out: it has none. */
  slide?: { x0: number; x1: number; out: number };
  /** Its pull-out's front: how high over its bottom it ends, and where it goes when it is right out. Left out: it has none. */
  pull?: number;
  pulled?: { x0: number; x1: number; out: number };
}
export interface Space {
  outline: V2[]; wall: boolean[]; front: { at: V2; dir: V2; width: number }; turn: { left: number; right: number };
  by: "corner" | "line" | "end"; words: string;
  /** How high the base cabinets beside it are above the floor, when they are all one height. */
  top?: number;
}
export const MOST_FRONTS: number;
export const VOID_BOTTOM: string;
export function hangs(f: Filler): boolean;
export function middle(p: V2[]): V2;
export function besideOf(room: Room, cabs: Cab[], fillers?: Filler[]): Beside[];
export function spacesAt(room: Room, beside: Beside[], seed: V2): { spaces: Space[]; error: string };
export function sameSpace(a: Pick<Space, "outline" | "front" | "turn" | "wall">, b: Pick<Space, "outline" | "front" | "turn" | "wall">): boolean;
export function refitOf(room: Room, cabs: Cab[], fillers: Filler[], f: Filler): { fits: true; top?: number } | { fits: false; space: Space } | { fits: false; space: null; why: string };
export function askFor(s: Space, o?: { shelves?: number; hinge?: "left" | "right" | null; fillers?: { left: number | null; right: number | null }; replace?: number | null }): Record<string, unknown>;
/** The countertop over each filler, joined to the tops beside it (`slabs`). */
export function fillerTops(room: Room, fillers: Filler[], slabs: { poly: V2[]; z0: number; z1: number }[]): { name: string; poly: V2[]; z0: number; z1: number }[];
