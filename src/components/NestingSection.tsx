// The Nesting section of the Cut list pane (lane 9): the cut list's parts laid out on real
// stock by the kernel. Saw (table-saw guillotine or the tightest maxrects layout), kerf and
// trim, a Stock… button for the library; three tiles (sheets, boards, yield); anything no
// stock takes, with why; then one diagram per sheet or board, drawn to scale, each part
// labelled with its tag (hover: its name and size, and the part lights up in the model;
// click: select it), the cuts in order underneath; the SVG, DXF and PDF exports; and a check of
// a Carbide Create file before it is cut (C2dCheck).
import { lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CutFocus } from "./CutListPane";
import { buildChoices, buildOrder, orderText } from "../nesting/buildOrder";
import { cabinetLabel, cutMatch, type Assembly } from "../lib/assembly";
import { onOptions } from "../c2d/options-store";
import { onShop } from "../cam/shop";
import { C2dCheck } from "./C2dCheck";
import { Deferred } from "./Deferred";
import { UnplacedParts } from "./UnplacedParts";
const BlankBatch=lazy(()=>import("./BlankBatch").then(m=>({default:m.BlankBatch})));
import type { SheetTime } from "../nesting/c2dJob";
import { minutesText } from "../nesting/cutTime";
import { bitName, LAYER_ZERO, narrowestText, orderSummary, stepBefore, stepText, type JobSheet } from "../nesting/jobsheet";
import type { Grain, NestAlgorithm, Nesting, NestSettings, Placement, StockPiece } from "../kernel/types";
import { parseLength, type UnitSystem } from "../lib/units";
import type { LogSheet } from "../progress/record";
import { unit } from "../progress/shape";
import type { Layout } from "../progress/useCuts";
import { diagram } from "../nesting/diagram";
import { handWorkLegend, KERF_MAX, nestProblems, type HandWork } from "../nesting/cnc";
import { missingSheets, type MissingSheet } from "../nesting/missingSheet";
import { canTryFewer } from "../nesting/fewer/can";
import { spacingLine, trimMin } from "../nesting/spacingFix";
import type { NestSettingsPatch } from "../nesting/settingsQueue";
import { FINISH_SAW_HELP, SCORE_INCH, SCORE_METRIC, SCORE_MIN, scoreDepthOf } from "../nesting/sawFinish";
import { exactU, ALGORITHMS, cutBody, dimsU, SAW_CUT_NOTES, sawAfterScore, fineU, glueText, JOINT_LOSS_DEFAULT, type Units, nestNote, nestSummary, pieceCount, pieceNumber, pieceYield, placedSize, reasonText, shareNote, stripText } from "../nesting/format";

export interface NestingSectionProps {
  onReview?: () => void;
  shop?: { sheets: LogSheet[]; open: (sheet?:number) => void };
  nesting: Nesting | null;
  focus?: CutFocus | null;
  defaultOrder?: import("../cam/project").CutOrder;
  assemblyOf?: (item: Placement["item"]) => Assembly | null;
  ownerOf?: (item: Placement["item"]) => string | null;
  instanceOf?: (item: Placement["item"]) => string | null;
  /** What is laid out, once a plan is tracked in Progress: the whole job, what is left of it, or
   * only what no saved sheet has. `cut`: something is cut, so the whole job cannot be saved. */
  layout?: { value: Layout; set: (l: Layout) => void; cut: boolean; nothing: boolean; unplaced: number };
  /** Why there is no nesting (the kernel refused, or is not loaded). */
  problem?: string | null;
  /** Working it out again (the diagrams are of the last result). */
  busy?: boolean;
  rounding: Units;
  /** How typed kerf and trim are read (a bare number is in these units). */
  units: UnitSystem;
  /** #100: the settings stored now (the app's state after every change, Undo and Redo
   * included). The fields show these and a change is laid over them; `nesting.settings` is
   * the last nesting worked out, 200 ms behind. Absent: the nesting's are used. */
  stored?: NestSettings | null;
  /** New settings; `patch` is what changed (the rest may be a moment old: apply the patch to the
   * settings as they are now). The saw's fields are patched one by one too: `{ overflow: { kerf } }`. */
  onSettings: (s: NestSettings, patch?: NestSettingsPatch) => void;
  onStock: () => void;
  /** Base lumber comes from a 2x4 stick (one undo step): the "Use 2x4s" button of a ripped ladder. */
  onLumber?: () => void;
  /** The sheet measures what its parts are drawn at: set it so in Stock (one undo step). */
  onMeasured?: (m: MissingSheet) => void;
  /** It measures something else: Project setup, on its Stock step. */
  onMeasuredOther?: () => void;
  /** Open CNC setup: the machine, the bits, feeds and speeds (shop data, kept on this device). */
  onCncSetup?: (tab?: "tools") => void;
  /** Open Project setup: machines, router or spindle, measured sheets and bits, asked once. */
  onProjectSetup?: () => void;
  /** Build plans (PDF): the same save as File > Export > Build plans (PDF)…. */
  onPlans?: () => void;
  /** The profile bit chosen in CNC setup (null: none). Without this prop there is no spacing line. */
  bit?: { diameter: number; name: string } | null;
  /** Space the parts for that bit: Kerf and Trim, one undo step. */
  onRenest?: () => void;
  /** Fewer sheets: whether a layout on fewer sheets is looked for in this project, and turning it on and off. */
  fewer?: { on: boolean; set: (on: boolean) => void };
  /** The pointer is over a part's rectangle (null: over none). */
  onHover: (p: Placement | null) => void;
  onSelect: (p: Placement) => void;
  /** Set the grain of a nested part's row (one undo step): "none" lets the nester turn it. */
  onGrain?: (p: Placement, grain: Grain) => void;
  /** Save SVG drawings (one piece, or every piece); without it there are no file buttons. */
  onSvg?: (piece: StockPiece | null) => void;
  onDxf?: (flavour: "lwpolyline" | "r12") => void;
  /** One DXF per sheet for a CNC router: the sheet's corner at the origin, a layer per cut. */
  onCnc?: (order?: string, indexed?: boolean, sequence?: number[]) => void;
  /** One Carbide Create project per router sheet with its toolpaths already set up, and the run sheet. */
  onC2d?: (order?: string, indexed?: boolean, sequence?: number[]) => void;
  /** The sheets' numbers in the cut order picked here ("3,1,2"), or "" for file order: the bits are
   * picked for it when bit changes are counted. */
  onSequence?: (order: string) => void;
  onPdf?: () => void;
  /** The tag of the part lit up from the model side (its rectangle shows it). */
  lit?: string | null;
  /** Mixed: turn the track saw on or off for what does not fit the CNC's sheet (one undo step). */
  onOverflow?: (on: boolean) => void;
  /** The track saw's parts with cuts a router would have made (measured), or null while unknown. */
  handWork?: HandWork[] | null;
  /** Said with that list when the saw's parts, or some of them, could not be measured. */
  handWorkNote?: string | null;
  /** Why no file can be saved from this nesting now (it is not of the model as it is: a new one
   * is being worked out, or could not be). The file buttons are off and say so. */
  blocked?: string | null;
  /** A router sheet's job sheet (its cuts measured; null when there is none to show). Without
   * it the sheets have no Job sheet button. */
  jobSheetOf?: (piece: StockPiece) => Promise<JobSheet | null>;
  /** About how long the router cuts a sheet (null: not a router sheet). */
  sheetTimeOf?: (piece: StockPiece) => Promise<{ ok: true; time: SheetTime } | { ok: false; why: string[] } | null>;
}

/** Counts up when CNC setup, or how the parts are held, changes: what was worked out from them is worked out again. */
function useSetupTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((t) => t + 1);
    const off = [onShop(again), onOptions(again)];
    return () => off.forEach((f) => f());
  }, []);
  return tick;
}

