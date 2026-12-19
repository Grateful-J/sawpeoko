import { useMemo, useState } from "react";
import { CompareProgress } from "./CompareProgress";
import { recordPlan, type CutLog } from "./record";
import { assemblyIndex } from "../lib/assembly";
import { assignIds } from "./tickets";
import type { BenchSource } from "./useCuts";
import { importPilot, stampParts } from "./pilot";
import { batchCode } from "../io/batch";

type Props = { bench:BenchSource; log:CutLog; commit:(was:CutLog,next:CutLog)=>void; close:()=>void };
function Review({bench,log,commit,close,source}:Props & {source:CutLog}) {
  const [confirmed,check]=useState<string[]>([]);
  const [retire,agree]=useState(false);
  const result=useMemo(()=>{
    try {
      // Re-read the whole current kitchen, including BOM edits since tracking.
      const {n,info}=bench.current!;
      const live=recordPlan(log,n,{...info,now:new Date(),newId:()=>crypto.randomUUID(),assign:(sheets,previous)=>{
        stampParts(sheets,n,bench.list);
        assignIds(sheets,previous,n,assemblyIndex(bench.graph));
      }});
      return importPilot({...live,top:Math.max(log.top,live.top),rev:log.rev},source,new Date());
    } catch(e) { return e instanceof Error ? e.message : "Cannot verify these pieces."; }
  },[log,source,bench]);
  if(typeof result==="string") return <p role="alert">{result}</p>;
  const parts=result.sheets.flatMap(s=>s.parts.map(p=>({s,p})));
  return <div className="shop-checks">
    <p>Match each physical piece and its old label, material, grain, hardware and fit. Apply the new kitchen tag shown on the right.</p>
    {parts.map(({s,p})=><label key={p.id}><input type="checkbox" checked={confirmed.includes(p.id)}
      onChange={e=>check(e.target.checked?[...confirmed,p.id]:confirmed.filter(id=>id!==p.id))}/>
      {batchCode(s.batch!)} · {s.kind==="board"?"B":"S"}{s.no} #{p.originalTag} · {p.cab} {p.name} · {p.material ?? s.stock} → #{p.tag}</label>)}
    <label><input type="checkbox" checked={retire} onChange={e=>agree(e.target.checked)}/>
      All kitchen sheets are untouched. Retire every pending kitchen file and layout.</label>
    <button className="btn primary" disabled={!retire || confirmed.length!==parts.length}
      onClick={()=>{commit(log,result);close();}}>Import {parts.length} pieces</button>
    <p>Save the project, then choose Lay out everything left and export new files. Never skip a shared sheet.</p>
  </div>;
}

export default function Pilot(props:Props) {
  return <section><h3>Import completed pilot</h3>
    <p>Start from a fresh tracked kitchen layout. Keep a backup. Choose the separate, saved test project with every sheet confirmed and indexed.</p>
    <CompareProgress log={props.log} review={source=><Review {...props} key={source.id} source={source}/>}/>
  </section>;
}
