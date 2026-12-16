// Length is machine X. Placement Y is measured down from the back edge.
// The kernel sizes each blank before the DXF writer reflects Y at the front.
import type { Nesting, StockPiece } from "../kernel/types";

export const routerBlanks = (n: Nesting) => n.pieces.filter(p=>p.kind==="sheet" && !p.saw);
export function blankStats(n: Nesting) {
  const b=n.settings.blank, pieces=routerBlanks(n);
  if (!b || !pieces.length) return null;
  const short=pieces.filter(p=>Math.abs((b.x?p.length:p.width)-b.size)<1e-9);
  const required=pieces.map(p=>Math.max(...p.placements.map(q=>b.x?q.x+q.dx:q.y+q.dy))+p.trim).sort((a,c)=>a-c);
  const groups=new Map<string,StockPiece[]>();
  for (const p of pieces) {
    const key=JSON.stringify([p.stock,p.length,p.width,p.thickness]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(p);
  }
  return {
    pieces, groups:[...groups.values()], short:short.length, percent:Math.floor(100*short.length/pieces.length),
    p90:required[Math.ceil(required.length*.9)-1], saw:n.pieces.filter(p=>p.saw).length,
    reserve:Math.min(...pieces.map(p=>p.trim)), unplaced:n.unplaced.length,
  };
}

/** Expand the whole rectangle, including voids, by the largest cutter
 * envelope plus setup error. Keep hardware outside every expanded rectangle. */
export function excluded(p:StockPiece,bit:number,error:number) {
  const extra=Math.max(bit,p.kerf/2)+error;
  return p.placements.map(q=>({x:q.x-extra,y:q.y-extra,w:q.dx+2*extra,h:q.dy+2*extra}));
}
