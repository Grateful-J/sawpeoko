import type { Cab, Room, V2 } from "./room.js";
/** What stands beside a space: its outline anticlockwise, its front as someone facing it sees it (null: a half wall), and whether it is scribed to as a wall is. */
export interface Beside { name: string; poly: V2[]; front: { left: V2; right: V2; out: V2 } | null; solid: boolean }
/** A filler in the model, as the Cabinet generator lists it. */
export interface Filler {
  id: number; name: string; by: string; outline: V2[]; wall: boolean[]; width: number; at: V2; dir: V2;
  turn: { left: number; right: number }; fillers: { left: number | null; right: number | null }; shelves: number; hinge: "left" | "right" | null;
  /** Its top above the floor, and how far its doors stand in front of its box. */
  height: number; proud: number;
}
export interface Space {
  outline: V2[]; wall: boolean[]; front: { at: V2; dir: V2; width: number }; turn: { left: number; right: number };
  by: "corner" | "line" | "end"; words: string;
}
export const MOST_FRONTS: number;
export const VOID_BOTTOM: string;
export function middle(p: V2[]): V2;
export function besideOf(room: Room, cabs: Cab[], fillers?: Filler[]): Beside[];
export function spacesAt(room: Room, beside: Beside[], seed: V2): { spaces: Space[]; error: string };
export function sameSpace(a: Pick<Space, "outline" | "front" | "turn" | "wall">, b: Pick<Space, "outline" | "front" | "turn" | "wall">): boolean;
export function refitOf(room: Room, cabs: Cab[], fillers: Filler[], f: Filler): { fits: true } | { fits: false; space: Space } | { fits: false; space: null; why: string };
export function askFor(s: Space, o?: { shelves?: number; hinge?: "left" | "right" | null; fillers?: { left: number | null; right: number | null }; replace?: number | null }): Record<string, unknown>;
/** The countertop over each filler, joined to the tops beside it (`slabs`). */
export function fillerTops(room: Room, fillers: Filler[], slabs: { poly: V2[]; z0: number; z1: number }[]): { name: string; poly: V2[]; z0: number; z1: number }[];
