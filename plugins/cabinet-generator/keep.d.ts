import type { Sizes } from "./cabinet.js";
import type { Frame } from "./row.js";

import type { Stamp } from "./records.js";

export type { Stamp } from "./records.js";
export { describes, keptFor, madeWith, onlyStanding, stampOf, strangers } from "./records.js";
export interface Kept extends Stamp {
  d?: Record<string, unknown>;
  m?: 1;
  sizes?: Partial<Sizes>;
  frame?: unknown;
}
export function pack(s: Sizes, metric: boolean): { d: Record<string, unknown>; m?: 1 };
export function unpack(kept: Kept | null | undefined, metric: boolean): Sizes | null;
export function validFrame(f: unknown): Frame | null;
export function prune<T>(all: Record<string, T>, live: Set<string>, budget: number, gone?: string[]): Record<string, T>;
export function keep<T extends Stamp>(all: Record<string, T>, id: number, entry: T): Record<string, T>;
export function liveKeysOf(all: Record<string, unknown>, nodes: { id: number; parent: number | null }[]): Set<string>;
export function keptMetric(kept: Kept, fallback: boolean): boolean;
export const BUDGET: { cabinets: number; bases: number; voids: number };
export const DRAFT_VERSION: number;
export function migrateDraft(raw: unknown, version: number, metric: boolean): { draft: Sizes; version: number; changed: boolean };

export function cabinetSaves(): {
  write<T>(commitAndRemember: () => Promise<T>): Promise<T>;
  read<T>(measure: () => Promise<T>): Promise<T>;
};
