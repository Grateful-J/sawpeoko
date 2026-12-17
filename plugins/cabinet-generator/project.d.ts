import type { Sizes } from "./cabinet.js";
import type { LamSizes } from "./laminate.js";
/** A project sheet: its name ("" for the unnamed main one) and caliper thickness (metres). */
export interface ProjectStock {
  name: string;
  thickness: number;
}
/** The laminate facing: measured thickness (metres) and name. */
export interface ProjectFacing {
  thickness: number;
  name: string;
  /** Bought as sheets and cut into pieces (docs/LAMINATE.md). Absent: a roll, counted by the metre. */
  sheets?: LaminateSheets;
}
/** The sheets a laminate is cut from, and what it covers besides the edges (metres). */
export interface LaminateSheets {
  width: number;
  length: number;
  /** Each piece is cut this much larger than what it covers, each way, and trimmed flush. */
  extra: number;
  /** A plain colour: a piece may be turned on the sheet. */
  noGrain: boolean;
  /** Both faces of the doors and drawer faces. */
  fronts: boolean;
  /** Under the wall cabinets: the same laminate, another (named and measured), or none. */
  under: "none" | "same" | "other";
  underName?: string;
  underThickness?: number;
}
export interface Heights {
  ceiling: number;
  ceilingGap: number;
  counter: number;
  counterThickness: number;
  ladder: number;
  ladderStock: "plywood" | "lumber";
  upperBottom: number;
}
export interface DoorPull {
  type: "vertical" | "horizontal" | "none";
  spacing: number;
  end: number;
  edge: number;
}
export interface DrawerPull {
  type: "center" | "top" | "none";
  spacing: number;
  fromTop: number;
  twoAt: number;
}
export interface ProjectPulls {
  goldenwarm?: import("./edgepilot.js").EdgePilot;
  hole: number;
  base: DoorPull;
  wall: DoorPull;
  tall: DoorPull;
  drawer: DrawerPull;
  /** A wall cabinet's drawers (absent: as `drawer`). */
  upperDrawer?: DrawerPull;
  /** What each place takes, and the finish (absent: a project saved before there were styles). */
  style?: import("./pullstyle.js").PullStyle;
  saved: { name: string; spacing: number }[];
}
export interface Project {
  v: 1;
  stocks: ProjectStock[];
  dealerFronts?: true;
  base: "toekick" | "frame";
  facing: ProjectFacing | null;
  edgeBand?: false | { name: string; thickness: number };
  box: number | null;
  back: number | null;
  /** Absent: the stored project has none; null: it had some that make no sense (ignored). */
  heights?: Heights | null;
  /** Absent: the stored project sets no pulls (or they make no sense: ignored whole). */
  pulls?: ProjectPulls;
  /** Fronts, hinges and shelves said once for every cabinet (absent: each cabinet says). */
  shared?: import("./shared.js").Shared;
  /** The step heights are rounded down to (heightGrid), when read with the document's units. */
  grid?: number;
  /** New cabinets' Shop sizes step (1/32 in, 1 mm), when the project sets it and was read with the document's units. */
  shopStep?: number;
}
export const NAME_MAX: number;
export const MAX_STOCKS: number;
export function cleanName(v: unknown): string | null;
export function readProject(raw: unknown, metric?: boolean): Project | null;
export function readPulls(raw: unknown): ProjectPulls | null;
export function inFinish<M extends { name: string; color: [number, number, number, number] }>(list: M[], finishes: unknown): M[];
export function withoutKick<S extends { base: string; height: number; toeKick: number }>(s: S): S;
export function readSheets(raw: unknown): LaminateSheets | null | undefined;
export function sheetPatch(facing: ProjectFacing, s: { top: string; nailers: string; height: number; base: string; otr?: boolean }): LamSizes & { bandPremill?: number };
export function withFacing<S extends Sizes>(s: S, facing: ProjectFacing): S;
export function dealerStock<S extends Sizes>(s:S,p:Project|null):S;
export function withEdgeBand<S extends Sizes>(s: S, project: Project | null): S;
export function withSheets<S extends Sizes>(s: S, project: Project | null): S;
export function sheetsMatch(s: Sizes, facing: ProjectFacing): boolean;
export function facingPatch(facing: ProjectFacing): { band: true; bandCount: 1; band1Size: "custom"; band1Thick: number; band1Name: string; bandFronts: "1"; bandCarcass: "1"; bandShelves: "1" };
export function heightGrid(metric: boolean): number;
export function shopPatch(project: { shopStep?: number } | null): { shopStep?: number };
export function heightsOf(h: Heights, base: "toekick" | "frame", grid?: number): { cabinetTop: number; baseBox: number; upperTop: number; upperHeight: number; tallBox: number };
export function heightKind(s: { top: string; nailers: string; height: number }): "base" | "wall" | "tall";
export function projectHeight(project: { heights?: Heights | null; base: "toekick" | "frame"; grid?: number } | null, kind: "base" | "wall" | "tall"): number | null;
export function ladderFor<T extends { height: number; thickness: number; stock: string }>(draft: T, project: { heights?: Heights | null; base: "toekick" | "frame"; stocks?: { thickness: number }[]; box?: number | null } | null): T;
export function ladderSheet<T extends { thickness: number; stock: string }>(draft: T, project: { stocks?: { thickness: number }[]; box?: number | null } | null): T;
export function ladderStart(project: { heights?: Heights | null; base: "toekick" | "frame" } | null, kept: unknown, lumber: Record<string, unknown>): Record<string, unknown>;
