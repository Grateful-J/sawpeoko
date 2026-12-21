// @ts-check
// Resolve the check's model ids against the current snapshot only. A finding
// can point to a room object with no selectable component (a wall, for example).
import { applianceBox, at, footprint, halfPieces, membership, runRect, seg } from "./room.js";
/** @typedef {import("./room.js").Finding} Finding */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */

/** @param {Finding[]} findings @param {number} index */
export function problemAt(findings,index) {
  const errors = findings.filter(f=>f.tone==="error");
  if (!errors.length) return null;
  const n = Math.min(errors.length-1,Math.max(0,index));
  const issue = errors[n];
  return {errors,issue,n,original:findings.indexOf(issue)};
}

/** How many of the check's lines the panel shows before its "Show more" button. */
export const LINES = 12;

/** The check's lines as the panel shows them, each with its place in the whole list (its buttons are named by it): as they come while they all
 * fit, else what is wrong first, so a note about a gap never pushes a warning out of sight. `more`: how many are behind the button.
 * @param {Finding[]} findings @param {boolean} all @returns {{ lines: { f: Finding, k: number }[], more: number }} */
export function shown(findings,all) {
  const lines = findings.map((f,k)=>({f,k}));
  if (lines.length<=LINES) return {lines,more:0};
  const worst = {error:0,warning:1,info:2};
  lines.sort((a,b)=>worst[a.f.tone]-worst[b.f.tone] || a.k-b.k);
  return {lines:all?lines:lines.slice(0,LINES),more:lines.length-LINES};
}

/** @param {Room} room @param {Cab[]} cabs @param {Finding} issue */
export function locate(room,cabs,issue) {
  const {spot={},fix} = issue;
  const ids = new Set(spot.cabs ?? fix?.cabs ?? []);
  if (fix?.cab != null) ids.add(fix.cab);
  const runs = spot.runs ?? (fix?.run && !ids.size ? [fix.run] : []);
  const shapes = [...(spot.zone ?? [])];
  const against = [...(spot.against ?? [])];
  if (runs.length) {
    const {byRun} = membership(room,cabs);
    for (const r of room.runs) if (runs.includes(r.id)) {
      shapes.push(runRect(room,r));
      for (const m of byRun.get(r.id) ?? []) ids.add(m.cab.id);
    }
  }
  if (spot.half!=null) {
    const h=halfPieces(room).find(x=>x.half===spot.half);
    if (h) against.push(h.poly);
  }
  const selected = cabs.filter(c=>ids.has(c.id));
  for (const c of selected) shapes.push(footprint(c).corners);
  const a = room.appliances?.find(x=>x.id===spot.appliance);
  const box = a && applianceBox(room,a);
  if (box) (shapes.length ? against : shapes).push(box.box.poly);
  for (const o of room.openings) if (spot.openings?.includes(o.id)) {
    const g = seg(room.walls,o.wall);
    (shapes.length ? against : shapes).push([at(g,o.from),at(g,o.to)]);
  }
  return {ids:selected.map(c=>c.id),shapes,against};
}

/** Orthographic intersection of a cabinet with an opening along the same wall.
 * @param {NonNullable<import("./room.js").Spot["elevation"]>} elevation */
export function overlapSize({cab,hole}) {
  return {
    width:Math.min(cab[1],hole[1])-Math.max(cab[0],hole[0]),
    height:Math.min(cab[3],hole[3])-Math.max(cab[2],hole[2])
  };
}
