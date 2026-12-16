// @ts-check
// A removable comb on the cabinet floor, under a full-width structural shelf.
// Starting dimensions and hardware allowances in docs/research/pan-base.md.
import { BEHIND_DOOR, HINGE_IN } from "./trays.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {{ panSide?: "left"|"right", panBay?: number, panSlots?: number, panDepth?:number, panHeight?:number }} PanSizes */
const IN = .0254;
export const PAN = { id:"pan", label:"Pan base · trays and pots" };

/** @param {Record<string,unknown>} v @returns {PanSizes} */
export function readPan(v) {
  if (v.panSide === undefined) return {};
  const num = (/** @type {unknown} */ x) => typeof x === "number" && Number.isFinite(x) ? x : 0;
  const valid = v.panSide === "left" || v.panSide === "right";
  return { panSide:v.panSide === "left" ? "left" : "right", panBay:valid ? num(v.panBay) : 0,
    panSlots:num(v.panSlots), panDepth:num(v.panDepth), panHeight:num(v.panHeight) };
}

/** @param {Sizes} s @returns {Sizes} */
export function withoutPan(s) {
  if (!s.panSide) return s;
  const {panSide, panBay, panSlots, panDepth, panHeight, ...rest} = s;
  return rest;
}

/** @param {Sizes} s @param {boolean} metric @returns {Sizes} */
export function panBase(s,metric) {
  return { ...s, name:s.name.replace(/(?:Blind base|Base)(?= \d+$)/i,"Pan base"),
    layout:"sections", stack:"one", sections:2, blind:"none", doors:"one", front:"overlay",
    sec1In:"shelves",sec1Front:"door",sec1Count:0,sec1High:metric ? 0.48:19*IN,
    sec2In:"shelves",sec2Front:"shared",sec2Count:0, hingeSide:"left",
    panSide:"right",panBay:metric ? 0.15:6*IN,panSlots:2,panDepth:metric ? 0.50:20*IN,panHeight:metric ? 0.30:12*IN };
}

/** Keep the accessible end, depth, height, materials and project hardware.
 * @param {Sizes} s @param {boolean} metric */
export function replaceBlind(s,metric) {
  if (s.blind === "none" || s.top !== "stretchers" || s.layout !== "doors" || s.apron !== "none" || s.bowl !== "none") return null;
  const side = s.blind;
  /** @type {Sizes} */
  const sizes = { ...panBase(s,metric), width:s.width-s.blindWidth, panSide:side,
    hingeSide:side === "right" ? "left" : "right" };
  return {sizes, rowShift:side === "left" ? s.blindWidth : 0};
}

/** Input width is the carcass width after laminate. @param {Sizes} s */
export function panRoom(s) {
  const t = s.thickness, n = s.panSlots ?? 0, bay = s.panBay ?? 0;
  const door = s.sec1Front === "door";
  const width = bay+t, inside = s.width-2*t;
  const reserve = door ? HINGE_IN : 0;
  const clearance = s.hingeSide === s.panSide ? reserve : 0;
  const x = t+(s.panSide === "left" ? clearance : inside-width-clearance);
  const kick = s.base === "toekick" ? s.toeKick : 0;
  return {width, n, x, y:door ? BEHIND_DOOR : 0, slot:n>0 ? (width-(n+1)*t)/n : 0,
    pots:inside-width-reserve, above:s.height-kick-3*t-s.sec1High, tall:s.sec1High-t};
}

/** @param {Sizes} s @param {number} depth */
export function panIssue(s,depth) {
  if (s.layout !== "sections" || s.sections !== 2 || s.stack !== "one" || s.blind !== "none" || s.top !== "stretchers" ||
      s.sec1In !== "shelves" || s.sec2In !== "shelves" || s.sec1Count || s.sec2Count ||
      s.doors !== "one" || s.front !== "overlay" || s.spice ||
      !(s.sec1Front === "door" && s.sec2Front === "shared" || s.sec1Front === "open" && s.sec2Front === "open"))
    return "Choose Pan base again to restore the shelf and single overlay front.";
  if (s.sec1Front === "door" && s.hingeClose === "push") return "Choose a hinge without a push adapter for this rack.";
  const r = panRoom(s);
  if (!Number.isInteger(r.n) || r.n < 1 || r.n > 8) return "Choose 1 to 8 pan slots.";
  if (!(r.slot > 0)) return "Use fewer slots or widen the pan bay.";
  if (!(r.pots > 0)) return "Narrow the pan bay to leave space for pots and hinges.";
  const high = s.panHeight ?? 0, deep = s.panDepth ?? 0;
  if (!(high > 0 && high < r.tall)) return "Lower the dividers to fit beneath the shelf.";
  if (!(deep > 0 && deep+r.y < depth - (!s.back && s.nailers !== "none" ? s.thickness : 0)))
    return "Shorten the pan rack to clear the back and door.";
  return null;
}

/** Check a straight insertion with outside dimensions. Zero means unmeasured.
 * @param {Sizes} s carcass after laminate
 * @param {number} back space taken by back or nailers
 * @param {Record<string,number>} m
 * @param {(length:number)=>string} fmt */
export function cookwareFit(s,back,m,fmt) {
  const r = panRoom(s), depth = s.depth-back-r.y;
  const gap = m.fitGap || 0;
  /** @type {[string,string,number,string][]} */
  const axes = [
    ["fitRim","Rim",r.slot,"widen the bay or use fewer slots"],
    ["fitPanHigh","Pan height",r.tall,"raise the shelf"],
    ["fitPanDeep","Pan depth",Math.min(s.panDepth ?? 0,depth),"check the rack depth"],
    ["fitHandles","Pot width",r.pots,"narrow the bay"],
    ["fitPotHigh","Pot height",s.sec1High,"raise the shelf"],
    ["fitPotDeep","Pot depth",depth,"check the box depth"]
  ];
  const short = [], spare = [];
  let wrongEdge = false;
  for (const [id,axis,limit,action] of axes) {
    if (!(m[id]>0)) continue;
    const d = limit-m[id]-gap;
    if ((id==="fitPanHigh" || id==="fitPanDeep") && (d < -1e-9 || (d < 1e-9 && !gap))) wrongEdge = true;
    if (d < -1e-9) short.push(axis+" needs "+fmt(-d)+" more · "+action);
    else if (d < 1e-9 && !gap) short.push(axis+" has no clearance · "+action);
    else spare.push({axis,d});
  }
  const swap = wrongEdge && m.fitPanHigh>0 && m.fitPanDeep>0 &&
    m.fitPanDeep+gap<r.tall && m.fitPanHigh+gap<Math.min(s.panDepth ?? 0,depth);
  if (short.length) return {warning:true,swap,text:short.join(". ")+ "."};
  if (!spare.length) return {warning:false,swap:false,text:"Measure outside the rims, handles and lid. Zero skips a dimension."};
  const least = spare.reduce((a,b)=>a.d<b.d ? a:b);
  return {warning:false,swap:false,text:spare.length+"/6 checked · "+least.axis+" is tightest · "+fmt(Math.max(0,least.d))+" beyond the requested gap."};
}
