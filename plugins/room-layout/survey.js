// @ts-check
// Distances in metres. Face the wall. The measured point and the tape's origin
// are independent. A room rebuild replaces its group, so bind to the oriented wall.
/** @typedef {import("./room.js").Room} Room */
/** @typedef {{range:number,bottom:number,stock:number,bay:number,top:number}} Preview */
/** @typedef {{wall:number,line:number[],kind:"vent"|"outlet"|"box",label:string,movable:boolean,width:number,height:number,x:number,y:number,right:boolean,ceiling:boolean,across:number,up:number,preview?:Preview}} Feature */
import { axis } from "./besidegeo.js";
import { footprint, membership, wallCount } from "./room.js";

const eps = 1e-8;
/** @param {Room} room @param {number} wall */
export function elevation(room, wall) {
  const ax = axis(room, wall), h = room.walls.height;
  const line = [...ax.g.a, ...ax.g.b, ...ax.g.u, h];
  const runs = room.runs.filter(r => r.wall === wall).map(r => ({...r, left:ax.span(r)[0], right:ax.span(r)[1]}));
  const ranges = (room.appliances ?? []).flatMap(a => {
    const r = runs.find(r => r.id === a.run);
    if (!r || a.kind !== "range") return [];
    const left = r.left + a.at;
    return [{a, r, left, center:left + a.width/2, cooktop:a.bottom+a.height}];
  });
  return {len:ax.len, h, line, runs, ranges};
}

/** @param {Feature} f @param {{len:number,h:number}} e */
export function bounds(f,e) {
  const x = (f.right ? e.len-f.x : f.x) - f.across*f.width/2;
  const y = (f.ceiling ? e.h-f.y : f.y) - f.up*f.height/2;
  return {x,y,left:x-f.width/2,right:x+f.width/2,bottom:y-f.height/2,top:y+f.height/2};
}

/** @param {Feature} f @param {{len:number,h:number}} e @param {Partial<Pick<Feature,"right"|"ceiling"|"across"|"up">>} patch */
export function rebase(f,e,patch) {
  const {x,y} = bounds(f,e), g = {...f,...patch};
  const a = x+g.across*f.width/2, b = y+g.up*f.height/2;
  const dx = g.right ? e.len-a : a, dy = g.ceiling ? e.h-b : b;
  return {...g,x:Math.abs(dx)<eps ? 0 : dx,y:Math.abs(dy)<eps ? 0 : dy};
}

/** @param {unknown} raw @returns {Feature[] | null} */
export function readSurvey(raw) {
  if (raw == null) return [];
  const s = /** @type {{v:number,features:Feature[]}} */ (raw);
  if (s.v !== 1 || !Array.isArray(s.features)) return null;
  for (const f of s.features) {
    if (!f || !Number.isSafeInteger(f.wall) || f.wall<0 || !Array.isArray(f.line) || f.line.length!==7 || !f.line.every(Number.isFinite)
      || !["vent","outlet","box"].includes(f.kind) || typeof f.label!=="string" || !f.label.trim() || f.label.length>80
      || ![f.movable,f.right,f.ceiling].every(b=>typeof b==="boolean") || ![f.across,f.up].every(k=>[-1,0,1].includes(k))
      || ![f.width,f.height,f.x,f.y].every(n=>Number.isFinite(n) && n>=0)
      || (f.kind==="vent" && f.width!==f.height) || (f.kind!=="outlet" && !(f.width && f.height))
      || (!!f.width!==!!f.height) || (!f.width && (f.across || f.up))) return null;
    const p = f.preview;
    if (p!==undefined && (!p || f.kind!=="vent" || !Number.isSafeInteger(p.range)
      || ![p.stock,p.bay,p.bottom,p.top].every(n=>Number.isFinite(n) && n>0))) return null;
  }
  return s.features;
}

/** @param {Feature} f @param {ReturnType<typeof elevation>} e */
export function issue(f,e) {
  if (!e.line.every((n,i)=>Math.abs(n-f.line[i])<eps)) return "Wall changed. Check the origins and confirm the wall.";
  const b = bounds(f,e);
  if (!(e.len>0 && b.left>=-eps && b.right<=e.len+eps && b.bottom>=-eps && b.top<=e.h+eps)) return "Keep the entire feature on this wall.";
  if (f.preview && !e.ranges.some(x=>x.a.id===f.preview?.range)) return "Choose a range on this wall or remove the preview.";
  return "";
}

