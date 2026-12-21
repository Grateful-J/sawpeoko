import { lazy, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "../components/Modal";
import { batchCode } from "../io/batch";
import { exactU, type Units } from "../nesting/format";
import { metres } from "./shape";
import type { CutLog, LogSheet } from "./record";
import type { Status } from "./status";
import type { ProgressProps } from "./ProgressSection";
import { exportedRun, inspectFolder } from "./run";
import { Registration } from "./Registration";
import { findShop } from "./phones";
import { ticketsOf } from "./tickets";
import { fetchFlags, toCheck as countToCheck, type Flags } from "./phoneFlags";
import "./ShopMode.css";

const Remnants = lazy(() => import("./Remnants"));
const PilotReview = lazy(() => import("./PilotReview"));
const Parts = lazy(() => import("./Parts"));
const Unload = lazy(() => import("./Unload"));
const Production = lazy(() => import("./Production"));
type Props = ProgressProps & { startLabels?: boolean; log: CutLog; status: Status; onConfirm: NonNullable<ProgressProps["onConfirm"]>; close: () => void };
const title = (s:LogSheet) => (s.kind==="board"?"Board":s.saw?"Track saw":"Sheet") + " #" + s.no;
const code = (s:LogSheet) => s.batch ? batchCode(s.batch) : "No ID";

function Verify({log}:{log:CutLog}) {
  const [result,set] = useState<string[]>([]);
  const [busy,wait] = useState(false);
  async function check(files:File[]) {
    wait(true);
    set([]);
    try {
      const {code,rows} = await inspectFolder(log,files);
      set(["Batch " + code, ...rows]);
    } catch(e) { set([e instanceof Error && !(e instanceof SyntaxError) ? e.message : "Check Batch.json and file access."]); }
    finally { wait(false); }
  }
  return <section><h3>Verify production folder</h3>
    <p>Choose one unzipped export. Files stay on this device. Keep original files separate from reviewed CAM edits.</p>
    <input aria-label="Production folder" type="file" multiple {...{webkitdirectory:""}} disabled={busy}
      onChange={e=>{void check(Array.from(e.target.files ?? [])); e.target.value="";}} />
    <p role="status">{busy ? "Checking files…" : result[0]}</p>
    {result.slice(1).map(row=><p key={row} className={row.endsWith(" · Original")?"":"err"}>{row}</p>)}
    <small>Original means identical bytes when checked. Review layout changes and cut status under Sheet plan.</small>
  </section>;
}

export function StockMap({sheet:s,highlight}:{sheet:LogSheet; highlight?:string}) {
  const [,w,l] = s.size;
  return <svg className="shop-map" role="img" aria-label={title(s)+" from above"} viewBox={[-l*.025,-l*.025,l*1.05,w+l*.05].join(" ")}>
    <rect width={l} height={w} fill="var(--panel)" />
    {s.parts.map(p=>{
      const [x,y,a,b]=p.at;
      return <g key={p.id}><rect x={x} y={y} width={a} height={b} stroke="currentColor" vectorEffect="non-scaling-stroke"
        fill={p.tag===highlight?"var(--accent)":"var(--bg)"}/>
        <text textAnchor="middle" x={x+a/2} y={y+b/2} dominantBaseline="central" fill="currentColor" fontSize={Math.min(l*.045,a/(p.tag.length+1),b*.7)}>{p.tag}</text></g>;
    })}
    <path d={"M0 "+w*.8+"V"+w+"H"+l*.16} stroke="var(--accent)" strokeWidth={l*.012} fill="none"/>
  </svg>;
}

function Setup({sheet:s, units}:{sheet:LogSheet;units:Units}) {
  const [t,w,l]=s.size.map(v=>exactU(metres(v),units));
  const cnc = !!s.file && !s.saw && s.kind==="sheet";
  return <div className="shop-split">
    <div><h3>{title(s)} · {s.stock}</h3>
      <div className="cuts-file">{s.file ?? "Hand work · no CNC file"}</div>
      <p>X {l} × Y {w} · {t} thick</p>
      <StockMap sheet={s}/>
      <b>↖ Front left · {s.run?.grain==="length" ? "Grain along X →" : "No stock grain specified"}</b>
      {s.run?.tools.length ? <p>Tool order · {s.run.tools.join(" → ")}</p> : null}
      {s.parts.map(p=><p key={p.id}><b>#{p.tag} {p.cab} · {p.name}</b><br/>{s.run?.labels.find(q=>q.tag===p.tag)?.face}</p>)}
    </div>
    {cnc && <Registration sheet={s}/>}
  </div>;
}

export default function ShopMode(p:Props) {
  const {log,status,close,onConfirm}=p;
  const [tab,setTab]=useState(p.startLabels ? "Parts & labels" : "Sheet plan");
  const [labelsOpened,keepLabels]=useState(!!p.startLabels);
  const [sending,wait]=useState(false);
  const main=useRef<HTMLElement>(null);
  // Phones report to the shop server, not to this file: ask it here, so a flagged piece shows on every tab.
  const [flags,setFlags]=useState<Flags|null>(null);
  const [reportsRequest,askReports]=useState(0);
  useEffect(()=>{
    const stop=new AbortController();
    void findShop().then(shop=>shop?.records ? fetchFlags(log.id,stop.signal) : null).then(found=>{ if(!stop.signal.aborted) setFlags(found); });
    return ()=>stop.abort();
  },[log.id]);
  const toCheck=useMemo(()=>countToCheck(flags,ticketsOf(log.sheets)),[flags,log.sheets]);
  function open(name:string) {
    if(name==="Parts & labels") keepLabels(true);
    setTab(name);
    if(main.current) main.current.scrollTop=0;
  }
  const [selectionRequest,selectSheet]=useState(0);
  const [selected,pick]=useState<number | undefined>(p.request?.sheet);
  const order=useMemo(()=>exportedRun(log),[log]);
  const ready = new Set(status.ready.map(r=>r.sheet.no));
  const next=order.find(s=>!s.cut);
  const last=[...status.cut].sort((a,b)=>b.cut!.localeCompare(a.cut!))[0];
  const current=log.sheets.find(s=>s.no===(log.interrupted ?? selected)) ?? next ?? last ?? log.sheets[0];
  const blocked=!!(p.competing || p.problem || p.busy || status.stale.length || status.questions.length || p.unplaced);
  const pause=(no?:number)=>onConfirm(log,{...log,interrupted:no,rev:log.rev+1,at:new Date().toISOString()});
  return <Modal label="Shop Mode" className="shop-mode cuts" onCancel={close}>
    <header><strong>{p.project || "Shop Mode"}</strong><span>{status.done.length} / {status.total} parts cut</span>
      {toCheck>0 && <button className="btn" disabled={sending} onClick={()=>{open("Parts & labels");askReports(n=>n+1);}}>Phone reports · {toCheck} to check</button>}
      {p.share && <button className="btn" disabled={sending} onClick={()=>{close();p.share?.();}}>Save to Home Assistant</button>}
      <button className="btn" onClick={()=>{close();p.onSave();}} disabled={sending || !p.dirty}>Save project</button>
      <button className="btn" onClick={close}>Close</button></header>
    <nav>{["Sheet plan","Parts & labels","Check parts","Assemble","Verify files","Pilot","Remnants"].map(t=><button key={t} className="btn" disabled={sending} aria-pressed={tab===t} onClick={()=>open(t)}>{t}</button>)}</nav>
    <main ref={main}>
    {blocked && <p className="cuts-stop" role="alert">Review layout, changes or conflicting marks in Progress before cutting.</p>}
    {log.interrupted && <div className="cuts-stop" role="alert">Interrupted #{log.interrupted}. Review stock and CAM before continuing. Never restart a partial sheet from this screen.
      <button className="btn" onClick={()=>pause()}>Reviewed · clear interruption</button></div>}
    {tab==="Sheet plan" && <>
      {last && <p>Last confirmed · {title(last)} · {code(last)} {last.run?.tools.at(-1) && " · Final tool in file "+last.run.tools.at(-1)}</p>}
      {!order.length && <p>Use the printed guide for this job. New CNC and Carbide Create exports include labels and sheet order by default.</p>}
      {order.length>0 && !next && <p>All recorded sheets confirmed. Check Progress for parts awaiting layout.</p>}
      {order.length>0 && <p>Match the batch and filename to your run sheet. Print the labels, then check each part as it comes off.</p>}
      {next && current!==next && <button className="btn" disabled={blocked || !!log.interrupted || !ready.has(next.no)} onClick={()=>pick(next.no)}>Back to next · Step {next.run!.step} · {title(next)}</button>}
      {order.length>0 && <select aria-label="Exported run" value={current?.no ?? ""} disabled={!!log.interrupted} onChange={e=>pick(Number(e.target.value))}>
        <option value="" disabled>Review a sheet</option>
        {order.map(s=><option key={s.no} value={s.no}>{code(s)} · Step {s.run!.step} · {title(s)} · {s.cut?"Confirmed":ready.has(s.no)?s.file ?? s.stock:"Do not cut"}</option>)}
      </select>}
      {current?.run && order.includes(current) && <section key={current.batch+"-"+current.no}>
        <h3 title={current.batch}>Batch {code(current)} · {current.cut?"Already confirmed":!ready.has(current.no)?"Do not cut":"Step "+current.run?.step}</h3>
        <button className="btn primary" onClick={()=>{pick(current.no);selectSheet(n=>n+1);open("Parts & labels");}}>Labels for {title(current)} · B1 Pro or PDF</button>
        <button className="btn" onClick={()=>{pick(current.no);open("Check parts");}}>Check parts after cutting</button>
        {!current.cut && ready.has(current.no) && !log.interrupted && <button className="btn" onClick={()=>pause(current.no)}>Mark interrupted</button>}
        <Setup sheet={current} units={p.units}/>
      </section>}
    </>}
    {/* Keep the printer connected while checking parts or looking at the sheet plan. */}
    {labelsOpened && <div hidden={tab!=="Parts & labels"}>
      <Parts request={selectionRequest} order={order} busy={sending} wait={wait} initial={current?.no} choose={pick} log={log} units={p.units} status={status} commit={onConfirm} book={p.phoneBook} flags={flags} onFlags={setFlags} reportsRequest={reportsRequest}/>
    </div>}
    {tab==="Remnants" && p.benchSource && <Remnants log={log} status={status} source={p.benchSource} commit={onConfirm} units={p.units}/>}
    {tab==="Pilot" && (!p.benchSource?.current || blocked || log.interrupted || status.cut.length || status.left.some(r=>r.sheet===null)
      ? <p>Track a fresh, complete uncut kitchen layout before importing.</p>
      : <PilotReview key={log.rev} bench={p.benchSource} log={log} commit={onConfirm} close={close}/>)}
    {tab==="Verify files" && <Verify log={log}/>}
    {tab==="Check parts" && <Unload choose={pick} log={log} status={status} initial={current?.no} commit={onConfirm}/>}
    {tab==="Assemble" && p.benchSource && <Production log={log} status={status} source={p.benchSource} commit={onConfirm}/>}
    </main>
  </Modal>;
}
