import { useMemo, useState } from "react";
import { saveFile } from "../io/files";
import { type Units } from "../nesting/format";
import { findTickets, ticketsOf, type Ticket } from "./tickets";
import type { CutLog } from "./record";
import type { Status } from "./status";

type Props = {log:CutLog; units:Units; status:Status; commit:(was:CutLog, next:CutLog)=>void};

export default function Parts({log,units,status,commit}:Props) {
  const [query,search]=useState("");
  const [scope,select]=useState("");
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const tickets=useMemo(()=>ticketsOf(log.sheets),[log.sheets]);
  const rows=useMemo(()=>findTickets(log,query,tickets).filter(t=>!scope || String(t.s.no)===scope),[log,query,tickets,scope]);
  const stale=new Set(status.stale.map(r=>r.sheet.no));
  const printable=(t:Ticket)=>!!t.scan && !t.p.bad && !t.p.was && !stale.has(t.s.no) && !status.questions.some(q=>q.part.id===t.p.id);
  const labels=rows.filter(printable);
  async function print(selected:Ticket[]) {
    wait(true);
    say("");
    try {
      const {ticketPdf}=await import("./ticketPdf");
      const result=await saveFile("Shop labels.pdf",ticketPdf(selected,units),{description:"Shop labels",mime:"application/pdf",extensions:[".pdf"]});
      if(result) say("Saved "+selected.length+" labels. Check one on plain paper first.");
    } catch { say("Could not save shop labels. Check the batch and try again."); }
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
    <button className="btn">Save location</button>
  </form>;
  return <section>
    <h3>Find a piece · {rows.length} matches</h3>
    <input type="search" aria-label="Find a piece" placeholder="Scan, ID, rack or part" maxLength={400} value={query}
      onChange={e=>{search(e.target.value);say("");if(e.target.value.toUpperCase().startsWith("SHOP-")) select("");}}/>
    <select aria-label="Label sheet" value={scope} onChange={e=>select(e.target.value)}>
      <option value="">All sheets</option>
      {log.sheets.map(s=><option key={s.no} value={s.no}>#{s.no} · {s.stock}</option>)}
    </select>
    <button className="btn primary" disabled={!labels.length || busy} onClick={()=>void print(labels)}>Print labels ({labels.length})</button>
    <p role="status">{message || (!rows.length ? "No match. Check the project and batch." : "Scan with a keyboard scanner or paste the QR text. Scans never mark a part cut.")}</p>
    <small>Only original indexed pieces with current layouts print. Match the batch and tag for identical parts.</small>
    {rows.map(t=>{
      const {s,p,ref,role,key,bag}=t;
      const state=p.bad?"Failed":p.was?"Reassigned":status.questions.some(q=>q.part.id===p.id)?"Check piece":s.cut?"Confirmed":stale.has(s.no)?"Do not cut":"Planned";
      return <details key={p.id} className="cuts-now" open={rows.length===1}>
        <summary><b>{role} · {p.name}</b> · {p.cab} · {state} {log.places?.[key]}<div className="cuts-file">{ref}</div></summary>
        {p.originalTag && <p>Original pilot tag #{p.originalTag} · Relabel #{p.tag}</p>}
        {p.shop && <p className="cuts-file">Kit {p.shop.kit} · Part {p.shop.part}</p>}
        <p>{p.material ?? s.stock} · {t.label?.face}</p>
        {t.label?.band && <p>Band · {t.label.band}</p>}
        {printable(t) && <button className="btn" disabled={busy} onClick={()=>void print([t])}>Reprint this piece</button>}
        {key && store("Piece rack",[key])}
        {p.cab && store("Hardware bag",[bag])}
      </details>;
    })}
  </section>;
}
