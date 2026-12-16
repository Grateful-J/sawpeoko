export type ApplianceKind = "range" | "refrigerator" | "dishwasher" | "wine" | "winerack" | "microwave" | "other";
export declare const KINDS: Record<ApplianceKind, { label: string; run: "base" | "tall" | "wall"; width: number; height: number; depth: number; left: number; right: number; above: number; rear?: number; reach?: number; model?: string; taped?: boolean; counter: "over" | "stop" }>;
export declare function aKind(kind: ApplianceKind, capital?: boolean): string;
export declare const OPENS: ("front" | "left" | "right")[];
export declare const KIND_KEYS: ApplianceKind[];
export type FridgeStyle = "french" | "side" | "top" | "bottom" | "single";
export declare const FRIDGE_STYLES: FridgeStyle[];
export declare const FRIDGE_LABEL: Record<FridgeStyle, string>;
export type Finish = "white" | "stainless" | "black";
export declare const FINISHES: Finish[];
export declare const FINISH_LABEL: Record<Finish, string>;
export declare const FINISHED: ApplianceKind[];
export interface FridgeLook {
  door: number;
  gap: number;
  grille: number;
  handle: number;
  out: number;
  freezer: number;
  sideFreezer: number;
}
export declare const FRIDGE_START: FridgeLook;
export declare const FRIDGE_KEYS: (keyof FridgeLook)[];
export declare function readLook(raw: unknown): Partial<FridgeLook> | undefined;
export interface HoodCabinet {
  route:"rear"|"turn"|"rise"; width:number; depth:number; top:number; stock:number; zone:number; shelves:number; open:boolean;
}
export interface Hood { microwave?: Finish; cabinet?: HoodCabinet; width: number; depth: number; height: number; gap: number }
export function readHood(raw: unknown): Hood | undefined;
export interface Appliance {
  hood?: Hood;
  id: number;
  kind: ApplianceKind;
  name: string;
  run: string;
  at: number;
  width: number;
  height: number;
  depth: number;
  bottom: number;
  trim?: { left: number; right: number };
  recessed?: boolean;
  clear: { left: number; right: number; above: number; rear?: number };
  counter: "over" | "stop";
  opens: "front" | "left" | "right";
  style?: FridgeStyle;
  look?: Partial<FridgeLook>;
  finish?: Finish;
  reach?: number;
}
export declare function readAppliance(raw: unknown): Appliance | null;
export declare function readAppliances(raw: unknown): Appliance[];
