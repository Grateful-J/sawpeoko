import { useState } from "react";
import { exactU, type Units } from "../nesting/format";
import { readRemnants, type Remnant, type CutLog } from "./record";
import { metres } from "./shape";
import type { Status, Want } from "./status";
import type { BenchSource } from "./useCuts";
import { itemKey } from "./nestLeft";

// A shortlist to inspect on the rack. No kerf, trim or fixture clearance
// inferred here. Never create stock or toolpaths from a bounding box.
export function candidate(r:Remnant,w:Want,grain?:string) {
  const [t,y,x]=w.shape.s;
  if(r.used || !grain || w.shape.u || w.strip || r.material!==w.material || t!==r.size[0]) return false;
  const [ ,width,length]=r.size;
  return ((grain==="none" || grain===r.grain) && x<=length && y<=width) ||
    ((grain==="none" || (r.grain!=="none" && grain!==r.grain)) && x<=width && y<=length);
}

type Props={log:CutLog;status:Status;source:BenchSource;units:Units;commit:(was:CutLog,next:CutLog)=>void};
export default function Remnants({log,status,source,units,commit}:Props) {
  const [message,say]=useState("");
  const [inches,setInches]=useState(true);
  const pieces=log.remnants ?? [];
  const materials=[...new Set(source.wants.flatMap(w=>w.material?[w.material]:[]))].sort();
  const grain=new Map(source.list.rows.flatMap(r=>r.together ? [] : r.occurrences.map(o=>[itemKey(o.item),r.grain] as const)));
  const queue=status.left.filter(r=>r.sheet===null).map(r=>r.want);
  const save=(remnants:Remnant[])=>{
    commit(log,{...log,rev:log.rev+1,at:new Date().toISOString(),remnants});
    say("Updated. Save the project to keep this inventory.");
  };
  return <section>
    <h3>Remnants · {pieces.filter(r=>!r.used).length} available</h3>
    <p>Measure a clean, rectangular usable area. Mark the physical piece with the same ID.</p>
    <form className="shop-stock" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const value=(k:string)=>String(data.get(k)??"").trim();
      const size=["Thickness","Width","Length"].map(k=>/^\d*\.?\d+$/.test(value(k)) ? Math.round(Number(value(k))*(inches?2540:100)) : 0);
      try {
        const rows=readRemnants([...pieces,{id:value("ID"),material:value("Material"),location:value("Rack"),grain:value("Grain"),note:value("Notes"),used:false,size}]);
        save(rows);
        e.currentTarget.reset();
      } catch { say("Use a unique ID and positive measured dimensions. Check material, grain and rack."); }
    }}>
      <label>ID <input name="ID" required maxLength={40}/></label>
      <label>Material <select name="Material" required><option value="">Choose finish</option>{materials.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Units <select value={inches?"in":"mm"} onChange={e=>setInches(e.target.value==="in")}><option>in</option><option>mm</option></select></label>
      {["Thickness","Width","Length"].map(k=><label key={k+inches}>{k} <input name={k} required inputMode="decimal"/></label>)}
      <label>Grain <select name="Grain" required><option value="">Choose</option><option>length</option><option>width</option><option>none</option></select></label>
      <label>Rack <input name="Rack" maxLength={60} required/></label>
      <label>Notes <input name="Notes" placeholder="Defects or old cuts" maxLength={160}/></label>
      <button className="btn primary">Add remnant</button>
    </form>
    <p role="status">{message}</p>
    <p>Possible recuts compare material, thickness, grain and part size only. Check clearances, trim, saw loss and defects before using Stock. No files change here.</p>
    {pieces.map(r=>{
      const matches=queue.filter(w=>candidate(r,w,grain.get(itemKey(w.item))));
      const [t,w,l]=r.size.map(v=>exactU(metres(v),units));
      return <article className="cuts-now" key={r.id}>
        <b>{r.id} · {r.location} · {r.used?"Consumed":"Available"}</b>
        <p>{r.material} · {l} × {w} · {t} thick · Grain {r.grain}</p>
        {r.note && <p>{r.note}</p>}
        {matches.map(m=><p key={m.tag}>Check #{m.tag} · {m.cab} {m.name}</p>)}
        <button className="btn" onClick={()=>save(pieces.map(p=>p===r?{...r,used:!r.used}:p))}>{r.used?"Return to stock":"Mark consumed"}</button>
      </article>;
    })}
  </section>;
}
