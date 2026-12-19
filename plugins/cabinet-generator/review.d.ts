import type {Sizes} from "./cabinet.js";
export function rowChange(before:Sizes,after:Sizes,offset?:number):{left:number;right:number;following:number};
export function sinkSpace(s:Sizes):boolean;
export function measurements(s:Sizes):string[];
export function compareCabinets(before:Sizes,after:Sizes,following:string[],fmt:(m:number)=>string,offset?:number,previous?:string):{rows:string[][];edges:string;motion:string};
