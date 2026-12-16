// @ts-check
// Wall distances and gaps inside base runs are different measurements.
// A base run may have been shortened all the way back to its first cabinet.
import { applianceRunSpans, cornerAt, runEnds, seg, spansLeft, MIN_RUN, TOL, wallName } from "./room.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {[number,number]} Span */
/** @param {Room} room @param {Map<string,{t0:number,t1:number}[]>} byRun */
export function baseSpaces(room,byRun) {
  /** @type {Map<number,Span[]>} */
  const onWall = new Map();
  const gaps = [], corners = [];
  for (const r of room.runs) {
    if (r.kind !== "base") continue;
    const {length,forward} = runEnds(room,r);
    const taken = applianceRunSpans(room,r);
    for (const m of byRun.get(r.id) ?? []) taken.push([m.t0,m.t1]);
    if (!taken.length) continue;
    for (const [a,b] of spansLeft(length,taken)) {
      const side = a<TOL ? "left" : b>length-TOL ? "right" : "inside";
      gaps.push({run:r.id,side,width:b-a,from:a});
    }
    if (typeof r.wall !== "number") continue;
    const all = onWall.get(r.wall) ?? [];
    for (const [a,b] of taken) all.push(forward ? [r.from+a,r.from+b] : [r.to-b,r.to-a]);
    onWall.set(r.wall,all);
  }
  // Only report paired setbacks with a real base or appliance along each wall.
  /** @param {number} wall @param {import("./room.js").V2} p */
  function setback(wall,p) {
    const g = seg(room.walls,wall);
    const start = Math.hypot(g.a[0]-p[0],g.a[1]-p[1])<=TOL;
    const d = Math.min(...(onWall.get(wall) ?? []).map(([a,b])=>start ? a : g.len-b));
    if (!Number.isFinite(d) || d<=TOL) return 0;
    if (room.openings.some(o=>o.wall===wall && o.kind!=="window" && (start ? o.from : g.len-o.to)<d)) return 0;
    return d;
  }
  for (const wall of onWall.keys()) for (const right of [false,true]) {
    const c = cornerAt(room.walls,wall,right);
    if (!c || wall>=c.other) continue;
    const p = c.point(0,0);
    const a = setback(wall,p), b = setback(c.other,p);
    if (a && b) corners.push({wall,other:c.other,a,b});
  }
  return {gaps,corners};
}

/** @param {ReturnType<typeof baseSpaces>} spaces @param {(m:number)=>string} fmt */
export function spaceRows(spaces,fmt) {
  return [
    ...spaces.corners.flatMap(c=>[
      ["Wall "+wallName(c.wall)+" at "+wallName(c.other),fmt(c.a),"Check support"],
      ["Wall "+wallName(c.other)+" at "+wallName(c.wall),fmt(c.b),"Check support"]
    ]),
    ...spaces.gaps.map(g=>[g.run+" · "+g.side,fmt(g.width),g.side==="inside" ? "At "+fmt(g.from) : g.width>=MIN_RUN-TOL ? "Check support" : "Check filler"])
  ];
}
