import type { Cab, Corner, Finding, Room, V2 } from "./room.js";
import type { Field } from "./voidblock.js";
import type { Piece } from "./cornerfit.js";
import type { Filler } from "./voidspace.js";
type At = Pick<Corner, "wall" | "other" | "right">;
export function createCorner(host: {
  ask: (plugin: string, request: string, data: unknown) => Promise<unknown>; notify: (text: string, kind?: "warning") => unknown; fmt: (m: number) => string;
  redraw: () => unknown; refresh: () => unknown; metric: () => boolean; now: () => { room: Room; cabs: Cab[]; pieces?: Piece[] }; uppers: () => { depth: number; height: number; bottom: number };
  after: (c: Corner) => Promise<unknown>; plan: (c: Corner) => unknown;
}): {
  reset(): void;
  close(): void;
  about(): (Corner & { from: number | null; edit: number | null }) | null;
  start(at: At, o?: { wall?: number | null; like?: Corner }): string;
  selected(hung: Filler[], id: number | null): void;
  shown(): V2[] | null;
  preview(at: At): V2[] | null;
  fields(): Field[];
  change(id: string, v: unknown, num: number | null): unknown;
  press(id: string): Promise<unknown>;
  findings(hung: Filler[], sure: boolean): Finding[];
  refit(hung: Filler[], id: number): Promise<unknown>;
};