// Body dimensions and required opening from docs/research/wall-survey.md.
// Top exhaust is a space study only. Never infer a duct, template or cut.
/** @param {Preview} p @param {ReturnType<typeof elevation>["ranges"][number]} r */
export function microwave(p,r) {
  const inch = 0.0254, width = 29.875*inch, opening = 30*inch;
  const top = p.bottom+17.0625*inch, low = top+p.stock, high = low+p.bay;
  return {width,opening,top,low,high,mount:top-r.cooktop,minMount:30*inch,maxDepth:12*inch,storage:p.top-high-2*p.stock, gap:p.bottom-r.cooktop,
    left:r.center-opening/2+p.stock,right:r.center+opening/2-p.stock,
    inRun:r.center-opening/2>=r.r.left-eps && r.center+opening/2<=r.r.right+eps};
}

/** @param {Room} room @param {import("./room.js").Cab[]} cabs @param {unknown} raw @param {(n:number)=>string} fmt
 * @returns {import("./room.js").Finding[]} */
export function surveyFindings(room,cabs,raw,fmt) {
  const features = readSurvey(raw);
  if (!features) return [{tone:"warning",text:"Check unreadable wall measurements in Project setup."}];
  if (!features.length) return [];
  const {byRun} = membership(room,cabs);
  /** @type {import("./room.js").Finding[]} */
  const out = [];
  for (const f of features) {
    const name = "Wall "+(f.wall+1)+" · "+f.label;
    /** @param {string} text */
    const warn = text => out.push({tone:"warning",text:name+" · "+text});
    if (f.wall>=wallCount(room.walls)) { warn("Wall missing. Reassign in Project setup."); continue; }
    const e = elevation(room,f.wall), bad = issue(f,e);
    if (bad) { warn(bad); continue; }
    const b = bounds(f,e);
    for (const r of e.runs) for (const m of byRun.get(r.id) ?? []) {
      const z = footprint(m.cab);
      if (b.right>=r.left+m.t0-eps && b.left<=r.left+m.t1+eps && b.top>=z.z0-eps && b.bottom<=z.z1+eps)
        warn("Check access behind "+m.label+(f.movable?" or relocate the service.":"."));
    }
    const p = f.preview;
    for (const r of e.ranges) {
      if (f.kind!=="vent" || (p && p.range!==r.a.id)) continue;
      const delta = b.x-r.center;
      if (Math.abs(delta)>eps) warn(fmt(Math.abs(delta))+(delta<0?" left":" right")+" of range center on "+r.r.id+". Check the top transition.");
      if (!p) continue;
      const m = microwave(p,r);
      if (m.mount<m.minMount-eps) warn("Raise the mounting cabinet to at least 30 in above the cooktop.");
      if (!m.inRun) warn("Keep a clear 30 in opening centered on the range.");
      if (m.gap<=0 || m.gap<r.a.clear.above-eps || p.top>e.h+eps || m.storage<=0) warn("Check range clearance, ceiling and upper height.");
      for (const t of features) {
        if (t.kind!=="outlet" || t.wall!==f.wall || issue(t,e)) continue;
        const o=bounds(t,e);
        if (o.right<m.left || o.left>m.right || o.top<p.bottom || o.bottom>p.top) continue;
        if (o.left<m.left-eps || o.right>m.right+eps || o.bottom<m.low-eps || o.top>m.high+eps)
          warn(t.label+" extends outside the service bay. "+(t.movable?"Review relocation.":"Adjust the bay."));
        else if (!t.width) warn("Measure the plate and plug for "+t.label+". Only its center is known.");
        if (Math.hypot(Math.max(o.left-b.x,b.x-o.right,0),Math.max(o.bottom-b.y,b.y-o.top,0))<f.width/2)
          warn(t.label+" overlaps the opening.");
      }
      if (b.top>m.high+eps) warn("Raise the service bay by at least "+fmt(b.top-m.high)+" to uncover the vent.");
      if (b.bottom<m.low-eps || b.left<m.left-eps || b.right>m.right+eps) warn("Opening crosses the mounting panel or a side.");
    }
  }
  return out;
}
