import { useEffect, useMemo, useState } from "react";
import { Modal } from "../components/Modal";
import type { SceneData } from "../kernel/types";
import { measureJob, type MeasuredJob } from "./solids";
import type { ReviewInput } from "../review/packet";
import { Room } from "./Room";
import { preview, type Router } from "./cam";
import { crosscuts, sawKerf, type Ladders } from "./ladders";
import { ladderPdf } from "./ladderPdf";
import { review } from "./review";
import "./build.css";

type Data = { input: ReviewInput; bases: unknown; measured: MeasuredJob; scene: SceneData; router: Router | null };
type Report = ReturnType<typeof review>;
const message = (e: unknown) => (e instanceof Error ? e.message : "Could not check this layout.");
const pages = ["Checks", "Assembly", "Ladder saw plan", "Router sheets"];

export default function BuildCheck({ load, close, blocked }: { load: (measure: typeof measureJob) => Promise<Data>; close: () => void; blocked: boolean }) {
  const [current, set] = useState<{ data: Data; report: Report }>();
  const [error, fail] = useState("");
  const [page, open] = useState(0);
  const [index, go] = useState(0);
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
      <header className="line">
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
      ) : !current ? (
        <p role="status">Matching the whole job to the model…</p>
      ) : page === 0 ? (
        <Checks
          report={current.report}
          jump={(i) => {
            go(i);
            open(1);
          }}
        />
      ) : page === 1 ? (
        <Walk scene={current.data.scene} report={current.report} index={index} go={go} />
      ) : page === 2 ? (
        <Saw l={current.report.ladders} title={current.data.input.title} />
      ) : current.data.router ? (
        <Sheets r={current.data.router} />
      ) : (
        <p>No router sheets in this layout.</p>
      )}
    </Modal>
  );
}

function Checks({ report: r, jump }: { report: Report; jump: (n: number) => void }) {
  const kinds = [...new Set(r.findings.map((f) => f.kind))];
  return (
    <>
      <h2>{r.findings.length ? r.findings.length + " items to review" : "No discrepancies found in the checks run"}</h2>
      <div className="metrics">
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
      <p>
        Open Router sheets to verify enabled bores per sheet. Confirm hand work, tolerances, hardware and access on a dry fit. Simulate the final file in
        Carbide Create before cutting.
      </p>
      {kinds.map((kind) => {
        const rows = r.findings.filter((f) => f.kind === kind);
        return (
          <details key={kind} open={kind === "Pull clearance" || kind === "Ladder"}>
            <summary>
              {kind} · {rows.length}
            </summary>
            {rows.map(({ item, text }, k) => {
              const step = r.steps.findIndex(
                (s) =>
                  s.cabinet &&
                  (s.cabinet === item || item.startsWith(s.cabinet + " · ")) &&
                  (!item.includes("#") || item.endsWith("#" + s.title.split("#")[1])),
              );
              return (
                <article key={k}>
                  {step >= 0 ? (
                    <button className="btn" onClick={() => jump(step)}>
                      {item} ›
                    </button>
                  ) : (
                    <b>{item}</b>
                  )}{" "}
                  {text}
                </article>
              );
            })}
          </details>
        );
      })}
    </>
  );
}

function Player({ index, count, go }: { index: number; count: number; go: (n: number) => void }) {
  const [playing, play] = useState(false);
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
      <button className="btn" disabled={!index} onClick={() => go(index - 1)}>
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
      <button className="btn" disabled={index + 1 >= count} onClick={() => go(index + 1)}>
        Next
      </button>
      <input aria-label="Step" type="range" min="0" max={count - 1} value={index} onChange={(e) => go(+e.target.value)} />
      {index + 1} / {count}
    </div>
  );
}

function Walk({ scene, report: { steps }, index, go }: { scene: SceneData; report: Report; index: number; go: (n: number) => void }) {
  const s = steps[index];
  return (
    <>
      <div className="line">
        {[...new Set(steps.map((s) => s.group))].map((g) => (
          <button key={g} className="btn" aria-pressed={s.group === g} onClick={() => go(steps.findIndex((a) => a.group === g))}>
            {g}
          </button>
        ))}
        <select aria-label="Assembly step" value={index} onChange={(e) => go(+e.target.value)}>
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
          {s.detail.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          <small>
            Teal shows new geometry. Orange marks measured bores through the view. Unmodeled hardware appears as instructions only. Steps show installed
            positions, without a motion or tool access test.
          </small>
        </div>
      </div>
      <Player index={index} go={go} count={steps.length} />
    </>
  );
}

function Saw({ l, title }: { l: Ladders; title: string }) {
  const [value, type] = useState(""),
    [error, fail] = useState("");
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
          Measured saw kerf (mm){" "}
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
        Square the end, measure each piece afresh and cut on the waste side.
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
            · {kerf === null ? "Waste including cuts" : "Rest"} {+(left * 1000).toFixed(2)} mm
            <div className="stick">
              {parts.map((p) => (
                <span key={p.tag} style={{ left: (100 * p.start) / s.length + "%", width: (100 * p.length) / s.length + "%" }}>
                  #{p.tag}
                </span>
              ))}
            </div>
            {parts.map((p) => "#" + p.tag + " · " + +(p.length / 0.0254).toFixed(4) + " in").join("     /     ")}
          </article>
        ))
      )}
    </>
  );
}

function Sheets({ r }: { r: Router }) {
  const [i, select] = useState(0),
    [step, go] = useState(0);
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
            select(+e.target.value);
            go(0);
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
              <g transform={"translate(0 " + sheet.piece.width * 1000 + ") scale(1 -1)"} strokeWidth={2.5} fill="none">
                {sheet.paths.map((p, j) => (
                  <g
                    key={j}
                    stroke={!p.enabled ? "#a19e97" : j === step ? "#d44611" : j < step ? "#136b6b" : "#bcae96"}
                    strokeDasharray={p.enabled ? undefined : "8 4"}
                  >
                    {p.shapes.map((s, k) =>
                      s.layerName.startsWith("DRILL_") ? (
                        <circle key={k} cx={(s.points[0][0] + s.points[2][0]) / 2} cy={s.points[0][1]} r={Math.abs(s.points[0][0] - s.points[2][0]) / 2} />
                      ) : (
                        <polygon key={k} points={s.points.join(" ")} />
                      ),
                    )}
                  </g>
                ))}
              </g>
            </svg>
            <div>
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
