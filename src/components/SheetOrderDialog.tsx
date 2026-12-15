import { useEffect, useMemo, useState } from "react";
import type { KernelClient } from "../kernel/client";
import type { CutList, Item, Nesting, StockPiece } from "../kernel/types";
import { INCH as inch, orderGroups } from "../nesting/sheetOrder";
import { laminateNeeds, layLaminate, type LaminateStock } from "../cutlist/laminate";
import { field } from "../cutlist/csv";
import { unpack, type Kept } from "../../plugins/cabinet-generator/keep.js";
import { heightKind } from "../../plugins/cabinet-generator/project.js";
import type { Assembly } from "../lib/assembly";
import "./SheetOrderDialog.css";

type Owner = (item: Item) => string | null;
type Props = { assembly: (item:Item)=>Assembly|null; cabinets:()=>unknown; kernel: KernelClient | null; list: CutList | null; stock: LaminateStock | null; blocked: string | null; owner: Owner; close: () => void };
type Panel = { name: string; what: string; along: number; across: number; qty?: number };
type Drawing = { title: string; length: number; width: number; parts: { label: string; x: number; y: number; dx: number; dy: number }[] };
const EMPTY: Panel[] = [];
const num = (m: number) => Math.round(m / inch * 10000) / 10000;
const dims = (a: number,b: number) => `${num(a)} × ${num(b)}″`;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const mm = (m: number) => `${Math.round(m * 1e6) / 1000} mm`;

