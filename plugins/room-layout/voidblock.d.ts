import type { Cab, Finding, Room, V2 } from "./room.js";
import type { Filler, Space } from "./voidspace.js";
export const OFFERS: string;
export const MAKE: string;
export const LIST: string;
export const ASK_AGAIN: number[];
export function readFillers(a: unknown): Filler[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Field = { type: string; id?: string; text?: string; [k: string]: any };
export function createVoid(host: { ask: (plugin: string, request: string, data: unknown) => Promise<unknown>; notify: (text: string, kind?: "warning") => unknown; fmt: (m: number) => string; redraw: () => unknown; after?: () => Promise<unknown> }): {
  reset(): void;
  read(ids: number[]): Promise<void>;
  hung(): Filler[];
  sure(): boolean;
  standing(): Filler[];
  close(): void;
  picked(): boolean;
  selected(room: Room, cabs: Cab[], id: number | null): void;
  hover(room: Room, cabs: Cab[], p: V2): { space: Space | null; error: string };
  click(room: Room, cabs: Cab[], p: V2): string;
  shown(): Space | null;
  fields(): Field[];
  change(id: string, v: unknown, num: number | null): void;
  press(id: string): Promise<unknown>;
  tops(room: Room, slabs: { poly: V2[]; z0: number; z1: number }[]): { name: string; poly: V2[]; z0: number; z1: number }[];
  findings(room: Room, cabs: Cab[]): Finding[];
  refit(room: Room, cabs: Cab[], id: number): Promise<unknown>;
};
