import { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";
import { download, SHZ } from "../io/files";
import { safeName } from "../nesting/cnc";
import { nameKey, readShared, sharedList, validName, type SharedProject } from "../io/sharedProjects";
import "./SharedProjects.css";

type Props = {
  current: SharedProject | null;
  name: string;
  close: () => void;
  share: (name: string) => Promise<boolean>;
  open: (source: SharedProject, destination: "editor" | "shop" | "assembly") => Promise<boolean>;
};

const explain = (e: unknown) => (e instanceof Error && !["TypeError", "TimeoutError"].includes(e.name) ? e.message : "Check the Home Assistant connection and refresh.");

export default function SharedProjects({ current, name, close, share, open }: Props) {
  const [rows, setRows] = useState<SharedProject[]>();
  const [error, say] = useState("");
  const [waiting, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const [copy, report] = useState<{ version: string; state: "reading" | "sent" | "failed"; message: string }>();
  const busy = waiting || copy?.state === "reading";
  const [reload, refresh] = useState(0);
  const [title, setTitle] = useState(current ? "" : name);
  const [query, find] = useState("");
  useEffect(() => {
    const request = new AbortController();
    setRows(undefined);
    report(undefined);
    say("");
    sharedList(request.signal).then(
      (result) => {
        if (!request.signal.aborted) setRows(result);
      },
      (e) => {
        if (!request.signal.aborted) say(explain(e));
      },
    );
    return () => {
      request.abort();
      pending.current?.abort();
    };
  }, [reload]);

  async function run(action: () => Promise<boolean>) {
    if (busy) return;
    wait(true);
    report(undefined);
    say("");
    try {
      if (await action()) close();
    } catch (e) {
      say(explain(e));
    } finally {
      wait(false);
    }
  }

  // Read exactly the selected saved revision. Never serialize or retarget the
  // open document, which can contain newer edits or be a different job.
  async function backUp(p: SharedProject) {
    if (busy || pending.current) return;
    const { version } = p;
    const request = new AbortController();
    pending.current = request;
    say("");
    report({ version, state: "reading", message: "Checking revision " + p.rev + "…" });
    try {
      const { bytes } = await readShared(p, request.signal);
      if (request.signal.aborted) return;
      const filename = "Backup - " + safeName(p.name) + " - r" + p.rev + ".shz";
      download(filename, bytes, SHZ.mime);
      report({ version, state: "sent", message: "Check browser downloads for " + filename });
    } catch (e) {
      if (!request.signal.aborted) report({ version, state: "failed", message: explain(e) });
    } finally {
      pending.current = null;
    }
  }

  function leave() {
    if (waiting) return;
    pending.current?.abort();
    close();
  }

  const trimmed = title.trim();
  const problem = !trimmed
    ? ""
    : !validName(trimmed)
      ? "Remove file punctuation and leading or trailing periods."
      : rows?.some((p) => nameKey(p.name) === nameKey(trimmed))
        ? "Name taken. Open the saved project or use another name."
        : "";
  const canShare = !!trimmed && !problem && !busy && !!rows;
  const term = nameKey(query.trim());
  const filtered = rows?.filter((p) => nameKey(p.name).includes(term));

  return (
    <Modal
      label="Home Assistant projects"
      className="shared-projects"
      onCancel={leave}
    >
      <header>
        <strong>Home Assistant projects</strong>
        <button className="btn" onClick={leave} disabled={waiting}>
          Close
        </button>
      </header>
      <p>
        {current ? (
          <>
            Open here · <b>{current.name}</b> · revision {current.rev}. <b>Save</b> updates Home Assistant. <b>Save As</b> switches to a local copy.
          </>
        ) : (
          <>This project is local. Everyone with access to this app can open and save shared projects.</>
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canShare) void run(() => share(trimmed));
        }}
      >
        <label>
          {current ? "Share a separate copy" : "Share this project"}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={96}
            placeholder="Project name"
            disabled={busy}
            aria-invalid={!!problem}
            aria-describedby={problem ? "shared-name-error" : undefined}
          />
        </label>
        <button className="btn primary" disabled={!canShare}>
          Save to Home Assistant
        </button>
      </form>
      {problem && <p id="shared-name-error">{problem}</p>}
      <header>
        <h3>Saved projects{rows && " (" + rows.length + ")"}</h3>
        <button className="btn" onClick={() => refresh((n) => n + 1)} disabled={busy}>
          Refresh
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {(waiting || (!rows && !error)) && <p role="status">Contacting Home Assistant…</p>}
      {rows && rows.length > 0 && (
        <>
          <input type="search" aria-label="Find shared project" placeholder="Find a project" value={query} disabled={busy} onChange={(e) => find(e.target.value)} />
          <small><b>Back up</b> downloads the saved revision only. Unsaved edits stay here.</small>
        </>
      )}
      {rows?.length === 0 && <p>Nothing shared yet.</p>}
      {rows && rows.length > 0 && filtered?.length === 0 && (
        <p>
          No matching projects.{" "}
          <button className="btn" onClick={() => find("")}>
            Show all
          </button>
        </p>
      )}
      {filtered?.map((p) => (
        <section className="project-entry" key={p.version}>
          <div>
            <strong>{p.name}</strong>
            <br />
            <small>
              Revision {p.rev} · {new Date(p.saved).toLocaleString()}
            </small>
            {current && nameKey(current.name) === nameKey(p.name) && (
              <div>
                {current.version === p.version
                  ? "Open on this device"
                  : p.rev > current.rev
                    ? "Newer version available"
                    : "Different copy in Home Assistant. Compare before switching."}
              </div>
            )}
          </div>
          <div className="project-actions">
            <button className="btn" disabled={busy} onClick={() => void run(() => open(p, "editor"))}>
              Open
            </button>
            <button className="btn primary" disabled={busy} onClick={() => void run(() => open(p, "shop"))}>
              Shop Mode
            </button>
            <button className="btn" disabled={busy} onClick={() => void run(() => open(p, "assembly"))}>
              Assemble
            </button>
            <button className="btn" disabled={busy} onClick={() => void backUp(p)}>
              Back up
            </button>
          </div>
          {copy?.version === p.version && <small className="backup-result" role={copy.state === "failed" ? "alert" : "status"}>{copy.message}</small>}
        </section>
      ))}
    </Modal>
  );
}
