// @ts-check
// Fixed seam mock-up only. See docs/research/upper-storage.md for assumptions.
import { applianceBox, cornerBox, footprint, hoodBox, overlaps, segs, wallName } from "./room.js";
import { rect } from "./solidplate.js";
import { upperParts } from "./upperparts.js";
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {{name:string,poly:V2[]}} Block */
/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
const rad=Math.PI/180;

// Stop choices from Blum 2024/25 pp. 84 and 88. Verify the exact application.
export const limits=[
  {value:"155",label:"155° · 71T7550"},
  {value:"170",label:"170° · 71T6550"},
  {value:"92",label:"155° to 92° · 70T7553.09"},
  {value:"110",label:"155° to 110° · 70T7553"},
  {value:"130",label:"170° to 130° · 70.6103"},
];

/** @param {Room} room @param {Corner} c @param {Cab[]} cabs */
function obstacles(room,c,cabs) {
  /** @type {Block[]} */
  const blocks=[];
  /** @param {string} name @param {V2[]} poly @param {number} lo @param {number} hi */
  function add(name,poly,lo,hi) {
    if (lo<=c.bottom+c.height && hi>=c.bottom) blocks.push({name,poly});
  }
  for (const a of room.appliances ?? []) {
    const h=hoodBox(room,a), body=applianceBox(room,a)?.box;
    if (h) add(a.hood?.microwave ? "microwave and cabinet" : "hood envelope",h.poly,h.z0,h.z1);
    if (body) add(a.name,body.poly,body.z0,body.z1);
  }
  for (const cab of cabs) {
    const f=footprint(cab);
    add(cab.name,f.corners,f.z0,f.z1);
  }
  for (const other of room.corners ?? []) {
    if (other===c) continue;
    const b=cornerBox(room.walls,other);
    if (b) for (const zone of b.zones) add("other corner",zone,b.z0,b.z1);
  }
  for (const g of segs(room.walls)) blocks.push({name:"wall "+wallName(g.i),poly:[g.a,g.b]});
  return blocks;
}

/** The elbow turns through 60° first. The whole pair then turns together.
 * @param {number} x @param {number} y @param {number} angle @param {V2[]} points @returns {V2[]} */
function rotate(x,y,angle,points) {
  const cs=Math.cos(angle*rad), sn=Math.sin(angle*rad);
  return points.map(([u,v])=>[x+u*cs+v*sn,y-u*sn+v*cs]);
}

/** Midpoint separation exceeding the maximum possible travel rules out the
 * whole interval. Keep subdividing possible hits in chronological order.
 * @param {(angle:number)=>V2[][]} pose @param {Block[]} blocks
 * @param {number} radius @param {number} lo @param {number} hi
 * @returns {{name:string,leaf:number,angle:number}|null} */
function first(pose,blocks,radius,lo,hi) {
  const mid=(lo+hi)/2, allowance=radius*rad*(hi-lo)/2+1e-10;
  const leaves=pose(mid);
  for (const block of blocks) {
    const leaf=leaves.findIndex(poly=>overlaps(poly,block.poly,-allowance));
    if (leaf<0) continue;
    if (hi-lo<=0.05) return {name:block.name,leaf,angle:lo};
    return first(pose,blocks,radius,lo,mid) ?? first(pose,blocks,radius,mid,hi);
  }
  return null;
}

/** The carrier wall runs left to right in this local view, whichever wall
 * opened the editor. Include hidden doors in the study.
 * @param {Room} room @param {Corner} c @param {Cab[]} cabs @param {number} arm
 * @param {number} limit @param {number} pull @param {number} [offset] */
