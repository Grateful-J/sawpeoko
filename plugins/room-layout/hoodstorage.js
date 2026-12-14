// @ts-check
// Room-only reservation. The duct zone includes fittings and service room.
// It is not an exhaust size or a pattern for holes. See docs/research/hood-storage.md.
import { bespokeParts } from "./appmodels.js";
import { applianceRect, prism } from "./room.js";
/** @typedef {import("./appliancekinds.js").Appliance} Appliance */
/** @typedef {import("./appliancekinds.js").Hood} Hood */
/** @typedef {import("./appliancekinds.js").HoodCabinet} Cabinet */
/** @typedef {import("./items.js").Item} Item */

/** @param {Appliance} a @param {Hood} h @param {Cabinet} c */
export function hoodSpace(a, h, c) {
  const bottom = a.bottom + a.height + h.gap + h.height;
  const t = c.stock;
  const split = c.route === "rise";
  // The microwave needs a separate cabinet bottom below the clear service bay.
  const service = h.microwave ? bottom + t : bottom;
  const start = service + (c.route === "turn" ? c.zone : 0);
  const width = split ? (c.width - c.zone) / 2 - 2*t : c.width - 2*t;
  const depth = c.depth - t;
  const high = (c.top - start - (c.shelves+2)*t) / (c.shelves+1);
  const body = h.microwave ? "microwave" : "hood";
  const error = c.width < h.width - 1e-9 ? "Widen the cabinet to cover the "+body+" body."
    : depth <= 0 || c.depth + t > h.depth + 1e-9 ? "Keep the finished cabinet front within the "+body+" depth."
    : width <= 0 ? "Widen the cabinet or reduce the boxed width."
    : high <= (h.microwave ? 1e-9 : 0) ? "Raise the cabinet top, remove shelves or reduce the boxed height."
    : "";
  return { bottom, service, start, split, width, depth, high, error };
}

/** @param {import("./room.js").Room} room @param {Appliance} a @param {Hood} h @param {Cabinet} c @returns {Item[]} */
export function storageItems(room, a, h, c) {
  const {bottom,service,start,split,width,high,error} = hoodSpace(a,h,c);
  if (error) return [];
  const t = c.stock, w = c.width, d = c.depth, top = c.top;
  const left = a.at + (a.width - w)/2;
  /** @type {Item[]} */
  const out = [];
  const prefix = a.name + (h.microwave ? " · microwave · " : " hood · ");
  /** @param {string} name @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1
   * @param {number} z0 @param {number} z1 @param {Item["mat"]} [mat] */
  function add(name,x0,x1,y0,y1,z0,z1,mat="wall_run") {
    const b = applianceRect(room,a,left+x0,left+x1,y0,y1,z0,z1);
    if (b) out.push({name:prefix+name,tag:"appliances",mat,...prism(b.poly,z0,z1)});
  }
  if (h.microwave) {
    for (const part of bespokeParts(room,a,h)) out.push({...part,tag:"appliances"});
    add("mounting panel",t,w-t,0,d,bottom,service);
  } else {
    const inset = (w-h.width)/2;
    const z = bottom-h.height;
    // Illustrative fascia and dark control strip inside the specified envelope.
    const front = h.depth * .98;
    const low = z + .30*h.height, highBand = z + .63*h.height;
    add("body",inset,w-inset,0,front,z,bottom,"appliance_steel");
    add("lower lip",inset,w-inset,front,h.depth,z,low,"appliance_steel");
    add("upper lip",inset,w-inset,front,h.depth,highBand,bottom,"appliance_steel");
    add("control strip",inset,w-inset,front,h.depth,low,highBand,"appliance_black");
  }
  add("left side",0,t,0,d,bottom,top);
  add("right side",w-t,w,0,d,bottom,top);
  // A closed rectangular volume shows inaccessible space. Do not draw a duct
  // centerline, wall opening or elbow until the actual fittings are known.
  if (c.route === "turn") add("reserved turn",t,w-t,0,d,service,start,"appliance_trim");
  if (split) {
    const x = (w-c.zone)/2;
    add("reserved riser",x,x+c.zone,0,d,bottom,top,"appliance_trim");
    add("left partition",x-t,x,0,d,bottom,top);
    add("right partition",x+c.zone,x+c.zone+t,0,d,bottom,top);
  }
  for (const x of split ? [t,w-t-width] : [t]) {
    const bay = split ? (x===t ? "left " : "right ") : "";
    add(bay+"bottom",x,x+width,0,d,start,start+t);
    add(bay+"top",x,x+width,0,d,top-t,top);
    add(bay+"back",x,x+width,0,t,start+t,top-t);
    for (let n=1;n<=c.shelves;n++) {
      const at = start + n*(high+t);
      add(bay+"shelf "+n,x,x+width,t,d,at,at+t);
    }
  }
  if (!c.open) {
    const seam = Math.min(0.0015,t/4);
    const doors = h.microwave ? start+seam : bottom;
    if (h.microwave) add("access panel",0,w,d,d+t,bottom,start-seam,"base");
    add("left door",0,w/2-seam,d,d+t,doors,top,"base");
    add("right door",w/2+seam,w,d,d+t,doors,top,"base");
  }
  return out;
}
