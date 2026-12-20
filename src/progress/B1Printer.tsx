import { useEffect, useMemo, useRef, useState } from "react";
import { instantiateClient, type NiimbotAbstractClient } from "@mmote/niimbluelib";
import { saveFileLate } from "../io/files";
import type { Units } from "../nesting/format";
import { labelName, type Ticket } from "./tickets";
import { niimbellLabel, renderLabel, rolls } from "./b1Label";
import { connect, printRoll } from "./printRoll";

type Props = {
  job?: string; labels: Ticket[]; units: Units; phone: string | null; prepare?: () => Promise<boolean>;
  pdf: (ticket: Ticket) => void; busy: boolean; wait: (busy: boolean) => void;
};

const message = (e: unknown) => e instanceof Error ? e.message : "Check the printer.";
const release = (device: NiimbotAbstractClient) => device.disconnect().catch(() => {});

export default function B1Printer({ job, labels, units, phone, prepare, pdf, busy, wait }: Props) {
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
      say("");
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
  // A successful job belongs to the selection that produced it.
  useEffect(() => { say(""); }, [ticket?.key, labels.length, phone]);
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
    let device: NiimbotAbstractClient | undefined;
    try {
      device = instantiateClient(type);
      await connect(device);
      if (!mounted.current) return await release(device);
      setClient(device);
      say("");
    } catch (e) {
      if (device) await release(device);
      say(e instanceof Error && e.name === "NotFoundError" ? "No printer selected. Turn on the B1 Pro and try again." :
        e instanceof Error && ["SecurityError","NotAllowedError"].includes(e.name) ?
          "Printer access blocked. Allow access in your browser or save for Niimbell." : message(e));
    } finally { wait(false); }
  }

  async function print(rows: Ticket[]) {
    if (!client || !preview.canvas || printing.current) return;
    const job = new AbortController();
    printing.current = job;
    wait(true);
    try {
      if (prepare) {
        say("Preparing phone links…");
        await prepare();
        job.signal.throwIfAborted();
      }
      say("Checking roll…");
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

  async function save(rows: Ticket[]) {
    if (!preview.canvas || !rows.length) return;
    wait(true);
    say("");
    try {
      const saved = await saveFileLate(labelName(rows)+".json",
        { description: "Niimbell labels", mime: "application/json", extensions: [".json"] }, undefined, {}, async () => {
          if (prepare) {
            say("Preparing phone links…");
            await prepare();
          }
          const items = [];
          for (const t of rows) {
            if (!mounted.current) throw new Error("Export cancelled.");
            if (items.length % 25 === 0) say("Preparing sticker " + (items.length+1) + " of " + rows.length);
            const image = t===ticket ? preview.canvas! : renderLabel(t,units,phone,roll,idFirst);
            items.push(await niimbellLabel(t.ref, image, rows.length>1));
          }
          return new TextEncoder().encode(JSON.stringify(items.length===1 ? items[0] : items));
        });
      say(saved ? "Saved for Niimbell. Import the JSON file, then load one sticker at a time." : "");
    } catch (e) { say("Could not save for Niimbell. " + message(e)); }
    finally { wait(false); }
  }

  const policy = (document as Document & { featurePolicy?: { allowsFeature(name:string): boolean } }).featurePolicy;
  const bluetooth = window.isSecureContext && "bluetooth" in navigator && policy?.allowsFeature("bluetooth") !== false;
  const serial = window.isSecureContext && "serial" in navigator && policy?.allowsFeature("serial") !== false;
  const direct = bluetooth || serial;
  const niimbell = preview.canvas && <div className="shop-import">
      <div className="shop-fields">
        <b>Print with Niimbell</b>
        <button className={direct ? "btn" : "btn primary"} disabled={busy} onClick={() => void save([ticket])}>Save for Niimbell</button>
        {labels.length>1 && <button className="btn" disabled={busy} onClick={() => void save(labels)}>Save all ({labels.length}) for Niimbell</button>}
      </div>
      <small>In Niimbell, connect the printer. Click the memory card icon → Import and choose the JSON file. Click a part tag, then Load → Preview → Print.</small>
    </div>;
  return <fieldset className="shop-printer" disabled={loading}>
    <legend>NIIMBOT B1 Pro</legend>
    <div className="shop-split">
      <div>
        <div className="shop-fields">
          <label>White roll <select disabled={busy} value={roll.across} onChange={e => {
            const selected = rolls.find(r => r.across === Number(e.target.value));
            if (selected) select(selected);
            say("");
          }}>
            {rolls.map(r => <option key={r.across} value={r.across}>{r.across} × {r.feed} mm</option>)}
          </select></label>
          <label>Layout <select disabled={busy} value={idFirst ? "id" : "name"} onChange={e => {setIdFirst(e.target.value === "id");say("");}}>
            <option value="name">Part first</option><option value="id">ID first</option>
          </select></label>
          {job && <button className="linkish" disabled={busy} onClick={()=>void remember()}>
            {loading ? "Loading settings…" : "Save roll and layout"}
          </button>}
        </div>
        {client ? <>
          <p>Connected · B1 Pro <button className="linkish" disabled={busy} onClick={() => {setClient(undefined);say("");}}>Disconnect</button></p>
          <p>Test one sticker and scan it first. Print all includes the test piece.</p>
          <button className="btn primary" disabled={busy || !preview.canvas} onClick={() => void print([ticket])}>Print this sticker</button>
          {labels.length > 1 && <button className="btn" disabled={busy || !preview.canvas} onClick={() => void print(labels)}>Print all ({labels.length})</button>}
          {printing.current && <button className="btn" onClick={() => printing.current?.abort()}>Stop sending</button>}
        </> : direct ? <>
          <p>Match the roll, turn on the B1 Pro and close other printer apps. Connect to print a test sticker.</p>
          {bluetooth && <button className="btn primary" disabled={busy} onClick={() => void pair("bluetooth")}>Connect Bluetooth</button>}
          {serial && <button className="btn primary" disabled={busy} onClick={() => void pair("serial")}>Connect USB</button>}
        </> : <p>{!window.isSecureContext ? "This page needs HTTPS for direct printing." :
          "This browser or embedded window blocks direct printing."} Use Chrome or Edge on a computer over HTTPS, or print through Niimbell below.</p>}
        {!direct && niimbell}
        <p role="status">{preview.error || status}</p>
      </div>
      {preview.canvas && <div>
        <label>Sticker to reprint<select className="shop-piece" aria-label="Sticker to reprint" disabled={busy} value={ticket.key}
          onChange={e=>{pick(e.target.value);say("");}}>
          {labels.map(t=><option key={t.key} value={t.key}>{t.ref} · {t.p.cab} · {t.p.name}</option>)}
        </select></label>
        <img alt={"Sticker preview · " + ticket.ref} src={preview.src} style={{width:"100%",maxWidth:preview.canvas.width,borderRadius:6}}/>
        <div className="shop-fields">
          <button className="btn" disabled={busy || !index} onClick={() => {pick(labels[index-1].key);say("");}}>Previous</button>
          {index+1} / {labels.length}
          <button className="btn" disabled={busy || index+1 === labels.length} onClick={() => {pick(labels[index+1].key);say("");}}>Next</button>
          <button className="linkish" disabled={busy} onClick={()=>pdf(ticket)}>PDF for this sticker</button>
          <small>QR · {phone ? "Phone card" : "Part code"}</small>
        </div>
      </div>}
    </div>
    {direct && niimbell}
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
