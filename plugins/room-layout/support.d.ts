import type {Room} from "./room.js";
export function baseSpaces(room:Room,byRun:Map<string,{t0:number;t1:number}[]>):{
 gaps:{run:string;side:string;width:number;from:number}[];
 corners:{wall:number;other:number;a:number;b:number}[];
};
export function spaceRows(spaces:ReturnType<typeof baseSpaces>,fmt:(m:number)=>string):string[][];
