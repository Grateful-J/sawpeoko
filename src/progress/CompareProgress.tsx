import { useEffect, useMemo, useRef, useState } from "react";
import { pickFile, SHZ } from "../io/files";
import { createKernel } from "../kernel/client";
import { differences } from "./compare";
import { logIn, type CutLog } from "./record";

function Comparison({ log, other, name }: { log: CutLog; other: CutLog; name: string }) {
  const rows = useMemo(() => differences(log, other), [log, other]);
  return (
    <div role="status">
      <b>{name}</b>
      {rows.length ? <ul>{rows.map((row) => <li key={row}>{row}</li>)}</ul> : <p>Sheet records and marks agree.</p>}
      <p>Design edits are separate. No changes applied.</p>
    </div>
  );
}

export function CompareProgress({ log, local, review }: { review?:(other:CutLog)=>React.ReactNode; log: CutLog; local?: CutLog | null }) {
  const [other, setOther] = useState<{ log: CutLog; name: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const compare = async () => {
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    setError("");
    setOther(null);
    try {
      const file = await pickFile([SHZ], { signal, keepFolder: false });
      if (!file || signal.aborted) return;
      // Use the usual bounded project reader in a disposable worker. Never replace the
      // open document, its undo history, file handle or local recovery record.
      const reader = createKernel();
      if (!reader) throw new Error();
      const stop = () => reader.dispose();
      signal.addEventListener("abort", stop);
      try {
        await reader.init();
        const result = await reader.openShz(file.bytes);
        const found = logIn(result.opened.plugin_data);
        if (signal.aborted) return;
        if (found === "none") setError("No cut record. Choose a saved project with tracked sheets.");
        else if (found === "unreadable") setError("Cannot read these marks. Choose another saved copy.");
        else setOther({ log: found, name: file.name });
      } finally {
        signal.removeEventListener("abort", stop);
        if (!signal.aborted) stop();
      }
    } catch {
      if (!signal.aborted) setError("Could not compare. Choose a readable .shz project.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };
  if (review) return <div>
    <button type="button" className="btn" disabled={busy} onClick={()=>void compare()}>{busy ? "Reading…" : "Choose pilot project"}</button>
    {error && <p role="alert">{error}</p>}
    {other && <><p>{other.name}</p>{review(other.log)}</>}
  </div>;
  return (
    <>
      {local && <details className="cuts-stop">
        <summary>Conflicting marks on this device</summary>
        <p>Keep both copies. Check the physical parts before marking more sheets.</p>
        <Comparison log={log} other={local} name="Other record on this device" />
      </details>}
      <details>
        <summary>Switch computers</summary>
        <p>Save separate .shz copies when both computers edit. Keep the cut files with the job. Marks don’t sync automatically.</p>
        <p>Check Project setup and CNC setup on the shop computer before exporting.</p>
        <button type="button" className="btn" disabled={busy} onClick={() => void compare()}>{busy ? "Comparing…" : "Compare progress"}</button>
        {error && <p role="alert">{error}</p>}
        {other && <Comparison log={log} other={other.log} name={other.name} />}
      </details>
    </>
  );
}
