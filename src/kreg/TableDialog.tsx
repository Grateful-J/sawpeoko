// The Kreg table planner (Shop menu): the bench from above and from the front, the machine's boxes where they stand and whether
// their cables reach, the cabinets under it, and the order to do it in. "Put it in the model" makes them cabinets like any other.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal } from "../components/Modal";
import { parseLength } from "../lib/units";
import { BAYS, CABLE_IDS, FACTS, GEAR, IN, KINDS, PRESETS, SHEETS, SLIDES, START, moved, readDesign, spots, type BayId, type CableId, type Design, type FactKey, type GearId, type Kind, type SheetKey, type Slides } from "./bench";
import { CABLES, reaches, type Reach } from "./cables";
import { FrontView, PlanView, placeText } from "./PlanView";
import { feet, fitted, frac, review, type Review } from "./review";
import "./TableDialog.css";

export type ProjectSheets = Partial<Record<SheetKey, number>>;
export interface TableDialogProps {
  /** What was saved: this document's, else the last one planned on this computer; null: none. */
  saved: unknown;
  /** Project setup's caliper numbers, inches. */
  sheets: ProjectSheets;
  /** Project setup's name for its 3/4 in sheet, or "". */
  stock: string;
  onSave: (d: Design) => void;
  /** Put it in the model: the design as it fits, and as it was asked for (the one to keep). Resolves to null when it went in, else why not. */
  onPut: (d: Design, r: Review, wish: Design) => Promise<string | null>;
  onClose: () => void;
}

