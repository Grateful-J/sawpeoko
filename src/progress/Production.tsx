import type { BenchNotes } from "./benchNotes";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { cabinetLabel, cutMatch } from "../lib/assembly";
import { batchCode } from "../io/batch";
import { checkText, type ShopRow } from "../cutlist/shopping";
import { actions, boardOf, checkBench, countable, identify, type Kits, type Row } from "./bench";
import { BENCH_STAGES } from "./compare";
import type { CutLog } from "./record";
import type { Status } from "./status";
import type { BenchSource } from "./useCuts";
import "./Production.css";

type Props = { notes?: BenchNotes; review?: import("./phonePlans").Review; log: CutLog; status: Status; source: BenchSource; commit: (was: CutLog, next: CutLog) => boolean | void };
type Edit = Parameters<typeof checkBench>[2];

export default function Production(p: Props) {
  const [data, setData] = useState<{ source: BenchSource; kits: Kits }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    identify(p.source, p.log.id).then(kits => { if (active) setData({ source: p.source, kits }); },
      () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [p.source, p.log.id]);
  if (failed) return <p role="alert">Cannot verify assemblies. Open the project in a secure window.</p>;
  return data?.source === p.source ? <Board {...p} kits={data.kits} /> : <p>Checking assemblies…</p>;
}

const filters = ["Ready", "Waiting", "Installed"] as const;
const group = (r: Row) => r.blocked ? "Waiting" : r.stage === 5 ? "Installed" : "Ready";
const matches = (r: Row, f: string) => f === "All" || group(r) === f || (f === "To pack" && r.unpacked > 0);
const unit = (qty: number, h: ShopRow) => h.unit === "pair" && qty !== 1 ? "pairs" : h.unit;
const item = (h: ShopRow) => [h.sku, h.name].filter(Boolean).join(" · ");
const hints = [
  "Gather the box parts. Check labels, hand work and edge treatments against the assembly sheet.",
  "Trial-fit the box before glue. Check openings and orientation.",
  "Follow the assembly sheet. Check both diagonals and the opening.",
  "Finish remaining prep. Test the hardware, drawers and fronts that apply.",
  "Verify placement, final operation and gaps in the room.",
];

