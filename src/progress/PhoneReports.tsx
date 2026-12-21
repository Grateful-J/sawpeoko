import { useEffect, useState } from "react";
import type { Ticket } from "./tickets";
import { bench, readFlags, recutOf, type Flags } from "./phoneFlags";

type Report = { state: string; note: string; at: string };
type Row = { ticket: Ticket; report: Report };

function readReports(data: unknown, tickets: Ticket[]): Row[] {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
  const matching = new Map(tickets.map(t => [t.scan, t]));
  const rows: Row[] = [];
  for (const [scan, r] of Object.entries(data)) {
    if (!/^SHOP-[0-9A-F]{64}$/.test(scan) || !["Complete","Open","Broken","Needs re-pass"].includes(r?.state) ||
        typeof r.note !== "string" || r.note.length > 200 || typeof r.at !== "string" || !Number.isFinite(Date.parse(r.at))) throw new Error();
    const ticket = matching.get(scan);
    if (ticket) rows.push({ticket, report:r});
  }
  return rows.sort((a,b) => b.report.at.localeCompare(a.report.at));
}

type Entry = Report & {name:string; cab:string; ref:string; rack:string};
type History = {entries:Entry[]; before:number};
function historyPage(data:History):History {
  if (!Array.isArray(data?.entries) || data.entries.length>50 || !Number.isSafeInteger(data.before) || data.before<0) throw new Error();
  for (const r of data.entries) {
    if (!["Complete","Open","Broken","Needs re-pass"].includes(r?.state) ||
        ![r.name,r.cab,r.ref,r.rack,r.note,r.at].every(v=>typeof v==="string" && v.length<=200) ||
        !Number.isFinite(Date.parse(r.at))) throw new Error();
  }
  return data;
}

type Props = {pair:boolean; job:string; tickets:Ticket[]; find:(scan:string)=>void; onChange?:(flags:Flags)=>void; onRecut?:(ids:string[])=>void};

export default function PhoneReports({pair,job,tickets,find,onChange,onRecut}:Props) {
  const [busy,wait] = useState(false);
  const [code,setCode] = useState("");
  const [message,say] = useState("");
  const [rows,setRows] = useState<Row[]>();
  const [history,setHistory] = useState<History>();
  const [all,showAll] = useState(false);
  useEffect(() => {
    if (!code) return;
    const timer = window.setTimeout(() => setCode(""), 5 * 60_000);
    return () => window.clearTimeout(timer);
  }, [code]);
  const review = rows?.filter(r => (r.report.state === "Broken" || r.report.state === "Needs re-pass") && !r.ticket.p.bad);
  useEffect(() => {
    const controller = new AbortController();
    void manage("refresh",undefined,controller.signal);
    return () => controller.abort();
  }, [job,tickets]);
  async function manage(action:"refresh"|"invite"|"revoke"|"history",before?:number,signal?:AbortSignal) {
    wait(true);
    say("");
    setCode("");
    if (action!=="history") setRows(undefined);
    setHistory(undefined);
    try {
      const response = await bench({job,action,before},signal);
      if (signal?.aborted) return;
      if (!response.ok) {
        say(response.status===404 ? "Send these parts from the updated Home Assistant sidebar first." : "Check the shop connection and refresh.");
        return;
      }
      const data = await response.json();
      if (signal?.aborted) return;
      if (action==="history") {
        setHistory(historyPage(data));
        return;
      }
      const reports = readReports(data.reports, tickets);
      onChange?.(readFlags(data.reports));
      if (action==="invite") {
        if (typeof data.code!=="string" || !/^\d{8}$/.test(data.code)) throw new Error();
        setCode(data.code);
      }
      setRows(reports);
      say(action==="revoke" ? "All phones unpaired for this job." : "Checked at " + new Date().toLocaleTimeString());
    } catch { if (!signal?.aborted) say("Could not verify the update. Refresh before continuing."); }
    finally { if (!signal?.aborted) wait(false); }
  }
  async function clear(scan:string) {
    wait(true);
    say("");
    try {
      const response = await bench({job,action:"clear",scan});
      if (!response.ok) {
        say(((await response.text().catch(()=>"")).trim().split("\n")[0] || "Could not clear the flag. Refresh.").slice(0,200));
        return;
      }
      const data = await response.json();
      setRows(readReports(data.reports, tickets));
      onChange?.(readFlags(data.reports));
      say("Flag cleared. Phones show the piece as Open.");
    } catch { say("Could not verify the update. Refresh before continuing."); }
    finally { wait(false); }
  }
  return <fieldset style={{minWidth:0, marginBlock:12}}>
    <legend>Phone updates · This job</legend>
    <button className="btn" disabled={busy} onClick={()=>void manage("refresh")}>Refresh reports</button>
    <button className="btn" disabled={busy} onClick={()=>void manage("history")}>Report history</button>
    {pair && <>
    <button className="btn" disabled={busy} onClick={()=>void manage("invite")}>Pair a phone</button>
    <button className="btn" disabled={busy} onClick={()=>void manage("revoke")}>Unpair all</button>
    {code && <p>Scan a sticker or reload its card and enter <strong aria-label="Pairing code">{code}</strong> within five minutes. One use per code.</p>}
    <p><small>Trusted shop Wi-Fi only. A paired browser can update this job for eight hours. Look at a flagged piece before you press Recut: it goes to the recut queue in Progress.</small></p>
    </>}
    <div aria-live="polite">{message}</div>
    {history ? <section aria-label="Report history">
      <p>Saved changes · newest first · includes previous labels</p>
      {!history.entries.length && <p>No reports saved for this job.</p>}
      {history.entries.map((r,i)=><p key={i}>
        <b>{r.name} · {r.cab || "Loose"}</b> · {r.ref}{r.rack && " · Rack "+r.rack}<br/>
        {r.state} · {new Date(r.at).toLocaleString()}{r.note && " · "+r.note}
      </p>)}
      {history.before>0 && <button className="btn" disabled={busy} onClick={()=>void manage("history",history.before)}>Older reports</button>}
    </section> : rows && review && <>
      <p><b>{review.length} {review.length === 1 ? "needs" : "need"} review</b> · {rows.filter(r=>r.report.state==="Complete").length} complete
        <button className="btn" onClick={()=>showAll(!all)}>{all?"Show issues":"Show all reports"}</button></p>
      {(all ? rows : review).map(({ticket:t,report:r})=><p key={t.scan}>
        <button className="btn" onClick={()=>find(t.scan)}>{t.p.name} · {t.p.cab || "Loose"}</button>
        <b>{r.state}</b> · {t.ref} · {new Date(r.at).toLocaleString()}
        {r.note && <span> · {r.note}</span>}
        {r.state==="Broken" && onRecut && recutOf(t)==="ready" && <button className="btn primary" disabled={busy} onClick={()=>onRecut([t.p.id])}>Recut</button>}
        {r.state==="Broken" && recutOf(t)==="queued" && <b> · In the recut queue</b>}
        {r.state==="Broken" && recutOf(t)==="confirm" && <small> · Confirm sheet {t.s.no} in Check parts, then press Recut</small>}
        {(r.state==="Broken" || r.state==="Needs re-pass") && <button className="btn" disabled={busy} onClick={()=>void clear(t.scan)}>Clear flag</button>}
      </p>)}
    </>}
  </fieldset>;
}
