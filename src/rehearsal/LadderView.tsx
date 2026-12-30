import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewInput } from "../review/packet";
import { baseLabel, layoutOf, lowWalls, type Placed } from "./ladderLayout";
import { diagonal, shopLength } from "./ladderMarks";
import { ladderScene } from "./ladderScene";
import type { Ladder, Ladders } from "./ladders";
import "./ladder.css";

const name = (l: Ladder) => baseLabel(l) + " · under " + l.back.frame.replace(/^Base frame /, "");

const memberName = (p: Placed) => p.sleeper ? "Strut " + (p.ladder.sleepers.indexOf(p.member) + 1) :
  p.member === p.ladder.back ? "Back rail" : "Front rail";

function Piece({ part, checked }: { part: Placed; checked: boolean }) {
  const { member: m, ladder: l, sleeper, left, axis, cut, problems } = part;
  const length = shopLength(m.length);
  const depth = l.back.y + l.back.d - l.front.y;
  return <div className="ladder-piece">
    <strong>{name(l)} · {memberName(part)} · {part.mark}</strong>
    <div>{checked && cut ? "B" + m.board + " · Cut " + cut : "Check stock"} · {length}{length.startsWith("~") && " · Transfer the actual fit"}</div>
    {problems.map((why, i) => <div role="alert" key={i}>{why}</div>)}
    {checked && (sleeper ? <>
      <div>Left edge {shopLength(left)} · Centre {shopLength(axis)}</div>
      <small>Fit -S between the rails. Measure both rails from the left, facing the front.</small>
    </> : m === l.back ? <div>Set on edge. Mark both rails from the same left end.</div> :
      <div>Close the front. Compare both diagonals to {diagonal(Math.hypot(l.front.w, depth))}.</div>)}
  </div>;
}

function Fastening({ ladder }: { ladder: Ladder }) {
  // Shop inventory and nominal reach only. See docs/research/ladder-install.md.
  const stock = Math.abs(ladder.thickness - 0.0381) < 1e-6 && Math.abs(ladder.height - 0.0889) < 1e-6;
  const clear = ladder.sleepers.every(m => m.length > 2 * (0.0635 - ladder.thickness) + 1e-6);
  return <details className="ladder-notes">
    <summary>Screws & drilling</summary>
    {stock && <p><b>2×4 joints · 2½″ construction</b><br />
      {clear ? "A flush head leaves 1″ into the strut. Verify end-grain use and required embedment with the screw maker." :
        "Opposing tips could meet. Check the joint before drilling."}</p>}
    <p>Clamp square. Transfer strut centres to both rails. Check the maker’s spacing, edge distances and pilot size. Drill clearance through the rail and pilot into the strut end.</p>
    {stock && <p><b>Ladder to wall · 3″ T25 construction</b><br />
      A flush head leaves 1½″ beyond the rail. Subtract shims and wall layers. Verify the remaining reach against the required embedment.</p>}
    <p>Level, shim and pack gaps solid. Transfer verified stud or blocking centres to the back rail. Check for wiring, pipes and strut screws. Stop if backing or the drill path is uncertain.</p>
    {!stock && <p>Choose fasteners for the actual rail, wall layers and required penetration. Check opposing screw paths.</p>}
    <p><b>Cabinet to wall · 2½″ cabinet screws</b><br />
      Fasten separately through the nailers. Confirm backing and screw reach on site.</p>
    <small>Lengths reflect shop stock. Verify suitability before use. Confirm floor anchoring separately for freestanding frames.</small>
  </details>;
}