/** A length in inches, taken when it is left or Enter is pressed. What cannot be read or is out of range goes back. */
function Inches({ label, value, range, onSet, hint, empty }: { label: string; value: number | null; range: readonly [number, number]; onSet: (v: number | null) => void; hint?: string; empty?: string }) {
  const shown = value === null ? "" : String(Math.round(value * 1000) / 1000), [text, setText] = useState<string | null>(null), [bad, setBad] = useState("");
  const take = () => {
    if (text === null) return;
    if (empty !== undefined && text.trim() === "") {
      onSet(null);
      setBad("");
      return setText(null);
    }
    const p = parseLength(text, "in"), v = p.ok ? p.metres / IN : NaN;
    if (v >= range[0] - 1e-9 && v <= range[1] + 1e-9) {
      setBad("");
      onSet(Math.round(v * 1e4) / 1e4);
    } else setBad(p.ok ? `${range[0]} to ${range[1]} in` : "Type inches, like 4 3/4");
    setText(null);
  };
  return (
    <label className="kreg-field">
      <span>{label}</span>
      <input
        value={text ?? shown}
        placeholder={empty}
        inputMode="decimal"
        aria-label={`${label}, inches`}
        aria-invalid={bad ? true : undefined}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={take}
        onKeyDown={(e) => {
          if (e.key === "Enter") take();
        }}
      />
      {bad ? <small className="bad" role="alert">{bad}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

const STATE: Record<Reach["state"], string> = { square: "Reaches", straight: "Only cutting across", short: "Too short", unknown: "Measure yours" };
const FROM = { you: "your tape", maker: "maker", owner: "another owner's tape", photo: "from your photos" };
/** What a cable has over, or is short of, in words. */
function spare(r: Reach): string {
  if (r.have === null) return `takes ${feet(Math.ceil(r.square))}`;
  const v = r.have - (r.state === "square" ? r.square : r.straight);
  return r.state === "short" ? `${feet(Math.ceil(-v))} short` : `${feet(Math.floor(v))} to spare`;
}

/** The first line: does it work, and if not, why. */
function Verdict({ r }: { r: Review }) {
  const stops = r.checks.filter((c) => c.level === "stop"), warns = r.checks.filter((c) => c.level === "warn");
  return (
    <div className={`kreg-verdict ${stops.length ? "stop" : warns.length ? "warn" : "ok"}`} role="status" data-testid="kreg-verdict">
      <b>{stops.length ? stops[0].text : "This works."}</b>
      {stops.length ? (stops[0].fix ? <span> {stops[0].fix}</span> : null) : <span>{r.drawers.length ? ` ${r.drawers.length} drawers, ${r.space.toFixed(1)} cu ft.` : ""}{warns.length ? ` ${warns.length} to look at below.` : ""}</span>}
    </div>
  );
}

export function TableDialog({ saved, sheets, stock, onSave, onPut, onClose }: TableDialogProps) {
  const fresh = (): Design => ({ ...structuredClone(START), sheets: { ...START.sheets, ...sheets }, stock });
  // What was asked for. What is shown has the drawers that fit it now, so moving the E-stop and back loses nothing.
  const [wish, setWish] = useState<Design>(() => (saved ? readDesign(saved) : fresh()));
  const [picked, setPicked] = useState<GearId>("estop"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const d = useMemo(() => fitted(wish), [wish]), r = useMemo(() => review(d), [d]);
  const change = (over: Partial<Design>) => setWish((w) => {
    const dimensions = over.facts || over.sheets || over.side != null || over.top != null || over.depth != null || over.hand != null;
    return { ...w, ...over, ...(dimensions ? { taped: false } : {}) };
  });

  // Kept on this computer a moment after the last change, and when the dialog goes.
  const last = useRef({ wish, kept: wish, onSave });
  last.current.wish = wish;
  last.current.onSave = onSave;
  const keep = () => {
    const q = last.current;
    if (q.wish !== q.kept) q.onSave((q.kept = q.wish));
  };
  useEffect(() => {
    const t = setTimeout(keep, 400);
    return () => clearTimeout(t);
  }, [wish]);
  useEffect(() => keep, []);

  const move = (id: GearId, to: { x: number; y: number }) =>
    setWish((w) => {
      const n = moved(w, id, to);
      return n.gear[id].x === w.gear[id].x && n.gear[id].y === w.gear[id].y ? w : n;
    });
  const setBay = (id: BayId, over: Partial<Design["bays"][BayId]>) => setWish((w) => ({ ...w, bays: { ...w.bays, [id]: { ...w.bays[id], ...over } } }));
  // The E-stop's cable at each of its good places, to choose by.
  const places = useMemo(
    () =>
      spots(d).map((s) => {
        const at = fitted({ ...wish, gear: { ...wish.gear, estop: s.at } });
        return { ...s, reach: reaches(at).find((q) => q.id === "estop")! };
      }),
    [d, wish],
  );
  const put = async () => {
    setBusy(true);
    setError("");
    keep();
    const why = await onPut(d, r, wish).catch((e: unknown) => (e instanceof Error ? e.message : String(e)));
    if (why) {
      setError(why);
      setBusy(false);
    }
  };
  const preset = Object.entries(PRESETS).find(([, b]) => BAYS.every((id) => b[id].kind === wish.bays[id].kind && (b[id].kind === "open" || b[id].kind === "panel" || (b[id].count === wish.bays[id].count && b[id].topFront === wish.bays[id].topFront))))?.[0] ?? "";
  // What was changed to make the drawers fit, said out loud.
  const less = BAYS.filter((id) => wish.bays[id].kind === "drawers").flatMap((id) => {
    const a = wish.bays[id], b = d.bays[id];
    return [...(b.count < a.count ? [`${b.count} of ${a.count} drawers fit in the ${id} bay`] : []), ...(a.topFront && !b.topFront ? [`the ${id} bay's fronts are all alike, to fit`] : [])];
  });
  const unlike = (Object.keys(SHEETS) as SheetKey[]).filter((k) => sheets[k] !== undefined && Math.abs(sheets[k]! - wish.sheets[k]) > 0.002);
  const todo = r.checks.filter((c) => c.level === "todo"), problems = r.checks.filter((c) => c.level !== "todo");

  const factField = (k: FactKey): ReactNode => <Inches key={k} label={FACTS[k].label} value={wish.facts[k]} range={FACTS[k].range} hint={wish.facts[k] === FACTS[k].v ? FROM[FACTS[k].from] : "typed"} onSet={(v) => v !== null && change({ facts: { ...wish.facts, [k]: v } })} />;
  const photo = (Object.keys(FACTS) as FactKey[]).filter((k) => FACTS[k].from === "photo"), other = (Object.keys(FACTS) as FactKey[]).filter((k) => FACTS[k].from !== "photo");

  return (
    <Modal label="Kreg table" className="name-dialog stock-dialog cam-dialog kreg-dialog" onCancel={onClose}>
      <header>
        <b>Kreg table</b>
        <small>64 x 64 bench, 4 x 4 Shapeoko</small>
      </header>
      <div className="cam-panel">
        <Verdict r={r} />
        <div className="kreg-cols">
          <div className="kreg-views">
            <PlanView d={d} r={r} picked={picked} onPick={setPicked} onMove={move} />
            <p className="note" data-testid="kreg-picked">
              <b>{GEAR[picked].label}</b>: {placeText(d, picked)}. Drag it, or use the arrow keys (Shift for 4 in).
            </p>
            <ul className="kreg-key" aria-label="Cable lines">
              <li className="square">reaches</li>
              <li className="straight">only cutting across</li>
              <li className="short">too short</li>
              <li className="unknown">no length known</li>
            </ul>
            <FrontView d={d} r={r} />
          </div>
          <div className="kreg-side">
            <h5>E-stop</h5>
            <div className="kreg-spots" role="group" aria-label="E-stop places">
              {places.map((s) => (
                <button key={s.id} type="button" className="btn" aria-pressed={d.gear.estop.x === s.at.x && d.gear.estop.y === s.at.y} onClick={() => { setPicked("estop"); setWish((w) => ({ ...w, gear: { ...w.gear, estop: s.at } })); }}>
                  {s.label}
                  <small className={s.reach.state}>{STATE[s.reach.state]}, {spare(s.reach)}</small>
                </button>
              ))}
            </div>

            <h5>Cables</h5>
            <table className="kreg-cables">
              <thead>
                <tr><th>Cable</th><th>Has</th><th>Takes</th><th>Yours, in</th></tr>
              </thead>
              <tbody>
                {r.reach.map((q) => <CableRow key={q.id} q={q} onSet={(v) => change({ cables: { ...wish.cables, [q.id]: v } })} />)}
              </tbody>
            </table>
            <details>
              <summary>Where the lengths are from</summary>
              <ul className="kreg-why">{CABLE_IDS.map((id: CableId) => <li key={id}><b>{CABLES[id].label}:</b> {CABLES[id].note}</li>)}</ul>
              <p className="note">Takes: along the frame, with 4 in of slack at each plug. A cable you type in is used instead.</p>
            </details>

            <h5>Under the table</h5>
            <div className="kreg-form">
              <label className="kreg-field">
                <span>Layout</span>
                <select aria-label="Layout" value={preset} onChange={(e) => PRESETS[e.currentTarget.value] && change({ bays: structuredClone(PRESETS[e.currentTarget.value]) })}>
                  {preset ? null : <option value="">Your own</option>}
                  {Object.keys(PRESETS).map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <label className="kreg-field">
                <span>Drawers run on</span>
                <select aria-label="Drawers run on" value={wish.slides} onChange={(e) => change({ slides: e.currentTarget.value as Slides })}>
                  {Object.entries(SLIDES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                </select>
              </label>
            </div>
            {BAYS.map((id) => {
              const b = wish.bays[id], counted = b.kind === "drawers" || b.kind === "shelves" || b.kind === "slots";
              return (
                <fieldset key={id} className="kreg-bay">
                  <legend>{id[0].toUpperCase() + id.slice(1)} bay</legend>
                  <label className="kreg-field">
                    <span>Holds</span>
                    <select aria-label={`${id} bay holds`} value={b.kind} onChange={(e) => {
                      const kind = e.currentTarget.value as Kind;
                      setBay(id, { kind, count: b.count || (kind === "slots" ? 4 : 2) });
                    }}>
                      {(Object.keys(KINDS) as Kind[]).filter((k) => k !== "panel" || id === "right").map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}
                    </select>
                  </label>
                  {counted ? (
                    <label className="kreg-field">
                      <span>{b.kind === "drawers" ? "Drawers" : "Shelves"}</span>
                      <input type="number" min={1} max={b.kind === "drawers" ? 5 : 8} aria-label={`${id} bay count`} value={b.count} onChange={(e) => {
                        const n = Math.round(Number(e.currentTarget.value));
                        if (n >= 1 && n <= 8) setBay(id, { count: n });
                      }} />
                    </label>
                  ) : null}
                  {b.kind === "drawers" ? <Inches label="Top front" value={b.topFront || null} empty="all alike" range={[2, 14]} onSet={(v) => setBay(id, { topFront: v ?? 0 })} /> : null}
                </fieldset>
              );
            })}
            {less.length ? <p className="note warn" role="status">For now: {less.join("; ")}.</p> : null}
            {r.drawers.length ? (
              <details>
                <summary>Drawer sizes</summary>
                <ul className="kreg-why">{r.drawers.map((q, i) => <li key={i}>{q.bay}: inside {frac(q.w)} x {frac(q.d)} x {frac(q.h)} high, front {frac(q.face)}, comes out {frac(q.travel)} of {frac(q.length)}</li>)}</ul>
                {r.pull ? <p className="note">With {Math.round(r.pull.lb)} lb in all: {Math.round(r.pull.shut[0])} to {Math.round(r.pull.shut[1])} lb to pull, {Math.round(r.pull.out[0])} to {Math.round(r.pull.out[1])} at the end. Worked out, not tried.</p> : null}
              </details>
            ) : null}
          </div>
        </div>

        {problems.length ? (
          <>
            <h5>Look at</h5>
            <ul className="kreg-checks" data-testid="kreg-checks">
              {problems.map((c) => <li key={c.text} className={c.level}><b>{c.level === "stop" ? "Stop" : "Check"}</b> {c.text}{c.fix ? <span className="note"> {c.fix}</span> : null}</li>)}
            </ul>
          </>
        ) : null}
        <details className="cam-more">
          <summary>Order of work, {todo.length} steps</summary>
          <ol className="kreg-todo">{todo.map((c) => <li key={c.text}>{c.text}</li>)}</ol>
        </details>
        <details className="cam-more">
          <summary>Measurements{wish.taped ? "" : ": tape these before cutting"}</summary>
          <div className="kreg-form">
            {(Object.keys(SHEETS) as SheetKey[]).map((k) => <Inches key={k} label={SHEETS[k].label} value={wish.sheets[k]} range={SHEETS[k].range} hint={sheets[k] !== undefined && Math.abs(sheets[k]! - wish.sheets[k]) <= 0.002 ? "Project setup" : "caliper it"} onSet={(v) => v !== null && change({ sheets: { ...wish.sheets, [k]: v } })} />)}
            {photo.map(factField)}
          </div>
          {unlike.length ? <button type="button" className="btn" onClick={() => change({ sheets: { ...wish.sheets, ...sheets }, stock })}>Use Project setup's sheets ({unlike.map((k) => sheets[k]!.toFixed(3)).join(", ")})</button> : null}
          <details>
            <summary>More sizes</summary>
            <div className="kreg-form">
              {other.map(factField)}
              <Inches label="Cabinet depth" value={wish.depth} range={[22, 30]} onSet={(v) => v !== null && change({ depth: v })} />
              <Inches label="Gap, cabinet to 2x4" value={wish.side} range={[0.03, 1]} onSet={(v) => v !== null && change({ side: v })} />
              <Inches label="Gap, cabinet to rail" value={wish.top} range={[0.06, 4]} onSet={(v) => v !== null && change({ top: v })} />
              <Inches label="Hand room at the E-stop" value={wish.hand} range={[2.5, 8]} onSet={(v) => v !== null && change({ hand: v })} />
            </div>
            <label className="check"><input type="checkbox" checked={wish.joists} onChange={(e) => change({ joists: e.currentTarget.checked })} /><span>Two 2x4s under the shelf</span></label>
            <label className="check"><input type="checkbox" checked={wish.notched} onChange={(e) => change({ notched: e.currentTarget.checked })} /><span>Finger notches in the drawer fronts</span></label>
            <p className="note">About {Math.round(r.weight.total)} lb with the machine, of {r.weight.rating}. Shelf sag {r.sag.toFixed(2)} in.</p>
          </details>
          <label className="check"><input type="checkbox" checked={wish.taped} onChange={(e) => change({ taped: e.currentTarget.checked })} /><span>I measured these</span></label>
        </details>
        <details className="cam-more">
          <summary>Start again, or open a design</summary>
          <p className="note">The planner page in shopProjects saves a .json file. It opens here.</p>
          <button type="button" className="btn" onClick={() => setWish(fresh())}>Start again</button>{" "}
          <button type="button" className="btn" onClick={() => file.current?.click()}>Open a design…</button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            data-testid="kreg-file"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!f) return;
              void (f.size > 100_000 ? Promise.reject(new Error()) : f.text())
                .then((t) => {
                  const raw = JSON.parse(t) as Record<string, unknown> | null;
                  if (!raw || typeof raw !== "object" || !raw.facts || !raw.bays) throw new Error();
                  setWish(readDesign(raw));
                  setError("");
                })
                .catch(() => setError(`${f.name} is not a Kreg table design.`));
            }}
          />
        </details>
      </div>
      <div className="btnrow">
        <button type="button" className="btn primary" disabled={!r.ok || busy} onClick={() => void put()} title={r.ok ? undefined : "Fix the first line above"}>
          {busy ? "Putting it in…" : "Put it in the model"}
        </button>
        <button type="button" className="btn" onClick={onClose}>Close</button>
        {error ? <span className="bad" role="alert">{error}</span> : <small className="note">{wish.taped ? "The cabinets go in the cut list. The bench does not." : "Named DRAFT until you tick \"I measured these\"."}</small>}
      </div>
    </Modal>
  );
}

function CableRow({ q, onSet }: { q: Reach; onSet: (v: number | null) => void }) {
  const c = CABLES[q.id];
  return (
    <tr className={q.state} data-cable={q.id} data-state={q.state}>
      <td>{c.label}<small>{STATE[q.state]}{q.state === "unknown" ? "" : `, ${spare(q)}`}</small></td>
      <td>{q.have === null ? "?" : feet(Math.floor(q.have))}<small>{q.typed ? "yours" : q.have === null ? "not published" : FROM[c.from]}</small></td>
      <td>{feet(Math.ceil(q.state === "straight" || q.state === "short" ? q.straight : q.square))}<small>{q.state === "straight" || q.state === "short" ? "pulled straight" : "along the frame"}</small></td>
      <td><Inches label={`${c.label}, yours`} value={q.typed ? q.have : null} empty="" range={[1, 1200]} onSet={onSet} /></td>
    </tr>
  );
}
