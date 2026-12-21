import type { Part, Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
import type { Frame } from "./row.js";
import type { V2 } from "./voidplan.js";
/** What stands on a level: nothing but the shelf itself, a turntable, a slide-out tray, or (the bottom one only) a pull-out with its own front. */
export type Inside = "shelf" | "turntable" | "tray" | "pullout";
export interface VoidAsk {
  outline: V2[];
  wall: boolean[];
  width: number;
  frame: Frame;
  turn: { left: number; right: number };
  fillers: { left: number | null; right: number | null };
  shelves: number;
  hinge: "left" | "right" | null;
  replace: number | null;
  /** How high the cabinets beside it are above the floor; left out, the project's height. */
  top?: number;
  /** An upper across a corner: how high its bottom hangs above the floor, how tall it is, whether its shelves are open (no doors), and how high over its bottom the
   * line between a pull-out's front and the door is. Left out, it stands on the floor. */
  hang?: { bottom: number; height: number; open?: true; pull?: number };
  /** What is on each level, the bottom's first; left out, nothing on any. */
  inside?: Inside[];
}
/** What a planned filler is: its doors, the width between its posts, its depth, its floor (m²), its filler strips, and how it goes in: any time, before what stands beside it, or put together where it stands. */
export interface VoidInfo { doors: number; opening: number; deep: number; floor: number; goes: "any" | "first" | "built"; strips: { left: number; right: number } }
/** One step of putting it together: the pieces that go on together, and the way they come from (cabinet axes; null: laid down first). */
export interface VoidStep {
  kind: "lay" | "decks" | "upright" | "post" | "kick" | "filler" | "strips" | "tray" | "turntable" | "pullout" | "door" | "front";
  pieces: string[];
  from: [number, number, number] | null;
  pass?: { right: number; left: number };
  to?: string;
  /** A turntable's middle: back from the decks' front edge, and over from the left post's inner face. */
  mid?: { back: number; over: number };
  /** The level each turntable, or each tray's pair of strips, stands on. */
  on?: string[];
  /** How far apart a tray's two strips stand. */
  gap?: number;
}
/** A door as it swings, finished: from `x0` to `x1` along the front, its faces `back` and `face` in front of the box, its pull `pull` past its face (metres, the front's axes). */
export interface Leaf { hinge: "left" | "right"; x0: number; x1: number; back: number; face: number; pull: number }
/** `leaves` its doors as they swing, when it hangs; `rounds` how wide a turntable each level takes then, the bottom's first (0: none); `trays` the inside of the tray each level takes (null: none), `noTray` why none does, `slide` where one goes when pulled right out (all three when there are trays, or when it was asked to tell): from `x0` to `x1` across the front, `out` in front of it; `hung` how high its bottom hangs above the floor (left out: it stands); `sizes` as built; `from` the settings its front was planned with, to keep; `shown` what is bought and only drawn (the doors' edge pulls). */
/** A pull-out right out: its front from `x0` to `x1` along the front and as far as `out` in front of it, its pull with it; how wide and deep it is inside, and how high each of its levels is. */
export interface Pulled { x0: number; x1: number; out: number; wide: number; deep: number; levels: 1 | 2; clear: number }
export interface PlannedVoid { name: string; sizes: Sizes; from: Sizes; parts: Part[]; shown: Part[]; frame: Frame; hung?: number; leaves?: Leaf[]; rounds?: number[]; trays?: ({ wide: number; deep: number } | null)[]; noTray?: string; slide?: { x0: number; x1: number; out: number }; pulled?: Pulled; info: VoidInfo; steps: VoidStep[] }
export const VOID_NAME: string;
export const CORNER_NAME: string;
export const VOID_BOTTOM: string;
export const MAX_SHELVES: number;
export function wallGap(metric: boolean): number;
export function hungGap(metric: boolean): number;
export function besideGap(metric: boolean): number;
export function readVoid(data: unknown): VoidAsk;
export function planVoid(ask: VoidAsk, at: { draft: Sizes; project: Project | null; metric: boolean; taken?: Set<string>; tell?: boolean }): PlannedVoid;
export function buildVoid(ask: VoidAsk, sizes: Sizes, metric: boolean, tell?: boolean): PlannedVoid;
/** The build order in words, one line a step. */
export function stepLines(steps: VoidStep[], info: VoidInfo, say: (m: number) => string, letter?: (piece: string) => string): string[];
/** The same words, a group of lines for each step with the pieces they are about; flattened, it is `stepLines`. */
export function stepGroups(steps: VoidStep[], info: VoidInfo, say: (m: number) => string, letter?: (piece: string) => string): { pieces: string[]; lines: string[] }[];
/** How it goes into the kitchen, in words; "" when there is nothing to say. */
export function goesLine(goes: VoidInfo["goes"]): string;
