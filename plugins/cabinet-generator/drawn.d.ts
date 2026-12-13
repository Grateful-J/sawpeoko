export type V2 = [number, number];
export type V3 = [number, number, number];
export interface Mesh {
  name: string;
  positions: V3[];
  faces: number[][][];
  merge_coplanar: boolean;
  /** Edges not drawn as lines, as [point, point, 1 soft + 2 smooth + 4 hidden]. */
  edge_flags?: [number, number, number][];
}
export function normalOf(p: V3[]): V3;
export function rounded(x0: number, x1: number, y0: number, y1: number, r: number | [number, number, number, number], steps?: number): V2[];
export function circle(r: number, n?: number): V2[];
export function softened<M extends { positions: V3[]; faces: number[][][] }>(mesh: M, angle?: number, hide?: (a: V3, b: V3) => boolean): M & { edge_flags?: [number, number, number][] };
export function loft(name: string, rings: V3[][], how?: { angle?: number; hide?: (a: V3, b: V3) => boolean; round?: boolean }): Mesh;
export function turned(name: string, profile: V2[], n?: number): Mesh;
export function eased(name: string, outline: [number, number, number, number], lo: number, hi: number, r: number, ease: number, place?: (u: number, v: number, w: number) => V3): Mesh;
export function tube(name: string, path: V2[], r: number, place: (a: number, b: number, c: number) => V3, n?: number): Mesh;
export function bow(len: number, out: number, r: number, bend: number): V2[];
