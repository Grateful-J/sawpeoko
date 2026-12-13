import type { Sizes, Part, BomItem } from "./cabinet.js";
import type { Hole, V3 } from "./mesh.js";
export type Side = "top"|"bottom"|"left"|"right";
export interface Placement { x:number; y:number; z:number; side:Side }
export const BRONZE: {name:string; color:[number,number,number,number]};
export function bronzePart(p:Placement): Part;
export function fitPull(s:Sizes, size:V3, side:Side, hinge:"left"|"right"|undefined, at:V3, holes:Hole[], shown:import("./handles.js").Grip[], rows:string[][], who:string): BomItem[];
