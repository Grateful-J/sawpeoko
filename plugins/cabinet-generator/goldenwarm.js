// @ts-check
// LS7030. The listing and drawing dimensions are in docs/research/pulls-sources.md.
// Holes and the bent profile share one local coordinate system. x runs along the
// pull and z points out across the chosen edge. y=0 is the back of the front.
import { readPilot } from "./edgepilot.js";
/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./cabinet.js").Part} Part */
/** @typedef {import("./mesh.js").Hole} Hole */
/** @typedef {import("./mesh.js").V3} V3 */
/** @typedef {"top"|"bottom"|"left"|"right"} Side */
/** @typedef {{ x:number, y:number, z:number, side:Side }} Placement */
const HALF = .075, PITCH = .128;
const NAME = "Goldenwarm edge pull";
export const BRONZE = { name: "Champagne bronze · Goldenwarm", color: /** @type {[number,number,number,number]} */ ([197, 152, 94, 255]) };

/** @param {Side} side @param {number} u @param {number} v @returns {[number, number]} */
function turn(side, u, v) {
  if (side === "right") return [v, -u];
  if (side === "left") return [-v, u];
  return side === "bottom" ? [-u, -v] : [u, v];
}

/** Starting profile for display only, 1 mm stock with a rolled grip. The two
 * outline dimensions are 40 and 20 mm. No machining dimension comes from this.
 * @param {Placement} p @returns {Part} */
export function bronzePart(p) {
  const section = [[1,-19],[1,1],[-36,1],[-37.5,.6],[-38.6,-.5],[-39,-2],[-39,-5],[-38,-5],[-38,-2],[-37.4,-.6],[-36,0],[0,0],[0,-19]];
  const n = section.length;
  /** @type {V3[]} */
  const positions = [];
  for (const u of [-HALF, HALF]) for (const [y, z] of section) {
    const [dx,dz] = turn(p.side,u,z/1000);
    positions.push([dx, y/1000, dz]);
  }
  const ids = section.map((_,i) => i);
  const faces = [[ids.slice().reverse()], [ids.map(i=>i+n)], ...ids.map(i=>[[i,(i+1)%n,(i+1)%n+n,i+n]])];
  const at = /** @type {V3} */ ([p.x,p.y,p.z]);
  const blank = /** @type {V3} */ ([0,0,0]);
  for (let k=0;k<3;k++) {
    const lo = Math.min(...positions.map(a=>a[k]));
    at[k] += lo;
    for (const a of positions) a[k] -= lo;
    blank[k] = Math.max(...positions.map(a=>a[k]));
  }
  return { name: NAME, material: BRONZE.name, blank, copies:[{ at, name:NAME }],
    mesh:{ name:NAME, positions, faces, merge_coplanar:false }, grain:"none", bought:true };
}

/** @param {Sizes} s @param {V3} size @param {Side} side @param {"left"|"right"|undefined} hinge
 * @param {V3} at @param {Hole[]} holes @param {import("./handles.js").Grip[]} shown @param {string[][]} rows @param {string} who
 * @returns {import("./cabinet.js").BomItem[]} */
export function fitPull(s, size, side, hinge, at, holes, shown, rows, who) {
  const [w,t,h] = size;
  const pilot = readPilot(s);
  if (!pilot) throw Error("Enter Goldenwarm setback, pilot diameter and depth in Project setup.");
  const { edgeSetback: offset, edgeDiameter: dia, edgeDepth: depth } = pilot;
  // A cut floor within the 0.1 mm skin tolerance in src/nesting/machine.ts is lost.
  if (depth <= .0001 || depth >= t - .0001) throw Error(who + ": keep the Goldenwarm pilot more than 0.1 mm from both faces.");
  const vertical = side === "left" || side === "right";
  const pair = !hinge && s.drawerTwoAt > 0 && w >= s.drawerTwoAt - 1e-9;
  if ((vertical ? h : pair ? w/2 : w) < 2*HALF-1e-9)
    throw Error(who + ": allow 150 mm along the edge per Goldenwarm pull or choose another pull.");
  // Starting placement: 25 mm in from a door's free end, tall grip centered
  // 760 mm up. Center one on each drawer, or one over each half.
  const inset = Math.min(HALF+.025,w/2);
  const centers = vertical ? [Math.min(.760,h/2)] : hinge ? [hinge === "left" ? w-inset : inset] : pair ? [w/4,3*w/4] : [w/2];
  for (const center of centers) {
    const x = vertical ? (side === "right" ? w : 0) : center;
    const z = vertical ? center : (side === "top" ? h : 0);
    shown.push({ x:at[0]+x, y:at[1]+t, z:at[2]+z, side });
    if (!s.hardware) continue;
    for (const u of [-PITCH/2,PITCH/2]) {
      const [dx,dz] = turn(side,u,-offset);
      const a=x+dx, b=z+dz, r=dia/2;
      if (Math.min(a,w-a,b,h-b) <= r || holes.some(o=>o.axis===1 && Math.hypot(a-o.center[0],b-o.center[1]) <= r+o.radius))
        throw Error(who + ": a Goldenwarm pilot crosses an edge or hinge hole. Change the front or pull.");
      holes.push({axis:1, at:t, inward:-1, center:[a,b], radius:r, depth});
    }
    rows.push([who, `Goldenwarm · back · 128 mm centers · ${+(offset*1000).toFixed(4)} mm from ${side} · centered ${+(center*1000).toFixed(4)} mm from ${vertical?"bottom":"left"}`, `${+(dia*1000).toFixed(4)} mm`, `${+(depth*1000).toFixed(4)} mm blind`, "CNC"]);
  }
  return [{item:"Pull, Goldenwarm 5 in finger edge · champagne bronze · 128 mm centers (10-pack)", qty:centers.length, unit:"each"}];
}
