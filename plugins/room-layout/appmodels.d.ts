import type { Mesh } from "./drawn.js";
import type { Room, V3 } from "./room.js";
import type { Appliance, Hood } from "./appliancekinds.js";
export type Mat = "appliance_white" | "appliance_steel" | "appliance_black" | "appliance_trim" | "appliance_rack";
export function placer(room: Room, a: Appliance): ((t: number, d: number, z: number) => V3) | null;
export function pull(name: string, to: (t: number, d: number, z: number) => V3, h: { t: number; z: number; len: number; upright: boolean; d: number; out: number; thick: number }): Mesh;
export function modelParts(room: Room, a: Appliance): { name: string; mat: Mat; positions: V3[]; faces: number[][][]; edge_flags?: [number, number, number][] }[] | null;
export function bespokeParts(room: Room, a: Appliance, h: Hood): NonNullable<ReturnType<typeof modelParts>>;