/** A router sheet's cutting time, worked out again when the nesting or the setup changes. */
function SheetTimeTag({ piece, load }: { piece: StockPiece; load: NonNullable<NestingSectionProps["sheetTimeOf"]> }) {
  const [r, setR] = useState<Awaited<ReturnType<typeof load>> | undefined>(undefined);
  const tick = useSetupTick();
  useEffect(() => {
    let stale = false;
    load(piece).then(
      (x) => !stale && setR(x),
      () => !stale && setR(null),
    );
    return () => {
      stale = true;
    };
  }, [piece, load, tick]);
  if (!r) return null;
  if (!r.ok) return <small className="cam-time none" data-testid="sheet-time" title={r.why.join("\n")}>time: fix the job sheet first</small>;
  const { total, outlines, sawSaves } = r.time;
  return (
    <small className="cam-time" data-testid="sheet-time" title="Sawpeoko's estimate of the cutting: moves between cuts are not counted, so the real run is longer">
      {minutesText(total)}
      {sawSaves !== null && sawSaves >= 1 ? <span title={`The outlines take ${minutesText(outlines)}. Nesting > Finish on the saw: score them, pull the sheet and cut them on the track saw while the next sheet runs.`}> · finish on saw: {Math.round(sawSaves)} min less</span> : null}
    </small>
  );
}

/**
 * Kerf or trim typed in a field: committed on Enter, on leaving the field, or after a pause.
 * #57: with `onClear` the field may be empty (`value` null, `placeholder` shown), and
 * clearing it calls `onClear`.
 */
