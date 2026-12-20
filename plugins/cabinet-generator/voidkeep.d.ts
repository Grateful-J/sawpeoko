import type { Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
import type { Cab, Frame } from "./row.js";
import type { Leaf, PlannedVoid, Pulled, VoidAsk, VoidInfo } from "./voidbox.js";
import type { V2 } from "./voidplan.js";
export const VOIDS: string;
export const MOST_ASKED: number;
export function packVoid(ask: VoidAsk, sizes: Sizes, metric: boolean, by?: string): { v: Record<string, unknown>; d: Record<string, unknown>; m?: 1 };
export function unpackVoid(kept: unknown): { ask: VoidAsk; sizes: Sizes; metric: boolean; by: string } | null;
/** A kept filler planned again: the cabinet that was made; null when the entry is not one. */
export function rebuilt(kept: unknown): (PlannedVoid & { metric: boolean }) | null;
/** The fillers standing in a model, each planned again from what is kept. */
export function standing(store: unknown, nodes: { id: number; kind: string; name: string | null; label: string; parent: number | null }[]): { id: number; name: string; plan: PlannedVoid & { metric: boolean } }[];
export function voidOffers(data: unknown, at: { draft: Sizes; project: Project | null; metric: boolean; say: (m: number) => string }): ({ info: VoidInfo; height: number; goes: string; sheet: string; steps: string[]; leaves?: Leaf[]; rounds?: number[]; trays?: ({ wide: number; deep: number } | null)[]; noTray?: string; slide?: { x0: number; x1: number; out: number }; pulled?: Pulled } | { why: string })[];
export function footprint(outline: V2[], world: Frame): V2[];
export function planMakeVoid(data: unknown, at: { draft: Sizes; project: Project | null; metric: boolean; others: Cab[]; fillers: { name: string; foot: V2[]; lo?: number; hi?: number }[]; taken: Set<string> }): PlannedVoid & { ask: VoidAsk; by: string; gone: Cab[] };
