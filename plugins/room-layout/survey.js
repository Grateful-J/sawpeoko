// @ts-check
// Distances in metres. Face the wall. The measured point and the tape's origin
// are independent. A room rebuild replaces its group, so bind to the oriented wall.
/** @typedef {import("./room.js").Room} Room */
/** @typedef {{range:number,bottom:number,stock:number,bay:number,top:number}} Preview */
/** @typedef {{wall:number,line:number[],kind:"vent"|"outlet"|"box"|"stud",label:string,movable:boolean,width:number,height:number,x:number,y:number,right:boolean,ceiling:boolean,across:number,up:number,preview?:Preview}} Feature */
/** A thing hung on walls that is not in a run (its spans are measured from each wall's left end, like bounds). @typedef {{name:string,spans:{wall:number,from:number,to:number}[]}} Hung */
import { axis } from "./besidegeo.js";
import { footprint, kindOf, membership, wallCount } from "./room.js";

const eps = 1e-8;
const inch = 0.0254;
// Diamond Cabinets guide, PDF page 5: wall screw holes "no closer than 2” to any vertical edge" (docs/research/wall-survey.md).
const studEdge = 2*inch;
// Starting value, not from a source: a screw is as far from an edge of wider framing (studs side by side, at a window) as it is in the middle of
// one 1 1/2 in stud.
const inFraming = 0.75*inch;
// Starting value, not from a source: another cabinet's end within 1/2 in of a cabinet's end makes it a neighbour.
const neighbourGap = 0.5*inch;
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
  // A stud runs the full height of the wall whatever its stored y.
  if (f.kind==="stud") return {x,y:e.h/2,left:x-f.width/2,right:x+f.width/2,bottom:0,top:e.h};
  const y = (f.ceiling ? e.h-f.y : f.y) - f.up*f.height/2;
  return {x,y,left:x-f.width/2,right:x+f.width/2,bottom:y-f.height/2,top:y+f.height/2};
}

/** @param {Feature} f @param {{len:number,h:number}} e @param {Partial<Pick<Feature,"right"|"ceiling"|"across"|"up">>} patch */
export function rebase(f,e,patch) {
  const {x,y} = bounds(f,e), g = {...f,...patch};
  const a = x+g.across*f.width/2, b = y+g.up*f.height/2;
  const dx = g.right ? e.len-a : a, dy = g.ceiling ? e.h-b : b;
  // A stud always stores y 0, up 0 and ceiling false.
  if (f.kind==="stud") return {...g,x:Math.abs(dx)<eps ? 0 : dx,y:0,up:0,ceiling:false};
  return {...g,x:Math.abs(dx)<eps ? 0 : dx,y:Math.abs(dy)<eps ? 0 : dy};
}

