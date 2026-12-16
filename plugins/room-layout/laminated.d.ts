// Types for laminated.js, for the TypeScript tests.
type V3 = [number, number, number];
export type StandOut = [left: number, right: number, under: number, front: number];
export declare function readLaminated(raw: unknown): Map<number, StandOut>;
export declare function withLaminateOn(box: { min: V3; max: V3 }, by: StandOut | undefined): { min: V3; max: V3 };
