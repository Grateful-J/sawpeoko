import type { CutList, Nesting } from "../kernel/types";
import { sha256Hex } from "../lib/sha256";
import type { Shape, Ring, Cuts } from "./shape";
import { itemKey } from "./nestLeft";
import { readLog, type CutLog, type LogPart, type LogSheet } from "./record";

// Fixed at tracking time, including edge treatment, attached hardware and grain.
// No credit for a partial glue-up, grain-matched group, or unknown machining.
export function stampParts(sheets:LogSheet[], n:Nesting, list:CutList) {
  const rows=new Map(list.rows.flatMap(r=>r.occurrences.map(o=>[itemKey(o.item),r] as const)));
  for(const [i,s] of sheets.entries()) for(const [j,p] of s.parts.entries()) {
    const q=n.pieces[i].placements[j], row=rows.get(itemKey(q.item));
    if(!row || !row.included || row.stretched || row.not_solid || row.together || q.together || q.strip || p.shape.u || !p.cab) continue;
    p.proof=sha256Hex(JSON.stringify([row.bom??[],row.grain,q.grain,n.pieces[i].grain,row.nominal??null]));
  }
}

// Compare the stored hundredths exactly. A half turn is valid, a reflection
// is not. Keep ring adjacency while ignoring start vertex and winding.
function canonical(shape:Shape, turn:boolean) {
  const [,w,l]=shape.s;
  const point=(x:number,y:number)=>turn?[l-x,w-y]:[x,y];
  function loop(r:Ring) {
    const points:string[]=[];
    for(let i=0;i<r.length;i+=2) points.push(point(r[i],r[i+1]).join(","));
    const first=points.indexOf([...points].sort()[0]);
    const ordered=points.slice(first).concat(points.slice(0,first));
    return [ordered.join("|"),[ordered[0],...ordered.slice(1).reverse()].join("|")].sort()[0];
  }
  function cuts(c?:Cuts) {
    return [c?.h?.map(([x,y,d,z])=>[...point(x,y),d,z].join(",")).sort(),
      c?.p?.map(p=>p.d+"@"+loop(p.r)).sort()];
  }
  return JSON.stringify([cuts(shape),cuts(shape.f),shape.o && loop(shape.o),shape.c?.map(loop).sort()]);
}
const signature=(s:LogSheet,p:LogPart)=>JSON.stringify([s.kind,s.stock,s.material,s.size[0],p.cab,p.name,p.material,p.proof,p.shape.s,[canonical(p.shape,false),canonical(p.shape,true)].sort()[0]]);

// Only bring a finished pilot into a fresh, uncut layout. There is no safe
// way to mark even one existing shared kitchen sheet complete by association.
export function importPilot(destination:CutLog, source:CutLog, now:Date):CutLog {
  const to=readLog(destination), from=readLog(source);
  if(!to || !from || to.id===from.id || to.interrupted || from.interrupted || !from.sheets.length ||
     to.sheets.some(s=>s.cut) || from.sheets.some(s=>!s.cut || !s.batch || !s.parts.length))
    throw new Error("Choose a different, fully confirmed indexed pilot and a fresh uncut project.");
  const available=new Map<string,LogPart[]>();
  const kits=new Map<string,Set<string>>();
  for(const s of to.sheets) for(const p of s.parts) {
    if(p.cab && p.shop) {
      const ids=kits.get(p.cab) ?? new Set<string>();
      kits.set(p.cab,ids.add(p.shop.kit));
    }
    if(p.bad || p.was || p.shape.u || !p.proof) continue;
    const key=signature(s,p);
    const matches=available.get(key) ?? [];
    matches.push(p);
    available.set(key,matches);
  }
  const sheets=from.sheets.map(s=>{
    const parts=s.parts.map(p=>{
      const match=available.get(signature(s,p))?.shift();
      if(!match || !p.cab || !p.proof || p.shape.u || p.bad || p.was || p.originalTag || !s.stock || (kits.get(p.cab)?.size ?? 0)>1)
        throw new Error("Check "+(p.cab ?? "")+" "+p.name+" #"+p.tag+". Need an unused exact match, confirmed good with known stock and machining.");
      return {...p,shop:match.shop,originalTag:p.tag,tag:match.tag,id:s.no+":"+match.tag};
    });
    const {file:_file,run:_run,min:_min,...history}=s;
    return {...history,parts};
  });
  const next=readLog({...to,rev:to.rev+1,at:now.toISOString(),top:Math.max(to.top,from.top),sheets});
  if(!next) throw new Error("Cannot match these labels. Check the two projects.");
  return next;
}
