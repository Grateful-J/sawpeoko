export type V2 = [number, number];
export interface Line { q: V2; d: V2 }
/** One upright: `start` its outer corner where it begins, `dir` along it (the space on its left), its length, the outline's edge it is on. */
export interface Upright { start: V2; dir: V2; length: number; edge: number }
/** `outline` the space (its front first, anticlockwise), `width` the opening's from x = 0, `gaps[i]` what is left outside edge i, `t` the uprights' thickness. */
export interface Shape { outline: V2[]; width: number; gaps: number[]; t: number }
export function sub(a: V2, b: V2): V2;
export function dot(a: V2, b: V2): number;
export function left(d: V2): V2;
export function along(a: V2, b: V2, k: number): V2;
export function edge(p: V2[], i: number): Line & { len: number };
/** A line moved `k` to its left (into the space). */
export function inset(l: Line, k: number): Line;
export function area(p: V2[]): number;
export function inside(p: V2[], x: V2, tol?: number): boolean;
export function outlineProblem(p: V2[]): string;
/** The corners `k` inside each upright's outer face, from the front's right end round to its left. */
export function corners(o: Shape, k: number, posts: { left: number; right: number }): V2[];
/** The smallest square-cornered piece that covers these places, one side along one of `dirs`: its longer side, then its shorter. */
export function blankOf(p: V2[], dirs: V2[]): V2;
export function uprightsOf(o: Shape, posts: { left: number; right: number }): Upright[];
export function footOf(u: Upright, t: number): V2[];
export function reach(o: Shape, depth: number): { left: number; right: number };
export function mouth(o: Shape, y: number): { left: number; right: number };
export function squareSides(o: Shape): { left: number | null; right: number | null };
export function layout(o: Shape & { tongue: number; notch: number; front: number; ledge?: number; clear: number; least: number; posts: { left: number; right: number; depth: number } }): { uprights: Upright[]; deck: V2[]; own: { left: boolean; right: boolean } };
export function seated(deck: V2[], u: Upright, deep: number): number;
export function apart(p: V2[], q: V2[]): boolean;
export function tidy(p: V2[]): V2[];
export function plate(name: string, p: V2[], t: number): { mesh: import("./mesh.js").Mesh; blank: [number, number, number]; at: V2 };