export function swingTrial(room,c,cabs,arm,limit,pull,offset=0) {
  const b=cornerBox(room.walls,c);
  if (!b || !c.wrap || c.turn || (arm!==0 && arm!==1) || !limits.some(o=>Number(o.value)===limit)
      || !Number.isFinite(pull) || pull<0 || pull>c.depth) return null;
  const {arms:makeArms,t,front}=upperParts(c,c.wrap);
  const arms=makeArms();
  const pivot=arms[arm].pivot, d=c.depth, a=pivot-d, f=arms[1-arm].pivot-d;
  const origin=b.point(0,0), x=b.point(1-arm,arm), y=b.point(arm,1-arm);
  /** @param {V2} p @returns {V2} */
  function local(p) {
    const u=p[0]-origin[0],v=p[1]-origin[1];
    return [u*(x[0]-origin[0])+v*(x[1]-origin[1]),u*(y[0]-origin[0])+v*(y[1]-origin[1])];
  }
  const blocks=obstacles(room,c,cabs).map(o=>({name:o.name,poly:o.poly.map(local)}));
  for (const side of arms) for (const door of side.doors.slice(1))
    blocks.push({name:"return door",poly:door.poly.map(([u,v])=>arm ? [v,u] : [u,v])});
  const [r,q]=arm ? [c.wrap.reach,c.reach] : [c.reach,c.wrap.reach];
  const shell=[{name:"case",poly:rect(0,r,0,front)},{name:"case",poly:rect(0,front,0,q)}];
  const carrier=rect(-a+t/12,-t/12,-t,0);
  const follower=rect(-t,0,t/12,f-t/12);
  if (pull && (!Number.isFinite(offset) || offset<0 || offset>=f-t/6)) return null;
  const handle=pull ? rect(0,pull,t/12+offset,f-t/12) : null;
  /** @param {number} theta @param {number} fold */
  function pair(theta,fold) {
    const [joint]=rotate(pivot,d,theta,[[-a,0]]);
    const parts=[rotate(pivot,d,theta,carrier),rotate(joint[0],joint[1],theta+fold,follower)];
    if (handle) parts.push(rotate(joint[0],joint[1],theta+fold,handle));
    return parts;
  }
  const radius=Math.hypot(f,Math.max(t,pull));
  // Omit the flush backing face only while that door is lifting off it.
  // Once past square the carrier can turn back toward that face.
  const fold=first(angle=>pair(0,angle).slice(1),[...blocks,shell[0],{name:"carrier",poly:pair(0,0)[0]}],radius,0,60);
  const before=fold ? null : first(angle=>pair(angle,60),blocks,a+radius,0,90);
  const inside=fold ? null : first(angle=>pair(angle,60).slice(1),shell,a+radius,0,90);
  const early=inside && (!before || inside.angle<before.angle) ? {...inside,leaf:inside.leaf+1} : before;
  blocks.push(...shell);
  const hit=fold ? {...fold,leaf:fold.leaf+1} : early ?? first(angle=>pair(angle,60),blocks,a+radius,90,limit);
  const theta=fold ? 0 : hit?.angle ?? limit;
  const leaf=hit?.leaf===2 ? "Pull allowance" : hit?.leaf===1 ? "Folding leaf" : "Carrier";
  return {wall:arms[arm].wall,pivot,d,a,blocks,closed:pair(0,0),leaves:pair(theta,fold?.angle ?? 60),
    support:arms[arm].doors.length>1,theta,hit:hit ? {name:hit.name,leaf,angle:hit.angle,folding:!!fold} : null};
}

/** @param {NonNullable<ReturnType<typeof swingTrial>>} trial
 * @returns {import("./plan.js").Plan} */
export function swingPlan(trial) {
  const {pivot,d,a,blocks,closed,leaves,theta}=trial;
  const pts=[...closed,...leaves].flat();
  const left=Math.min(pivot-a,...pts.map(p=>p[0])),right=Math.max(pivot,...pts.map(p=>p[0]));
  const top=Math.min(d,...pts.map(p=>p[1])),bottom=Math.max(d+a,...pts.map(p=>p[1]));
  const k=Math.min(226/(right-left),162/(bottom-top));
  /** @param {V2} p @returns {V2} */
  const map=([x,y])=>[138+k*(x-(left+right)/2),102+k*(y-(top+bottom)/2)];
  /** @type {import("./plan.js").Plan} */
  const plan={width:276,height:204,texts:[],lines:[],fills:[],
    marks:{shapes:leaves.map(poly=>poly.map(map)),against:closed.map(poly=>poly.map(map))}};
  for (const block of blocks) {
    const pts=block.poly.map(map);
    if (pts.length===2) plan.lines.push({a:pts[0],b:pts[1],style:"wall"});
    else plan.fills.push({pts,kind:block.name==="case"?"wall":block.name==="return door"?"base":"tall"});
  }
  /** @param {number} deg */
  const arc=deg=>map([pivot-a*Math.cos(rad*deg),d+a*Math.sin(rad*deg)]);
  for (let i=0;i<theta;i+=5) plan.lines.push({a:arc(i),b:arc(Math.min(i+3,theta)),style:"window"});
  return plan;
}
