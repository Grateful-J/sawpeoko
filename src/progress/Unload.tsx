import { useEffect, useMemo, useRef, useState } from "react";
import { batchCode } from "../io/batch";
import { PAGE } from "./exchange";
import { confirmSheet, endpoint, heads, identity, readBook, receive, tick, value, type Book } from "./shopMarks";
import type { CutLog } from "./record";
import type { Status } from "./status";
import "./Unload.css";

type Props = { choose?: (no:number)=>void; initial?: number; log: CutLog; status: Status; commit: (was: CutLog, next: CutLog) => void };
type Plan = Awaited<ReturnType<typeof identity>>;
type Link = { origin: string; key: string };
const storeKey = (job: string) => "shop-unload-v1/" + job;

export default function Unload(p: Props) {
  const [plan, setPlan] = useState<{ log: CutLog; data: Plan } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    identity(p.log).then(data => { if (active) setPlan({ log: p.log, data }); },
      () => { if (active) setError(true); });
    return () => { active = false; };
  }, [p.log]);
  if (error) return <p role="alert">Open a valid tracked project in a secure window.</p>;
  if (!plan) return <p>Checking sheet labels…</p>;
  return <Board {...p} plan={plan.data} key={plan.data.job} changing={p.log !== plan.log} />;
}

function Board({ initial, choose, log, status, commit, plan, changing }: Props & { plan: Plan; changing: boolean }) {
  const storage = storeKey(plan.job);
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState<Link | null>(null);
  const [sync, setSync] = useState("");
  const [at, setAt] = useState<number | undefined>(initial);
  function select(no:number) {
    setAt(no);
    choose?.(no);
  }
  const current = useRef<Book | null>(null);

  // One synchronous save holds both the displayed edit and its outgoing message.
  // If another tab wrote first, require a fresh look at its marks.
  function save(next: Book) {
    const raw = localStorage.getItem(storage);
    if (raw !== null ? raw !== JSON.stringify(current.current) : current.current?.marks.length || current.current?.pending.length) throw new Error();
    localStorage.setItem(storage, JSON.stringify(next));
    setBook(current.current = next);
  }
  useEffect(() => {
    try {
      setBook(current.current = readBook(plan.job, localStorage.getItem(storage)));
    } catch { setError("Cannot read saved marks. Check browser storage before continuing."); }
    const changed = (e: StorageEvent) => {
      if (!e.key || e.key === storage) {
        setLink(null);
        setError("Storage changed in another tab. Close and reopen part checks.");
      }
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [storage, plan.job]);

  useEffect(() => {
    if (!link || error) return;
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    const poll = async () => {
      const start = current.current!;
      let delay = 5000;
      try {
        const response = await fetch(link.origin + "/marks", {
          method: "POST", headers: { Authorization: "Bearer " + link.key, "Content-Type": "application/json" },
          body: JSON.stringify({ job: start.job, cursor: start.cursor, marks: start.pending.slice(0, PAGE) }),
          credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
        });
        if (stopped) return;
        if (response.status === 401 || response.status === 403) {
          setLink(null);
          setSync("Access refused. Check the shop key and allowed origins.");
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (stopped) return;
        const b = current.current!;
        const next = receive(b, data);
        if (next.cursor !== b.cursor || !b.origin) {
          try { save({ ...next, origin: link.origin }); }
          catch { setError("Could not save shared marks. Check storage and reopen part checks."); return; }
        }
        if (next.pending.length || next.marks.length - b.marks.length === PAGE) {
          if (start.pending.length && next.cursor === start.cursor) throw new Error();
          delay = 250;
        }
        setSync("Last sync " + new Date().toLocaleTimeString());
      } catch {
        if (stopped) return;
        setSync("Offline or service unavailable. Retrying…");
        delay = 10000;
      }
      if (!stopped) timer = setTimeout(poll, delay);
    };
    void poll();
    return () => { stopped = true; abort.abort(); clearTimeout(timer); };
  }, [link, error]);

  const live = useMemo(() => book && heads(book), [book]);
  if (error) return <p className="note err" role="alert">{error}</p>;
  if (!book || !live || changing) return <p>Checking sheet labels…</p>;
  const ready = new Set(status.ready.map(r => r.sheet));
  const rows = log.sheets.map(sheet => {
    const key = plan.keys.get(sheet.no)!;
    const marks = sheet.parts.map((_, i) => value(live, key + "." + i)).join("");
    const receipt = value(live, key + ".done");
    const signed = receipt === "!" + marks;
    const local = sheet.parts.map(p => p.bad ? "f" : "g").join("");
    const mismatch = sheet.cut && local !== marks;
    const withdrawn = sheet.cut && receipt === "-" && live.has(key + ".done");
    const review = withdrawn || marks.includes("?") || (receipt !== "-" && !signed) || !!(mismatch && marks.replaceAll("-", ""));
    const count = marks.replace(/[-?]/g, "").length;
    const label = review ? "Check" : sheet.cut ? "Cut here" : !ready.has(sheet) ? "Layout changed" :
      signed ? "Confirmed elsewhere" : count + "/" + marks.length;
    return { sheet, key, marks, withdrawn, label, review, count, signed, receipt, local };
  });
  const row = rows.find(r => r.sheet.no === (at ?? status.ready[0]?.sheet.no)) ?? rows[0];
  if (!row) return <p>No sheet to unload.</p>;
  const { sheet, key, marks, review, count, signed } = row;
  const canMark = ready.has(sheet) && !sheet.cut;
  const failed = marks.split("f").length - 1;
  const complete = canMark && count === marks.length && count > 0;
  function record(id: string, v: string) {
    try { save(tick(book!, id, v)); return true; }
    catch { setError("Mark not saved. Check storage and reopen part checks."); return false; }
  }
  function confirm() {
    if (!complete || current.current !== book) return;
    const next = confirmSheet(log, sheet, marks, new Date());
    if (!record(key + ".done", "!" + marks)) return;
    commit(log, next);
    select(sheet.no);
  }
  function publishChecked() {
    if (!sheet.cut || current.current !== book) return;
    try {
      let b = book!;
      for (let i = 0; i < marks.length; i++) {
        if (marks[i] !== row.local[i]) b = tick(b, key + "." + i, row.local[i]);
      }
      save(tick(b, key + ".done", "!" + row.local));
    } catch { setError("Correction not saved. Check storage and reopen part checks."); }
  }
  const other = rows.filter(r => r.review || (!r.sheet.cut && r.signed));
  return <div className="cuts-now unload" data-testid="unload">
    <h3>Check parts after cutting</h3>
    <p>Match the batch and filename. As you take each piece off, mark it <b>Good</b> or <b>Failed</b>. Tap again to undo.</p>
    <p>Confirm the sheet to record the cut and queue failed pieces for replacement. Save the project to keep the results.</p>
    {other.length > 0 && <p role="alert">{other.map(r => <button type="button" key={r.key} className="linkish" onClick={() => select(r.sheet.no)}>#{r.sheet.no} · {r.label}</button>)}</p>}
    <label>Sheet or board<select value={sheet.no} onChange={e => select(Number(e.target.value))}>
      {rows.map(r => <option key={r.key} value={r.sheet.no}>{r.sheet.kind === "board" ? "Board" : "Sheet"} {r.sheet.no} · {r.label} · {r.sheet.stock}</option>)}
    </select></label>
    <div className="cuts-file">{sheet.batch && "Batch " + batchCode(sheet.batch) + " · "}{sheet.file ?? sheet.stock}</div>
    {row.withdrawn ? <p role="alert">Shared confirmation withdrawn. Check the local cut record.</p> : review && <p role="alert">Marks disagree. Check the labeled pieces before choosing the correct result.</p>}
    {signed && canMark && <p>Confirmed elsewhere or in a previous session. Check the pieces before recording this sheet here.</p>}
    {canMark && row.receipt !== "-" && <button type="button" className="linkish" onClick={() => record(key + ".done", "-")}>Withdraw shared confirmation</button>}
    {!canMark && <p>{sheet.cut ? "Sheet recorded here. Review corrections under Cut." : "Do not cut. Review the changed layout."}</p>}
    <p><b>{count} of {sheet.parts.length} checked · {failed} failed</b></p>
    <ul>{sheet.parts.map((q, i) => <li key={q.id}>
      <span>#{q.tag} {q.cab} {q.name}{marks[i] === "?" && <b> · Check</b>}{sheet.cut && <small> · Here {q.bad ? "failed" : "good"}</small>}</span>
      {["g", "f"].map(m => <button type="button" className="btn" key={m} disabled={!canMark} aria-pressed={marks[i] === m}
        onClick={() => record(key + "." + i, marks[i] === m ? "-" : m)}>{m === "g" ? "Good" : "Failed"}</button>)}
    </li>)}</ul>
    {sheet.cut && (review || !signed) && <button type="button" className="btn" onClick={publishChecked}>Share this project’s checked result</button>}
    {canMark && <button type="button" className="btn primary" disabled={!complete} onClick={confirm}>{review ? "Confirm reviewed sheet" : "Confirm sheet"}</button>}
    {canMark && <p className="note">Until you confirm, checks stay in this browser unless you connect below.</p>}
    {link ? <div>Shop sync · On <button type="button" className="btn" onClick={() => { setLink(null); setSync(""); }}>Disconnect</button></div> :
      <details>
        <summary>Shop sync · Share live checks on two computers (optional)</summary>
        <p>For a handoff, save the project after confirming and open that revision on the next device. Home Assistant projects work without this service.</p>
        <details><summary>Set up a Cloudflare Worker</summary>
          <ol>
            <li>Install Wrangler and sign in to Cloudflare. In the repository’s <code>shop-sync</code> folder run <code>wrangler login</code> and <code>wrangler d1 create shop-marks</code>.</li>
            <li>Copy <code>wrangler.example.toml</code> to <code>wrangler.toml</code>. Fill in the database ID and list the app origins in <code>SHOP_ORIGINS</code>, separated by commas. This window uses <code>{location.origin}</code>.</li>
            <li>Run <code>wrangler d1 execute shop-marks --remote --file=./schema.sql</code>, then <code>wrangler deploy</code>.</li>
            <li>Run <code>wrangler secret put SHOP_KEY</code>. Use at least 32 random letters and digits. Anyone with the key can submit marks for known jobs.</li>
          </ol>
          <p>Test with a spare project first. Verify the Worker address before entering the key. This browser remembers the first successful address for this job.</p>
        </details>
        <form onSubmit={e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          try {
            const origin = endpoint(String(form.get("origin")));
            if (book.origin && book.origin !== origin) { setSync("Use the original Worker for this job."); return; }
            const secret = String(form.get("secret")).trim();
            if (secret.length < 32) throw new Error();
            setSync("Connecting…");
            setLink({ origin, key: secret });
          } catch { setSync("Check the HTTPS origin and shop key (32 or more characters)."); }
        }}>
          <p>Open the same saved project on both computers. Enter the Worker’s HTTPS address without a path and the same shop key on each. Keep both panels open until the pending count is zero. Confirm locally on each computer.</p>
          <label>Worker URL<input type="url" name="origin" required defaultValue={book.origin} /></label>
          <label>Shop key<input type="password" name="secret" required autoComplete="off" /></label>
          <button className="btn">Connect</button>
        </form>
      </details>}
    {sync && <small role="status">{sync}</small>}
    {link && <small> · {book.pending.length} pending</small>}
  </div>;
}
