import type { Part, Sizes } from "./cabinet.js";
import type { Placement } from "./goldenwarm.js";
import type { Look, PullFinish } from "./pullstyle.js";
/** A drawn pull: where the middle of its holes is on the front's face, and which way it runs. */
export interface Handle { look: Look; finish: PullFinish; spacing: number; along: "x" | "z"; x: number; y: number; z: number }
export type Grip = Placement | Handle;
export const HANDLE: string;
export function pullMaterial(finish: PullFinish): { name: string; color: [number, number, number, number] };
export function gripParts(grips: Grip[]): Part[];
export function gripMaterials(s: Sizes, doors: boolean, drawers: boolean): { name: string; color: [number, number, number, number] }[];
export function handleItem(look: Look, finish: PullFinish, spacing: string): string;