function download(drawings: Drawing[]) {
  const lines = [["Sheet","Part","X (in)","Y (in)","Along (in)","Across (in)"].join(",")];
  for (const s of drawings) for (const p of s.parts)
    lines.push([s.title,p.label,...[p.x,p.y,p.dx,p.dy].map(num)].map(field).join(","));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff",lines.join("\r\n")], {type:"text/csv;charset=utf-8"}));
  a.download = "sheet-order-layout.csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

function Layout({drawing:d}: {drawing: Drawing}) {
  const [open,setOpen] = useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{d.title} · {dims(d.width,d.length)} · {count(d.parts.length,"piece")}</summary>
    {open && <>
      <svg viewBox={`0 0 ${d.length} ${d.width}`} aria-label={d.title}>
        {d.parts.map((p,i)=><g key={i}>
          <title>{p.label} · {dims(p.dx,p.dy)}</title>
          <rect x={p.x} y={p.y} width={p.dx} height={p.dy}/>
          <text x={p.x+p.dx/2} y={p.y+p.dy/2} fontSize={Math.min(.042,p.dy*.65,p.dx*.45)}>{i+1}</text>
        </g>)}
      </svg>
      <table><thead><tr><th>#</th><th>Part</th><th>Blank along × across</th></tr></thead>
        <tbody>{d.parts.map((p,i)=><tr key={i}><td>{i+1}</td><td>{p.label}</td><td>{dims(p.dx,p.dy)}</td></tr>)}</tbody></table>
    </>}
  </details>;
}

function boards(parts: StockPiece[], owner: Owner): Drawing[] {
  return parts.map((s,i)=>({title:`${s.stock} ${i+1}`,width:s.width,length:s.length,
    parts:s.placements.map(p=>({...p,label:[owner(p.item),p.name].filter(Boolean).join(" · ")}))}));
}

/** Separate purchase scenario. The cabinet generator owns the finished dimensions.
 * Extra selections here reserve loose blanks without modifying the model. */
export function StockReport({sheets,owner,list,stock,faces=EMPTY,extra=EMPTY}: {
  sheets: StockPiece[]; owner: Owner; list: CutList; stock: LaminateStock | null; faces?: Panel[]; extra?: Panel[];
}) {
  const wood = useMemo(()=>orderGroups(sheets).map(g=>({...g,drawings:boards(g.parts,owner)})),[sheets,owner]);
  const [paint,setPaint] = useState(()=>new Set(faces.filter(f=>f.what==="Underside")));
  const [edges,setEdges] = useState(true);
  const [length,setLength] = useState(stock?.length ?? 96*inch);
  const [margin,setMargin] = useState((stock?.extra ?? .5*inch)/2);
  const [gap,setGap] = useState(stock?.kerf ?? .125*inch);
  const [rotate,setRotate] = useState(stock?.noGrain ?? false);
  const needs = useMemo(()=>laminateNeeds(list,false,owner),[list,owner]);
  const loose = useMemo(()=>{
    if (!stock) return [];
    const options = {...stock,length,kerf:gap,noGrain:rotate,extra:margin*2};
    const additions = [...paint,...(edges?extra:[])].map(p=>({...p,qty:p.qty??1,on:[{name:p.name,qty:p.qty??1}]}));
    const groups = needs.map(n=>({...n,needs:[...n.needs]}));
    if(additions.length) {
      const main = groups.find(l=>l.name===stock.name);
      if (main) main.needs.push(...additions);
      else groups.push({name:stock.name,thickness:0,needs:additions});
    }
    return groups.map(n=>layLaminate(n,options));
  },[stock,length,gap,margin,rotate,paint,edges,extra,needs]);
  const failed = loose.some(l=>l.error || l.tooBig.length);
  const covers = loose.flatMap(l=>l.sheets.map((s,i)=>({
    title:`${l.name} ${l.thickness ? mm(l.thickness)+" " : ""}· sheet ${i+1}`,width:l.stock.width,length:l.stock.length,
    parts:s.map(p=>({label:l.needs[p.need].what+" · "+l.needs[p.need].on.map(o=>o.name).join(", "), x:p.x,y:p.y,dx:p.w,dy:p.h}))
  })));
  return <>
    <p>4 × 8 ft supplier sheets · included cabinet parts only · no spares</p>
    <div className="order-cards">{wood.map(g=><article key={g.name}>
      <strong>{g.name}</strong><h3>{count(g.buy,"sheet")}</h3>
      <p>{count(g.qty,"piece")} · {(g.area/.3048**2).toFixed(2)} ft²</p>
      Split {g.split} for {count(g.halves,"CNC blank")} · keep {g.whole} whole
    </article>)}</div>
    <p>Each pair of CNC blanks shares one sheet after the splitting cut. Drawer boxes, backs, lumber and hardware stay on the regular shopping list. This estimate regroups the saved blank sizes. Rebuild for any thickness changes before fabrication.</p>
    {wood.map(g=><details key={g.name}><summary>{g.name} · layouts</summary>
      <p>Sizes and positions in inches. {Array.from(new Set(g.parts.map(s=>(s.saw?"Saw":"CNC")+" trim "+num(s.trim)+"″, gap "+num(s.kerf)+"″"))).join(" · ")}</p>
      {g.drawings.map(d=><Layout key={d.title} drawing={d}/>)}</details>)}
    <h4>Loose laminate</h4>
    {!stock ? <p>Set Laminate facing to sheets in Project setup and update the cabinets to count strips and faces.</p> : <>
      {!extra.length && list.rows.some(r=>r.included && r.bom?.some(b=>b.unit==="m" && b.item.startsWith("Edge banding,"))) &&
        <p role="alert">Roll banding is excluded. Apply the project’s sheet laminate to the cabinets to include loose edge strips.</p>}
      <div className="order-fields">
        <label>Sheet length
          <select value={length} onChange={e=>setLength(+e.target.value)}>{[...new Set([stock.length,96*inch,120*inch])].map(x=><option key={x} value={x}>{dims(stock.width,x)}</option>)}</select></label>
        <label>Extra per edge
          <select value={margin} onChange={e=>setMargin(+e.target.value)}>{[...new Set([stock.extra/2,inch/8,inch/4,inch/2])].map(x=><option key={x} value={x}>{num(x)}″</option>)}</select></label>
        <label>Between blanks
          <select value={gap} onChange={e=>setGap(+e.target.value)}>{[...new Set([stock.kerf,inch/4,inch*3/8,inch/2])].filter(x=>x>=stock.kerf).map(x=><option key={x} value={x}>{num(x)}″</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={rotate} onChange={e=>setRotate(e.target.checked)}/> Plain color, allow rotation</label>
      </div>
      {extra.length>0 && <label className="check"><input type="checkbox" checked={edges} onChange={e=>setEdges(e.target.checked)}/> Include edge strips, toe kicks and rail facing</label>}
      {faces.length>0 && <details open><summary>Paint visible faces · {paint.size} selected</summary>
        <p>Choose the sides that will show. Upper undersides start selected. Save actual changes on each cabinet in Edge banding. Existing laminate pieces are already included.</p>
        {[...new Set(faces.map(f=>f.name))].sort().map(name=><div className="order-faces" key={name}><span>{name}</span>
          {faces.filter(f=>f.name===name).map(f=><button className="btn" key={f.what} aria-pressed={paint.has(f)} title={dims(f.along,f.across)} onClick={()=>{
            const next=new Set(paint); if(next.has(f)) next.delete(f); else next.add(f); setPaint(next);
          }}>{f.what}</button>)}</div>)}
      </details>}
      {failed ? <p role="alert">{loose.map(l=>l.error || l.tooBig.map(i=>l.needs[i].what+" is too large. Choose a larger sheet.").join(" ")).join(" ")}</p> :
        <div aria-live="polite">{loose.map(l=><h3 key={l.name+l.thickness}>{count(l.sheets.length,"sheet")} · {l.name} · {count(l.sheets.flat().length,"blank")}</h3>)}
        {!loose.length && <p>No loose pieces selected.</p>}</div>}
      <p>Blank sizes include trim allowance once on each edge. Spacing is separate. Use the diagrams to measure and cut, then flush trim. The layout assumes usable factory edges.</p>
      {!failed && covers.map(d=><Layout key={d.title} drawing={d}/>)}
    </>}
    <button className="btn" disabled={failed} onClick={()=>download([...wood.flatMap(g=>g.drawings),...covers])}>Download layout CSV</button>
  </>;
}

// Only live assemblies, once each. Existing laminate stays in the model's BOM.
// Additional faces use the finished outside rectangle as a conservative blank.
export function paintOptions(list: CutList, assembly: Props["assembly"], raw: unknown) {
  const out: Panel[] = [];
  if (!raw || typeof raw !== "object") return out;
  const seen = new Set<number>();
  for (const row of list.rows) {
    if (!row.included || !row.qty || !row.sheet) continue;
    for (const o of row.occurrences) {
      const a = assembly(o.item);
      if (!a || seen.has(a.id)) continue;
      seen.add(a.id);
      const kept = (raw as Record<string,Kept>)["n"+a.id];
      const s = kept && unpack(kept,kept.m===1);
      if (!s || ![s.depth,s.width,s.height].every(x=>Number.isFinite(x)&&x>0)) continue;
      const name = a.name+" #"+a.id;
      if (s.endLeft==="none") out.push({name,what:"Left side",along:s.height,across:s.depth});
      if (s.endRight==="none") out.push({name,what:"Right side",along:s.height,across:s.depth});
      if (s.base==="none" && heightKind(s)==="wall" && !s.otr && !s.lamUnder) out.push({name,what:"Underside",along:s.width,across:s.depth});
    }
  }
  return out;
}

export default function SheetOrderDialog({kernel,list,stock,blocked,owner,close,assembly,cabinets}: Props) {
  const [rotate,setRotate] = useState(false);
  const faces = useMemo(()=>list && stock ? paintOptions(list,assembly,cabinets()) : [],[list,stock,assembly,cabinets]);
  const [result,setResult] = useState<{list: CutList; rotate:boolean; data?:Nesting; error?:string}>();
  const stop = blocked || (list?.visible_only ? "Show the full cut list first." : !kernel || !list ? "Open a cut list first." : null);
  useEffect(()=>{
    if(!kernel||!list||stop)return;
    let active=true;
    kernel.sheetOrder(rotate).then(data=>{if(active)setResult({list,rotate,data});},error=>{if(active)setResult({list,rotate,error:String(error)});});
    return ()=>{active=false;};
  },[kernel,list,rotate,stop]);
  const current = result?.list===list && result?.rotate===rotate ? result : null;
  return <section role="dialog" aria-label="Sheet order" className="name-dialog cam-dialog stock-dialog order-dialog" onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape")close();}}>
    <header><b>Sheet order</b><button className="btn" onClick={close} autoFocus>Close</button></header>
    <div className="cam-panel">
      <label className="check"><input type="checkbox" checked={rotate} onChange={e=>setRotate(e.target.checked)}/> Plain double-faced fronts, allow rotation</label>
      {stop || current?.error ? <p role="alert">{stop||current?.error}</p> : current?.data && list ?
        <StockReport faces={faces} sheets={current.data.pieces} owner={owner} list={list} stock={stock}/> : <p role="status">Nesting a copy of the kitchen…</p>}
    </div>
  </section>;
}
