import { useEffect, useMemo, useRef, useState } from "react";
import { instantiateClient, type NiimbotAbstractClient } from "@mmote/niimbluelib";
import { saveFileLate } from "../io/files";
import type { Units } from "../nesting/format";
import { labelName, type Ticket } from "./tickets";
import { niimbellLabel, renderLabel, rolls, testSticker } from "./b1Label";
import { connect, printerMessage as message, printRoll } from "./printRoll";

type Props = {
  testLink?: () => Promise<void>; job?: string; labels: Ticket[]; units: Units; phone: string | null; prepare?: () => Promise<unknown>;
  busy: boolean; wait: (busy: boolean) => void;
} & ({testOnly:true; pdf?:never} | {testOnly?:false; pdf:(ticket: Ticket) => void});

const release = (device: NiimbotAbstractClient) => device.disconnect().catch(() => {});

export default function B1Printer({ job, testLink, labels, units, phone, prepare, pdf, testOnly, busy, wait }: Props) {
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
    if (!ticket && !testOnly) return { error: "Select a printable piece." };
    try {
      const canvas = testOnly ? testSticker(roll) : renderLabel(ticket, units, phone, roll, idFirst);
      return { canvas, src: canvas.toDataURL() };
    } catch (e) { return { error: message(e) }; }
  }, [testOnly, ticket, units, phone, roll, idFirst]);

  async function pair(type: "bluetooth" | "serial") {
    wait(true);
    say(type==="serial" ? "Choose B1 Pro or usbmodem in the browser’s port list." : "Choose B1 Pro in the Bluetooth list.");
    let device: NiimbotAbstractClient | undefined;
    try {
      device = instantiateClient(type);
      const size = await connect(device);
      if (!mounted.current) return await release(device);
      const detected = rolls.find(r => r.across===size?.across && r.feed===size.feed);
      if (detected) select(detected);
      setClient(device);
      say(detected ? `Detected ${detected.across} × ${detected.feed} mm. Check the preview.` :
        size ? `Unsupported roll (${size.across} × ${size.feed} mm). Load a listed size.` : "Check the roll size. The printer could not read it.");
    } catch (e) {
      if (device) await release(device);
      const usb = type==="serial";
      if (e instanceof Error && e.name==="NotFoundError")
        say(usb ? "No port selected. Use a USB data cable, then choose B1 Pro or usbmodem." :
          "No printer selected. Close other Bluetooth printer apps or try Connect USB.");
      else if (e instanceof Error && ["SecurityError","NotAllowedError"].includes(e.name))
        say(usb ? "Allow serial ports in the browser’s site settings, then reconnect." :
          "Allow Bluetooth for this browser in system settings, then reconnect.");
      else say(message(e)+(usb ? " Close any other app using the port, then reconnect." : " Try Connect USB with a data cable."));
    } finally { wait(false); }
  }

  async function print(rows: Ticket[] | null) {
    if (!client || !preview.canvas || printing.current) return;
    if (!rows && !testOnly) return;
    const job = new AbortController();
    printing.current = job;
    let started = false;
    wait(true);
    try {
      if (prepare) {
        say("Preparing phone links…");
        await prepare();
        job.signal.throwIfAborted();
      }
      say("Checking roll…");
      await printRoll(client, roll, rows?.length ?? 1, i => {
        started = true;
        if (!rows) return preview.canvas;
        say("Sending " + (i + 1) + " of " + rows.length + " · " + rows[i].ref);
        return rows[i] === ticket ? preview.canvas : renderLabel(rows[i], units, phone, roll, idFirst);
      }, job.signal);
      say("B1 Pro reported completion · " + (!rows ? "Test sticker" : rows.length === 1 ? rows[0].ref : rows.length + " labels."));
    } catch (e) {
      say((job.signal.aborted ? "Stopped." : message(e)) + (started ? " Check the last sticker before retrying." : ""));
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

  async function saveJob() {
    if (!preview.canvas || (!testOnly && !labels.length)) return;
    wait(true);
    say("");
    try {
      const name=testOnly ? "B1 Pro test" : labelName(labels);
      const saved=await saveFileLate(name+".html",
        {description:"B1 Pro print job",mime:"text/html",extensions:[".html"]},undefined,{},async()=>{
          const {printFile}=await import("./printFile").catch(()=>{throw new Error("Could not load the B1 Pro print file. Reload and try again.");});
          if (prepare) await prepare();
          return printFile(roll,testOnly ? 1 : labels.length,i=>{
            if (!mounted.current) throw new Error("Export cancelled.");
            if (testOnly) return {title:name,canvas:preview.canvas!};
            if (i%25===0) say(`Preparing sticker ${i+1} of ${labels.length}`);
            const t=labels[i];
            return {title:[t.ref,t.p.cab,t.p.name].filter(Boolean).join(" · "),
              canvas:t===ticket ? preview.canvas! : renderLabel(t,units,phone,roll,idFirst)};
          },index);
        });
      say(saved ? "Open the downloaded .html file in Chrome or Edge and connect your B1 Pro." : "");
    } catch(e) { say("Could not save the print job. "+message(e)); }
    finally { wait(false); }
  }

  const policy = (document as Document & { featurePolicy?: { allowsFeature(name:string): boolean } }).featurePolicy;
  const bluetooth = window.isSecureContext && "bluetooth" in navigator && policy?.allowsFeature("bluetooth") !== false;
  const serial = window.isSecureContext && "serial" in navigator && policy?.allowsFeature("serial") !== false;
  const direct = bluetooth || serial;
  const niimbell = !testOnly && preview.canvas && <div className="shop-import">
      <div className="shop-fields">
        <b>Print with Niimbell</b>
        <button className="btn" disabled={busy} onClick={() => void save([ticket])}>Save for Niimbell</button>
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
          {!testOnly && <label>Layout <select disabled={busy} value={idFirst ? "id" : "name"} onChange={e => {setIdFirst(e.target.value === "id");say("");}}>
            <option value="name">Part first</option><option value="id">ID first</option>
          </select></label>}
          {job && <button className="linkish" disabled={busy} onClick={()=>void remember()}>
            {loading ? "Loading settings…" : "Save roll and layout"}
          </button>}
        </div>
        {client ? <>
          <p>Connected · B1 Pro <button className="linkish" disabled={busy} onClick={() => {setClient(undefined);say("");}}>Disconnect</button></p>
          {!testOnly && <p>Scan one sticker first. Print all includes this piece.</p>}
          <button className="btn primary" disabled={busy || !preview.canvas} onClick={() => void print(testOnly ? null : [ticket])}>{testOnly ? "Print one test sticker" : "Print this sticker"}</button>
          {labels.length > 1 && <button className="btn" disabled={busy || !preview.canvas} onClick={() => void print(labels)}>Print all ({labels.length})</button>}
          {printing.current && <button className="btn" onClick={() => printing.current?.abort()}>Stop sending</button>}
        </> : direct ? <>
          <p>Turn on the B1 Pro and close other printer apps. Match the roll above.</p>
          {serial && <p>With a USB cable, choose <b>B1 Pro</b> or <b>usbmodem</b> in the port list.</p>}
          {serial && <button className="btn primary" disabled={busy} onClick={() => void pair("serial")}>Connect USB</button>}
          {bluetooth && <button className="btn" disabled={busy} onClick={() => void pair("bluetooth")}>Connect Bluetooth</button>}
          {bluetooth && <p>For Bluetooth, select the printer in the browser even if your Mac is already paired.</p>}
        </> : <>
          <p>Save the job and open it in Chrome or Edge on the computer by the printer. Connect there to print one sticker or all of them.</p>
          <button className="btn primary" disabled={busy || !preview.canvas} onClick={()=>void saveJob()}>
            Save B1 Pro print job ({testOnly ? 1 : labels.length})
          </button>
          <small style={{display:"block"}}>{!window.isSecureContext ? "This page needs HTTPS for direct printing." :
            "This browser or embedded window blocks direct printing."} The saved file works offline.</small>
        </>}
        <p role="status">{preview.error || status}</p>
      </div>
      {testOnly && preview.canvas && <div>
        <img alt="Test sticker preview" src={preview.src} style={{width:"100%",maxWidth:preview.canvas.width,borderRadius:6}}/>
        <p>One sticker. Check that the whole border prints.</p>
      </div>}
      {!testOnly && preview.canvas && <div>
        <label>Sticker to reprint<select className="shop-piece" aria-label="Sticker to reprint" disabled={busy} value={ticket.key}
          onChange={e=>{pick(e.target.value);say("");}}>
          {labels.map(t=><option key={t.key} value={t.key}>{t.ref} · {t.p.cab} · {t.p.name}</option>)}
        </select></label>
        <div style={{position:"relative",maxWidth:preview.canvas.width}}>
          <img alt={"Sticker preview · " + ticket.ref} src={preview.src} style={{display:"block",width:"100%",borderRadius:6}}/>
          {testLink && <button type="button" className="btn" disabled={busy} onClick={()=>void testLink()}
            style={{position:"absolute",inset:"0 0 28% 58%",whiteSpace:"normal",height:"auto",background:"#10575a",color:"white"}}>
            Test phone link
          </button>}
        </div>
        <div className="shop-fields">
          <button className="btn" disabled={busy || !index} onClick={() => {pick(labels[index-1].key);say("");}}>Previous</button>
          {index+1} / {labels.length}
          <button className="btn" disabled={busy || index+1 === labels.length} onClick={() => {pick(labels[index+1].key);say("");}}>Next</button>
          <button className="linkish" disabled={busy} onClick={()=>pdf(ticket)}>PDF for this sticker</button>
          <small>QR · {phone ? "Phone card" : "Part code"}</small>
        </div>
      </div>}
    </div>
    {niimbell}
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
