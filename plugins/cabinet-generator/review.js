// @ts-check
// Read-only comparison. Use the same end projections as the row builder.
import { reach } from "./row.js";
import { trimEnds } from "./trim.js";
/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @param {Sizes} before @param {Sizes} after @param {number} [offset] */
export function rowChange(before,after,offset=0) {
  const old = {ends:trimEnds(before)}, next = {ends:trimEnds(after)};
  const left = offset+reach(next,"left")-reach(old,"left");
  const right = left+after.width-before.width;
  return {left,right,following:right+reach(next,"right")-reach(old,"right")};
}

/** @param {Sizes} s */
export function sinkSpace(s) {
  return s.apron !== "none" || s.bowl !== "none" || s.sinkWidth>0 ||
    (s.layout==="doors" && s.top==="stretchers" && !s.shelves && s.blind==="none");
}

/** @param {Sizes} s */
export function measurements(s) {
  const upper = s.top==="full" && s.base==="none";
  const items = ["Wall width and depth at both ends",upper ? "Hanging height, backing and fixings" : "Floor level, frame and finished height","Actual sheet and facing thickness"];
  if (sinkSpace(s)) items.push("Bowl, cutout template and clips","Disposal, trap and supply clearances","Shutoff and service access");
  if (s.blind!=="none" || s.panSide) items.push("Corner filler and countertop support");
  if (s.panSide) items.push("Pan rims, handles and lid height","Rack removal through the open front");
  if (s.spice || s.layout==="trash") items.push("Insert width, travel and mounting template");
  if (s.layout!=="shelves") items.push("Front reveals, hinges or slides","Open fronts and pull clearance");
  if (s.endLeft!=="none" || s.endRight!=="none") items.push("End panels, scribes and returns");
  return items;
}

/** @param {Sizes} before @param {Sizes} after @param {string[]} following
 * @param {(m:number)=>string} fmt @param {number} [offset] @param {string} [previous] */
export function compareCabinets(before,after,following,fmt,offset=0,previous="") {
  const {left,right,following:delta} = rowChange(before,after,offset);
  const direction = (/** @type {number} */ x) => Math.abs(x)<1e-9 ? "Fixed" : fmt(Math.abs(x))+(x>0 ? " right" : " left");
  const rows = [
    ["Width",fmt(before.width),fmt(after.width)],
    ["Box depth",fmt(before.depth),fmt(after.depth)],
    ["Height",fmt(before.height),fmt(after.height)]
  ];
  const edges = "Left edge · "+direction(left)+". Right edge · "+direction(right)+".";
  const names = following.slice(0,3).join(", ")+(following.length>3 ? " +"+(following.length-3) : "");
  const fixed = previous ? previous+" stays in place." : "";
  const motion = !following.length ? fixed || "No connected cabinets move." :
    [fixed,Math.abs(delta)<1e-9 ? "Stay in place · "+names : "Move "+direction(delta)+" · "+names].filter(Boolean).join(" ");
  return {rows,edges,motion};
}
