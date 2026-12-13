import type {Room,Corner,Cab,V2} from "./room.js";
export type Trial = {
  wall:number; pivot:number; d:number; a:number; theta:number; support:boolean;
  blocks:{name:string;poly:V2[]}[]; closed:V2[][]; leaves:V2[][];
  hit:{name:string;leaf:string;angle:number;folding:boolean}|null;
};
export function swingTrial(room:Room,c:Corner,cabs:Cab[],arm:number,limit:number,pull:number,offset?:number): Trial|null;
export function swingPlan(trial:Trial):import("./plan.js").Plan;
export const limits: {value:string;label:string}[];