function Board({ notes, review, log, source, status, commit, kits }: Props & { kits: Kits }) {
  const { rows, best, closest, finishes, detached, toPack } = useMemo(() => boardOf(log, status, source, kits), [log, status, source, kits]);
  useLayoutEffect(() => notes?.attach(rows), [notes, rows]);
  const bags = rows.filter(r => r.hardware.length);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState("");
  const [error, setError] = useState("");
  const show = (r: Row) => { setFilter("Selected"); setQuery(""); setOpen(r.name); };
  const saved = new Map(log.bench?.map((e, i) => [e.cab, i]));
  const order = (r: Row) => saved.get(r.name) ?? 1e6;
  const next = rows.filter(r => group(r) === "Ready").sort((a,b) => order(a) - order(b) || b.stage - a.stage)[0];
  const last = rows.find(r => r.name === log.bench?.[0]?.cab);
  const pick = (r: Row) => <button type="button" className="linkish" onClick={() => show(r)}>{cabinetLabel(r.name)}</button>;
  const term = query.trim().toLowerCase();
  const match = rows.filter(r => (matches(r, filter) || r.name === open)
    && (!term || cutMatch(r.name.toLowerCase(), term) || r.saved?.note.toLowerCase().includes(term)
      || r.hardwareText.includes(term)));
  const change = (row: Row, edit: Edit) => {
    try {
      const updated = checkBench(log, row, edit, new Date());
      setError("");
      if (commit(log, updated) === false) throw Error();
      if (edit.action === "note") notes?.type(row, row.saved?.note ?? "");
    } catch { setError("Check the current assembly and try again."); }
  };
  return <section className="production cuts-now" data-testid="production">
    <strong>Production board</strong>
    {last?.saved && <p>Last · {pick(last)} · {new Date(last.saved.at).toLocaleString()}
      {last.saved.note && <small> · {last.saved.note}</small>}</p>}
    {next && <p>Next · {pick(next)} · {next.next}</p>}
    {!best && closest && <p>Closest kit · {pick(closest)} · sheets {closest.boxSheets.join(", ")}</p>}
    {best && <details>
      <summary>{best.kind === "board" ? "Board" : "Sheet"} {best.no} completes {finishes.length} {finishes.length === 1 ? "kit" : "kits"} for prep</summary>
      <p>{finishes.map(cabinetLabel).join(", ")}</p>
      <div className="cuts-file">{best.batch && "Batch " + batchCode(best.batch) + " · "}{best.file ?? best.stock}</div>
      <p className="note">Most box kits completed by one ready sheet. Follow Run sheet.txt for CAM order.</p>
    </details>}
    {bags.length > 0 && <details>
      <summary>Hardware · {bags.filter(r => !r.unpacked).length}/{bags.length} bags packed</summary>
      {toPack.length > 0 && <p>Left to pack across all listed assemblies</p>}
      {toPack.map(h => <p key={h.key}><strong>{h.need} {unit(h.need, h)}</strong> · {item(h)}</p>)}
      {bags.some(r => r.changed || r.problem || r.hardware.some(h => !countable(h))) &&
        <p role="alert">Review paused bags and unknown units. Totals include only countable lines and ignore paused marks.</p>}
      <p className="note">Check Shopping for shared tools and the full project. Verify any unlisted hardware separately.</p>
    </details>}
    <p className="note">Ready counts cut parts for the next step. Check hardware separately. Save the project to transfer bench marks.</p>
    {detached.length > 0 && <details className="cuts-stop"><summary>Unmatched records ({detached.length})</summary>
      {detached.map(e => <p key={e.cab}>{e.cab} · {BENCH_STAGES[e.stage]} · {e.note}</p>)}
      <p>Compare with the current model. These marks are not applied.</p>
    </details>}
    {error && <p role="alert">{error}</p>}
    <div className="cuts-do">{["All", ...filters, ...(bags.length ? ["To pack"] : [])].map(f => <button type="button" key={f} className="btn" aria-pressed={f === filter}
      onClick={() => { setFilter(f); setOpen(""); }}>{f} {rows.filter(r => matches(r, f)).length}</button>)}</div>
    {(rows.length > 4 || bags.length > 0) && <input type="search" className="production-search" aria-label="Find assembly" placeholder="ID, name, note or hardware SKU" value={query}
      onChange={e => { if (filter === "Selected") setFilter("All"); setQuery(e.target.value); setOpen(""); }} />}
    {source.unplaced.length > 0 && <p role="alert">{source.unplaced.length} unplaced. Review Nesting, including assemblies with no placed parts.</p>}
    {!match.length && <p>No matching assemblies.</p>}
    <div className="production-list">{match.map(r => <div className="production-row" key={r.name} data-assembly={r.name}>
      <button className="production-select" type="button" aria-expanded={open === r.name} onClick={() => { if (filter === "Selected") setFilter("All"); setOpen(open === r.name ? "" : r.name); }}>
        <strong>{open === r.name ? "▾ " : "▸ "}{cabinetLabel(r.name)}</strong><span>{r.done}/{r.total} cut</span>
        <small className={r.blocked ? "blocked" : ""}>{r.changed ? r.next : [r.stage && BENCH_STAGES[r.stage], r.stage !== 5 || r.blocked ? r.next : ""].filter(Boolean).join(" · ")}</small>
        {r.unplanned > 0 && <small>{r.unplanned} awaiting layout</small>}
        {r.hardware.length > 0 && <small>{r.unpacked ? `Hardware · ${r.unpacked} ${r.unpacked === 1 ? "line" : "lines"} left` : "Hardware packed"}</small>}
        {notes?.value(r) != null ? <small>Unsaved note</small> : r.saved?.note && <small>{r.saved.note}</small>}
      </button>
      {open === r.name && review && <Instructions review={review} source={source} status={status} row={r} />}
      {open === r.name && <Work notes={notes} row={r} change={edit => change(r, edit)} />}
    </div>)}</div>
  </section>;
}

