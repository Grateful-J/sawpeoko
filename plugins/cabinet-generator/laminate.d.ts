// Laminate bought as sheets and glued on by hand (laminate.js, docs/LAMINATE.md).
import type { BomItem } from "./cabinet.js";
import type { Hole, Prism } from "./mesh.js";

type V3 = [number, number, number];

/** A cabinet's laminate settings. All absent: it has none (its side laminate, if any, is by hand and not counted). */
export interface LamSizes {
  /** The laminate's name; with it the cabinet's pieces are counted for sheets. */
  lamName?: string;
  /** Its thickness (metres), as measured. */
  lamThick?: number;
  /** Banded edges are strips of it, one `lamThick` thick, and not edge banding. */
  lamEdges?: true;
  /** Both faces of each door, drawer face and blind panel. */
  lamFronts?: true;
  /** Under the cabinet: the same laminate, another one, or "none", left bare on purpose where the project laminates it. */
  lamUnder?: "same" | "other" | "none";
  lamUnderName?: string;
  lamUnderThick?: number;
}
/** One piece to cut from a sheet, finished size in metres: `along` the sheet's length (its grain, when it has one). */
export interface LamPiece {
  name: string;
  thickness: number;
  what: string;
  along: number;
  across: number;
}
export declare const LAM_MIN: number;
export declare const LAM_MAX: number;
export declare const LAM_NAME_MAX: number;
export declare const LAM_DENSITY: number;
export declare const LAM_KEYS: readonly ["lamName", "lamThick", "lamEdges", "lamFronts", "lamUnder", "lamUnderName", "lamUnderThick"];
export declare function readLaminate(s: Record<string, unknown>): LamSizes;
export declare function lamOn(s: LamSizes): boolean;
export declare function frontLam(s: LamSizes): number;
export declare function lamStrips(s: LamSizes): boolean;
export declare function faceLam(s: LamSizes): number;
export declare function sideLam(s: LamSizes & { endLeft: string; endRight: string; endLaminate: number }): { left: number; right: number };
export declare function underLam(s: LamSizes & { base: string }): { name: string; thickness: number } | null;
export declare function underFaces(name: string, size: V3, prisms: Prism[], holes: Hole[], axis: 0 | 1 | 2, lam: number): { size: V3; prisms: Prism[]; holes: Hole[] };
export declare function pieceItem(lam: { name: string; thickness: number }, what: string, along: number, across: number, qty?: number): BomItem;
export declare function readPiece(item: unknown): LamPiece | null;
export declare function stripItems(s: LamSizes, runs: number[], stock: number): BomItem[];
export declare function sheetOf(s: LamSizes): { name: string; thickness: number };
export declare function withoutLaminate<S extends LamSizes>(s: S): S;
