import { useState } from "react";
import type { CutLog } from "../progress/record";
import type { BenchSource } from "../progress/useCuts";
import type { Status } from "../progress/status";
import { differences } from "../progress/compare";
import Production from "../progress/Production";
import { Modal } from "./Modal";
import "./SharedProjects.css";
import "../progress/ProgressSection.css";

type Props = {
  review: import("../progress/phonePlans").Review;
  title:string; problem:string|null; log:CutLog|null; source?:BenchSource; status:Status|null; dirty:boolean;
  device:CutLog|null; keepOpened:(opened:CutLog,device:CutLog)=>void;
  save:()=>Promise<boolean>; close:()=>void; commit:(was:CutLog,next:CutLog)=>void;
};
export default function SharedAssembly(p:Props) {
  const { log, device } = p;
  const [saving,wait]=useState(false);
  const [error,say]=useState("");
  async function save() {
    wait(true);say("");
    try { if(!await p.save()) say("Save did not finish. Try again."); } catch(e) { say(e instanceof Error ? e.message : "Check your connection."); }
    finally { wait(false); }
  }
  return <Modal label="Shared assembly" className="shared-projects cuts" onCancel={()=>{if(!saving)p.close();}}>
    <header><strong>{p.title}</strong>
      <button className="btn primary" disabled={!p.dirty || saving || !!device} onClick={()=>void save()}>{saving?"Saving…":p.dirty?"Save progress":"Saved"}</button>
      <button className="btn" disabled={saving} onClick={p.close}>Close</button></header>
    {error && <p role="alert">{error}</p>}
    {log && device ? <section role="alert">
      <strong>Check the marks before continuing</strong>
      <p>Here is Home Assistant. Other is this device’s recovery copy. Compare with the physical parts.</p>
      <ul>{differences(log,device).map(row=><li key={row}>{row}</li>)}</ul>
      {device.rev <= log.rev
        ? <button className="btn" onClick={()=>p.keepOpened(log,device)}>Replace device marks with Home Assistant’s</button>
        : <p>Close to review the newer device marks in Progress.</p>}
    </section> : p.problem ? <p role="alert">{p.problem}</p> : !p.log ? <p>Track a layout in Cut list → Progress and save this project first.</p>
      : p.source && p.status ? <Production review={p.review} key={p.log.id} source={p.source} status={p.status} log={p.log} commit={p.commit}/>
      : <p>Checking the saved layout…</p>}
  </Modal>;
}
