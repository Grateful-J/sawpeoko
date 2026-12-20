// Progress (the Cut list pane): what is cut, what to cut next, what no longer agrees with the
// model. Every mark is one click and can be taken back. The sheets are drawn as they lie on the
// machine; on a sheet that is cut, a click on a part says it failed.
import { lazy, useMemo, useState } from "react";
import { fineU, type Units } from "../nesting/format";
import { minutesText } from "../nesting/cutTime";
import { cabinetLabel } from "../lib/assembly";
import type { Accept, CutLog, LogPart, LogSheet } from "./record";
import { metres, sameShape, type Change, type Trim } from "./shape";
import { finishes, type Question, type SheetState, type Status, type Want } from "./status";
import type { Kept } from "./mirror";
import type { BenchSource, Layout } from "./useCuts";
import type { MakeBook } from "./phones";
import { batchCode } from "../io/batch";
import { CompareProgress } from "./CompareProgress";
import { Modal } from "../components/Modal";
import "../components/SharedProjects.css";
import { Deferred } from "../components/Deferred";
import "./ProgressSection.css";

const ShopMode = lazy(() => import("./ShopMode"));
const Production = lazy(() => import("./Production"));
const Unload = lazy(() => import("./Unload"));

export interface ProgressProps {
  log: CutLog | null;
  request?: { sheet?:number };
  project?: string;
  share?: () => void;
  clearRequest?: () => void;
  /** Each cabinet's assembly for the phone cards (Shop Mode, Send to phones), made from the model when asked. */
  phoneBook?: MakeBook;
  competing?: CutLog | null;
  dirty: boolean;
  onSave: () => void;
  status: Status | null;
  benchSource?: BenchSource;
  /** Parts no stock takes: on no sheet, and not counted. */
  unplaced: number;
  busy: boolean;
  problem: string | null;
  units: Units;
  /** Why the layout on screen cannot be tracked now (null: it can). */
  startBlocked: string | null;
  /** Track the layout on screen without saving files. */
  onStart: () => void;
  onCut: (no: number, cut: boolean) => void;
  onConfirm?: (was: CutLog, next: CutLog) => void;
  onBad: (ids: string[], bad: boolean) => void;
  /** Each question's part is the one for that want from now on. */
  onAccept: (answers: { q: Question; want: Want }[], how: Accept) => void;
  onFirst: (cab: string, on: boolean) => void;
  onUndo: (() => void) | null;
  onLayout: (l: Layout) => void;
  offers: Kept[];
  onBringBack: (k: Kept) => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const who = (p: { cab: string | null; name: string }) => (p.cab ? `${cabinetLabel(p.cab)} ${p.name}` : p.name);
function Batch({ sheet }: { sheet: LogSheet }) {
  return sheet.batch ? <small className="cuts-file" title={sheet.batch}> · Batch {batchCode(sheet.batch)}</small> : null;
}

const sheetName = (s: LogSheet) => `${s.kind === "board" ? "Board" : "Sheet"} ${s.no}`;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** "1/8 in narrower now, 1/16 in longer now". */
export function changeText(c: Change, units: Units): string {
  const by = (v: number, less: string, more: string) => (v ? `${fineU(metres(Math.abs(v)), units)} ${v < 0 ? less : more}` : "");
  const all = [by(c.width, "narrower", "wider"), by(c.length, "shorter", "longer"), by(c.thickness, "thinner", "thicker")].filter(Boolean);
  if (all.length) return `${all.join(", ")} now`;
  return c.cuts ? "Its holes or dados moved" : "It comes from another sheet now";
}

/** A sheet as it lies on the machine. */
function Sheet({ sheet, mark, onPart }: { sheet: LogSheet; mark?: (p: LogPart) => string; onPart?: (p: LogPart) => void }) {
  const [, w, l] = sheet.size;
  return (
    <svg className="nest-diagram cuts-sheet" viewBox={`0 0 ${l} ${w}`} role="group" aria-label={`${sheetName(sheet)}, as it lies on the machine`}>
      <rect className="stock" width={l} height={w} />
      {sheet.parts.map((p) => {
        const [x, y, dx, dy] = p.at;
        const fs = Math.min(l * 0.04, (dx * 0.9) / (p.tag.length * 0.62), dy * 0.8);
        const pick = onPart && {
          role: "button",
          tabIndex: 0,
          "aria-pressed": !!p.bad,
          onClick: () => onPart(p),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            onPart(p);
          },
        };
        return (
          <g key={p.id} className={`part ${p.bad ? "bad" : (mark?.(p) ?? "")}`} data-part={p.id} aria-label={`${p.tag} ${who(p)}${p.bad ? ", failed" : ""}`} {...pick}>
            <title>{`${p.tag} ${who(p)}${onPart ? (p.bad ? ". Failed. Click if it is good" : ". Click if it failed") : ""}`}</title>
            <rect x={x} y={y} width={dx} height={dy} />
            <text x={x + dx / 2} y={y + dy / 2 + fs * 0.35} fontSize={fs}>{p.tag}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The part as cut, cut face up, with what to saw off hatched. */
function TrimDrawing({ cut, now, trim }: { cut: LogPart; now: Want; trim: Trim }) {
  const [, w, l] = cut.shape.s;
  const [, nw, nl] = now.shape.s;
  const flip = (x: number, y: number): [number, number] => (trim.turned ? [l - x, w - y] : [x, y]);
  return (
    <svg className="cuts-trim" viewBox={`0 0 ${l} ${w}`} role="img" aria-label="The part with its cut face up; saw off the shaded strip">
      <rect className="off" width={l} height={w} />
      <rect className="keep" x={trim.x} y={trim.y} width={nl} height={nw} />
      {(cut.shape.p ?? []).map((p, i) => <polygon key={i} className="hole" points={p.r.flatMap((v, k) => (k % 2 ? [] : [flip(v, p.r[k + 1]).join(",")])).join(" ")} />)}
      {(cut.shape.h ?? []).map(([x, y, d], i) => {
        const [cx, cy] = flip(x, y);
        return <circle key={i} className="hole" cx={cx} cy={cy} r={Math.max(d / 2, l * 0.006)} />;
      })}
    </svg>
  );
}

function Ask({ q, units, onAccept }: { q: Question; units: Units; onAccept: ProgressProps["onAccept"] }) {
  return (
    <li data-testid="cut-question" data-part={q.part.id}>
      <b>{who(q.part)}</b> <small>{sheetName(q.sheet)}, #{q.part.tag}</small>
      <div>{q.now ? `${changeText(q.change!, units)}. A new one will be cut, unless:` : "Not in the model any more."}</div>
      <div className="cuts-do">
        {q.fits ? <button type="button" className="btn" onClick={() => onAccept([{ q, want: q.fits! }], "moved")}>Use it for {who(q.fits)}</button> : null}
        {q.now && q.trim ? <button type="button" className="btn" onClick={() => onAccept([{ q, want: q.now! }], "trimmed")}>I trimmed it</button> : null}
        {q.now ? <button type="button" className="btn" onClick={() => onAccept([{ q, want: q.now! }], "kept")}>Use it as it is</button> : null}
      </div>
      {q.now && q.trim ? (
        <details>
          <summary>Where to trim</summary>
          <TrimDrawing cut={q.part} now={q.now} trim={q.trim} />
          <p className="note">Cut face up. Saw off the shaded strip: {changeText(q.change!, units).replace(/ now$/, "")}.</p>
        </details>
      ) : null}
    </li>
  );
}

export function ProgressSection(p: ProgressProps) {
  const { log, status: s, units } = p;
  // The sheet just marked stays up, to say what failed on it.
  const [at, setAt] = useState<number | null>(null);
  const [shop, setShop] = useState(false);
  const [board, setBoard] = useState(false);
  const [unload, setUnload] = useState(false);
  const [loadError, setLoadError] = useState("");
  const last = useMemo(() => (s ? finishes(s) : new Map<number, string[]>()), [s]);
  if (p.request && (!log || !s)) {
    return <Modal label="Shop Mode" className="shared-projects" onCancel={()=>p.clearRequest?.()}>
      <strong>{p.project}</strong>
      <p role="status">{p.problem || (!log ? "No saved cut run. On the export computer, save the project to Home Assistant after exporting with Include batch index." : "Checking saved sheets against the project…")}</p>
      <button className="btn" onClick={p.clearRequest}>Close</button>
    </Modal>;
  }
  if (!log) {
    return (
      <section className="cuts" data-testid="progress">
        <h4>Progress</h4>
        <p className="note">Save the Carbide Create files in Nesting. Choose Include batch index for Shop Mode labels and sheet order. Tracking alone lets you check parts without labels.</p>
        <button type="button" className="btn" disabled={!!p.startBlocked} title={p.startBlocked ?? undefined} onClick={p.onStart}>Track this layout without saving files</button>
        {p.offers.length ? (
          <details>
            <summary>Bring back a cut record from this browser</summary>
            {p.offers.map((k) => <p key={k.log.id}><button type="button" className="btn" onClick={() => p.onBringBack(k)}>{k.name ?? "Untitled"}</button> <small>{plural(k.log.sheets.filter((x) => x.cut).length, "sheet")} cut, {day(k.log.at)}</small></p>)}
          </details>
        ) : null}
      </section>
    );
  }
  const handoff = (
    <div className="cuts-save">
      <span role="status">{p.dirty ? "Unsaved changes" : "Progress in project"}</span>
      {p.dirty ? <button type="button" className="btn" onClick={p.onSave}>Save project</button> : null}
      <CompareProgress key={log.id} log={log} local={p.competing} />
    </div>
  );
  if (!s) {
    return (
      <section className="cuts" data-testid="progress">
        <h4>Progress</h4>
        {handoff}
        <p className={`note${p.problem ? " err" : ""}`} role={p.problem ? "alert" : undefined}>{p.problem ?? "Checking what is cut against the model…"}</p>
      </section>
    );
  }
  const queue = s.left.filter((l) => l.sheet === null);
  const unplanned = queue.length;
  const failures = new Set(s.failed.map((q) => q.tag));
  const waiting = queue.filter(({ want }) => failures.has(want.tag)).length;
  const hasRuns = s.ready.some((r) => r.sheet.file?.toLowerCase().endsWith(".c2d"));
  const open: SheetState | null = s.ready[0] ?? null;
  const shown = at !== null ? log.sheets.find((x) => x.no === at && x.cut) : undefined;
  const easy = s.questions.filter((q) => q.fits && q.fits.name === q.part.name);
  // The same part to the hole, its sheet under another name: one answer for all of them.
  const renamed = s.questions.filter((q) => q.now && q.now.material !== q.part.material && sameShape(q.part.shape, q.now.shape));
  const line = (r: SheetState) => {
    const done = last.get(r.sheet.no);
    return (
      <>
        {r.sheet.stock}{r.sheet.saw ? " · track saw" : ""}{r.sheet.min !== undefined ? ` · ${minutesText(r.sheet.min)}` : ""}
        {done ? <> · <b>finishes {done.map(cabinetLabel).join(", ")}</b></> : null}
        {r.spare.length ? <> · {plural(r.spare.length, "part")} on it already cut</> : null}
      </>
    );
  };
  return (
    <section className="cuts" data-testid="progress">
      <h4>Progress {p.onUndo ? <button type="button" className="linkish" onClick={p.onUndo}>Undo last mark</button> : null}</h4>
      <progress max={s.total || 1} value={s.done.length} aria-label="Parts cut" />
      <p data-testid="cuts-sum">
        <b>{s.done.length} of {plural(s.total, "part")} cut</b> · {plural(s.cut.length, "sheet")} done, {s.ready.length} to go
        {s.timed ? <> · {minutesText(s.minutes)} left{s.timed < s.ready.filter((r) => !r.sheet.saw && r.sheet.kind === "sheet").length ? " on the timed sheets" : ""}</> : null}
      </p>
      {handoff}
      {p.onConfirm && <button type="button" className="btn primary" onClick={() => { setLoadError(""); setShop(true); setUnload(false); setBoard(false); }}>Shop Mode</button>}
      {(shop || p.request) && p.onConfirm && <Deferred what="Shop Mode" fallback={<p>Opening shop…</p>} fail={text => { p.clearRequest?.(); setShop(false); setLoadError(text); }}>
        <ShopMode key={log.id} {...p} log={log} status={s} onConfirm={p.onConfirm} startLabels={!!p.request} close={() => { p.clearRequest?.(); setShop(false); }} />
      </Deferred>}
      {p.onConfirm && <button type="button" className="btn" aria-expanded={unload} onClick={() => { setAt(null); setLoadError(""); setUnload(!unload); }}>{unload ? "Close part checks" : "Check parts after cutting"}</button>}
      {p.benchSource && p.onConfirm && <button type="button" className="btn" aria-expanded={board} onClick={() => { setLoadError(""); setBoard(!board); }}>
        {board ? "Close production" : "Production board"}
      </button>}
      {loadError && <p role="alert">{loadError}</p>}
      {unload && p.onConfirm && <Deferred what="Unloading" fallback={<p>Loading part marks…</p>} fail={text => { setLoadError(text); setUnload(false); }}>
        <Unload key={log.id} log={log} status={s} commit={p.onConfirm} />
      </Deferred>}
      {p.unplaced ? <p className="note err" role="alert">{plural(p.unplaced, "part")} {p.unplaced === 1 ? "fits" : "fit"} no sheet. See Nesting. Counts exclude {p.unplaced === 1 ? "it" : "them"}.</p> : null}

      {s.stale.length ? (
        <div className="cuts-stop" role="alert" data-testid="cuts-stale">
          <b>Do not cut {s.stale.length === 1 ? sheetName(s.stale[0].sheet).toLowerCase() : `these ${s.stale.length}`}.</b> The model or the sheet's thickness changed after {s.stale.length === 1 ? "its file was" : "their files were"} saved.
          <details>
            <summary>What changed</summary>
            <ul>{s.stale.map((r) => <li key={r.sheet.no}>{sheetName(r.sheet)}<Batch sheet={r.sheet} />: {[...r.wrong.map(who), ...(r.thickness !== null ? [`the sheet is ${fineU(metres(r.thickness), units)} now, its file is for ${fineU(metres(r.sheet.size[0]), units)}`] : [])].join(", ")} <button type="button" className="linkish" onClick={() => { p.onCut(r.sheet.no, true); setAt(r.sheet.no); }}>It is already cut</button></li>)}</ul>
          </details>
        </div>
      ) : null}

      {s.questions.length ? (
        <div className="cuts-ask" data-testid="cuts-questions">
          <b>{plural(s.questions.length, "cut part")} {s.questions.length === 1 ? "does" : "do"} not match the model</b>
          {easy.length > 1 ? <p><button type="button" className="btn" onClick={() => p.onAccept(easy.map((q) => ({ q, want: q.fits! })), "moved")}>Use {easy.length} where the same part is still needed</button></p> : null}
          {renamed.length > 1 ? <p>{plural(renamed.length, "part")} only changed sheet. <button type="button" className="btn" onClick={() => p.onAccept(renamed.map((q) => ({ q, want: q.now! })), "kept")}>It is the same sheet, keep them all</button></p> : null}
          <ul>{s.questions.map((q) => <Ask key={q.part.id} q={q} units={units} onAccept={p.onAccept} />)}</ul>
        </div>
      ) : null}

      {unplanned ? (
        <div className="cuts-recut" data-testid="cuts-recut">
          <b>{plural(unplanned, "part")} on no sheet yet{waiting ? ` (${waiting} failed)` : ""}</b>
          <details>
            <summary>Recut queue ({unplanned})</summary>
            <ul className="cuts-list">{queue.map(({ want: q }) => (
              <li key={q.tag}>#{q.tag} {who(q)} <small>{q.material} · {fineU(metres(q.shape.s[0]), units)} · {failures.has(q.tag) ? "Failed" : "Needs layout"}</small></li>
            ))}</ul>
          </details>
          <div className="cuts-do">
            <button type="button" className="btn primary" onClick={() => p.onLayout("left")}>Lay out everything left</button>
            {s.ready.length ? <button type="button" className="btn" onClick={() => p.onLayout("recuts")}>Only these, keep my other files</button> : null}
          </div>
          <details><summary>Why?</summary><p className="note">Everything left uses the fewest sheets: failed parts fill gaps on sheets you still have to cut. It needs new files for all of them. Only these leaves the files you have as they are.</p></details>
        </div>
      ) : null}

      {board && p.benchSource && p.onConfirm && <Deferred what="Production" fallback={<p>Loading production…</p>} fail={text => { setLoadError(text); setBoard(false); }}>
        <Production key={log.id} log={log} status={s} source={p.benchSource} commit={p.onConfirm} />
      </Deferred>}
      {unload ? null : shown ? (
        <div className="cuts-now" data-testid="cuts-just">
          <b>{sheetName(shown)} is cut.</b><Batch sheet={shown} /> Click any part that failed.
          <Sheet sheet={shown} onPart={(q) => p.onBad([q.id], !q.bad)} />
          <div className="cuts-do">
            <button type="button" className="btn primary" onClick={() => setAt(null)}>{shown.parts.some((q) => q.bad) ? "Done" : "All good"}</button>
            <button type="button" className="btn" onClick={() => p.onBad(shown.parts.map((q) => q.id), true)}>The whole sheet failed</button>
            <button type="button" className="linkish" onClick={() => { p.onCut(shown.no, false); setAt(null); }}>Not cut yet</button>
          </div>
        </div>
      ) : open ? (
        <div className="cuts-now" data-testid="cuts-next">
          <b>Next{hasRuns && s.ready.length > 1 ? " by cabinet" : ""} · {sheetName(open.sheet).toLowerCase()}</b> <small>{line(open)}</small><Batch sheet={open.sheet} />
          {open.sheet.file ? <div className="cuts-file">{open.sheet.file}</div> : null}
          {s.ready.length > 1 && (
            <details>
              <summary>Why this sheet?</summary>
              <p>Progress groups sheets by cabinet and saves room for recuts.</p>
              {hasRuns && <p>For the CAM order, follow Run sheet.txt. Match the filename under Remaining sheets and mark the sheet you cut.</p>}
            </details>
          )}
          {open.short ? <p className="note" role="status"><b>Before you cut it:</b> {plural(open.short, "part")} on no sheet yet may fit on this one. Press Lay out everything left.</p> : null}
          <Sheet sheet={open.sheet} mark={(q) => (open.spare.includes(q) ? "spare" : "")} />
          <button type="button" className="btn primary" onClick={() => { p.onCut(open.sheet.no, true); setAt(open.sheet.no); }}>It is cut</button>
        </div>
      ) : !s.left.length && s.total > 0 && !p.unplaced ? <p><b>Every part is cut.</b></p> : null}

      <details>
        <summary>Cabinets</summary>
        <ul className="cuts-cabs">
          {s.cabs.map((c) => (
            <li key={c.name} data-cab={c.name}>
              <span>{cabinetLabel(c.name)}</span>
              <progress max={c.total} value={c.done} aria-label={`${cabinetLabel(c.name)}: parts cut`} />
              <small>{c.done === c.total ? "all cut" : `${c.done} of ${c.total}${c.sheets.length ? ` · sheet ${c.sheets.join(", ")}` : ""}${c.unplanned ? ` · ${c.unplanned} on no sheet` : ""}`}</small>
              {c.done < c.total ? <label className="check"><input type="checkbox" checked={log.first.includes(c.name)} onChange={(e) => p.onFirst(c.name, e.currentTarget.checked)} /> first</label> : null}
            </li>
          ))}
        </ul>
      </details>
      {!unload && s.ready.length > 1 ? (
        <details>
          <summary>Remaining sheets ({s.ready.length})</summary>
          <ul className="cuts-list">
            {s.ready.map((r) => (
              <li key={r.sheet.no} data-sheet={r.sheet.no}>
                <b>{sheetName(r.sheet)}</b> <small>{line(r)}{r.room ? " · kept for last, most room" : ""}</small><Batch sheet={r.sheet} />
                {r.sheet.file && <div className="cuts-file">{r.sheet.file}</div>}
                <button type="button" className="linkish" onClick={() => { p.onCut(r.sheet.no, true); setAt(r.sheet.no); }}>It is cut</button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {!unload && s.cut.length ? (
        <details>
          <summary>Cut ({s.cut.length})</summary>
          <ul className="cuts-list">{[...s.cut].sort((a, b) => b.cut!.localeCompare(a.cut!)).map((x) => <li key={x.no}><b>{sheetName(x)}</b><Batch sheet={x} /> <small>{day(x.cut!)}{x.parts.some((q) => q.bad) ? ` · ${x.parts.filter((q) => q.bad).length} failed` : ""}</small> <button type="button" className="linkish" onClick={() => setAt(x.no)}>Open</button></li>)}</ul>
        </details>
      ) : null}
    </section>
  );
}
