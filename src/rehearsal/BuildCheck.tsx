import { lazy, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PDF_TYPE } from "../cutlist/pdf";
import { saveFileLate } from "../io/files";
import { Deferred } from "../components/Deferred";
import { Modal } from "../components/Modal";
import type { SceneData } from "../kernel/types";
import { measureJob, type MeasuredJob } from "./solids";
import type { ReviewInput } from "../review/packet";
import { Room } from "./Room";
import { preview, type Router } from "./cam";
import { crosscuts, sawKerf, type Ladders } from "./ladders";
import { shopLength, shopMark } from "./ladderMarks";
import { ladderPdf } from "./ladderPdf";
import { containsWords, navigation } from "./navigation";
import { review } from "./review";
import { layoutNotes, readMarks, reviewGroups } from "./reviewGroups";
import "./build.css";

type Data = { notes?: unknown; input: ReviewInput; bases: unknown; measured: MeasuredJob; scene: SceneData; router: Router | null };
type Report = ReturnType<typeof review>;
const message = (e: unknown) => (e instanceof Error ? e.message : "Could not check this layout.");
const LadderView = lazy(() => import("./LadderView"));
const pages = ["Checks", "Assembly", "Ladder saw plan", "Router sheets", "Ladders 3D"];

export default function BuildCheck({ load, close, blocked }: { load: (measure: typeof measureJob) => Promise<Data>; close: () => void; blocked: boolean }) {
  const [current, set] = useState<{ data: Data; report: Report }>();
  const [error, fail] = useState("");
  const [ladderError, setLadderError] = useState("");
  const [page, open] = useState(0);
  const [index, go] = useState(0);
  const [kerf, setKerf] = useState("");
  const [route, setRoute] = useState<Route>({ index: 0, step: 0 });
  const nav = useMemo(() => current && navigation(current.report.steps, current.data.input.nesting!.pieces, current.data.router?.n.pieces ?? []), [current]);
  const toSheet = useCallback(
    (tag?: string) => {
      const link = nav?.sheet(tag);
      if (link) {
        setRoute({ index: link.index, step: 0, tag: link.tag });
        open(3);
      }
    },
    [nav],
  );
  const toPart = useCallback((i: number) => {
    go(i);
    open(1);
  }, []);
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const dialog = header.current?.closest("dialog");
    if (dialog) dialog.scrollTop = 0;
  }, [page]);
  useEffect(() => {
    if (blocked) {
      fail("Select the whole job, turn off Visible only and reopen after nesting.");
      return;
    }
    let cancelled = false;
    void load(measureJob)
      .then((data) => {
        if (!cancelled) set({ data, report: review(data.input, data.bases, data.measured) });
      })
      .catch((e) => {
        if (!cancelled) fail(message(e));
      });
    return () => {
      cancelled = true;
    };
  }, [blocked]);
  return (
    <Modal label="Check assembly" className="rehearse" onCancel={close}>
      <header ref={header} className="line">
        <strong>Check assembly</strong>
        {pages.map((label, i) => (
          <button key={label} className="btn" aria-pressed={page === i} onClick={() => open(i)}>
            {label}
          </button>
        ))}
        <button className="btn" onClick={close}>
          Close
        </button>
      </header>
      {error || blocked ? (
        <p role="alert">{error || "Reopen after nesting."}</p>
      ) : !current || !nav ? (
        <p role="status">Matching the whole job to the model…</p>
      ) : (
        <>
          <div hidden={page !== 0}>
            <Checks notes={current.data.notes} input={current.data.input} report={current.report} nav={nav} toSheet={toSheet} jump={toPart} />
          </div>
          {page === 1 && <Walk scene={current.data.scene} report={current.report} index={index} go={go} nav={nav} toSheet={toSheet} />}
          {page === 2 && <Saw l={current.report.ladders} title={current.data.input.title} value={kerf} type={setKerf} />}
          {page === 4 && (ladderError ? <p role="alert">{ladderError}</p> :
            <Deferred what="Ladders 3D" fail={setLadderError} fallback={<p role="status">Opening ladders…</p>}>
              <LadderView plan={current.report.ladders} input={current.data.input} checks={current.report.ladderChecks} bearing={current.report.bearing} />
            </Deferred>)}
          {page === 3 && (current.data.router ? <Sheets r={current.data.router} route={route} setRoute={setRoute} /> : <p>No router sheets in this layout.</p>)}
        </>
      )}
    </Modal>
  );
}