/** @param {unknown} raw @returns {Feature[] | null} */
export function readSurvey(raw) {
  if (raw == null) return [];
  const s = /** @type {{v:number,features:Feature[]}} */ (raw);
  if (s.v !== 1 || !Array.isArray(s.features)) return null;
  for (const f of s.features) {
    const stud = !!f && f.kind==="stud";
    if (!f || !Number.isSafeInteger(f.wall) || f.wall<0 || !Array.isArray(f.line) || f.line.length!==7 || !f.line.every(Number.isFinite)
      || !["vent","outlet","box","stud"].includes(f.kind) || typeof f.label!=="string" || !f.label.trim() || f.label.length>80
      || ![f.movable,f.right,f.ceiling].every(b=>typeof b==="boolean") || ![f.across,f.up].every(k=>[-1,0,1].includes(k))
      || ![f.width,f.height,f.x,f.y].every(n=>Number.isFinite(n) && n>=0)
      || (f.kind==="vent" && f.width!==f.height) || (f.kind!=="outlet" && !stud && !(f.width && f.height))
      || (!!f.width!==!!f.height && !stud) || (!f.width && (f.across || f.up))) return null;
    // A stud: a width from edge to edge, full height (stored 0), never moved, no preview; across from its corner.
    if (stud && (!(f.width>0) || f.height!==0 || f.y!==0 || f.up!==0 || f.ceiling || f.movable || f.across!==(f.right?1:-1))) return null;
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

/** @param {string} name @param {number} n @param {number} need */
const short = (name,n,need) => name+" catches "+(n ? n+" stud" : "no stud")+" and needs "+need+". Add blocking in the wall behind it.";

/** Stud findings: each wall cabinet on a wall with studs catches enough of them, and each thing in `more` (a shelf, a rail)
 * catches two across its spans. A wall with no stud marked gives nothing. A stud counts when its centre, or for wider framing some place 3/4 in
 * inside its edges, is at least 2 in inside a cabinet's ends. A cabinet with another cabinet's end within 1/2 in of each of its ends is in the middle of a run (1 stud), else at an end (2).
 * @param {Room} room @param {import("./room.js").Cab[]} cabs @param {Feature[]} features @param {(n:number)=>string} fmt @param {Hung[]} [more]
 * @returns {import("./room.js").Finding[]} */
export function studFindings(room,cabs,features,fmt,more=[]) {
  const count = wallCount(room.walls);
  /** @type {Map<number, [number, number][]>} where a screw can go in each valid stud on a wall, from its left end: its centre, or so far along wider framing */
  const studs = new Map();
  /** @type {Map<number, ReturnType<typeof elevation>>} */
  const elev = new Map();
  for (const f of features) {
    if (f.kind!=="stud" || f.wall>=count) continue;
    const e = elevation(room,f.wall);
    if (issue(f,e)) continue;
    elev.set(f.wall, e);
    const b = bounds(f,e), half = Math.max(0, f.width/2-inFraming);
    studs.set(f.wall, [...(studs.get(f.wall) ?? []), [b.x-half, b.x+half]]);
  }
  /** @param {[number, number][]} places @param {number} from @param {number} to */
  const catches = (places, from, to) => places.filter(([a,b]) => Math.max(a, from+studEdge) <= Math.min(b, to-studEdge)+eps).length;
  const {byRun} = membership(room,cabs);
  /** @type {import("./room.js").Finding[]} */
  const out = [];
  for (const [wall, places] of studs) {
    const e = /** @type {ReturnType<typeof elevation>} */ (elev.get(wall));
    /** @type {{label:string,t0:number,t1:number}[]} */
    const wallCabs = [];
    for (const r of e.runs) for (const m of byRun.get(r.id) ?? [])
      if (kindOf(m.cab)==="wall") wallCabs.push({label:m.label, t0:r.left+m.t0, t1:r.left+m.t1});
    /** @param {{t0:number,t1:number}} c */
    const ends = c => [...wallCabs.filter(o => o!==c).flatMap(o => [o.t0, o.t1]), ...more.flatMap(h => h.spans).filter(s => s.wall===wall).flatMap(s => [s.from, s.to])];
    for (const c of wallCabs) {
      const near = ends(c);
      const at = (/** @type {number} */ p) => near.some(q => Math.abs(q-p) <= neighbourGap+eps);
      const middle = at(c.t0) && at(c.t1), need = middle ? 1 : 2, n = catches(places, c.t0, c.t1);
      if (n < need) out.push({tone:"warning",text:short(c.label,n,need)});
    }
  }
  for (const h of more) {
    if (!h.spans.length || !h.spans.every(s => studs.has(s.wall))) continue;
    const n = h.spans.reduce((sum, s) => sum + catches(studs.get(s.wall) ?? [], s.from, s.to), 0);
    if (n < 2) out.push({tone:"warning",text:short(h.name,n,2)});
  }
  return out;
}

/** @param {Room} room @param {import("./room.js").Cab[]} cabs @param {unknown} raw @param {(n:number)=>string} fmt @param {Hung[]} [more]
 * @returns {import("./room.js").Finding[]} */
export function surveyFindings(room,cabs,raw,fmt,more=[]) {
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
    if (f.kind==="stud") continue;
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
  return [...out, ...studFindings(room,cabs,features,fmt,more)];
}
