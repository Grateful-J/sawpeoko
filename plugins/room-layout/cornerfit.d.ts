import type { Cab, Corner, Room, V2 } from "./room.js";
/** Where a corner upper stops on one wall: what is there, how far from the corner it starts, and how much is left beside it (metres). */
export interface Stop { name: string; at: number; spare: number }
export interface Side { wall: number; stop: Stop; inWay: Cab[] }
/** How far it reaches along both walls, each wall's stop, and what is left past it (0: nothing worth a cabinet). */
export interface Fit { reach: number; sides: [Side, Side]; rest: [number, number] }
export interface Thing { name: string; poly: V2[]; keep: number }
export interface Leaf { hinge: "left" | "right"; x0: number; x1: number; back: number; face: number; pull: number }
export interface Swing { gap: number; near: string; hits: { name: string; degrees: number } | null }
export const BESIDE: number;
export const TRIM: number;
export const REACH: number;
export const WIDEST: number;
export const NARROWEST: number;
export const SMALLEST: number;
export const KEEP: number;
export const OPEN: number;
export function step(metric: boolean): number;
/** Whether a range by this corner has nothing drawn over it, so a microwave was supposed there. */
export function supposed(room: Room, c: Pick<Corner, "wall" | "other">): boolean;
export function cornerFit(room: Room, cabs: Cab[], c: Pick<Corner, "wall" | "other" | "right" | "depth" | "bottom" | "height">, metric: boolean): Fit | null;
export interface CornerAsk {
  outline: V2[]; wall: boolean[]; front: { at: V2; dir: V2; width: number }; turn: { left: number; right: number }; by: string; shelves: number;
  hinge: "left" | "right" | null; fillers: { left: number | null; right: number | null }; replace: number | null; hang: { bottom: number; height: number; open?: true };
}
export function cornerAsk(room: Room, c: Corner, o?: { hinge?: "left" | "right" | null; fillers?: { left: number | null; right: number | null }; replace?: number | null }): CornerAsk | null;
export function doorThings(room: Room, cabs: Cab[], c: Corner, gone?: number[]): Thing[];
export function swing(leaf: Leaf, front: { at: V2; dir: V2 }, things: Thing[]): Swing;
export function clears(s: Swing): boolean;
export function widestDoor(leaf: Leaf, front: { at: V2; dir: V2 }, things: Thing[], metric: boolean): { leaf: Leaf; strip: number; swing: Swing } | null;
