import type { V2, V3 } from "./room.js";
export function plate(outer: V2[], holes: V2[][], lo: number, hi: number, place?: (u: number, v: number, w: number) => V3): { positions: V3[]; faces: number[][][] };
export function rect(u0: number, u1: number, v0: number, v1: number): V2[];
export function disc(u: number, v: number, r: number, n?: number): V2[];
