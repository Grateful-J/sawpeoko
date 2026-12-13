import type { Sizes } from "./cabinet.js";
export type PanSizes = { panSide?: "left"|"right"; panBay?: number; panSlots?: number; panDepth?:number; panHeight?:number };
export const PAN: {id:string;label:string};
export function readPan(v:Record<string, unknown>):PanSizes;
export function withoutPan(s:Sizes):Sizes;
export function panBase(s:Sizes,metric:boolean):Sizes;
export function replaceBlind(s:Sizes,metric:boolean):{sizes:Sizes;rowShift:number}|null;
export function panRoom(s:Sizes):{width:number;n:number;x:number;y:number;slot:number;pots:number;above:number;tall:number};
export function panIssue(s:Sizes,depth:number):string|null;
