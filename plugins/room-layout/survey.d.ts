import type { Room, Cab, Finding, Run } from "./room.js";
import type { Appliance } from "./appliancekinds.js";
export interface Preview { range:number; bottom:number; stock:number; bay:number; top:number }
export interface Feature {
  wall:number; line:number[]; kind:"vent"|"outlet"|"box"|"stud"; label:string; movable:boolean;
  width:number; height:number; x:number; y:number; right:boolean; ceiling:boolean; across:number; up:number; preview?:Preview;
}
/** Something hung on walls that is not in a run; spans are from each wall's left end. */
export interface Hung { name:string; spans:{wall:number;from:number;to:number}[] }
type Span = Run & {left:number;right:number};
type Stove = {a:Appliance;r:Span;left:number;center:number;cooktop:number};
type Wall = {len:number;h:number;line:number[];runs:Span[];ranges:Stove[]};
export function elevation(room:Room,wall:number):Wall;
export function bounds(f:Feature,e:Pick<Wall,"len"|"h">):{x:number;y:number;left:number;right:number;top:number;bottom:number};
export function rebase(f:Feature,e:Wall,patch:Partial<Pick<Feature,"right"|"ceiling"|"across"|"up">>):Feature;
export function readSurvey(raw:unknown):Feature[]|null;
export function issue(f:Feature,e:Wall):string;
export function microwave(p:Preview,r:Stove):{width:number;opening:number;top:number;low:number;high:number;mount:number;minMount:number;maxDepth:number;storage:number;gap:number;left:number;right:number;inRun:boolean};
export function studFindings(room:Room,cabs:Cab[],features:Feature[],fmt:(n:number)=>string,more?:Hung[]):Finding[];
export function surveyFindings(room:Room,cabs:Cab[],raw:unknown,fmt:(n:number)=>string,more?:Hung[]):Finding[];