type Route = { index: number; step: number; tag?: string };
type Links = { nav: ReturnType<typeof navigation>; toSheet: (tag?: string) => void };
const Checks = memo(function Checks({ input, notes, report: r, jump, nav, toSheet }: Links & { notes?: unknown; input: ReviewInput; report: Report; jump: (n: number) => void }) {
  const [term, setTerm] = useState("");
  const layout = useMemo(() => {
    const n = input.nesting!;
    const sheets = n.pieces.filter(s => s.kind === "sheet");
    const saw = sheets.filter(s => s.saw).length;
    return `Layout ${n.hash} · ${sheets.length - saw} router · ${saw} saw · Fewer sheets ${n.fewer ? "on" : "off"}`;
  }, [input]);
  const lines = layoutNotes(notes, input.nesting?.hash);
  const checks = useMemo(() => reviewGroups(input, r.findings), [input, r]);
  const [{ marks, temporary }, updateMarks] = useState(() => readMarks(checks));
  function toggle(key: string, checked: boolean) {
    const next = new Set(marks);
    if (checked) next.add(key);
    else next.delete(key);
    let failed = temporary;
    try {
      if (checked) localStorage.setItem(key, "reviewed");
      else localStorage.removeItem(key);
    } catch {
      failed = true;
    }
    updateMarks({ marks: next, temporary: failed });
  }
  const groups = useMemo(() => {
    const byKind = new Map<string, typeof r.findings>();
    const visible = checks.flatMap(({ title, rows, mark }, id) => {
      const match = rows.filter(f => containsWords([title, f.item, f.text, nav.stock(f.tag)].join(" "), term));
      for (const row of match) {
        const group = byKind.get(row.kind);
        if (group) group.push(row);
        else byKind.set(row.kind, [row]);
      }
      return match.length ? [{ title, rows: match, mark, id }] : [];
    });
    return { rows: visible.flatMap(g => g.rows), byKind, visible };
  }, [checks, term, nav]);
  const searching = !!term.trim();
  const [printing, print] = useState(false);
  const [error, fail] = useState("");
  async function saveChecks() {
    print(true);
    fail("");
    try {
      const name = searching ? "Filtered assembly checklist.pdf" : "Assembly checklist.pdf";
      await saveFileLate(name, PDF_TYPE, undefined, {}, async () => {
        const { checklist } = await import("./checklist").catch(() => { throw Error("Could not load the checklist. Reopen Check assembly and try again."); });
        const job = { title: input.title, now: input.now, layout, total: r.findings.length, filter: term };
        return checklist(job, groups.byKind, nav);
      });
    } catch (e) {
      fail(message(e));
    } finally {
      print(false);
    }
  }
  return (
    <>
      <div className="line review-tools">
        <h2>{r.findings.length ? checks.length - marks.size + (checks.length - marks.size === 1 ? " check open" : " checks open") : "No discrepancies found in the checks run"}</h2>
        {r.findings.length > 0 && (
          <>
            <button className="btn" disabled={!groups.rows.length || printing} onClick={() => void saveChecks()}>
              {printing ? "Preparing PDF…" : searching ? "Filtered checklist PDF" : "Checklist PDF"}
            </button>
            <input type="search" aria-label="Filter checks" placeholder="Cabinet, tag, sheet or issue" value={term} onChange={(e) => setTerm(e.target.value)} />
            {searching && (
              <button className="btn" onClick={() => setTerm("")}>
                Show all
              </button>
            )}
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {checks.length > 0 && (
        <p className="review-note">
          {r.findings.length} findings · {marks.size} room warnings reviewed. Repeated part checks are grouped by cabinet.
          {" "}{temporary ? "Browser storage unavailable. Marks last for this dialog only." : "Review marks stay in this browser for this layout."}
          {" "}They do not approve cuts or remove findings from the PDF.
        </p>
      )}
      <p className="review-note">{layout}</p>
      {lines.length > 0 && <details>
        <summary>Project notes from this file ({lines.length})</summary>
        <p>Saved notes only. Check current site conditions and CNC setup before cutting.</p>
        <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
      </details>}
      <div className="metrics" hidden={searching}>
        {[
          ["Nested parts matched", r.matched + " / " + r.total],
          ["Joints examined", r.joints],
          ["Measured bores", r.holes],
          ["Frame boards", r.ladders.sticks.length],
        ].map(([k, v]) => (
          <div key={k}>
            <b>{v}</b>
            {k}
          </div>
        ))}
      </div>
      <p hidden={searching} className="review-note">
        Matches count assigned tags. Check the findings, dry-fit hardware and simulate final files in Carbide Create.
      </p>
      {searching && (
        <p role="status">
          {groups.rows.length ? groups.rows.length + " of " + r.findings.length + " items" : "No matching checks. Try the part tag or show all."}
        </p>
      )}
      {groups.visible.map(({ title, rows, mark, id }) => {
        const kind = rows[0].kind;
        const reviewed = !!mark && marks.has(mark);
        const expand = ["Pull clearance", "Ladder", "Joinery", "Fit", "Layout"].includes(kind) || (kind === "Room" && !mark);
        return (
          <details className="review-group" key={id + String(searching)} open={searching || expand}>
            <summary>
              {mark ? "Room · " + rows[0].text : kind === "Room" ? "Room error" : title}
              {rows.length > 1 && <span>{rows.length} parts</span>}
              {reviewed && <span>Reviewed</span>}
            </summary>
            {rows.map((f, k) => {
              const step = nav.target(f);
              const sheet = nav.sheet(f.tag);
              return (
                <article key={k}>
                  <div>
                    {!mark && <b>{f.item}</b>}
                    {!mark && <div>{f.text}</div>}
                    {mark && (
                      <label className="site-check">
                        <input type="checkbox" checked={reviewed} onChange={e => toggle(mark, e.target.checked)} />
                        Reviewed on site
                      </label>
                    )}
                    {!sheet && nav.stock(f.tag) && <strong>{nav.stock(f.tag)}</strong>}
                  </div>
                  {(step >= 0 || sheet) && (
                    <div className="review-actions">
                      {step >= 0 && (
                        <button className="btn" aria-label={"View assembly for " + f.item} onClick={() => jump(step)}>
                          Assembly ›
                        </button>
                      )}
                      {sheet && (
                        <button className="btn" aria-label={"View S" + sheet.number + " for #" + sheet.tag} onClick={() => toSheet(sheet.tag)}>
                          S{sheet.number} ›
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </details>
        );
      })}
    </>
  );
});

function Player({ index, count, go }: { index: number; count: number; go: (n: number) => void }) {
  const [playing, play] = useState(false);
  const manual = (step: number) => {
    play(false);
    go(step);
  };
  useEffect(() => {
    if (!playing) return;
    if (index + 1 >= count) {
      play(false);
      return;
    }
    const timer = setTimeout(() => go(index + 1), 1200);
    return () => clearTimeout(timer);
  }, [playing, count, index, go]);
  return (
    <div className="line">
      <button className="btn" disabled={!index} onClick={() => manual(index - 1)}>
        Back
      </button>
      <button
        className="btn"
        onClick={() => {
          if (index + 1 === count) go(0);
          play(!playing);
        }}
      >
        {playing ? "Pause" : "Play"}
      </button>
      <button className="btn" disabled={index + 1 >= count} onClick={() => manual(index + 1)}>
        Next
      </button>
      <input aria-label="Step" type="range" min="0" max={count - 1} value={index} onChange={(e) => manual(+e.target.value)} />
      {index + 1} / {count}
    </div>
  );
}

function Walk({
  scene,
  report: { steps, findings },
  index,
  go,
  nav,
  toSheet,
}: Links & { scene: SceneData; report: Report; index: number; go: (n: number) => void }) {
  const s = steps[index];
  const [reset, pause] = useState(0);
  const jump = (i: number) => {
    pause((n) => n + 1);
    go(i);
  };
  const sheet = nav.sheet(s.tag);
  const issues = s.tag ? findings.filter((f) => f.tag === s.tag) : [];
  return (
    <>
      <div className="line">
        {[...new Set(steps.map((s) => s.group))].map((g) => (
          <button key={g} className="btn" aria-pressed={s.group === g} onClick={() => jump(steps.findIndex((a) => a.group === g))}>
            {g}
          </button>
        ))}
        <select aria-label="Assembly step" value={index} onChange={(e) => jump(+e.target.value)}>
          {steps.map((a, i) => (
            <option key={i} value={i}>
              {a.cabinet ?? a.group} · {a.title}
            </option>
          ))}
        </select>
      </div>
      <div className="split">
        <Room scene={scene} steps={steps} index={index} />
        <div className="reading" key={index}>
          <b>{s.cabinet ?? s.group}</b>
          <h2>{s.title}</h2>
          {sheet && (
            <button className="btn" onClick={() => toSheet(sheet.tag)}>
              View #{sheet.tag} on S{sheet.number} ›
            </button>
          )}
          {issues.map((f, i) => (
            <p className="part-warning" key={i}>
              <b>{f.kind}</b>
              <br />
              {f.text}
            </p>
          ))}
          {s.detail.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          <small>
            Teal shows new geometry. Orange marks measured bores through the view. Unmodeled hardware appears as instructions only. Steps show installed
            positions, without a motion or tool access test.
          </small>
        </div>
      </div>
      <Player key={reset} index={index} go={go} count={steps.length} />
      <StepFinder steps={steps} jump={jump} stop={() => pause((n) => n + 1)} />
    </>
  );
}

function StepFinder({ steps, jump, stop }: { steps: Report["steps"]; jump: (n: number) => void; stop: () => void }) {
  const [text, search] = useState("");
  const labels = useMemo(() => steps.map((s, i) => ({ i, label: [s.cabinet ?? s.group, s.title].join(" · ") })), [steps]);
  const hits = text.trim() ? labels.filter((row) => containsWords(row.label, text)) : [];
  const pick = (i: number) => {
    jump(i);
    search("");
  };
  return (
    <div className="line finder">
      <label>
        Find a step{" "}
        <input
          type="search"
          aria-label="Find a step"
          placeholder="Cabinet, part or #tag"
          value={text}
          onFocus={stop}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits.length === 1) {
              e.preventDefault();
              pick(hits[0].i);
            }
          }}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {text.trim() && (
        <>
          <span role="status">
            {!hits.length ? "No matching steps" : hits.length > 6 ? "First 6 of " + hits.length + " · Narrow your search" : hits.length + " found"}
          </span>
          <button className="btn" onClick={() => search("")}>
            Clear
          </button>
          {hits.slice(0, 6).map(({ label, i }) => (
            <button className="btn found-step" key={i} onClick={() => pick(i)}>
              {label}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

function Saw({ l, title, value, type }: { l: Ladders; title: string; value: string; type: (v: string) => void }) {
  const [error, fail] = useState("");
  const kerf = sawKerf(value);
  function save() {
    try {
      const pdf = ladderPdf(l, kerf, title);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }));
      a.download = "Ladder saw plan.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      fail(message(e));
    }
  }
  if (l.errors.length) return <p role="alert">{l.errors[0]} See Checks.</p>;
  if (!l.sticks.length) return <p>No ladder boards in this layout.</p>;
  let rows;
  try {
    rows = crosscuts(l, kerf);
  } catch (e) {
    rows = message(e);
  }
  return (
    <>
      <h2>
        {l.sticks.length} sticks · {l.ladders.length} ladders
      </h2>
      <div className="line">
        <label>
          Saw kerf from calipers (mm){" "}
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => {
              type(e.target.value);
              fail("");
            }}
          />
        </label>
        <button className="btn primary" disabled={typeof rows === "string"} onClick={save}>
          Download saw plan (PDF)
        </button>
      </div>
      <p>
        {kerf === null
          ? "Planning only. Waste includes all blade cuts. Enter measured kerf to check remaining stock."
          : "One blade width per piece. Both end trims reserved."}{" "}
        Square the end and cut on the waste side. Use a 1/16″ tape. Transfer the actual fit at ~ marks. Mark both ends. Fit -S struts between the two plain rails.
      </p>
      {error && <p role="alert">{error}</p>}
      {typeof rows === "string" ? (
        <p role="alert">{rows}</p>
      ) : (
        rows.map(({ stock: s, parts, left }) => (
          <article key={s.index}>
            <b>
              B{s.index} · {s.stock}
            </b>{" "}
            · {kerf === null ? "Waste including cuts" : "Rest"} {shopLength(left)}
            <div className="stick">
              {parts.map((p) => (
                <span key={p.tag} title={shopMark(p)} style={{ left: (100 * p.start) / s.length + "%", width: (100 * p.length) / s.length + "%" }}>
                  {shopMark(p)}
                </span>
              ))}
            </div>
            {parts.map((p) => shopMark(p) + " · " + shopLength(p.length)).join("     /     ")}
          </article>
        ))
      )}
    </>
  );
}

function Sheets({ r, route, setRoute }: { r: Router; route: Route; setRoute: (r: Route) => void }) {
  const { index: i, step, tag } = route;
  const go = useCallback((step: number) => setRoute({ index: i, step, tag }), [i, setRoute, tag]);
  const part = tag ? r.n.pieces[i].placements.find((p) => p.tag === tag) : undefined;
  const sheet = useMemo(() => {
    try {
      return preview(r, i);
    } catch (e) {
      return message(e);
    }
  }, [r, i]);
  const path = typeof sheet === "string" ? null : sheet.paths[step];
  return (
    <>
      <div className="line">
        <select
          aria-label="Router sheet"
          value={i}
          onChange={(e) => {
            setRoute({ index: +e.target.value, step: 0 });
          }}
        >
          {r.n.pieces.map((s, i) => (
            <option key={i} value={i}>
              S{s.index} · {s.stock}
            </option>
          ))}
        </select>
        Proposed .c2d layers in order · Verify motion in Carbide Create
      </div>
      {typeof sheet === "string" ? (
        <p role="alert">{sheet}</p>
      ) : !path ? (
        <p>No toolpaths.</p>
      ) : (
        <>
          {sheet.warnings.map((w, i) => (
            <p role="alert" key={i}>
              {w}
            </p>
          ))}
          <div className="split">
            <svg aria-label="Sheet operations" viewBox={"0 0 " + sheet.piece.length * 1000 + " " + sheet.piece.width * 1000}>
              {part && (
                <rect x={part.x * 1000} y={part.y * 1000} width={part.dx * 1000} height={part.dy * 1000} fill="#bfdfea" stroke="#29668f" strokeWidth={3} />
              )}
              <g transform={"translate(0 " + sheet.piece.width * 1000 + ") scale(1 -1)"} strokeWidth={2.5} fill="none">
                {sheet.paths.map((p, j) => (
                  <g
                    key={j}
                    stroke={!p.enabled ? "#a19e97" : j === step ? "#d44611" : j < step ? "#136b6b" : "#bcae96"}
                    strokeDasharray={p.enabled ? undefined : "8 4"}
                  >
                    {p.shapes.map((s, k) => (
                      <g key={k} transform={`translate(${s.position.join(" ")})`}>
                        {s.layerName.startsWith("DRILL_") && s.points.length >= 3 ? (
                          <circle cx={(s.points[0][0] + s.points[2][0]) / 2} cy={s.points[0][1]} r={Math.abs(s.points[0][0] - s.points[2][0]) / 2} />
                        ) : (
                          <polygon points={s.points.join(" ")} />
                        )}
                      </g>
                    ))}
                  </g>
                ))}
              </g>
            </svg>
            <div>
              {part && (
                <p className="marked-part">
                  Blue blank · #{part.tag} · {part.name}
                  <br />
                  Operations cover the whole sheet.
                </p>
              )}
              <h2>{path.what}</h2>
              {!path.enabled && <p role="alert">Disabled · {path.off}</p>}
              <p>
                {path.how} · {path.shapes.length} shapes
              </p>
              <b>
                #{path.toolNumber} · {path.bit}
              </b>
              <p>
                {path.rpm} rpm · {path.feed} mm/min feed · {path.plunge} mm/min plunge
              </p>
              <p>Orange is current, teal is earlier. Dashed operations are off.</p>
            </div>
          </div>
          <Player key={i} index={step} count={sheet.paths.length} go={go} />
        </>
      )}
    </>
  );
}
