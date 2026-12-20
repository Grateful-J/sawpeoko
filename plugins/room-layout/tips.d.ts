import type { Cab, Corner, Room } from "./room.js";
// Types for tips.js, for the TypeScript tests (src/plugins/room-tips.test.ts).
export const MOST: number;
export function tips(room: Room, cabs: Cab[], fmt: (m: number) => string, project?: unknown, uppers?: { depth: number; height: number; bottom: number; metric: boolean } | null): { text: string; more: string; corner?: Pick<Corner, "wall" | "other" | "right"> }[];
