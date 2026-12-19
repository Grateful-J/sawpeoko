import { useState } from "react";
import type { CutLog } from "../progress/record";
import type { BenchSource } from "../progress/useCuts";
import type { Status } from "../progress/status";
import { differences } from "../progress/compare";
import { BenchNotes } from "../progress/benchNotes";
import Production from "../progress/Production";
import { Modal } from "./Modal";
import "./SharedProjects.css";
import "../progress/ProgressSection.css";

type Props = {
  review: import("../progress/phonePlans").Review;
  title: string;
  problem: string | null;
  log: CutLog | null;
  source?: BenchSource;
  status: Status | null;
  dirty: boolean;
  device: CutLog | null;
  keepOpened: (opened: CutLog, device: CutLog) => void;
  save: () => Promise<boolean>;
  close: () => void;
  commit: (was: CutLog, next: CutLog) => boolean;
};
export default function SharedAssembly(p: Props) {
  const { log, device } = p;
  const [saving, wait] = useState(false);
  const [error, say] = useState("");
  const [pending, count] = useState(0);
  const [notes] = useState(() => new BenchNotes(count));
  const [leaving, confirm] = useState(false);
  const dirty = p.dirty || pending > 0;
  function close() {
    if (saving) return;
    if (leaving) confirm(false);
    else if (dirty) confirm(true);
    else p.close();
  }
  async function save() {
    wait(true);
    confirm(false);
    say("");
    try {
      if (pending) {
        if (!log || !p.commit(log, notes.apply(log, new Date()))) throw Error("Review the current assembly before saving.");
        // The notes are in the open document now. A failed upload leaves them
        // marked unsaved there, ready to retry or keep with File > Save As.
        notes.clear();
      }
      if (!(await p.save())) say("Save did not finish. Try again.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Check your connection.");
    } finally {
      wait(false);
    }
  }
  return (
    <Modal label="Shared assembly" className="shared-projects shared-bench cuts" onCancel={close}>
      <div className="bench-actions">
        <strong>{p.title}</strong>
        <div>
          <button className="btn primary" disabled={!dirty || saving || !!device} onClick={() => void save()}>
            {saving ? "Saving…" : dirty ? "Save progress" : "Saved"}
          </button>
          <button className="btn" disabled={saving} onClick={close}>
            {leaving ? "Keep editing" : "Close"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {leaving && (
          <div role="alert">
            <p>Unsaved progress stays in this tab until you save the project.{pending > 0 && " Closing will discard typed notes you haven’t kept."}</p>
            <button className="btn" onClick={p.close}>
              {pending > 0 ? "Discard drafts and close" : "Return to editor"}
            </button>
          </div>
        )}
      </div>
      <fieldset disabled={saving || leaving}>
        {log && device ? (
          <section role="alert">
            <strong>Check the marks before continuing</strong>
            <p>Here is Home Assistant. Other is this device’s recovery copy. Compare with the physical parts.</p>
            <ul>
              {differences(log, device).map((row) => (
                <li key={row}>{row}</li>
              ))}
            </ul>
            {device.rev <= log.rev ? (
              <button className="btn" onClick={() => p.keepOpened(log, device)}>
                Replace device marks with Home Assistant’s
              </button>
            ) : (
              <p>Close to review the newer device marks in Progress.</p>
            )}
          </section>
        ) : p.problem ? (
          <p role="alert">{p.problem}</p>
        ) : !p.log ? (
          <p>Track a layout in Cut list → Progress and save this project first.</p>
        ) : p.source && p.status ? (
          <Production notes={notes} review={p.review} key={p.log.id} source={p.source} status={p.status} log={p.log} commit={p.commit} />
        ) : (
          <p>Checking the saved layout…</p>
        )}
      </fieldset>
    </Modal>
  );
}
