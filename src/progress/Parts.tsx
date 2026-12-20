import { lazy, useEffect, useMemo, useState } from "react";
import { Deferred } from "../components/Deferred";
import { saveFile } from "../io/files";
import { type Units } from "../nesting/format";
import { labelName, findTickets, ticketsOf, type Ticket } from "./tickets";
import { bookFits, findShop, guessPhone, phoneAddress, phoneLink, sendToPhones, type MakeBook, type Shop } from "./phones";
import { batchCode } from "../io/batch";
import type { CutLog, LogSheet } from "./record";
import type { Status } from "./status";

const B1Printer = lazy(() => import("./B1Printer"));

const PhoneReports = lazy(() => import("./PhoneReports"));

type Props = {request:number; busy:boolean; wait:(value:boolean)=>void; order:LogSheet[]; initial?:number; choose:(no:number)=>void; log:CutLog; units:Units; status:Status; commit:(was:CutLog, next:CutLog)=>void; book?:MakeBook};

export default function Parts({request,busy,wait,order,initial,choose,log,units,status,commit,book}:Props) {
  const [reports,showReports]=useState(false);
  const [query,search]=useState("");
  const [scope,select]=useState(initial ? String(initial) : "");
  const [batch,setBatch]=useState(()=>log.sheets.find(s=>s.no===initial)?.batch ?? "");
  const [message,say]=useState("");
  const [printer,showPrinter]=useState(true);
  // A new selection on the plan or check list follows us back to the printer.
  const [previous,setPrevious]=useState({initial,request});
  if(previous.initial!==initial || previous.request!==request) {
    setPrevious({initial,request});
    setBatch(log.sheets.find(s=>s.no===initial)?.batch ?? "");
    select(initial ? String(initial) : "");
    search("");
    say("");
  }
  // Served by the shop server (Home Assistant): the job's parts can go to phones.
  const [shop,setShop]=useState<Shop|null>(null);
  const [phone,setPhone]=useState("");
  const [sent,setSent]=useState<{log:CutLog;address:string}|null>(null);
  useEffect(()=>{
    let live=true;
    void findShop().then(found=>{
      if(!live || !found) return;
      setShop(found);
      setPhone(found.phone ?? (found.fixed ? "" : guessPhone(location.hostname)));
    });
    return ()=>{live=false;};
  },[]);
  // Keep every physical piece searchable, even older sheets without a saved step.
  const sheets=useMemo(()=>{
    const ordered=new Set(order);
    return [...order,...log.sheets.filter(s=>!ordered.has(s))];
  },[order,log.sheets]);
  const batches=useMemo(()=>[...new Set(sheets.map(s=>s.batch).filter((b): b is string=>!!b))],[sheets]);
  const run=useMemo(()=>sheets.filter(s=>!batch || s.batch===batch),[sheets,batch]);
  const tickets=useMemo(()=>ticketsOf(sheets),[sheets]);
  const rows=useMemo(()=>findTickets(log,query,tickets).filter(t=>(!batch || t.s.batch===batch) && (!scope || String(t.s.no)===scope)),[log,query,tickets,scope,batch]);
  const stale=useMemo(()=>new Set(status.stale.map(r=>r.sheet.no)),[status.stale]);
  const questions=useMemo(()=>new Set(status.questions.map(q=>q.part.id)),[status.questions]);
  const printable=(t:Ticket)=>!log.interrupted && !!t.scan && !t.p.bad && !t.p.was && !stale.has(t.s.no) && !questions.has(t.p.id);
  const labels=rows.filter(printable);
  const stateOf=({s,p}:Ticket)=>p.bad?"Failed":p.was?"Reassigned":questions.has(p.id)?"Check piece":log.interrupted || stale.has(s.no)?"Do not cut":s.cut?"Confirmed":"Planned";
  // A saved server address does not mean this revision was sent.
  const linked=sent?.log===log && sent.address===phoneAddress(phone) ? sent.address : null;
  async function print(selected:Ticket[]) {
    wait(true);
    say("");
    try {
      const {ticketPdf}=await import("./ticketPdf");
      const link=linked ? (scan:string)=>phoneLink(linked,scan) : undefined;
      const result=await saveFile(labelName(selected)+".pdf",ticketPdf(selected,units,link),{description:"Shop labels",mime:"application/pdf",extensions:[".pdf"]});
      if(result) say("Saved "+selected.length+" labels"+(link ? ", each opening its card on a phone" : "")+". Check one on plain paper first.");
    } catch { say("Could not save shop labels. Check the batch and try again."); }
    finally { wait(false); }
  }
  async function send() {
    setSent(null);
    wait(true);
    say("");
    try {
      // The steps go only when they were made from the nest these labels came from (bookFits).
      const made=book ? await book().catch(()=>null) : null;
      const fits=!!made?.book.cabinets.length && !log.interrupted && !stale.size && !status.questions.length && !status.failed.length &&
        bookFits(tickets,made.book,made.tags,[...status.done,...status.left.map(l=>l.want)]);
      const n=await sendToPhones(phone,log,tickets,units,stateOf,document.baseURI,fits ? made!.book : undefined);
      const address=phoneAddress(phone);
      if(address) setSent({log,address});
      const why=!book || fits ? "" : !made ? " Steps not sent: open the original project and place every part." : " Steps not sent: check the batch for changed, failed or missing pieces before sending again.";
      say("Sent "+n+" parts"+(fits ? " with their assembly steps" : "")+". Labels printed now open on a phone."+why);
    } catch(e) { say(e instanceof Error ? e.message : "Could not send the parts."); }
    finally { wait(false); }
  }
  function place(ids:string[],value:string) {
    const places={...log.places};
    for(const id of ids) {
      if(value.trim()) places[id]=value.trim();
      else delete places[id];
    }
    commit(log,{...log,places,rev:log.rev+1,at:new Date().toISOString()});
  }
  const store=(name:string,ids:string[]) => <form onSubmit={e=>{
    e.preventDefault();
    place(ids,String(new FormData(e.currentTarget).get("location") ?? ""));
  }}>
    <label>{name} <input name="location" maxLength={60} defaultValue={ids.length===1?log.places?.[ids[0]]:""} /></label>
    <button className="btn" disabled={busy}>Save location</button>
  </form>;
  const selected=run.find(s=>String(s.no)===scope);
  const at=selected ? run.indexOf(selected) : -1;
  function selectSheet(value:string) {
    select(value);
    if(value) choose(Number(value));
    search("");
    say("");
  }
  function findScan(value:string) {
    setBatch("");
    select("");
    search(value);
    say("");
  }
  const problem=log.interrupted ? "Printing paused. Review the interrupted sheet above." :
    !rows.length ? "No match. Check the search or select the entire batch." :
    !rows.some(t=>t.scan) ? "These pieces have no batch ID. For new work, choose Include batch index in Nesting and save CNC or Carbide Create files." :
    !labels.length ? "No printable pieces. Review changed, failed or reassigned parts in Progress." : "";
  return <section>
    <div className="shop-selection">
      <label className="shop-batch">Export folder
        <select disabled={busy} value={batch} onChange={e=>{
          setBatch(e.target.value);
          selectSheet("");
        }}>
          <option value="">All batches</option>
          {batches.map(b=><option key={b} value={b}>Batch {batchCode(b)}</option>)}
        </select>
      </label>
      <label className="shop-run">Sheet or board
        <select disabled={busy} value={scope} onChange={e=>selectSheet(e.target.value)}>
          <option value="">{batch ? "Entire batch" : "All sheets"} · {run.length} sheets & boards</option>
          {run.map(s=><option key={s.no} value={s.no}>
            {!batch && s.batch ? batchCode(s.batch)+" · " : ""}{s.run ? "Step "+s.run.step+" · " : ""}
            {s.file ? "Sheet "+s.no+" · "+s.file : (s.kind==="board"?"Board ":s.saw?"Track saw ":"Sheet ")+s.no+" · "+s.stock}
            {s.cut?" · Confirmed":stale.has(s.no)?" · Do not cut":""}
          </option>)}
        </select>
      </label>
    </div>
    {selected && <p className="cuts-file">
      {selected.batch && "Batch "+batchCode(selected.batch)+" · "}
      {selected.file ? "CNC/"+selected.file : (selected.kind==="board"?"Board ":"Sheet ")+selected.no+" · No CNC file"}
    </p>}
    <div className="shop-selection">
      <label>Find a piece
        <input type="search" disabled={busy} placeholder="Tag, part, cabinet, filename or QR" maxLength={400} value={query}
          onChange={e=>{
            const value=e.target.value;
            if(value.toUpperCase().includes("SHOP-")) findScan(value);
            else {search(value);say("");}
          }}/>
      </label>
      {selected && <div>
        <button className="btn" disabled={busy || at<=0} onClick={()=>selectSheet(String(run[at-1].no))}>Previous sheet</button>
        <button className="btn" disabled={busy || at+1>=run.length} onClick={()=>selectSheet(String(run[at+1].no))}>Next sheet</button>
      </div>}
      <button className="btn" disabled={!labels.length || busy} onClick={()=>void print(labels)}>Save Letter PDF ({labels.length})</button>
    </div>
    <p role="status">{problem || message || (labels.length+" of "+rows.length+" pieces selected. "+(linked ? "QR opens the phone card." : "Scan a QR into Find a piece to look it up."))}</p>
    {printer && tickets.some(t=>t.scan) && <Deferred what="B1 Pro printing" fallback={<p>Loading printer…</p>} fail={error=>{showPrinter(false);say(error);}}>
      <B1Printer key={log.id} job={shop?.records ? log.id : undefined} labels={labels} units={units} phone={linked} pdf={ticket=>void print([ticket])} busy={busy} wait={wait}/>
    </Deferred>}
    {shop && (!shop.fixed || shop.send || shop.records) && <details className="shop-phones">
      <summary>{shop.fixed && !shop.send ? "Phone report history" : "Phone cards & reports (optional)"}</summary>
      {(!shop.fixed || shop.send) && <div className="btnrow">
      <label>Phone address <input aria-label="Phone address" placeholder="http://homeassistant.local:8765" size={34} maxLength={270} value={phone} readOnly={shop.fixed} disabled={busy} onChange={e=>{setPhone(e.target.value);setSent(null);say("");}}/></label>
      <button className="btn" disabled={!shop.send || busy || !tickets.some(t=>t.scan) || !phoneAddress(phone)} onClick={()=>void send()}>Send to phones</button>
      <small>{!shop.send ? "Send from Sawpeoko in Home Assistant's sidebar." : linked ? "Labels open on a phone at "+linked+"." : "Send, then print: each label opens its card on a phone."}</small>
    </div>}
    {shop?.records && <button className="btn" disabled={busy} aria-expanded={reports} onClick={()=>showReports(!reports)}>Phone updates</button>}
    {shop?.records && reports && <Deferred what="Phone updates" fallback={<p>Loading phone updates…</p>} fail={error=>{showReports(false);say(error);}}>
      <PhoneReports pair={!!shop.bench} key={log.id+"-"+log.rev} job={log.id} tickets={tickets} find={scan=>{findScan(scan);showReports(false);}}/>
    </Deferred>}
    {linked && labels[0] && <TestLabel address={linked} ticket={labels[0]}/>}
    </details>}
    <h3>Parts & storage · {rows.length}</h3>
    {labels.length<rows.length && !!labels.length && <p>Only original pieces with a batch ID and a current layout can print. Check the other pieces in Progress.</p>}
    {rows.map(t=>{
      const {s,p,ref,role,key,bag}=t;
      const state=stateOf(t);
      return <details key={p.id} className="cuts-now" open={rows.length===1}>
        <summary><b>{p.name} · {p.cab || "Loose"}</b> · {state} · {role} {log.places?.[key]}<div className="cuts-file">{ref}</div></summary>
        {p.originalTag && <p>Original pilot tag #{p.originalTag} · Relabel #{p.tag}</p>}
        {p.shop && <p className="cuts-file">Kit {p.shop.kit} · Part {p.shop.part}</p>}
        <p>{p.material ?? s.stock} · {t.label?.face}</p>
        {t.label?.band && <p>Band · {t.label.band}</p>}
        {printable(t) && <button className="btn" disabled={busy} onClick={()=>void print([t])}>Save this piece as PDF</button>}
        {key && store("Piece rack",[key])}
        {p.cab && store("Hardware bag",[bag])}
      </details>;
    })}
  </section>;
}

// Use the same URL and QR mode as the first printable label in this selection.
function TestLabel({address,ticket}:{address:string;ticket:Ticket}) {
  const link=phoneLink(address,ticket.scan);
  const [code,setCode]=useState<{link:string;image:string}>();
  useEffect(()=>{
    let active=true;
    void import("qrcode-generator").then(({default:qr})=>{
      const symbol=qr(0,"M");
      symbol.addData(link,"Alphanumeric");
      symbol.make();
      if(active) setCode({link,image:symbol.createDataURL(4)});
    }).catch(()=>{if(active) setCode({link,image:""});});
    return ()=>{active=false;};
  },[link]);
  if(code?.link!==link) return <small>Preparing a test label…</small>;
  if(!code.image) return <small>Preview unavailable. Test one printed label first.</small>;
  return <div>
    <p>Test one label on shop Wi-Fi · {ticket.ref}</p>
    <img alt="Scan to test this part card" style={{maxWidth:"100%"}} src={code.image}/>
  </div>;
}
