import type { Sizes } from "./cabinet.js";
import type { Cab } from "./row.js";

/** The gap a front keeps from a deeper neighbour, a wall or a corner: 2 1/2 in (JLC). */
export const CLEARANCE: number;

/** How far a pull stands out of its front: 7/8 in, the shop's own. */
export const PULL_OUT: number;
/** How far a cabinet's pulls stand out: 0 where its doors or drawers have none. */
export function pullsOf(s: Sizes): { door: number; drawer: number };

export interface Obstacle {
  name: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  cab: boolean;
  turned: boolean;
  /** How far its fronts (and their pulls, when it faces this cabinet) stand out from its carcass: 0 or absent for a wall or an appliance. */
  proud?: number;
}
export interface Front {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
}
export interface Leaf extends Front {
  hinge: "left" | "right";
  pair: boolean;
  blind: boolean;
  no: number;
}
export interface Zones {
  leaves: Leaf[];
  drawers: Front[];
  doorBands: number;
}
export interface Self {
  name: string;
  zones: Zones;
  travel: number;
  runner: string;
  blind: { x0: number; x1: number } | null;
  /** How far its own pulls stand out; absent: none. */
  pulls?: { door: number; drawer: number };
}
export interface Line {
  text: string;
  why: string;
  fix?: "hinge";
}

export function openMicrowaves(solids: { parent: number | null; name: string | null; visible: boolean; min: number[]; max: number[] }[]): { name: string; min: number[]; max: number[] }[];
export function obstaclesOf(own: Cab, others: (Cab & { sizes?: Sizes })[], solids: { name: string; min: number[]; max: number[] }[]): Obstacle[];
export function drawerHit(front: Front, travel: number, obstacles: Obstacle[], pull?: number): { ob: Obstacle; at: number } | null;
export function doorHit(leaf: Leaf, obstacles: Obstacle[]): { ob: Obstacle; dist: number; radius: number } | null;
/** What a door's pull meets past the hinge edge once the door is open to 90 degrees. */
export function pullHit(leaf: Leaf, pull: number, obstacles: Obstacle[]): { ob: Obstacle; gap: number } | null;
export function sideGap(leaf: Front, side: "left" | "right", obstacles: Obstacle[], turned: boolean): { ob: Obstacle; gap: number } | null;
export function frontLines(self: Self, obstacles: Obstacle[], say: (m: number) => string): Line[];
/** The ranges with no measured handle, by name. */
export function bareRanges(solids: { name: string }[]): string[];
/** The clear room in front of a pull-out whose travel is not known. */
export function pullRoom(name: string, depth: number, fronts: Front[], obstacles: Obstacle[], say: (m: number) => string, pull?: number): Line | null;
/** A line for each thing the check left out. */
export function notChecked(left: { failed?: boolean; moved?: boolean; cabinets?: string[]; pulls?: Line[]; ranges?: string[] }): Line[];
/** The room's solids with each drawn appliance as one box of its own size. */
export function wholeAppliances<T extends { name: string; min: number[]; max: number[] }>(solids: T[]): T[];
export function roomWall(name: string | null): string;
