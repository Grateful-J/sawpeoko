// @ts-check
// Shared assembly geometry for the room and review. These are finished
// preview outlines, with illustrative seams, never machining dimensions.
import { skin } from "./cornerstorage.js";
import { rect } from "./solidplate.js";
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {import("./room.js").V2} V2 */

/** @param {Corner} c @param {NonNullable<Corner["wrap"]>} w */
export function upperParts(c,w) {
  const t=skin(c,w), d=c.depth, r=c.reach, q=w.reach, front=d-t;
  const pitch=(c.height-t)/w.levels.length;
  /** @param {number} inset @returns {V2[]} */
  const deck=inset=>[[inset,inset],[r-inset,inset],[r-inset,front],[front,front],[front,q-inset],[inset,q-inset]];
  const backs=[rect(0,r,0,t),rect(0,t,t,q)];
  const ends=[rect(r-t,r,t,front),rect(t,front,q-t,q)];
  const joint=Math.min(r,q);
  // A full-height divider replaces the shelf strip directly under the
  // end of the carrier. The other shelf starts on the far side of the seam.
  const divider=w.divider ? (r>q ? rect(joint-t,joint,t,front) : rect(t,front,joint-t,joint)) : null;
  /** @returns {V2[][]} */
  function shelves() {
    if (!divider) return [deck(t)];
    const inner=deck(t).map(([u,v])=>/** @type {V2} */ ([Math.min(u,joint-t),Math.min(v,joint-t)]));
    return [inner,r>q ? rect(joint,r-t,t,front) : rect(t,front,joint,q-t)];
  }
  const arms=()=>[r,q].map((length,i)=>{
    const stops=length-joint>4*t ? [d,joint,(joint+length)/2,length] : [d,length];
    const doors=stops.slice(1).map((end,k)=>{
      const a=stops[k]+t/12, b=end-t/12;
      return {width:b-a,poly:i ? rect(front,d,a,b) : rect(a,b,front,d)};
    });
    return {wall:i ? c.other : c.wall, pivot:stops[1], doors};
  });
  return {t,front,pitch,deck,backs,ends,arms,divider,shelves};
}
