import { useEffect, useMemo, useRef, useState } from "react";
import { instantiateClient, type NiimbotAbstractClient } from "@mmote/niimbluelib";
import { saveFile } from "../io/files";
import type { Units } from "../nesting/format";
import type { Ticket } from "./tickets";
import { niimbellFile, renderLabel, rolls } from "./b1Label";
import { connect, printRoll } from "./printRoll";

type Props = {
  job?: string; labels: Ticket[]; units: Units; phone: string | null;
  busy: boolean; wait: (busy: boolean) => void;
};

const message = (e: unknown) => e instanceof Error ? e.message : "Check the printer.";
const release = (device: NiimbotAbstractClient) => device.disconnect().catch(() => {});

export default function B1Printer({ job, labels, units, phone, busy, wait }: Props) {
  const [roll, select] = useState<typeof rolls[number]>(rolls[0]);
  const [idFirst, setIdFirst] = useState(false);
  const [loading, setLoading] = useState(!!job);
  useEffect(() => {
    if (!job) return;
    let live = true;
    setLoading(true);
    void readLayout(job).then(layout => {
      if (!live || !layout) return;
      select(layout.roll);
      setIdFirst(layout.idFirst);
      say("Loaded job settings. Check the roll before printing.");
    }).catch(() => {
      if (live) say("Could not load job settings. Check the roll and layout.");
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [job]);
  async function remember() {
    if (!job) return;
    wait(true);
    try {
      const saved = await readLayout(job, {across:roll.across,idFirst});
      if (saved?.roll !== roll || saved.idFirst !== idFirst) throw new Error();
      say("Roll and layout saved in Home Assistant for this job.");
    } catch { say("Could not confirm the save. Reopen to check the roll and layout."); }
    finally { wait(false); }
  }
  const [key, pick] = useState("");
  const index = Math.max(0, labels.findIndex(t => t.key === key));
  const ticket = labels[index];
  const [client, setClient] = useState<NiimbotAbstractClient>();
  const [status, say] = useState("");
  const printing = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; printing.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!client) return;
    const lost = () => {
      setClient(undefined);
      say("B1 Pro disconnected. Reconnect to print.");
      printing.current?.abort();
    };
    client.on("disconnect", lost);
    return () => {
      client.off("disconnect", lost);
      if (!printing.current) void release(client);
    };
  }, [client]);

  const preview = useMemo(() => {
    if (!ticket) return { error: "Select a printable piece." };
    try {
      const canvas = renderLabel(ticket, units, phone, roll, idFirst);
      return { canvas, src: canvas.toDataURL() };
    } catch (e) { return { error: message(e) }; }
  }, [ticket, units, phone, roll, idFirst]);

  async function pair(type: "bluetooth" | "serial") {
    wait(true);
    say("Choose your B1 Pro…");
    const device = instantiateClient(type);
    try {
      await connect(device);
      if (!mounted.current) return await release(device);
      setClient(device);
      say("");
    } catch (e) {
      await release(device);
      say(e instanceof Error && e.name === "NotFoundError" ? "No printer selected." : message(e));
    } finally { wait(false); }
  }

  async function print(rows: Ticket[]) {
    if (!client || !preview.canvas || printing.current) return;
    const job = new AbortController();
    printing.current = job;
    wait(true);
    say("Checking roll…");
    try {
      await printRoll(client, roll, rows.length, i => {
        say("Sending " + (i + 1) + " of " + rows.length + " · " + rows[i].ref);
        return rows[i] === ticket ? preview.canvas : renderLabel(rows[i], units, phone, roll, idFirst);
      }, job.signal);
      say("B1 Pro reported completion · " + (rows.length === 1 ? rows[0].ref : rows.length + " labels."));
    } catch (e) {
      say((job.signal.aborted ? "Stopped." : message(e)) + " Check the last sticker before retrying.");
    } finally {
      printing.current = null;
      if (!mounted.current) await release(client);
      wait(false);
    }
  }

  async function save() {
    if (!preview.canvas) return;
    wait(true);
    say("");
    try {
      const saved = await saveFile("B1 Pro label.json", niimbellFile(ticket.ref, preview.canvas),
        { description: "Niimbell label", mime: "application/json", extensions: [".json"] });
      if (saved) say("In Niimbell, choose Save/load → Import, then load the saved label.");
    } catch { say("Could not save the Niimbell label. Try another folder."); }
    finally { wait(false); }
  }

  const bluetooth = window.isSecureContext && "bluetooth" in navigator;
  const serial = window.isSecureContext && "serial" in navigator;
  return <fieldset disabled={loading} style={{minWidth:0, marginBlock:12}}>
    <legend>NIIMBOT B1 Pro</legend>
    <div className="shop-split">
      <div>
        <label>White roll <select disabled={busy} value={roll.across} onChange={e => {
          const selected = rolls.find(r => r.across === Number(e.target.value));
          if (selected) select(selected);
          say("");
        }}>
          {rolls.map(r => <option key={r.across} value={r.across}>{r.across} × {r.feed} mm</option>)}
        </select></label>
        <label> Layout <select disabled={busy} value={idFirst ? "id" : "name"} onChange={e => {setIdFirst(e.target.value === "id");say("");}}>
          <option value="name">Part first</option><option value="id">ID first</option>
        </select></label>
        {job && <button className="btn" disabled={busy} onClick={()=>void remember()}>
          {loading ? "Loading settings…" : "Save roll and layout"}
        </button>}
        {client ? <p>Connected · B1 Pro <button className="btn" disabled={busy} onClick={() => {setClient(undefined);say("");}}>Disconnect</button></p>
          : bluetooth || serial ? <p>
            {bluetooth && <button className="btn" disabled={busy} onClick={() => void pair("bluetooth")}>Connect Bluetooth</button>}
            {serial && <button className="btn" disabled={busy} onClick={() => void pair("serial")}>Connect USB</button>}
          </p> : <p>For direct printing, open Sawpeoko in Chrome or Edge on HTTPS or localhost.</p>}
        <p>Match the roll, then test one sticker and scan its QR before printing all matches.</p>
        <button className="btn primary" disabled={busy || !client || !preview.canvas} onClick={() => void print([ticket])}>Print this sticker</button>
        {labels.length > 1 && <button className="btn" disabled={busy || !client || !preview.canvas} onClick={() => void print(labels)}>Print all ({labels.length})</button>}
        {printing.current && <button className="btn" onClick={() => printing.current?.abort()}>Stop sending</button>}
        <p role="status">{preview.error || status}</p>
      </div>
      {preview.canvas && <div>
        <img alt={"Sticker preview · " + ticket.ref} src={preview.src} style={{width:"100%",maxWidth:preview.canvas.width,borderRadius:6}}/>
        <div className="shop-fields">
          <button className="btn" disabled={busy || !index} onClick={() => {pick(labels[index-1].key);say("");}}>Previous</button>
          {index+1} / {labels.length}
          <button className="btn" disabled={busy || index+1 === labels.length} onClick={() => {pick(labels[index+1].key);say("");}}>Next</button>
          <button className="btn" disabled={busy} onClick={() => void save()}>Save for Niimbell</button>
        </div>
        <small>QR · {phone ? "Phone card" : "Part code"}</small>
      </div>}
    </div>
  </fieldset>;
}

async function readLayout(job:string, layout?:{across:number;idFirst:boolean}) {
  const response = await fetch(new URL("api/bench", document.baseURI), {
    method:"POST", mode:"same-origin", redirect:"error", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({job,action:layout?"saveLabel":"label",layout}), cache:"no-store",
  });
  if (!response.ok) throw new Error();
  const saved = (await response.json()).layout;
  if (saved === null) return null;
  const roll = rolls.find(r=>r.across===saved.across);
  if (!roll || typeof saved.idFirst!=="boolean") throw new Error();
  return {roll,idFirst:saved.idFirst as boolean};
}
