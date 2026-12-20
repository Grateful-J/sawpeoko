import type { Cab, Corner, Room, Run, V2 } from "./room.js";
import type { Filler } from "./voidspace.js";
/** Where a corner upper stops on one wall: what is there, how far from the corner it starts, and how much is left beside it (metres). */
export interface Stop { name: string; at: number; spare: number; row?: true; deep?: number }
export interface Side { wall: number; stop: Stop; inWay: Cab[] }
/** How far it reaches along both walls, each wall's stop, and what is left past it (0: nothing worth a cabinet). */
export interface Fit { reach: number; sides: [Side, Side]; rest: [number, number] }
export interface Thing { name: string; poly: V2[]; keep: number; cab?: number }
export interface Leaf { hinge: "left" | "right"; x0: number; x1: number; back: number; face: number; pull: number }
export interface Swing { gap: number; near: string; hits: { name: string; degrees: number; cab?: number } | null }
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
  hinge: "left" | "right" | null; fillers: { left: number | null; right: number | null }; replace: number | null; hang: { bottom: number; height: number; open?: true; pull?: number };
  inside?: ("shelf" | "turntable" | "tray" | "pullout")[];
}
export function cornerAsk(room: Room, c: Corner, o?: { hinge?: "left" | "right" | null; fillers?: { left: number | null; right: number | null }; replace?: number | null; inside?: ("shelf" | "turntable" | "tray" | "pullout")[] | null; pull?: number | null }): CornerAsk | null;
/** How high over a corner upper's bottom the line between a pull-out's front and the door over it goes. */
export function pullLine(room: Room, cabs: Cab[], c: Corner, metric: boolean): number;
export function doorThings(room: Room, cabs: Cab[], c: Corner, gone?: number[]): Thing[];
/** The edge pulls on the uppers' shut doors. */
export function pullThings(cabs: Cab[], c: Pick<Corner, "bottom" | "height">, gone?: number[]): Thing[];
export function swing(leaf: Leaf, front: { at: V2; dir: V2 }, things: Thing[]): Swing;
/** What a tray or a pull-out meets on its way straight out of the front, or "". */
export function inTheSlide(slide: { x0: number; x1: number; out: number }, front: { at: V2; dir: V2 }, things: Thing[]): string;
export function clears(s: Swing): boolean;
export function widestDoor(leaf: Leaf, front: { at: V2; dir: V2 }, things: Thing[], metric: boolean, out?: number): { leaf: Leaf; strip: number; swing: Swing } | null;
/** The run of uppers that starts nearest a corner on either wall, or null. */
export function nearestUppers(room: Room, c: Pick<Corner, "wall" | "other" | "right">): Run | null;
/** The depth, height and bottom an upper in a corner starts from: the uppers beside it, else `uppers`. */
export function likeBeside(room: Room, cabs: Cab[], at: Pick<Corner, "wall" | "other" | "right">, uppers: { depth: number; height: number; bottom: number }, metric: boolean): { depth: number; height: number; bottom: number };
/** Something in the model that is no cabinet and no part of the room. */
export interface Piece { kind: "instance" | "solid"; id: number; name: string; inside?: string; boxes: { min: number[]; max: number[] }[] }
export function piecesOf(nodes: { id: number; kind: string; name?: string | null; label: string; parent?: number | null; tag?: string | null }[], solids: { id: number; name?: string | null; parent?: number | null; visible: boolean; tag?: string | null; min: number[]; max: number[] }[], ours: Set<number | null>, tags: string[]): Piece[];
/** The pieces that stand where a corner upper hangs. */
export function inItsPlace(f: Filler, pieces: Piece[]): Piece[];
/** The cabinets that hang where a corner upper goes. */
export function inPlace(room: Room, cabs: Cab[], c: Corner): Cab[];
/** The corner a hung cabinet stands in, or null. */
export function cornerOf(room: Room, f: Filler): Corner | null;
/** Where its backs lie on its two walls, from each wall's left end as you face it. */
export function backsOn(room: Room, c: Corner): { wall: number; from: number; to: number }[];
export function sameCorner(a: Corner, b: Pick<Corner, "wall" | "other">): boolean;
/** The room with this corner free. */
export function without(room: Room, c: Pick<Corner, "wall" | "other">): Room;
/** The room once a corner upper stands in it, and the empty run beside it to fill (or null). */
export function roomAfter(room: Room, cabs: Cab[], c: Corner, fit: Fit | null): { room: Room; fill: string | null };
/** The room with a place kept for each corner upper that hangs in it and none that is gone. */
export function keepCorners(room: Room, hung: Corner[]): Room;
export function isPlace(a: Corner, b: Corner): boolean;
/** The square corner a point on the floor is in, or null. */
export function cornerNear(room: Room, p: V2): Pick<Corner, "wall" | "other" | "right"> | null;
