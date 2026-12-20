import type {Room,Finding,Cab,V2,Spot} from "./room.js";
export function problemAt(findings:Finding[],index:number):{errors:Finding[];issue:Finding;n:number;original:number}|null;
export const LINES:number;
export function shown(findings:Finding[],all:boolean):{lines:{f:Finding;k:number}[];more:number};
export function locate(room:Room,cabs:Cab[],issue:Finding):{ids:number[];shapes:V2[][];against:V2[][]};
export function overlapSize(elevation:NonNullable<Spot["elevation"]>):{width:number;height:number};
