import {useState} from "react";
import {blankStats, excluded, routerBlanks} from "../nesting/blanks";
import type {KernelOp, Nesting} from "../kernel/types";
import {routerSheetProblems} from "../nesting/cnc";
import {exactU, type Units} from "../nesting/format";

export function BlankBatch({n,units}:{n:Nesting;units:Units}) {
  const [selected,pick]=useState(0);
  const b=n.settings.blank, stats=blankStats(n);
  if (!b || !stats) return null;
  if (routerSheetProblems(n,units).length) return <p role="alert">Check X and Y for assigned stock before batching.</p>;
  const {pieces,groups,short,percent,p90,saw,unplaced}=stats;
  const fmt=(m:number)=>exactU(m,units);
  const sheet=pieces.find(p=>p.index===selected) ?? pieces[0];
  const waste=excluded(sheet,b.bit,b.error);
  const corner=Math.min(...waste.map(r=>Math.max(sheet.length-r.x-r.w, sheet.width-r.y-r.h)));
  const metric=fmt(1).endsWith("mm");
  // A size for consideration must never be rounded down.
  const step=metric ? .001 : .0254/16;
  const next=Math.ceil(p90/step-1e-9)*step;
  const high=Math.max(...pieces.map(p=>b.x?p.length:p.width));
  const axis=b.x?"X":"Y";
  return <div className="blank-batch" style={{fontSize:13,overflowWrap:"anywhere",paddingBlock:8}}>
    <b>{short} of {pieces.length} CNC blanks at {axis} {fmt(b.size)} · {percent}%</b>
    <p>{pieces.length-short} other sizes · {saw} track saw sheets · {unplaced} unplaced</p>
    {unplaced || n.visible_only ? <p role="alert">Resolve unplaced parts and show the whole model before batching.</p> : null}
    {percent<90 && next>b.size && next<high && <p>90% of this layout fits within {axis} {fmt(next)}. Preview that size before changing stock.</p>}
    <details>
      <summary>Batch by stock and job number</summary>
      <p>Match X × Y to the file. Allow for saw kerf before splitting. Two 48 in blanks cannot come from 96 in with a saw cut.</p>
      {groups.map(group=><p key={group[0].index}>
        <b>{group.length} × {fmt(group[0].length)} X · {fmt(group[0].width)} Y</b><br/>
        {group[0].stock} · {fmt(group[0].thickness)} thick<br/>
        Jobs {group.map(p=>"#"+p.index).join(", ")}
      </p>)}
    </details>
    <details>
      <summary>Review hold-down space</summary>
      <label>Router job <select aria-label="Hold-down job" value={sheet.index} onChange={e=>pick(+e.target.value)}>
        {pieces.map(p=><option key={p.index} value={p.index}>#{p.index} · {fmt(p.length)} X × {fmt(p.width)} Y</option>)}
      </select></label>
      <svg role="img" aria-label="Stock seen from above. Shaded areas exclude hardware" viewBox={`0 0 ${sheet.length} ${sheet.width}`} style={{width:"100%",maxHeight:300,display:"block",marginBlock:8}}>
        <rect width={sheet.length} height={sheet.width} fill="#fff9eb" stroke="#917644" strokeWidth=".004"/>
        {waste.map((r,i)=><rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="#b95a40"/>)}
        {sheet.placements.map(q=><rect key={q.tag} x={q.x} y={q.y} width={q.dx} height={q.dy} fill="#525e67"/>)}
        <rect x={sheet.length-corner} y={sheet.width-corner} width={corner} height={corner} fill="none" stroke="#60499a" strokeWidth=".005"/>
      </svg>
      <p>Front-right square outside the shaded area · {fmt(Math.floor(corner/step)*step)} per side. Verify the entire Sweepy path and BitSetter clearance separately.</p>
      <p>Lower left is zero. Keep hardware out of gray parts and red clearance. The light area is waste to inspect. No screw or clamp position is verified.</p>
      <p>Each edge reserves {fmt(sheet.trim)} including a {fmt(b.band)} hold-down band, {fmt(b.error)} placement error and cutter clearance. Check tracks, inserts, screw depth, BitSetter, clamps, holder, dust shoe, rapid moves and flips on your machine.</p>
    </details>
  </div>;
}

export function BlankPreview({kernel,op,units,current}:{kernel:{blankPreview?(op:KernelOp):Promise<Nesting>};op:KernelOp;units:Units;current:Nesting|null}) {
  const key=JSON.stringify(op);
  const [result,set]=useState<{key:string;data?:Nesting;error?:string}>();
  if (!kernel.blankPreview) return null;
  const r=result?.key===key?result:null;
  return <>
    <button type="button" className="btn" disabled={!!r && !r.data && !r.error} onClick={async e=>{
      const invalid=e.currentTarget.closest("section")?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
      if (invalid) return invalid.focus();
      set({key});
      try {set({key,data:await kernel.blankPreview!(op)});}
      catch {set({key,error:"Couldn’t preview these blanks. Check stock sizes."});}
    }}>{r && !r.data && !r.error?"Nesting…":"Preview batch before applying"}</button>
    {r?.error && <p role="alert">{r.error}</p>}
    {r?.data && <>
      <p>Preview only · {current && !current.visible_only ? "Current job uses "+routerBlanks(current).length+" CNC blanks. ":""}Apply and check the final job numbers before trimming.</p>
      {routerBlanks(r.data).length ? <BlankBatch n={r.data} units={units}/> : <p>No router blanks. Check stock and unplaced parts.</p>}
    </>}
  </>;
}