export default function LadderView({ plan, input, checks, bearing }: { plan: Ladders; input: ReviewInput; checks: string[]; bearing: string[] }) {
  const parts = useMemo(() => layoutOf(plan), [plan]);
  const faulty = useMemo(() => parts.filter(p => p.problems.length), [parts]);
  const walls = useMemo(() => lowWalls(input), [input]);
  const [frame, choose] = useState<Ladder>();
  const [picked, select] = useState<Placed[]>([]);
  const [isolated, isolate] = useState<Placed[]>();
  const [step, go] = useState<number | null>(null);
  const [labels, label] = useState(true);
  const [room, showRoom] = useState(true);
  const [error, fail] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ReturnType<typeof ladderScene>>();
  const scope = useMemo(() => isolated ?? (frame ? parts.filter(p => p.ladder === frame) : parts), [frame, isolated, parts]);
  const count = step ?? scope.length;
  const focus = picked.at(-1) ?? (step !== null ? scope[step - 1] : undefined);
  const inRoom = !!walls.length && !frame && !isolated && room;
  const change = useCallback((next?: Ladder, subset?: Placed[]) => {
    choose(next);
    isolate(subset);
    select([]);
    go(null);
    if (window.matchMedia("(max-width: 720px)").matches) canvas.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, []);
  const toggle = useCallback((p: Placed, whole = false) => {
    if (whole) change(p.ladder);
    else select(prev => prev.includes(p) ? prev.filter(q => p !== q) : [...prev, p]);
  }, [change]);
  function place(next: number | null) {
    select([]);
    go(next);
  }
  useEffect(() => {
    if (!canvas.current) return;
    try {
      view.current = ladderScene(canvas.current, parts, walls, toggle);
    } catch {
      fail(true);
    }
    return () => view.current?.dispose();
  }, [parts, walls, toggle]);
  useEffect(() => {
    view.current?.show({ scope, count, active: focus, picked, labels, walls: inRoom });
  }, [scope, count, focus, picked, labels, inRoom]);
  if (!parts.length) return <p>{plan.errors[0] ?? "No ladder boards in this layout."}</p>;
  const current = focus?.ladder ?? frame ?? scope[0].ladder;
  const single = scope.every(p => p.ladder === current);
  const checked = !checks.length && current.butt;
  return <section aria-label="Ladder installation">
    <div className="line ladder-tools">
      <select aria-label="Ladder" value={isolated ? "picked" : frame ? parts.indexOf(scope[0]) : "all"}
        onChange={e => change(e.target.value === "all" ? undefined : parts[+e.target.value].ladder)}>
        <option value="all">{plan.ladders.length === 1 ? "One ladder" : "All " + plan.ladders.length + " ladders"} · {parts.length} pieces</option>
        {isolated && <option value="picked">Isolated · {scope.length} pieces</option>}
        {parts.map((p,i) => p.member === p.ladder.back &&
          <option key={i} value={i}>{name(p.ladder)} · {shopLength(p.member.length)}</option>)}
      </select>
      <button className="btn" onClick={() => view.current?.fit(true)}>Plan</button>
      <button className="btn" onClick={() => view.current?.fit()}>Fit 3D</button>
      {!!walls.length && !isolated && !frame && <button className="btn" aria-pressed={room} onClick={() => showRoom(!room)}>Walls</button>}
      <button className="btn" aria-pressed={labels} onClick={() => label(!labels)}>Labels</button>
    </div>
    {!!checks.length && <div role="alert">Review only · {checks[0]} See Checks before cutting.</div>}
    {!!faulty.length && <button className="btn" onClick={() => change(undefined, faulty)}>Inspect red pieces · {faulty.length}</button>}
    <div className="split">
      <div>
        <div className="ladder-scene">
          {error ? <p role="alert">3D unavailable. Enable WebGL and reopen Check assembly.</p> :
          <canvas ref={canvas} aria-label="Installed ladder pieces" />}
        </div>
        <div className="line">
          <button className="btn" onClick={() => place(0)}>Start</button>
          <button className="btn" disabled={!count} onClick={() => place(count - 1)}>Back</button>
          <input type="range" aria-label="Ladder step" min={0} max={scope.length} value={count} onChange={e => place(+e.target.value)} />
          <button className="btn primary" disabled={count === scope.length} onClick={() => place(count + 1)}>Next</button>
          <button className="btn" onClick={() => place(null)}>Complete</button>
        </div>
        <div aria-live="polite" className="ladder-readout">
          <b>{count} / {scope.length} placed</b>
          {focus ? <Piece part={focus} checked={checked} /> :
            <span>{step === 0 ? "Next · " + name(scope[0].ladder) + " · " + scope[0].mark : "Drag to orbit · Scroll to zoom · Pick pieces to isolate"}</span>}
        </div>
      </div>
      <div>
        <div className="line ladder-actions">
          <button className="btn" disabled={!picked.length} onClick={() => change(frame, scope.filter(p => picked.includes(p)))}>Isolate ({picked.length})</button>
          {picked.length > 0 && <button className="btn" onClick={() => select([])}>Clear</button>}
          {(frame || isolated) && <button className="btn" onClick={() => change()}>All ladders</button>}
        </div>
        <div key={isolated ? "isolated" : frame?.front.id ?? "all"} className="ladder-list" aria-label="Cut diagram pieces">
          {scope.map((p, i) => <div key={p.member.id}>
            {scope[i - 1]?.ladder !== p.ladder &&
              <button className="ladder-heading" onClick={() => change(p.ladder)}>{name(p.ladder)} ›</button>}
            <button className="ladder-row" aria-pressed={picked.includes(p)} aria-current={focus === p}
              disabled={i >= count} onClick={() => toggle(p)}>
              <b>{p.problems.length > 0 && "⚠ "}{p.mark}</b>
              <span>{memberName(p)}</span>
              <span>{!checks.length && p.cut && "B" + p.member.board}</span>
            </button>
          </div>)}
        </div>
        {checked && (single || focus) && <Fastening ladder={current} />}
        {checked && !single && !focus && <small>Fit -S struts between the two plain rails. Pick a piece for drilling notes.</small>}
      </div>
    </div>
    {bearing.length > 0 && <p className="review-note">Check cabinet bearing on site before cutting · {bearing.map(b => b.replace(/^Base frame /, "")).join(", ")}. See Checks.</p>}
  </section>;
}
