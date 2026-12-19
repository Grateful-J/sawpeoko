import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { nameKey, sharedList, validName, type SharedProject } from "../io/sharedProjects";
import "./SharedProjects.css";

type Props = {
  current: SharedProject | null;
  name: string;
  close: () => void;
  share: (name: string) => Promise<boolean>;
  open: (source: SharedProject, assemble: boolean) => Promise<boolean>;
};

const explain = (e: unknown) => (e instanceof Error && !["TypeError", "TimeoutError"].includes(e.name) ? e.message : "Check the Home Assistant connection and refresh.");

export default function SharedProjects({ current, name, close, share, open }: Props) {
  const [rows, setRows] = useState<SharedProject[]>();
  const [error, say] = useState("");
  const [busy, wait] = useState(false);
  const [reload, refresh] = useState(0);
  const [title, setTitle] = useState(current ? "" : name);
  const [query, find] = useState("");
  useEffect(() => {
    const request = new AbortController();
    setRows(undefined);
    say("");
    sharedList(request.signal).then(
      (result) => {
        if (!request.signal.aborted) setRows(result);
      },
      (e) => {
        if (!request.signal.aborted) say(explain(e));
      },
    );
    return () => request.abort();
  }, [reload]);

  async function run(action: () => Promise<boolean>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      if (await action()) close();
    } catch (e) {
      say(explain(e));
    } finally {
      wait(false);
    }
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
      onCancel={() => {
        if (!busy) close();
      }}
    >
      <header>
        <strong>Home Assistant projects</strong>
        <button className="btn" onClick={close} disabled={busy}>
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
      {(busy || (!rows && !error)) && <p role="status">Contacting Home Assistant…</p>}
      {rows && rows.length > 0 && (
        <input type="search" aria-label="Find shared project" placeholder="Find a project" value={query} onChange={(e) => find(e.target.value)} />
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
            <button className="btn" disabled={busy} onClick={() => void run(() => open(p, false))}>
              Open
            </button>
            <button className="btn" disabled={busy} onClick={() => void run(() => open(p, true))}>
              Assemble
            </button>
          </div>
        </section>
      ))}
    </Modal>
  );
}