function LengthField({
  label,
  value,
  units,
  rounding,
  max,
  onCommit,
  onClear,
  placeholder,
  hint,
}: {
  label: string;
  value: number | null;
  units: UnitSystem;
  rounding: Units;
  max: number;
  onCommit: (m: number) => void;
  onClear?: () => void;
  placeholder?: string;
  /** What the field's tip says before "(type a length: …)". */
  hint?: string;
}) {
  const shown = value === null ? "" : fineU(value, rounding);
  const [text, setText] = useState(shown);
  const [err, setErr] = useState<string | null>(null);
  // #98: while the person is typing in the focused field, a new reading of the stored value
  // (the pause's own commit, a nesting refresh, Undo) does not replace their text. It waits
  // for Enter, leaving the field or Escape, which end the typing.
  const typing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const before = useRef(shown);
  useEffect(() => {
    const was = before.current;
    before.current = shown;
    // Still being typed: a key since the last commit, the field still focused (focus can go
    // without a blur event reaching it), and text other than the reading it was typed over.
    // Otherwise nothing of the person's is lost, and the field follows the stored value.
    if (typing.current && document.activeElement === input.current && text !== was) return;
    typing.current = false;
    setText(shown);
    // #101: the field now shows the reading, so an error that belonged to the text before
    // goes with it. A refused length still being typed returned above, mark and all.
    setErr(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  // Lane 30 (from the #33 review): a commit reads the value and the settings as they are
  // now, not as they were when the pause timer was set. The timer used to keep its render's:
  // Enter, then the pause, committed the same length twice, and a change from outside while
  // a typed length waited (a plugin, Redo) was undone in the other field when it fired.
  const now = useRef({ value, shown, units, rounding, max, label, onCommit, onClear });
  now.current = { value, shown, units, rounding, max, label, onCommit, onClear };
  const timer = useRef<number | null>(null);
  const stopTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const commit = (t: string, paused = false) => {
    // Enter or leaving the field commits now; the pause has nothing left to do.
    stopTimer();
    const c = now.current;
    // #98: Enter ends the typing once the length is taken. A refused one is still the
    // person's text, kept with its reason; leaving the field ends the typing (onBlur).
    const taken = () => {
      if (!paused) typing.current = false;
    };
    if (t.trim() === c.shown) {
      taken();
      return setErr(null);
    }
    if (c.onClear && t.trim() === "") {
      taken();
      setErr(null);
      if (c.value !== null) c.onClear();
      return;
    }
    const r = parseLength(t, c.units);
    if (!r.ok) return setErr(r.error);
    if (r.metres < 0 || r.metres > c.max) return setErr(`${c.label}: 0 to ${fineU(c.max, c.rounding)}.`);
    taken();
    setErr(null);
    if (c.value === null || Math.abs(r.metres - c.value) > 1e-9) c.onCommit(r.metres);
    // #93: a commit reads the same when a typed length rounds to the text already shown.
    // `shown` does not change, so the effect below does not reset the field; do it here so
    // the unit the value is displayed with comes back after Enter or leaving the field.
    // Only then: a length that reads differently keeps the typed text until the new value
    // arrives (the effect shows it), instead of the old reading in between. And not on the
    // pause, which would swap the text under the caret while nothing visible has changed.
    if (!paused && fineU(r.metres, c.rounding) === c.shown) setText(c.shown);
  };
  // A short pause after typing re-nests too. #57: not an emptied optional field, which is
  // more often on its way to another length than cleared; Enter or leaving it clears it.
  useEffect(() => {
    if (text === shown || (onClear && text.trim() === "")) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      commit(text, true);
    }, 700);
    return stopTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <label className={err ? "err" : undefined} title={err ?? `${hint ?? label} (type a length: 1/8, 3/32, 3mm)`}>
      <span>{label}</span>
      <input
        ref={input}
        aria-label={label}
        value={text}
        placeholder={placeholder}
        size={5}
        onChange={(e) => {
          typing.current = document.activeElement === e.currentTarget;
          setText(e.currentTarget.value);
        }}
        onBlur={(e) => {
          typing.current = false;
          commit(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") commit(e.currentTarget.value);
          if (e.key === "Escape") {
            typing.current = false;
            setText(shown);
            setErr(null);
          }
        }}
      />
    </label>
  );
}

const TRIM_MAX = 4 * 0.0254;
const JOINT_LOSS_MAX = 0.5 * 0.0254;
// 12 in as 0.3048 m, as the kernel has it: 12 * 0.0254 rounds a hair under, so 304.8 mm
// and 1' would be refused.
const MIN_STRIP_MAX = 0.3048;
// The score (Finish on the saw): at most 1 in here, as the kernel has it; the files check half the sheet.
const SCORE_MAX = 0.0254;

/** A CNC router with a 1/4 in (6 mm) bit: the tightest layout, parts 3/8 in (10 mm) apart so
 * one part's cut never reaches the next, and a 1/2 in (13 mm) margin at every sheet edge for
 * the hold-downs and a sheet that is not quite square or full size. */
export function cncSettings(metric: boolean): Pick<NestSettings, "algorithm" | "kerf" | "trim"> {
  return metric ? { algorithm: "maxrects", kerf: 0.01, trim: trimMin(true) } : { algorithm: "maxrects", kerf: 0.375 * 0.0254, trim: 0.5 * 0.0254 };
}

function PieceDiagram({ piece, rounding, names, hits, lit, onHover, onSelect }: { piece: StockPiece; rounding: Units; names: Map<Placement, string>; hits: Set<Placement>; lit?: string | null; onHover: (p: Placement | null) => void; onSelect: (p: Placement) => void }) {
  const d = useMemo(() => diagram(piece), [piece]);
  const [over, setOver] = useState<string | null>(null);
  const S = 1000; // millimetres: friendlier numbers in the viewBox
  // The diagram is drawn the pane's width, so a tag about 10 px tall is 1/25 of the
  // stock's length (then smaller where a part is too small for it).
  const font = d.width * S * 0.04;
  return (
    <svg
      className="nest-diagram"
      viewBox={`0 0 ${d.width * S} ${d.height * S}`}
      role="img"
      aria-label={`${pieceNumber(piece)}: ${pieceCount(piece)}, ${pieceYield(piece, rounding)}`}
      onMouseLeave={() => {
        setOver(null);
        onHover(null);
      }}
    >
      <rect className="stock" x={0} y={0} width={d.width * S} height={d.height * S} />
      {d.usable ? <rect className="trim" x={d.usable.x * S} y={d.usable.y * S} width={d.usable.w * S} height={d.usable.h * S} /> : null}
      {d.parts.map((q) => {
        // #49: the model's part lights every strip of its glue-up ("4a" lights "4a.1", "4a.2").
        const on = hits.has(q.p) || over === q.p.tag || lit === q.p.tag || (!!q.p.strip && lit === q.p.tag.slice(0, q.p.tag.lastIndexOf(".")));
        const fs = Math.max(0, Math.min(font, (q.w * S * 0.9) / (q.p.tag.length * 0.62), q.h * S * 0.8));
        return (
          <g
            key={q.p.tag}
            className={`part${on ? " on" : ""}`}
            data-tag={q.p.tag}
            onMouseEnter={() => {
              setOver(q.p.tag);
              onHover(q.p);
            }}
            onClick={() => onSelect(q.p)}
          >
            <title>{`${q.p.tag} ${names.get(q.p)}${stripText(q.p)}: ${dimsU(...placedSize(q.p), rounding)}${q.p.turned ? " (turned)" : ""}. Click to select it and set its grain.`}</title>
            <rect x={q.x * S} y={q.y * S} width={q.w * S} height={q.h * S} />
            {fs > font * 0.18 ? (
              <text x={(q.x + q.w / 2) * S} y={(q.y + q.h / 2) * S + fs * 0.35} fontSize={fs}>
                {q.p.tag}
              </text>
            ) : null}
          </g>
        );
      })}
      {d.cuts.map((c) => (
        <line key={c.c.n} className={`cut${c.c.trim ? " trimcut" : ""}`} x1={c.x1 * S} y1={c.y1 * S} x2={c.x2 * S} y2={c.y2 * S} />
      ))}
    </svg>
  );
}

/** A router sheet's job sheet, as CNC files writes it in the job sheets file: a box to tick for
 * each of the file's cut layers, its bit and feeds, the cut order, the parts. Worked out again
 * when the nesting or CNC setup changes. The ticks are for this screen only, and start again
 * with each nesting (the view is keyed by it). */
function JobSheetView({ piece, load }: { piece: StockPiece; load: (piece: StockPiece) => Promise<JobSheet | null> }) {
  const [js, setJs] = useState<JobSheet | null | undefined>(undefined);
  const shopTick = useSetupTick();
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let stale = false;
    load(piece).then(
      (r) => !stale && setJs(r),
      () => !stale && setJs(null),
    );
    return () => {
      stale = true;
    };
  }, [piece, load, shopTick]);
  if (js === undefined) return <p className="note" data-testid="job-sheet">Working out the job sheet…</p>;
  if (js === null) return <p className="note err" data-testid="job-sheet">No job sheet: this sheet is not one of the router's, or the nesting has changed.</p>;
  const cut = js.layers.filter((l) => l.cut);
  const done = cut.filter((l) => ticked.has(l.name)).length;
  const toggle = (name: string) =>
    setTicked((t) => {
      const next = new Set(t);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  return (
    <section className="job-sheet" data-testid="job-sheet" aria-label={`Job sheet: ${js.number}`}>
      <dl className="cam-result job-facts">
        <dt>DXF</dt>
        <dd data-testid="job-file">{js.file}</dd>
        <dt>In the file</dt>
        <dd>{js.label}</dd>
        <dt>Stock</dt>
        <dd>{js.stock}</dd>
        <dt>Material</dt>
        <dd data-testid="job-material">{js.material}</dd>
        <dt>Thickness</dt>
        <dd>{js.thickness}</dd>
        <dt>XY zero</dt>
        <dd>{js.datum}</dd>
        <dt>Z zero</dt>
        <dd>{js.zZero}</dd>
        <dt>Feeds</dt>
        <dd>{js.setup}</dd>
      </dl>
      {js.notes.length ? (
        <ul className="cam-warnings" role="alert">
          {js.notes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : null}
      <h5>
        Layers: {done} of {cut.length} with a toolpath
      </h5>
      <p className="note">Every layer except STOCK and LABELS must have a toolpath. Tick each one in your CAM program's layer list as you give it one.</p>
      <ol className="job-layers">
        {js.layers.map((l) => (
          <li key={l.name} data-layer={l.name} data-cut={l.cut ? "true" : "false"} data-fits={l.fits === null ? undefined : String(l.fits)}>
            {l.cut ? (
              <label className="check">
                <input type="checkbox" checked={ticked.has(l.name)} onChange={() => toggle(l.name)} aria-label={`${l.name} has its toolpath`} />
                <b>{l.exportName ?? l.name}</b> <small>{`${l.shapes} shape${l.shapes === 1 ? "" : "s"}`}</small>
              </label>
            ) : (
              <div className="check">
                <b>{l.exportName ?? l.name}</b> <small>reference: no toolpath</small>
              </div>
            )}
            <div className="job-what">{l.toolpath}</div>
            {l.cut ? (
              <dl className="job-detail">
                {l.depth ? (
                  <>
                    <dt>Depth</dt>
                    <dd>{l.depth}</dd>
                  </>
                ) : null}
                <dt>Bit</dt>
                <dd data-testid="job-bit">{l.tool ? `${bitName(l.tool, js.metric)}: ${l.toolWhy}` : `CHOOSE A BIT: ${l.toolWhy}`}</dd>
                {l.narrowest ? (
                  <>
                    <dt>Narrowest</dt>
                    <dd>{narrowestText(l, js.metric)}</dd>
                  </>
                ) : null}
                {/* A div groups each dt with its dd: the only element a dl may hold besides them. */}
                {l.feeds.map((f) => (
                  <div key={f.label} className="job-feed">
                    <dt>{f.label}</dt>
                    <dd>
                      {f.value}
                      {f.conf ? <span className="cam-src" data-conf={f.conf} title={f.from}>{f.conf}</span> : null}
                      {f.from ? <small>{f.from}</small> : null}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {l.fitNotes.length || l.warnings.length ? (
              <ul className="cam-warnings" data-testid="job-warnings">
                {l.fitNotes.map((t) => (
                  <li key={t} data-level="fit">
                    <b>Fit</b> {t}
                  </li>
                ))}
                {l.warnings.map((w, i) => (
                  <li key={`${w.id}-${i}`} data-warning={w.id} data-level={w.level}>
                    <b>{w.level === "stop" ? "Stop" : "Check"}</b> {w.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      <h5 data-testid="job-order">Cut order: {orderSummary(js)}</h5>
      <p className="note">Drills and pockets first, cutouts next, profiles last, so the parts stay held down while their inside cuts are made. Layers that share a bit are cut together.</p>
      <ol className="job-order">
        {js.order.map((st, k) => (
          <li key={k} data-change={st.change ? "true" : undefined} data-choose={st.tool ? undefined : "true"} data-misfit={st.misfit.length ? "true" : undefined}>
            {stepBefore(st).map((b) => (
              <small key={b}>{b.replace(/^\w/, (c) => c.toUpperCase())}.</small>
            ))}
            {stepText(st, k, js.metric).replace(/^\d+\. /, "")}
          </li>
        ))}
      </ol>
      <h5>Parts, smallest first</h5>
      <p className="note">{js.holdDown}</p>
      <ul className="job-parts">
        {js.parts.map((q) => (
          <li key={q.tag} data-hold={q.holdDown ? "true" : undefined}>
            {q.holdDown ? <b className="job-hold">Hold down</b> : null} <span className="tag">{q.tag}</span> {q.name}
            {q.cabinet ? ` (${q.cabinet})` : ""}: {q.size}
            <small>Face up: {q.faceUp}</small>
            <small>{q.grainText}</small>
          </li>
        ))}
      </ul>
      {js.flip.length ? (
        <>
          <h5>FLIP_ layers</h5>
          {js.flip.map((t) => (
            <p key={t} className="note">
              {t}
            </p>
          ))}
        </>
      ) : null}
      {js.compression ? <p className="note job-compression">{js.compression}</p> : null}
      {js.saw ? <p className="note">{js.saw}</p> : null}
      <p className="note">{LAYER_ZERO}</p>
      <small className="note">CNC files saves every router sheet's job sheet in one text file after the DXFs, and the PDF has this one after the sheet's page, with the part labels at the end.</small>
    </section>
  );
}

/** "2 pockets, 12 holes" for a track saw part's hand work. */
export function handWorkCounts(w: HandWork): string {
  const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const bits = [w.pockets ? plural(w.pockets, "pocket", "pockets") : "", w.holes ? plural(w.holes, "hole", "holes") : "", w.cutouts ? plural(w.cutouts, "cutout", "cutouts") : "", w.shaped ? "a shaped outline" : ""].filter(Boolean);
  return bits.join(", ");
}

/** The grain choices for a nested part, as the nester reads them. */
const GRAIN_OPTIONS: [Grain, string][] = [
  ["length", "Along the length"],
  ["width", "Across the width"],
  ["none", "No grain (free to turn)"],
];

// A view of the original pieces. Jobs, exports and warnings always use the complete nesting.
type DiagramView = { route: string; at: number; all?: boolean };
const initialView: DiagramView = { route: "", at: 0 };
const routeOf = (piece: StockPiece) => piece.kind === "board" ? "Boards" : piece.saw ? "Track saw" : "Sheets";

function useDiagrams({ nesting, defaultOrder, assemblyOf, ownerOf, instanceOf, focus, busy, blocked, problem, onSequence, rounding }: NestingSectionProps) {
  const navRef = useRef<HTMLDivElement>(null);
  const waiting = !!(busy || blocked || problem || !nesting);
  const [search, find] = useState("");
  // A run or a single cabinet is a temporary override. Follow a changed setup immediately.
  const [priority, prioritize] = useState<string>(defaultOrder ?? "");
  const choices = useMemo(() => nesting && assemblyOf ? buildChoices(nesting, assemblyOf) : null, [nesting, assemblyOf]);
  const order = useMemo(() => nesting && choices && priority ? buildOrder(nesting, choices, priority) : undefined, [nesting, choices, priority]);
  const steps = order ? order.pieces.map((q) => q.index).join(",") : "";
  useEffect(() => onSequence?.(steps), [steps, onSequence]);
  const [normal, setNormal] = useState(initialView);
  // Keep the user's place in the full layout while following a link from Parts.
  const [linked, setLinked] = useState<DiagramView & { target: CutFocus }>();
  const long = (nesting?.pieces.length ?? 0) > 12;
  const view = !focus ? normal : linked?.target === focus ? linked : { ...initialView, all: false };
  const { route, at } = view;
  const together = view.all ?? !long;
  const change = (patch: Partial<DiagramView>) => {
    if (focus) setLinked({ ...view, ...patch, target: focus });
    else setNormal({ ...view, ...patch });
  };
  useEffect(() => {
    if (!focus) setLinked(undefined);
    if (!nesting) {
      prioritize(defaultOrder ?? "");
      find("");
      setNormal(initialView);
    }
  }, [nesting, focus, defaultOrder]);
  useLayoutEffect(() => {
    prioritize(defaultOrder ?? "");
    find("");
    setNormal(initialView);
  }, [defaultOrder]);
  useLayoutEffect(() => {
    if (!focus || waiting) return;
    navRef.current?.focus({ preventScroll: true });
    navRef.current?.scrollIntoView?.({ block: "start" });
  }, [focus, waiting]);
  const index = useMemo(() => {
    const names = new Map<Placement, string>();
    const text = new Map<Placement, string>();
    for (const piece of nesting?.pieces ?? []) {
      for (const q of piece.placements) {
        const owner = ownerOf?.(q.item);
        const instance = instanceOf?.(q.item);
        const name = (owner ? cabinetLabel(owner) + " · " : "") + (instance || q.name);
        names.set(q, name);
        text.set(q, [q.tag, q.name, owner, instance, piece.stock, piece.material].join(" ").toLowerCase());
      }
    }
    return { names, text };
  }, [nesting, ownerOf, instanceOf]);
  const { matches, counts, unplaced } = useMemo(() => {
    const counts = new Map<string, number>();
    const matches = (order?.pieces ?? nesting?.pieces ?? []).filter((piece) => {
      if (focus && !piece.placements.some((q) => focus.includes(q.item))) return false;
      const k = routeOf(piece);
      counts.set(k, (counts.get(k) ?? 0) + 1);
      return true;
    });
    const unplaced = focus ? nesting?.unplaced.filter((u) => focus.includes(u.item)) ?? [] : [];
    return { matches, counts, unplaced };
  }, [nesting, focus, order]);
  const active = counts.has(route) ? route : "";
  const { pieces, hits } = useMemo(() => {
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hits = new Set<Placement>();
    const pieces = matches.filter((piece) => {
      if (active && active !== routeOf(piece)) return false;
      if (!focus && !terms.length) return true;
      const before = hits.size;
      for (const q of piece.placements) {
        const found = focus ? focus.includes(q.item) : terms.every((t) => t.startsWith("#") ? q.tag.toLowerCase() === t.slice(1) : cutMatch(index.text.get(q)!, t));
        if (found) hits.add(q);
      }
      return hits.size > before;
    });
    return { pieces, hits: !focus && !terms.length && order?.target ? order.target : hits };
  }, [matches, index, focus, active, search, order]);
  const pos = Math.max(0, Math.min(at, pieces.length - 1));
  if (focus && waiting) return { nav: null, order, long, hits, names: index.names, shown: [] };
  const nav = nesting && (nesting.pieces.length || focus) ? (
    <div className="diagrams" role="group" aria-label="Browse diagrams" ref={navRef} tabIndex={-1}>
      {choices?.size ? <>
        <label className="cut-find">
          Cut order
          <select aria-label="Cut order" value={order ? priority : ""} disabled={waiting} onChange={e => {
            prioritize(e.currentTarget.value);
            find("");
            setNormal(initialView);
            setLinked(undefined);
          }}>
            <option value="">Stock order</option>
            {[...choices].filter(([key, choice]) => !key.startsWith("box-") && !choice.complete).map(([key, choice]) => <option key={key} value={key}>{choice.label} ({choice.boxes.length})</option>)}
            <optgroup label="One cabinet first">
              {[...choices].filter(([key]) => key.startsWith("box-")).map(([key, choice]) => <option key={key} value={key}>{choice.label}</option>)}
            </optgroup>
            <optgroup label="Complete cabinet first">
              {[...choices].filter(([, choice]) => choice.complete).map(([key, choice]) => <option key={key} value={key}>{choice.label} · with fronts</option>)}
            </optgroup>
          </select>
        </label>
        {order?.target ? <>
          <p className="note" role="status">
            <b>{order.label} · {order.target.size} nested parts</b>
            <br />First {order.last} of {order.pieces.length} sheets and boards · {order.pieces.slice(0, order.last).map(p => "#" + p.index).join(", ")}
          </p>
          <details>
            <summary>Parts for this cabinet</summary>
            {order.pieces.slice(0, order.last).map((piece, i) =>
              <p key={piece.index} className="note">Step {i + 1} · #{piece.index} · {piece.placements.filter(q => order.target!.has(q)).map(q => q.tag + " " + q.name).join(", ")}</p>)}
          </details>
          <details><summary>Why?</summary>
            <p className="note">Includes nested fronts, drawers and trays. Check separate frames and trim against the list. Only explicit, unique cabinet positions link those parts. Mixed sheets stay together. Files cover the full job. Changing order can change bit choices and time.</p>
          </details>
        </> : order ? <>
          <p className="note" role="status">
            <b>First carcass at step {order.first}</b> (was {order.beforeFirst})
            {order.count > 1 ? <> · All {order.count} at {order.last} (was {order.beforeLast})</> : null}
            <br />Same sheets and yield. Each step is one sheet or board.
          </p>
          <details>
            <summary>Carcass order · {order.count} selected</summary>
            <small>Steps cover the full job, even when filtered. Match # to the job or run sheet.</small>
            {order.pieces.map(piece => {
              const step = order.steps.get(piece)!;
              return step.finishes.length ? <p key={piece.index} className="note">Step {step.number} · #{piece.index} · {step.finishes.join(", ")}</p> : null;
            })}
          </details>
          <details><summary>Why?</summary>
            <p className="note">The selected cabinet needing the fewest more sheets goes first. Mixed sheets stay together. The count includes nested backs and shelves and skips doors, drawers and trays. Names determine runs, lowers and uppers. CNC job sheets and Carbide Create run sheets include the full order. File numbers stay the same.</p>
          </details>
        </> : null}
      </> : null}
      {focus ? (
        <div className="cut-focus">
          <button type="button" className="linkish" onClick={focus.back}>Back to parts</button>
          <strong>{focus.label}</strong>
          <button type="button" className="btn" onClick={() => { focus.clear(); find(""); setNormal(initialView); }}>Clear</button>
          {unplaced.map((u) => <span key={u.tag} className="note err">#{u.tag} {u.name} · {reasonText(u, rounding)}</span>)}
        </div>
      ) : (
        <div className="cut-find">
          <input type="search" aria-label="Find diagrams" placeholder="Cabinet, part, #tag or stock" value={search} onChange={(e) => { find(e.currentTarget.value); change({ at: 0 }); }} />
          {search || route ? <button type="button" className="btn" onClick={() => { find(""); change({ route: "", at: 0 }); }}>Clear</button> : null}
        </div>
      )}
      {counts.size > 1 ? <div className="cut-find routes">
        {["", "Sheets", "Track saw", "Boards"].filter((k) => !k || counts.has(k)).map((k) => (
          <button key={k} type="button" className="btn" aria-pressed={active === k} onClick={() => { change({ route: k, at: 0 }); }}>
            {k === "Sheets" && nesting.settings.overflow ? "CNC" : k || "All"} {counts.get(k) ?? matches.length}
          </button>
        ))}
      </div> : null}
      {pieces.length ? (
        <div className="cut-find">
          {!together && pieces.length > 1 ? <>
            <button type="button" className="btn" aria-label="Previous diagram" disabled={!pos} onClick={() => change({ at: pos - 1 })}>‹</button>
            <select aria-label="Diagram" value={pos} onChange={(e) => change({ at: Number(e.currentTarget.value) })}>
              {pieces.map((piece, i) => <option key={piece.index} value={i}>{order ? `Step ${order.steps.get(piece)!.number} · #${piece.index} · ` : ""}{pieceNumber(piece)} · {piece.material || piece.stock}{piece.saw ? " · Track saw" : ""}</option>)}
            </select>
            <button type="button" className="btn" aria-label="Next diagram" disabled={pos + 1 >= pieces.length} onClick={() => change({ at: pos + 1 })}>›</button>
          </> : null}
          {pieces.length > 1 ? <button className="btn" type="button" onClick={() => change({ all: !together })}>{together ? "One at a time" : "Show all"}</button> : null}
        </div>
      ) : unplaced.length ? null : <p className="note">No matching diagrams. Clear the filter to see all.</p>}
      {focus || search || active || !together ? <small role="status">{together || !pieces.length ? pieces.length + " of " + nesting.pieces.length + " diagrams" : "Viewing " + (pos + 1) + " of " + pieces.length} · Files cover the full job.</small> : null}
    </div>
  ) : null;
  return { nav, order, long, hits, names: index.names, shown: together ? pieces : pieces.slice(pos, pos + 1) };
}

/** "Try for fewer sheets", and once it is on, what it found. */
function FewerSheets({ n, on, set, busy }: { n: Nesting; on: boolean; set: (on: boolean) => void; busy: boolean }) {
  const is = n.totals.sheets;
  if (!on)
    return (
      <p className="note" data-testid="nest-fewer">
        <button type="button" className="btn" data-action="fewer-sheets" disabled={busy} onClick={() => set(true)} title="Moves parts between the CNC's sheets so that fewer are needed. Same parts, same gaps, same margins, no more machine time.">
          Try for fewer sheets
        </button>
      </p>
    );
  const { was, least } = n.fewer ?? {};
  const saved = was !== undefined && is < was;
  return (
    <p className="note" role="status" data-testid="nest-fewer">
      {was === undefined ? "Looking for fewer sheets…" : saved ? <b>{is} {is === 1 ? "sheet" : "sheets"}, not {was}.</b> : is === least ? `${is} is the fewest these parts can take.` : "No layout with fewer sheets was found."}{" "}
      <button type="button" className="btn" data-action="usual-sheets" onClick={() => set(false)} title="The usual layout: largest part first, each on the first sheet it fits">
        {saved ? "Go back" : "Stop looking"}
      </button>
    </p>
  );
}

export function NestingSection(p: NestingSectionProps) {
  const n = p.nesting;
  const browse = useDiagrams(p);
  // An edited nest can reuse a number from a different export. Offer a direct
  // shortcut only for the saved placement, with full eligibility checked in Shop.
  const saved = useMemo(() => {
    const indexed = p.shop?.sheets.filter(s=>s.batch) ?? [];
    const byNo = new Map(indexed.map(s=>[s.no,s]));
    const matching = new Set<number>();
    for(const piece of p.nesting?.pieces ?? []) {
      const s=byNo.get(piece.index);
      if(s && piece.kind===s.kind && !!piece.saw===!!s.saw && piece.stock===s.stock &&
         s.parts.length===piece.placements.length && piece.placements.every((q,i)=>{
           const a=s.parts[i];
           return a.tag===q.tag && [q.x,q.y,q.dx,q.dy].every((v,j)=>unit(v)===a.at[j]);
         })) matching.add(s.no);
    }
    return {indexed:!!indexed.length,matching};
  },[p.shop?.sheets,p.nesting]);
  const indexBox = useRef<HTMLInputElement>(null);
  const [indexed, setIndexed] = useState(false);
  // The part last clicked in a diagram: its grain can be set under that diagram.
  const [picked, setPicked] = useState<string | null>(null);
  // The router sheet whose job sheet is open (its number in the nesting), if any.
  const [blankError,setBlankError]=useState("");
  const [jobFor, setJobFor] = useState<number | null>(null);
  const r = p.rounding;
  const s = n ? nestSummary(n, r) : null;
  // #100: shown, and changed, as stored now; the controls still wait for a first nesting.
  const settings = n ? (p.stored ?? n.settings) : undefined;
  const set = (patch: Partial<Omit<NestSettings, "overflow">>) => settings && p.onSettings({ ...settings, ...patch }, patch);
  const saw = settings?.overflow ?? null;
  const metricUnits = p.units === "mm" || p.units === "cm" || p.units === "m";
  // One of the saw's fields: only that field is sent, so Saw kerf then Saw trim both land.
  const setSaw = (patch: Partial<NonNullable<NestSettings["overflow"]>>) => settings && saw && p.onSettings({ ...settings, overflow: { ...saw, ...patch } }, { overflow: patch });
  // No file is saved from a nesting that is not of the model as it is.
  const off = !!p.blocked;
  const why = (title: string) => (p.blocked ? p.blocked.replace(/^Nothing was saved: /, "Not now: ") : title);
  // Router parts closer than the bit: one line, one button.
  const problems = useMemo(() => n ? nestProblems(n, r, reasonText) : [], [n, r]);
  const spaced = n && p.bit !== undefined ? spacingLine(n, p.bit, r) : null;
  // Parts drawn for a sheet that is in Stock at another thickness.
  const missing = useMemo(() => (n ? missingSheets(n) : []), [n]);
  // Parts the CNC's sheet cannot take, that the track saw could.
  const tooBig = n && settings?.sheetSize && !saw ? n.unplaced.filter((u) => u.sheet && !missing.some((m) => m.parts.includes(u)) && (u.reason === "too_large" || u.reason === "grain" || u.reason === "no_stock")) : [];
  return (
    <section className="nesting" aria-label="Nesting" data-testid="nesting">
      <header className="nest-head">
        <h4>Nesting</h4>
        {p.onReview && <button type="button" className="btn" disabled={!n || p.busy} onClick={p.onReview}>Check assembly…</button>}
        <button type="button" className="btn" onClick={p.onStock} disabled={!n} title="The sheets and boards parts are cut from, and which stock each material uses">
          Stock…
        </button>
        {p.onProjectSetup ? (
          <button type="button" className="btn primary" onClick={p.onProjectSetup} data-action="project-setup" title="Machines, router or spindle, your sheets measured with calipers, and your bits: asked once, set everywhere">
            Project setup…
          </button>
        ) : null}
        {p.onCncSetup ? (
          <button type="button" className="btn" onClick={() => p.onCncSetup?.()} data-action="cnc-setup" title="Your CNC machine, router and bits, and feeds and speeds to start from. Kept on this device, not in the model.">
            CNC setup…
          </button>
        ) : null}
      </header>
      {saved.indexed ? <div className="nest-unplaced">
        <button type="button" className="btn primary" onClick={()=>p.shop?.open()}>B1 Pro & PDF labels</button>
        <p className="note">Shop Mode uses the saved batch. Save the project to keep its sheet order and part IDs.</p>
      </div> : n?.pieces.length && (p.onCnc || p.onC2d) ? <p className="note">
        <button type="button" className="linkish" onClick={() => {
          indexBox.current?.scrollIntoView({block:"center"});
          indexBox.current?.focus();
        }}>Set up Shop Mode labels</button> · For B1 Pro or PDF, include the batch index when saving CNC or Carbide Create files.
      </p> : null}
      {p.layout ? (
        <label className="cut-find" data-testid="lay-out">
          Lay out
          <select aria-label="Lay out" value={p.layout.value} onChange={(e) => p.layout!.set(e.currentTarget.value as Layout)}>
            <option value="job">The whole job{p.layout.cut ? " (some is cut)" : ""}</option>
            <option value="left">What is left</option>
            <option value="recuts">Only parts with no saved sheet</option>
          </select>
        </label>
      ) : null}
      {p.layout?.cut && p.layout.value === "job" ? <p className="note" data-testid="lay-out-cut">Some of these sheets are cut. To save new files, lay out what is left.</p> : null}
      {p.layout && p.layout.value !== "job" && !p.layout.nothing && settings && !settings.share && !settings.mix ? <p className="note">Doors, fronts and boxes on the same stock share sheets in this layout.</p> : null}
      {p.layout?.nothing ? <p className="note" role="status">{p.layout.unplaced ? "Some parts fit no stock. Check the whole job." : p.layout.value === "left" ? "All placed parts are cut." : "All placed parts are cut or on a tracked sheet."}</p> : null}
      {settings ? (
        <details className="nest-options" open={!browse.long}>
          <summary>Layout settings</summary>
        <div className="cut-controls nest-controls">
          <label title={ALGORITHMS.find((a) => a.id === settings.algorithm)?.title}>
            <span>Layout</span>
            <select aria-label="Nesting algorithm" value={settings.finishSaw ? "guillotine" : settings.algorithm} disabled={!!settings.finishSaw} title={settings.finishSaw ? "Finish on the saw lays sheets out in straight cuts" : undefined} onChange={(e) => set({ algorithm: e.currentTarget.value as NestAlgorithm })}>
              {ALGORITHMS.map((a) => (
                <option key={a.id} value={a.id} title={a.title}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <LengthField label="Kerf" value={settings.kerf} units={p.units} rounding={r} max={KERF_MAX} onCommit={(kerf) => set({ kerf })} />
          <LengthField label="Trim" value={settings.trim} units={p.units} rounding={r} max={TRIM_MAX} onCommit={(trim) => set({ trim })} />
          <LengthField label="Joint loss" value={settings.jointLoss ?? JOINT_LOSS_DEFAULT} units={p.units} rounding={r} max={JOINT_LOSS_MAX} onCommit={(jointLoss) => set({ jointLoss })} />
          <button
            type="button"
            className="btn"
            onClick={() => set(cncSettings(p.units === "mm" || p.units === "cm" || p.units === "m"))}
            title="Set up for a 1/4 in (6 mm) bit: tightest layout, parts 3/8 in (10 mm) apart, 1/2 in (13 mm) margin at the sheet edges. For a bigger bit, set Kerf larger than the bit."
          >
            CNC spacing
          </button>
          {settings.sheetSize && p.onOverflow ? (
            <label className="check" title="Parts too large for the CNC's sheet are cut on a track saw from 4 x 8 sheets, laid out in straight cuts with the saw's kerf and trim">
              <input type="checkbox" checked={!!saw} onChange={(e) => p.onOverflow?.(e.currentTarget.checked)} data-field="overflow" />
              <span>Track saw what won't fit</span>
            </label>
          ) : null}
          <label className="check" title="Doors, fronts and carcass cut from the same plywood: parts on one stock share its sheets, whatever their material. Grain and matched fronts are kept. Leave off when a material is a different sheet with no stock of its own.">
            <input type="checkbox" checked={!!settings.share} onChange={(e) => set({ share: e.currentTarget.checked })} data-field="share" />
            <span>Share sheets</span>
          </label>
          <label className="check" title="For scrap and test cuts. Parts of the same thickness share sheets, whatever their material or grain, and matched fronts are not kept together. Thickness still matches, so parts build to the same size. Turn off for finished parts.">
            <input type="checkbox" checked={!!settings.mix} onChange={(e) => set({ mix: e.currentTarget.checked })} data-field="mix" />
            <span>Scrap mode</span>
          </label>
          <label className="check" title={`${FINISH_SAW_HELP} Sheets are laid out in straight cuts.`}>
            <input
              type="checkbox"
              checked={!!settings.finishSaw}
              onChange={(e) => {
                const on = e.currentTarget.checked;
                // The notches' ends are cut square only past the part's edge, into the sheet's margin: Trim
                // goes up to 1/2 in (13 mm) if it is below, in the same step.
                const trim = settings.trim < trimMin(metricUnits) ? { trim: trimMin(metricUnits) } : {};
                set(on ? { finishSaw: true, scoreDepth: settings.scoreDepth ?? (metricUnits ? SCORE_METRIC : SCORE_INCH), ...trim } : { finishSaw: undefined, scoreDepth: undefined });
              }}
              data-field="finish-saw"
            />
            <span>Finish on the saw</span>
          </label>
          {settings.finishSaw ? (
            <LengthField
              label="Score depth"
              value={scoreDepthOf(settings, metricUnits)}
              units={p.units}
              rounding={r}
              max={SCORE_MAX}
              hint="Score depth: how deep the router marks each part's edge, at least 0.5 mm and no more than half the sheet"
              onCommit={(scoreDepth) => set({ scoreDepth: Math.max(scoreDepth, SCORE_MIN) })}
            />
          ) : null}
          {saw ? (
            <>
              <LengthField label="Saw kerf" value={saw.kerf} units={p.units} rounding={r} max={KERF_MAX} onCommit={(kerf) => setSaw({ kerf })} />
              <LengthField label="Saw trim" value={saw.trim} units={p.units} rounding={r} max={TRIM_MAX} onCommit={(trim) => setSaw({ trim })} />
            </>
          ) : null}
          <LengthField
            label="Minimum strip"
            value={settings.minStrip ?? null}
            units={p.units}
            rounding={r}
            max={MIN_STRIP_MAX}
            placeholder="auto"
            hint="Minimum strip: a glue-up's last strip narrower than this is evened out with the one before it, never past half the board. Empty: 1 1/2 in, or a quarter of the board if less"
            onCommit={(minStrip) => set({ minStrip })}
            onClear={() => {
              if (!settings) return;
              const { minStrip: _gone, ...rest } = settings;
              p.onSettings(rest, { minStrip: undefined });
            }}
          />
        </div>
        </details>
      ) : null}
      {p.problem ? (
        <p className="note err">
          {p.problem}
          {n ? " The diagrams below are of the model before that: no file is saved from them." : ""}
        </p>
      ) : null}
      {!n ? (
        p.problem ? null : <p className="note">Nesting the parts…</p>
      ) : (
        <div className={p.busy ? "nest-body busy" : "nest-body"} aria-busy={p.busy}>
          {spaced ? (
            <p className="note err nest-spacing" data-testid="nest-spacing">
              {spaced.text}{" "}
              <button type="button" className="btn" data-action={spaced.action === "renest" ? "renest" : "cnc-setup-bit"} onClick={spaced.action === "renest" ? p.onRenest : () => p.onCncSetup?.("tools")}>
                {spaced.action === "renest" ? "Re-nest for my bit" : "Choose bit…"}
              </button>
            </p>
          ) : null}
          <div className="sum nest-sum">
            <div data-testid="tile-nest-sheets">
              <b>{s!.sheets}</b>
              <span>{s!.sheetsLabel}</span>
            </div>
            <div data-testid="tile-nest-boards">
              <b>{s!.boards}</b>
              <span>{s!.boardsLabel}</span>
            </div>
            <div data-testid="tile-nest-yield" className="wide">
              <b>{s!.yieldText}</b>
              <span>{s!.yieldLabel}</span>
            </div>
          </div>
          {p.fewer && canTryFewer(n) ? <FewerSheets n={n} on={p.fewer.on} set={p.fewer.set} busy={!!p.busy} /> : null}
          {settings?.finishSaw ? (
            <p className="note" data-testid="nest-finish-saw">
              Finish on the saw: sheets are in straight cuts. The router scores each part, then stop and cut the lines on the saw.
            </p>
          ) : null}
          {settings?.share && !settings.mix ? (
            <p className="note" data-testid="nest-share">
              {shareNote(n)}
            </p>
          ) : null}
          {settings?.mix ? (
            <p className="note" data-testid="nest-scrap">
              Scrap mode: grain and material ignored. Turn off for finished parts.
            </p>
          ) : null}
          {n.unplaced.length ? (
            <UnplacedParts n={n} units={r} missing={missing} onMeasured={p.onMeasured} onMeasuredOther={p.onMeasuredOther}>
              {tooBig.length && p.onOverflow ? (
                <button type="button" className="btn" data-action="overflow" onClick={() => p.onOverflow?.(true)} title="Cut the parts the CNC's sheet cannot take on a track saw, from 4 x 8 sheets in straight cuts; the rest stays on the CNC">
                  Cut {tooBig.length === 1 ? "it" : "them"} on the track saw
                </button>
              ) : null}
            </UnplacedParts>
          ) : null}
          {p.handWork?.length || p.handWorkNote ? (
            <div className="nest-handwork" data-testid="nest-handwork">
              {p.handWork?.length ? (
                <>
                  <b>
                    {p.handWork.length} track saw part{p.handWork.length === 1 ? " has" : "s have"} cuts to do by hand
                  </b>
                  <details open={p.handWork.length <= 3}><summary>View parts</summary><ul>
                    {p.handWork.map((w) => (
                      <li key={w.tag} title={w.lines.join("\n")}>
                        <span className="tag">{w.tag}</span> {w.name}: {handWorkCounts(w)}
                      </li>
                    ))}
                  </ul>
                  <small data-testid="nest-handwork-legend">Hover a part for its cuts. {handWorkLegend(r)} CNC files saves the list beside the router's files.</small></details>
                </>
              ) : null}
              {p.handWorkNote ? (
                <p className="note err" role="alert" data-testid="nest-handwork-note">
                  {p.handWorkNote}
                </p>
              ) : null}
            </div>
          ) : null}
          {(() => {
            // Parts the nester moved off the sheet their material names (it is another thickness).
            const off = problems.filter((x) => x.kind === "material");
            return off.length ? (
              <div className="nest-unplaced" role="alert" data-testid="nest-off-sheet">
                <b>
                  {off.length} part{off.length === 1 ? "" : "s"} not on {off.length === 1 ? "its" : "their"} material's sheet
                </b>
                <details open={off.length <= 3}><summary>View parts</summary><ul>
                  {off.map((x) => (
                    <li key={x.tag}>
                      <span className="tag">{x.tag}</span> {x.name}: {x.text}
                    </li>
                  ))}
                </ul></details>
              </div>
            ) : null;
          })()}
          {(() => {
            // Base lumber ripped from a wider board: the same fix as the export dialog's.
            const lumber = problems.filter((x) => x.kind === "lumber");
            return lumber.length ? (
              <div className="nest-unplaced" role="alert" data-testid="nest-lumber">
                <b>
                  {lumber.length} board{lumber.length === 1 ? "" : "s"} of Base lumber ripped
                </b>
                <details open={lumber.length <= 3}><summary>View parts</summary><ul>
                  {lumber.map((x) => (
                    <li key={x.tag}>
                      <span className="tag">{x.tag}</span> {x.name}: {x.text}
                    </li>
                  ))}
                </ul></details>
                {p.onLumber ? (
                  <button type="button" className="btn" onClick={p.onLumber} title="Cut Base lumber from a 2x4 x 96 stick (added to Stock if missing). Set its sizes in Stock.">
                    Use 2x4s
                  </button>
                ) : null}
              </div>
            ) : null;
          })()}
          {n.glue_ups?.length ? (
            <div className="nest-glued" data-testid="nest-glued">
              <b>
                {n.glue_ups.length} part{n.glue_ups.length === 1 ? "" : "s"} glued up for width
              </b>
              <details open={n.glue_ups.length <= 3}><summary>View parts</summary><ul>
                {n.glue_ups.map((g) => (
                  <li key={g.tag}>{glueText(g, r)}</li>
                ))}
              </ul></details>
            </div>
          ) : null}
          {n.pieces.length === 0 && !n.unplaced.length ? <p className="placeholder">No parts to nest yet: the cut list is empty.</p> : null}
          {n.settings.blank && <Deferred what="Blank sizes" fail={setBlankError} fallback={<p>Loading blank sizes…</p>}>
            <BlankBatch n={n} units={r}/>
          </Deferred>}
          {blankError && <p role="alert">{blankError}</p>}
          {browse.nav}
          {browse.shown.map((piece) => (
            <figure key={piece.index} className="nest-piece" data-piece={piece.index} data-kind={piece.kind} data-saw={piece.saw ? "true" : undefined}>
              <figcaption>
                {browse.order ? <small>Step {browse.order.steps.get(piece)!.number} · #{piece.index}
                  {browse.order.steps.get(piece)!.finishes.length ? " · Last carcass parts for " + browse.order.steps.get(piece)!.finishes.join(", ") : ""}
                </small> : null}
                <b>{pieceNumber(piece)}</b> {saw || piece.kind === "board" ? <span className={`via${piece.saw ? " saw" : ""}`}>{piece.kind === "board" ? "Miter saw" : piece.saw ? "Track saw" : "CNC"}</span> : null} <span className="stock">{piece.stock}</span>
                {piece.material ? <span className="mat"> · {piece.material}</span> : null}
                <small>
                  {n.settings.blank && piece.kind==="sheet" && !piece.saw && <b>Blank X {exactU(piece.length,r)} × Y {exactU(piece.width,r)} · </b>}
                  {pieceYield(piece, r)}
                  {piece.guillotine ? "" : " · not all straight cuts"}
                </small>
                {saved.matching.has(piece.index) && <button type="button" className="linkish" onClick={()=>p.shop?.open(piece.index)}>
                  Labels for {piece.kind==="board"?"board":"sheet"} {piece.index}
                </button>}
                {p.sheetTimeOf && piece.kind === "sheet" && !piece.saw ? <SheetTimeTag key={`${n.hash}:${piece.index}`} piece={piece} load={p.sheetTimeOf} /> : null}
                {p.jobSheetOf && piece.kind === "sheet" && !piece.saw ? (
                  <button
                    type="button"
                    className="linkish"
                    data-action="job-sheet"
                    aria-expanded={jobFor === piece.index}
                    onClick={() => setJobFor(jobFor === piece.index ? null : piece.index)}
                    title="What to set in the CAM program for this sheet: each layer's toolpath, bit and feeds, the cut order, the parts and which face is up"
                  >
                    Job sheet
                  </button>
                ) : null}
              </figcaption>
              {p.jobSheetOf && jobFor === piece.index && piece.kind === "sheet" && !piece.saw ? <JobSheetView key={`${n.hash}:${piece.index}`} piece={piece} load={p.jobSheetOf} /> : null}
              <PieceDiagram
                piece={piece}
                rounding={r}
                names={browse.names}
                hits={browse.hits}
                lit={p.lit}
                onHover={p.onHover}
                onSelect={(q) => {
                  setPicked(q.tag);
                  p.onSelect(q);
                }}
              />
              {p.focus ? (
                <ul className="nest-parts cut-matches" aria-label="Matching parts">
                  {piece.placements.filter((q) => browse.hits.has(q)).map((q) => (
                    <li key={q.tag}>
                      <span className="tag">{q.tag}</span> {p.instanceOf?.(q.item) || q.name}{stripText(q)} · {dimsU(...placedSize(q), r)}
                    </li>
                  ))}
                </ul>
              ) : null}
              {(() => {
                const q = p.onGrain ? piece.placements.find((x) => x.tag === picked) : undefined;
                return q ? (
                  <div className="nest-pick" data-testid="nest-pick">
                    <span>
                      <span className="tag">{q.tag}</span> {browse.names.get(q)}
                    </span>
                    <label>
                      Grain{" "}
                      <select value={q.grain} onChange={(e) => p.onGrain?.(q, e.currentTarget.value as Grain)} data-field="grain">
                        {GRAIN_OPTIONS.map(([g, label]) => (
                          <option key={g} value={g}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small>No grain lets nesting rotate it to save sheet: for parts whose grain never shows. Every copy of the part follows.</small>
                  </div>
                ) : null;
              })()}
              <details>
                <summary>
                  {piece.cuts.length} cut{piece.cuts.length === 1 ? "" : "s"}, {pieceCount(piece)}
                  {p.onSvg ? (
                    <button
                      type="button"
                      className="linkish"
                      disabled={off}
                      onClick={(e) => {
                        e.preventDefault();
                        p.onSvg?.(piece);
                      }}
                      title={why("Save this piece's cutting diagram as an SVG drawing (1:1 in mm)")}
                    >
                      SVG
                    </button>
                  ) : null}
                </summary>
                {sawAfterScore(n, piece) ? SAW_CUT_NOTES.map((t) => <p key={t} className="note">{t}</p>) : null}
                <ol className="nest-cuts">
                  {piece.cuts.map((c) => (
                    <li key={c.n} value={c.n}>
                      {cutBody(c, r, sawAfterScore(n, piece))}
                    </li>
                  ))}
                </ol>
                <ul className="nest-parts">
                  {piece.placements.map((q) => (
                    <li key={q.tag}>
                      <span className="tag">{q.tag}</span> {browse.names.get(q)}
                      {stripText(q)} {dimsU(...placedSize(q), r)}
                      {q.turned ? " (turned)" : ""}
                    </li>
                  ))}
                </ul>
              </details>
            </figure>
          ))}
        </div>
      )}
      {n?.pieces.length && (p.onCnc || p.onC2d) ? (
        <label className="check" title="Add a folder ID and list each part by cabinet, sheet and file for Carbide Create or CNC files.">
          <input ref={indexBox} type="checkbox" checked={indexed} onChange={(e) => setIndexed(e.currentTarget.checked)} />
          Include batch index · Shop Mode labels & sheet order
        </label>
      ) : null}
      {saved.indexed && <button type="button" className="btn primary" onClick={()=>p.shop?.open()}>
        Open saved batch · B1 Pro & PDF labels
      </button>}
      {p.onSvg && p.onDxf && p.onPdf ? (
        <div className="btnrow" data-blocked={off ? "true" : undefined}>
          <button type="button" className="btn" disabled={off || !n || !n.pieces.length} onClick={() => p.onSvg?.(null)} title={why("Save every piece's cutting diagram as an SVG drawing (one file each, 1:1 in mm)")}>
            SVG
          </button>
          <button type="button" className="btn" disabled={off || !n || !n.pieces.length} onClick={() => p.onDxf?.("lwpolyline")} title={why("Save the layouts as a DXF for CNC and laser: a polyline per part, a layer per sheet or board (mm)")}>
            DXF
          </button>
          <button type="button" className="btn" disabled={off || !n || !n.pieces.length} onClick={() => p.onDxf?.("r12")} title={why("The same DXF in strict R12 form (POLYLINE) for older CAM programs")}>
            DXF R12
          </button>
          {p.onCnc ? (
            <button
              type="button"
              className="btn"
              disabled={off || !n || !n.pieces.length}
              onClick={() => p.onCnc?.(browse.order ? orderText(browse.order) : undefined, indexed, browse.order?.pieces.map(piece => piece.index))}
              title={why("One DXF per sheet, origin at the sheet's lower-left corner. Layers: PROFILE_THRU (outlines), POCKET_<depth> (dados, grooves), DRILL_<size>_<depth> (holes), CUTOUT_THRU (openings).")}
            >
              CNC files
            </button>
          ) : null}
          {p.onC2d ? (
            <button
              type="button"
              className="btn primary"
              disabled={off || !n || !n.pieces.length}
              onClick={() => p.onC2d?.(browse.order ? orderText(browse.order) : undefined, indexed, browse.order?.pieces.map(piece => piece.index))}
              data-action="c2d-files"
              title={why("One Carbide Create file (.c2d) per router sheet with every toolpath already set up from CNC setup: the bit, depth, feeds and cut order. Open it, watch the simulation, save it there and cut. With a job sheet to follow at the machine.")}
            >
              Carbide Create files
            </button>
          ) : null}
          <button type="button" className="btn" disabled={off || !n} onClick={() => p.onPdf?.()} title={why("Save a PDF booklet: what to buy, a page per sheet or board with its diagram and cut sequence, then a label per part off the router")}>
            PDF
          </button>
          {p.onPlans ? (
            <button type="button" className="btn" onClick={p.onPlans} data-action="build-plans" title="An install plan, a page per wall, and an assembly sheet per cabinet, in the job's folder under Plans">
              Build plans
            </button>
          ) : null}
        </div>
      ) : null}
      <C2dCheck />
      {n ? (
        // #100: the footer names the settings of the nesting drawn. While it is worked out
        // again it is dimmed with the diagrams, since the fields above already show the
        // settings stored now (Undo and Redo change them before the nesting catches up).
        <p className={p.busy ? "note nest-note busy" : "note nest-note"} data-testid="nest-note" aria-busy={p.busy}>
          {nestNote(n, r)}
        </p>
      ) : null}
    </section>
  );
}
