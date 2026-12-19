import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { sharedList, type SharedProject } from "../io/sharedProjects";
import "./SharedProjects.css";

type Props = {
  current: SharedProject | null; name:string; close:()=>void;
  share:(name:string)=>Promise<boolean>;
  open:(source:SharedProject, assemble:boolean)=>Promise<boolean>;
};
export default function SharedProjects({current,name,close,share,open}: Props) {
  const [rows,setRows]=useState<SharedProject[]>();
  const [error,say]=useState("");
  const [busy,wait]=useState(false);
  const [title,setTitle]=useState(current ? "" : name);
  async function run(action:()=>Promise<void>) {
    wait(true); say("");
    try { await action(); }
    catch(e) { say(e instanceof Error ? e.message : "Check your connection and refresh."); }
    finally { wait(false); }
  }
  const refresh=()=>run(async()=>setRows(await sharedList()));
  useEffect(()=>{void refresh();},[]);
  const pick=(p:SharedProject,board:boolean)=>run(async()=>{
    if(await open(p,board)) close();
  });
  return <Modal label="Home Assistant projects" className="shared-projects" onCancel={()=>{if(!busy) close();}}>
    <header><strong>Home Assistant projects</strong><button className="btn" onClick={close} disabled={busy}>Close</button></header>
    <p>Everyone with access to this app can open and save shared projects. Save before switching devices.</p>
    {current && <p>Open here · {current.name} · revision {current.rev}. <b>Save</b> updates Home Assistant. <b>Save As</b> switches to a local copy.</p>}
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{if(await share(title.trim())) close();});}}>
      <label>{current?"Share a separate copy":"Share this project"}
        <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={96} placeholder="Project name" disabled={busy}/></label>
      <button className="btn primary" disabled={!title.trim() || busy || !rows}>Save to Home Assistant</button>
    </form>
    <header><h3>Saved projects</h3><button className="btn" onClick={refresh} disabled={busy}>Refresh</button></header>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Contacting Home Assistant…</p>}
    {rows?.length===0 && <p>Nothing shared yet.</p>}
    {rows?.map(p=><section key={p.version}>
      <div><strong>{p.name}</strong><br/><small>Revision {p.rev} · {new Date(p.saved).toLocaleString()}</small>
      {current?.name===p.name && <div>{current.version===p.version?"Open on this device":"Newer version available"}</div>}</div>
      <button className="btn" disabled={busy} onClick={()=>void pick(p,false)}>Open</button>
      <button className="btn" disabled={busy} onClick={()=>void pick(p,true)}>Assemble</button>
    </section>)}
  </Modal>;
}