function Work({ row: r, change, notes }: { notes?: BenchNotes; row: Row; change: (edit: Edit) => void }) {
  const pending = r.parts.filter(p => !p.id);
  const edges = r.parts.filter(p => p.edge);
  const locked = !!r.problem || r.changed;
  return <div className="production-work">
    {r.problem ? <p role="alert">{r.problem}</p> : r.changed && <div role="alert">
      <p>Old marks paused at {BENCH_STAGES[r.saved!.stage]}. The model or cut pieces changed.</p>
      <button type="button" className="btn" onClick={() => change({ action: "reset" })}>Restart checks, keep note</button>
    </div>}
    {r.hardware.length > 0 && <details className="production-bag">
      <summary>Hardware bag · {r.hardware.length - r.unpacked}/{r.hardware.length} lines packed</summary>
      {r.check.map(c => <p key={c.why + c.name}>{checkText(c)}</p>)}
      {r.hardware.map(h => {
        const pack = (qty: number) => change({ action: "pack", key: h.key, qty });
        const disabled = locked || r.saved?.hold;
        if (!countable(h)) return <p key={h.key}>{item(h)} · Check quantity and unit ({h.need} {h.unit}).</p>;
        return <div key={h.key} className="production-item">
          <label className="check">
            <input type="checkbox" checked={h.qty === h.need} disabled={disabled}
              ref={el => { if (el) el.indeterminate = h.qty > 0 && h.qty < h.need; }}
              onChange={e => pack(e.target.checked ? h.need : 0)} />
            <span><strong>{h.need} {unit(h.need, h)}</strong> · {item(h)}</span>
          </label>
          {h.need > 1 && <div>
            <button type="button" className="btn" disabled={disabled || !h.qty} aria-label={"Remove one " + item(h)} onClick={() => pack(h.qty - 1)}>−</button>
            <span>{h.qty} packed · {h.need - h.qty} left</span>
            <button type="button" className="btn" disabled={disabled || h.qty === h.need} aria-label={"Pack one " + item(h)} onClick={() => pack(h.qty + 1)}>+</button>
          </div>}
        </div>;
      })}
    </details>}
    {pending.length > 0 && <details open={pending.length <= 5}>
      <summary>Still needed ({pending.length}) · {pending.filter(p => p.box).length} for assembly</summary>
      <ul>{pending.map(p => <li key={p.tag}>#{p.tag} {p.name} · {p.box ? "Assembly" : "Final fit"} · {p.state}</li>)}</ul>
    </details>}
    {!!edges.length && <details>
      <summary>Edge prep · {r.needsEdge.length} left</summary>
      {edges.map(p => <label key={p.tag} className="check">
        <input type="checkbox" disabled={locked || !p.id || r.saved?.hold} checked={!!p.id && r.edges.includes(p.id)}
          onChange={() => change({ action: "edge", id: p.id! })} />
        <span>#{p.tag} {p.name} · {p.box ? "Assembly" : "Final fit"} · {p.edge}{!p.id && " · Awaiting cut"}</span>
      </label>)}
      <p className="note">Clearing a check reopens any stage that needed it.</p>
    </details>}
    {!locked && <>
      {!r.blocked && r.stage < 5 && <p>{hints[r.stage]}</p>}
      {r.stage === 3 && r.unpacked > 0 && <p className="cuts-stop">Hardware bag incomplete. Verify missing items before test fit.</p>}
      <div className="cuts-do">
        {r.stage < 5 && <button type="button" className="btn primary" disabled={!r.canAdvance} onClick={() => change({ action: "advance" })}>{actions[r.stage]}</button>}
        {r.stage > 0 && <button type="button" className="btn" onClick={() => change({ action: "back" })}>Back one step</button>}
        <button type="button" className="btn" onClick={() => change({ action: "hold" })}>{r.saved?.hold ? "Release hold" : "Put on hold"}</button>
      </div>
      <form key={r.saved?.note} onSubmit={e => {
        e.preventDefault();
        change({ action: "note", text: String(new FormData(e.currentTarget).get("note")) });
      }}>
        <label>Location or next task<input name="note" maxLength={160} placeholder="Rack B · check top drawer" defaultValue={notes?.value(r) ?? r.saved?.note}
          onChange={notes ? e => notes.type(r, e.target.value) : undefined} /></label>
        <button className="btn">Keep note</button>
      </form>
    </>}
  </div>;
}

function Instructions({ review, source, status, row }: Required<Pick<Props, "review" | "source" | "status">> & { row: Row }) {
  const [plan, setPlan] = useState<import("./phonePlans").Guide>();
  const [message, say] = useState("");
  async function load() {
    say("Checking the assembly sheet…");
    try {
      const { instructions } = await import("./phonePlans");
      const guide = await instructions(review, row, source, status);
      setPlan(guide ?? undefined);
      say(guide ? "" : "Check the layout and matching parts in Progress before using assembly steps.");
    } catch { say("Could not load steps. Check the assembly sheet."); }
  }
  return <details onToggle={e => { if (e.currentTarget.open && !plan) void load(); }}>
    <summary>Assembly steps</summary>
    {plan ? <>
      <p>Check the assembly sheet for drawings and hand work.</p>
      <ul>{plan.pieces.map((piece,i) => <li key={i}>{piece}</li>)}</ul>
      <ol>{plan.steps.map((s, i) => <li key={i}><b>{s.title}</b><p>{s.lines.join(" ")}</p></li>)}</ol>
      {plan.checks.map((line, i) => <p key={i}>{line}</p>)}
    </> : <p role="status">{message}</p>}
  </details>;
}
