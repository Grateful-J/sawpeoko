// Project setup: the few questions that used to be answered in four places, asked once at the
// start of a project, in order. Machine and cabinet settings wait for Apply; then one Apply sets the stock
// library and nesting (one undo step), CNC setup and the cabinet panel (src/cam/project.ts).
import { lazy, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { saveBed } from "../cam/bed";
import { CncSummary, ProjectCnc, cncChanges, cncDraft, cncProblem, type CncChanges } from "./ProjectCnc";
import { saveOptions } from "../c2d/options-store";
import "./ProjectSetupDialog.css";
import type { Inventory } from "./ProjectHardware";
import type { CutList, CutOptions, KernelOp, Nesting, StockLibrary } from "../kernel/types";
import { FACING_NAME, MORE_CARCASS, NAME_MAX, ROLES, RPM_RANGE, SPINDLE_RPM_START, startSheets, defaultBits, CHANGE_MINUTES_START, blankBit, cncSheet, drawnCheck, heightGrid, heightsOf, setupProblem, startHeights, startPulls, stockPlan, switchHead, type Head, type ProjectHeights, type ProjectSetup, PROJECT_BITS } from "../cam/project";
import { V20, V24, v20Stock, v24Stock } from "../cam/v20Stock";
import { stockNotes } from "../cam/stockNotes";
import { VFD_RPM } from "../cam/data";
import type { Tool } from "../cam/tools";
import { exactU, lenU, type Units } from "../nesting/format";
import type { UnitSystem } from "../lib/units";
import { FINISH_SAW_HELP } from "../nesting/sawFinish";
import { LenInput, NumInput } from "./CncSetupDialog";
import { ProjectLaminateFields, laminateLine } from "./ProjectLaminate";
import { ProjectPullsFields, pullsLine } from "./ProjectPulls";
import { ProjectPartsCheck } from "./ProjectPartsCheck";
import { ProjectSharedFields, sharedLine } from "./ProjectShared";

import { Deferred } from "./Deferred";
import type { WallData } from "./WallSurvey";

const BlankPreview=lazy(()=>import("./BlankBatch").then(m=>({default:m.BlankPreview})));
const ProjectHardware = lazy(() => import("./ProjectHardware"));
const ProjectRoomCheck = lazy(() => import("./ProjectRoomCheck"));
const WallSurvey = lazy(() => import("./WallSurvey"));

// Keep the nominal entry when the file already has the result. Switching off restores the full X.
function inputSheet(s: ProjectSetup, size: ProjectSetup["sheet"]) {
  const actual = cncSheet(s);
  return actual.length === size.length && actual.width === size.width ? s.sheet : size;
}

export interface ProjectSetupDialogProps {
  /** The step it opens on; the first one when not said. */
  start?: Step;
  wallData?: WallData;
  units: UnitSystem;
  rounding: Units;
  nesting: Nesting | null;
  inventory?: Inventory;
  kernel?: { cutList?(options: CutOptions): Promise<CutList>; stockLibrary(): Promise<StockLibrary>; blankPreview?(op:KernelOp):Promise<Nesting> } | null;
  /** CNC setup's bits, with the project bits added. */
  tools: Tool[];
  initial: ProjectSetup;
  /** The open document has its own project: `initial` has its sheets and heights, and its sheet size is read from its stock. */
  fromFile?: boolean;
  onApply: (s: ProjectSetup, jobs?: CncChanges["jobs"]) => void;
  onClose: () => void;
}

type Step = "hardware" | "shop" | "head" | "stock" | "bits" | "cabinets" | "check";

const ORDERS = { "": "Stock order", all: "Group carcasses", lowers: "Lowers first", uppers: "Uppers first" } as const;

const IN = 0.0254;
const LAMINATED = "Laminated carcass";
const PLAIN = "Unlaminated carcass";
const isMetric = (u: UnitSystem) => u === "mm" || u === "cm" || u === "m";

/** A thickness as the calipers read it: 0.752 in, 19.10 mm. */
const caliper = (m: number, metric: boolean) => (metric ? `${(m * 1000).toFixed(2)} mm` : `${(m / IN).toFixed(3)} in`);

const HEIGHT_FIELDS: { key: Exclude<keyof ProjectHeights, "ladderStock">; label: string; field: string; ladder?: boolean }[] = [
  { key: "ceiling", label: "Ceiling", field: "h-ceiling" },
  { key: "ceilingGap", label: "Below the ceiling", field: "h-gap" },
  { key: "counter", label: "Counter height", field: "h-counter" },
  { key: "counterThickness", label: "Countertop", field: "h-slab" },
  { key: "ladder", label: "Ladder height", field: "h-ladder", ladder: true },
  { key: "upperBottom", label: "Uppers start at", field: "h-uppers" },
];

/** The No grain box beside a carcass sheet (its parts may turn on it). */
function NoGrain({ checked, onChange, field }: { checked: boolean; onChange: (v: boolean) => void; field: string }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} data-field={field} />
      <span>No grain</span>
    </label>
  );
}

export function ProjectSetupDialog(p: ProjectSetupDialogProps) {
  const [s, setS] = useState<ProjectSetup>(p.initial);
  const [step, showStep] = useState<Step>(p.start ?? "shop");
  const [walls, showWalls] = useState(false);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLElement>(null);
  // An invalid length stays in its editor. Don't silently apply the previous measurement instead.
  const setStep = (next: Step) => {
    const invalid = dialog.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    showStep(next);
  };
  const [original] = useState(cncDraft);
  const [cnc, setCnc] = useState(original);
  const [error, setError] = useState("");
  const metric = isMetric(p.units);
  const set = (patch: Partial<ProjectSetup>) => setS((x) => ({ ...x, ...patch }));
  // The numbers run in order, with the CNC steps (Router, Bits) or without.
  const order: [Step, string][] = [
    ["shop", "Shop"],
    ...(s.cnc ? ([["head", "Router"]] as [Step, string][]) : []),
    ["stock", "Stock"],
    ...(s.cnc ? ([["bits", "Bits"]] as [Step, string][]) : []),
    ["cabinets", "Cabinets"],
    ["check", "Check"],
  ];
  const inventoryOpen = step === "hardware";
  const steps: [Step, string][] = order.map(([id, name], i) => [id, `${i + 1} · ${name}`]);
  const at = Math.max(0, steps.findIndex(([id]) => id === step));
  const last = at === steps.length - 1;
  const pulls = <>
    <h5>Pulls</h5>
    <label className="check">
      <input type="checkbox" checked={!!s.pulls} onChange={(e) => set({ pulls: e.currentTarget.checked ? (s.pulls ?? startPulls(metric)) : null })} data-field="pulls-on" />
      <span>Same pulls on every cabinet</span>
    </label>
    {s.pulls ? <ProjectPullsFields p={s.pulls} units={p.units} onChange={(pulls) => set({ pulls })} /> : null}
  </>;
  const toolOf = (id: string | null) => p.tools.find((t) => t.id === id) ?? null;
  // The start card can open this before the first cabinet or nest exists.
  const [library, setLibrary] = useState<StockLibrary>();
  const lib = p.nesting?.library ?? library;
  useEffect(() => {
    if (lib || !p.kernel) return;
    let closed = false;
    void p.kernel.stockLibrary().then(value => { if (!closed) setLibrary(value); }, () => {
      if (!closed) setError("Stock preview unavailable. Reopen Project setup to retry.");
    });
    return () => { closed = true; };
  }, [lib, p.kernel]);
  const initialized = useRef(false);
  useEffect(() => {
    if (!lib || initialized.current) return;
    initialized.current = true;
    const {blank, sheetSize} = lib.settings;
    if (blank && sheetSize) {
      const {x, size, band, error} = blank;
      setS(prev => ({...prev, cnc:true, sheet:inputSheet(prev, sheetSize), blank:{x,size,band,error}}));
    } else if (p.fromFile && sheetSize) setS(prev => ({...prev, sheet:inputSheet(prev, sheetSize)}));
  }, [lib, p.fromFile]);
  const diameter = toolOf(s.profile)?.diameter ?? null;
  const plan = useMemo(() => lib && s.thickness.carcass !== null ? stockPlan(lib, s, metric, diameter, p.tools) : null, [lib, s, metric, diameter, p.tools]);
  const stocks = [...new Set(plan?.measured.map(m => m.stock))];
  const problem = setupProblem(s, p.tools) ?? (s.cnc ? cncProblem(cnc) : null) ?? (p.kernel && !lib ? error || "Loading stock…" : null);
  const blank=s.blank;
  const changeBlank=(patch:Partial<NonNullable<ProjectSetup["blank"]>>)=>blank && set({blank:{...blank,...patch}});
  const apply = () => {
    if (problem) return;
    const changes = s.cnc ? cncChanges(original, cnc, stocks) : undefined;
    if ((changes?.options && !saveOptions(changes.options)) || (changes?.bed && !saveBed(changes.bed))) {
      setError("Allow local storage to save Carbide Create settings, then apply again.");
      return;
    }
    p.onApply(s, changes?.jobs);
  };
  // With more than one carcass sheet, the ones already right are listed too.
  const unchanged = plan && s.moreCarcass.length ? plan.measured.filter((m) => !plan.lines.some((l) => l.name === m.stock)) : [];
  // "Base boxes 31 5/16 in, uppers 39 in, tall 89 1/2 in", from the one place the arithmetic lives.
  const readout = s.heights ? (() => { const r = heightsOf(s.heights, s.base, heightGrid(metric)); return `${s.base === "frame" ? "Base boxes" : "Base cabinets"} ${lenU(r.baseBox, p.rounding)}${s.base === "frame" ? "" : " with the kick"}, uppers ${lenU(r.upperHeight, p.rounding)}, tall ${lenU(r.tallBox, p.rounding)}`; })() : null;
  const setHeight = (patch: Partial<ProjectHeights>) => s.heights && set({ heights: { ...s.heights, ...patch } });
  const notes = useMemo(() => stockNotes(s, p.tools, metric), [s, p.tools, metric]);
  const drawn = useMemo(() => step === "check" ? drawnCheck(p.nesting, s, plan) : [], [step, p.nesting, s, plan]);

  const bits = defaultBits(s.head);
  const customBits = (["profile", "pocket", "narrow", "hole"] as const).some(key => s[key] !== bits[key]);
  const automatic = s.changeMinutes != null;
  const rpmProblem = s.cnc && s.head === "spindle" && !(s.spindleRpm !== null && s.spindleRpm >= VFD_RPM.low.value && s.spindleRpm <= VFD_RPM.high.value);
  const oneSheet = !s.dealer && !s.moreCarcass.length;
  // The plain sheet alone is the carcass sheet. The laminated one stays on offer above it, empty.
  const plainOnly = oneSheet && s.carcassName.trim().toLowerCase() === PLAIN.toLowerCase();
  const paired = oneSheet && !plainOnly;
  const emptyStock = paired && !s.carcassName.trim() && Object.values(s.thickness).every(t => t === null);
  const setHead = (head: Head) => setS((x) => switchHead(x, head));
  const setThickness = (role: (typeof ROLES)[number]["id"], v: number | null) => set({ thickness: { ...s.thickness, [role]: v } });
  /** The plain sheet typed while the laminated one is empty: it is the carcass sheet. A sheet the
   * person named is still the first one, and is still asked for. */
  const typePlain = (v: number) => {
    const name = s.carcassName.trim();
    if (s.thickness.carcass === null && (!name || name === LAMINATED)) set({ carcassName: PLAIN, thickness: { ...s.thickness, carcass: v } });
    else set({ carcassName: name || LAMINATED, moreCarcass: [{ name: PLAIN, thickness: v }] });
  };
  /** The laminated sheet typed over the plain one: it comes first, the plain one second as typed. */
  const typeLaminated = (v: number) => set({
    carcassName: LAMINATED, carcassNoGrain: false, thickness: { ...s.thickness, carcass: v },
    moreCarcass: s.thickness.carcass === null ? [] : [{ name: PLAIN, thickness: s.thickness.carcass, ...(s.carcassNoGrain ? { noGrain: true } : {}) }],
  });
  const setMore = (i: number, patch: Partial<ProjectSetup["moreCarcass"][number]>) => set({ moreCarcass: s.moreCarcass.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const nameField = (label: string, value: string, onChange: (v: string) => void, placeholder: string, field: string) => (
    <label>
      <span>Name</span>
      <input aria-label={label} data-field={field} value={value} placeholder={placeholder} maxLength={NAME_MAX} onChange={(e) => onChange(e.currentTarget.value)} />
    </label>
  );
  const edit = (step: Step, label: string) => <button className="linkish" type="button" onClick={() => setStep(step)}>{label}</button>;
  const noteList = notes.length > 0 && <ul className="project-list stock-notes" aria-label="Thicknesses to look at again">
    {notes.map(n => <li key={n.field} data-note={n.field}>{n.text}{n.fix && <> <button className="linkish" type="button" onClick={() => set(n.fix!.patch)}>{n.fix.label}</button></>}</li>)}
  </ul>;
  const checkStock = drawn.filter(r => r.status === "none" || r.status === "off").reduce((sum, r) => sum + r.count, 0);
  const measure = (label: string, thickness: number | null, key = label) => (
    <button type="button" className="btn" key={key} onClick={() => setStep("stock")}>
      <span>{label}</span>
      <b>{thickness === null ? "Unset" : caliper(thickness, metric)}</b>
    </button>
  );
  const owned = p.tools.filter((t) => s.owned.includes(t.id) && t.diameter !== null);
  const bitPick = (label: string, key: "profile" | "pocket" | "narrow" | "hole", optional: boolean) => (
    <label>
      <span>{label}</span>
      <select aria-label={label} data-field={`bit-${key}`} value={s[key] ?? ""} onChange={(e) => set({ [key]: e.currentTarget.value || null })}>
        {optional || s[key] === null ? <option value="">{optional ? "None" : "Pick a bit"}</option> : null}
        {owned.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );

  if (walls && p.wallData) return <Deferred what="Wall measurements" fallback={<div role="status">Loading wall measurements…</div>}
    fail={text => { showWalls(false); setNotice(text); }}>
    <WallSurvey data={p.wallData} units={p.units} back={saved => {
      showWalls(false);
      if (saved) setNotice("Measurements updated. Save the model to keep them.");
    }} />
  </Deferred>;

  return (
    <section
      ref={dialog}
      className="name-dialog stock-dialog cam-dialog project-dialog"
      role="dialog"
      aria-label="Project setup"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") p.onClose();
      }}
    >
      <header>
        <b>Project setup</b>
        <small>{inventoryOpen ? "Hardware on this device" : p.fromFile ? "This file's sheets and heights, this computer's machine and bits" : "Set once for new cabinets and CNC jobs"}</small>
      </header>
      <div className="tabs cam-tabs" role="tablist" aria-label="Project setup">
        {steps.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={step === id} data-tab={id} onClick={() => setStep(id)}>
            {label}
          </button>
        ))}
        {p.inventory && <button type="button" role="tab" data-tab="hardware" aria-selected={inventoryOpen} onClick={() => setStep("hardware")}>Hardware</button>}
      </div>

      {inventoryOpen && p.inventory && <div role="tabpanel" aria-label="Hardware" className="cam-panel">
        <Deferred what="Hardware" fallback={<p role="status">Loading hardware…</p>} fail={text => { showStep("shop"); setNotice(text); }}>
          <ProjectHardware {...p.inventory} kernel={p.kernel} rounding={p.rounding} />
        </Deferred>
      </div>}

      {step === "shop" ? (
        <div role="tabpanel" aria-label="Shop" className="cam-panel">
          {p.wallData && <div className="cam-next">
            <button className="btn" type="button" onClick={() => showWalls(true)}>Wall measurements…</button>
            <small role="status">{notice || "Vents, outlets and microwave fit in this model"}</small>
          </div>}
          <label className="check">
            <input type="checkbox" checked={s.cnc} onChange={(e) => set({ cnc: e.currentTarget.checked })} data-field="cnc" />
            <span>CNC: Shapeoko 5 Pro 4×4</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={s.tableSaw} onChange={(e) => set({ tableSaw: e.currentTarget.checked })} data-field="table-saw" />
            <span>Table saw</span>
          </label>
          {s.cnc && s.tableSaw ? (
            <>
              <label className="check" style={{ marginLeft: 20 }}>
                <input type="checkbox" checked={s.finishOnSaw} onChange={(e) => set({ finishOnSaw: e.currentTarget.checked })} data-field="finish-saw" />
                <span>Finish on the saw</span>
              </label>
              <p className="note" style={{ marginLeft: 20 }}>{FINISH_SAW_HELP}</p>
            </>
          ) : null}
          <label className="check">
            <input type="checkbox" checked={s.trackSaw} onChange={(e) => set({ trackSaw: e.currentTarget.checked })} data-field="track-saw" />
            <span>Track saw: parts too big for the bed, from 4×8</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={s.shopSizes} onChange={(e) => set({ shopSizes: e.currentTarget.checked })} data-field="shop-sizes" />
            <span>{metric ? "Sizes to the whole mm" : "Sizes to 1/32 in"}</span>
          </label>
          <details className="note">
            <summary>Why?</summary>
            Every part you measure or set a saw to is a whole {metric ? "millimetre" : "1/32 in"}, never 22.9566 in. Parts are rounded down, so a joint only gets looser, by at most half a step a side. New cabinets take it; Rows and base frames offers it to the ones made before.
          </details>
          <h5>Assembly</h5>
          <label>
            <span>Default cut order</span>
            <select value={s.cutOrder ?? ""} onChange={e => set({ cutOrder: (e.target.value || undefined) as ProjectSetup["cutOrder"] })}>
              {Object.entries(ORDERS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <p className="note">Mixed sheets keep their yield. Pick a run or one cabinet in Nesting.</p>
          {s.cnc && <button type="button" className="btn" onClick={() => setStep("head")}>Tabs and CNC preferences</button>}
          {pulls}
        </div>
      ) : null}

      {step === "head" ? (
        <div role="tabpanel" aria-label="Router" className="cam-panel">
          <label className="check">
            <input type="radio" name="head" checked={s.head === "router"} onChange={() => setHead("router")} data-field="head-router" />
            <span>Carbide Compact Router</span>
          </label>
          <label className="check">
            <input type="radio" name="head" checked={s.head === "spindle"} onChange={() => setHead("spindle")} data-field="head-spindle" />
            <span>VFD spindle</span>
          </label>
          {s.head === "spindle" && <p className="note">Carbide Motion runs the speed programmed in each toolpath. {rpmProblem
            ? <button type="button" className="btn" onClick={() => set({ spindleRpm: SPINDLE_RPM_START })}>Use the starting speed of {SPINDLE_RPM_START.toLocaleString("en-US")} RPM</button>
            : "Review feeds and speeds before cutting."}</p>}
          <ProjectCnc stocks={stocks} d={cnc} units={p.units} set={setCnc} />
        </div>
      ) : null}

      {step === "stock" ? (
        <div role="tabpanel" aria-label="Stock" className="cam-panel">
          <div className="cam-form">
            <LenInput label={s.cnc && blank ? "Maximum Y · depth" : "Sheet width"} value={s.sheet.width || null} units={p.units} onCommit={(v) => set({ sheet: { ...s.sheet, width: v ?? 0 } })} field="sheet-width" />
            <LenInput label={s.cnc && blank ? "Maximum X · across" : "Sheet length"} value={s.sheet.length || null} units={p.units} onCommit={(v) => set({ sheet: { ...s.sheet, length: v ?? 0 } })} field="sheet-length" />
            <label>
              <span>Grain</span>
              <select aria-label="Grain" data-field="grain" value={s.grain ?? ""} onChange={(e) => set({ grain: (e.currentTarget.value || undefined) as ProjectSetup["grain"] })}>
                <option value="free">No grain: parts turn to fit</option>
                <option value="length">Keep the grain on every sheet</option>
                <option value="">Set on each sheet</option>
              </select>
            </label>
          </div>
          {s.cnc && <>
            <label className="check">
              <input type="checkbox" checked={s.rip48X !== false} onChange={e => set({ rip48X: e.currentTarget.checked })} />
              Rip 48″ X stock to 47″
            </label>
            <p className="note">CNC blank · X {exactU(cncSheet(s).length, p.rounding)} × Y {exactU(s.sheet.width, p.rounding)}. Edge trim stays inside this size.</p>
            <label className="check"><input type="checkbox" checked={!!blank} onChange={e=>set({blank:e.target.checked?{x:false,size:45*IN,band:0,error:0}:undefined})}/>Prefer shorter CNC blanks</label>
            {blank && <>
              <p className="note">Set both maxima for the registered stock, including clearance for fixtures. Exceptions use those maxima. For one size, set the target equal to its maximum. Leave room for Sweepy at the front right.</p>
              <div className="cam-form">
                <label><span>Shorten</span><select aria-label="Shorten" value={blank.x?"x":"y"} onChange={e=>changeBlank({x:e.target.value==="x"})}>
                  <option value="y">Y · depth</option><option value="x">X · across</option></select></label>
                <LenInput label="Preferred size" units={p.units} value={blank.size||null} onCommit={v=>changeBlank({size:v??0})}/>
                <LenInput label="Hold-down band per edge" units={p.units} value={blank.band||null} onCommit={v=>changeBlank({band:v??0})}/>
                <LenInput label="Placement error per edge" units={p.units} value={blank.error||null} onCommit={v=>changeBlank({error:v??0})}/>
              </div>
              <p className="note">Starting example only · 45 in target, ½ in hold-down band, ¼ in error. Measure your setup. The widest assigned bit ({exactU(blankBit(s,p.tools),p.rounding)}) or half the gap is added automatically. A larger margin may need extra sheets or track saw work.</p>
            </>}
          </>}
          <h5>Default thicknesses</h5>
          <p className="note">Measure finished sheets with calipers, including any factory laminate. Leave unused sheets empty.</p>
          <button type="button" className="btn" onClick={() => set(v24Stock(s))}>Use V24 birch measurements</button>
          <p className="note">18.30 mm plain · 20.40 mm finished fronts · 11.75 mm box · 5.60 mm back</p>
          <button type="button" className="btn" onClick={() => set(v20Stock(s))}>Use V20+ birch measurements</button>
          <p className="note">18.45 mm plain · 19.80 mm finished fronts · 11.40 mm box · 5.40 mm back. Measure loose laminate separately (1.00–1.05 mm).</p>
          {s.thickness.box === V24.box ? <p role="alert">11.75 mm is below Blum’s US 563H table. Check a drawer and tray on the actual runners.</p>
            : s.thickness.box !== null && s.thickness.box >= V20.box && s.thickness.box < 0.012 &&
            <p role="alert">Box readings varied from 11.40 to about 11.60 mm. Measure this sheet. Both readings are below Blum’s US 563H table.</p>}
          {emptyStock && <button type="button" className="btn" onClick={() => set({
            thickness: { carcass: 0.75 * IN, box: 0.5 * IN, back: 0.25 * IN },
            carcassName: LAMINATED, moreCarcass: [{ name: PLAIN, thickness: 0.75 * IN }],
          })}>Use measured sizes of ¾″, ¾″, ½″ and ¼″</button>}
          <div className="cam-form setup-stock">
            {plainOnly && <LenInput label={LAMINATED} value={null} units={p.units} onCommit={v => { if (v !== null) typeLaminated(v); }} placeholder="¾ in nominal" field="t-carcass-laminated" />}
            <LenInput label={plainOnly ? PLAIN : s.carcassName.trim() || (s.dealer ? "Plain carcass" : p.initial.thickness.carcass === null ? LAMINATED : "Carcass and doors")} value={s.thickness.carcass} units={p.units} onCommit={v => setThickness("carcass", v)} placeholder="¾ in nominal" field="t-carcass" />
            {paired && <LenInput label={PLAIN} value={null} units={p.units} onCommit={v => { if (v !== null) typePlain(v); }} placeholder="¾ in nominal" field="t-carcass-2" />}
            {s.moreCarcass.map((m,i) => <LenInput key={i} label={m.name.toLowerCase() === PLAIN.toLowerCase() ? PLAIN : `Carcass ${i + 2}`} value={m.thickness} units={p.units} onCommit={v => setMore(i, { thickness: v })} placeholder="¾ in nominal" field={`t-carcass-${i + 2}`} />)}
            {ROLES.slice(1).map(r => <LenInput key={r.id} label={r.label} value={s.thickness[r.id]} units={p.units} onCommit={v => setThickness(r.id, v)} placeholder={r.id === "box" ? "½ in nominal" : "¼ in nominal"} field={`t-${r.id}`} />)}
          </div>
          {noteList}
          <p className="note">New cabinets start on the first sheet. Choose another under Materials on the cabinet.</p>
          <h5>Carcass sheets</h5>
          <label className="check">
            <input type="checkbox" data-field="dealer-fronts" checked={!!s.dealer} onChange={e=>{
              if(!e.target.checked) return set({dealer:undefined});
              const facing = s.facing;
              set({dealer:{thickness:null,noGrain:false},carcassName:s.carcassName.trim() || "Baltic birch",carcassNoGrain:s.carcassNoGrain,
                ...(facing?.sheets ? {facing:{...facing,sheets:{...facing.sheets,fronts:false}}}:{})});
            }}/>
            <span>Dealer laminated both sides of the fronts</span>
          </label>
          <div className="cam-form">
            {nameField("Carcass name", s.carcassName, v => set({ carcassName: v }), "optional", "carcass-name")}
            {!s.grain && <NoGrain checked={s.carcassNoGrain} onChange={v => set({ carcassNoGrain: v })} field="carcass-no-grain" />}
          </div>
          {s.dealer && <div className="cam-form">
            <LenInput label="Double-faced sheet" value={s.dealer.thickness} units={p.units} onCommit={thickness=>set({dealer:{thickness,noGrain:s.dealer!.noGrain}})} field="dealer-thickness" placeholder="including laminate"/>
            {s.grain ? null : <NoGrain checked={s.dealer.noGrain} onChange={noGrain=>set({dealer:{thickness:s.dealer!.thickness,noGrain}})} field="dealer-no-grain"/>}
          </div>}
          {s.moreCarcass.map((m, i) => (
            <div className="cam-form setup-extra" key={i} data-row={`carcass-${i + 2}`}>
              {nameField(`Carcass ${i + 2} name`, m.name, (v) => setMore(i, { name: v }), "required", `carcass-name-${i + 2}`)}
              {s.grain ? null : <NoGrain checked={m.noGrain === true} onChange={(v) => setMore(i, { noGrain: v })} field={`carcass-no-grain-${i + 2}`} />}
              <button type="button" className="btn" aria-label={`Remove carcass ${i + 2}`} onClick={() => set({ moreCarcass: s.moreCarcass.filter((_, j) => j !== i) })} data-action={`carcass-remove-${i + 2}`}>
                Remove
              </button>
            </div>
          ))}
          {s.moreCarcass.length + Number(!!s.dealer) < MORE_CARCASS ? (
            <div className="btnrow">
              <button type="button" className="btn" onClick={() => set({ moreCarcass: [...s.moreCarcass, { name: "", thickness: null }] })} data-action="carcass-add">
                Add a carcass sheet
              </button>
            </div>
          ) : null}
          {s.cnc && <ProjectCnc materials stocks={stocks} d={cnc} units={p.units} set={setCnc} />}
          <details>
            <summary>Why?</summary>
            <p className="note">With no grain a part may turn 90 degrees, and doors, fronts and boxes on the same stock share its sheets, so fewer sheets are needed. On plain birch some parts then show the grain running sideways. To match the grain across doors or drawer fronts, keep the grain.</p>
          </details>
        </div>
      ) : null}

      {step === "cabinets" ? (
        <div role="tabpanel" aria-label="Cabinets" className="cam-panel">
          <h5>Base</h5>
          <label className="check">
            <input type="radio" name="base" checked={s.base === "toekick"} onChange={() => set({ base: "toekick" })} data-field="base-toekick" />
            <span>Toe kick in each cabinet</span>
          </label>
          <label className="check">
            <input type="radio" name="base" checked={s.base === "frame"} onChange={() => set({ base: "frame" })} data-field="base-frame" />
            <span>Ladder base, no toe kicks</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!s.heights} onChange={(e) => set({ heights: e.currentTarget.checked ? (s.heights ?? startHeights(metric)) : null })} data-field="heights-on" />
            <span>Set the heights</span>
          </label>
          {s.heights ? (
            <>
              <div className="cam-form">
                {HEIGHT_FIELDS.filter((f) => !f.ladder || s.base === "frame").map((f) => (
                  <Fragment key={f.key}>
                    <LenInput label={f.label} value={s.heights![f.key]} units={p.units} onCommit={(v) => v !== null && setHeight({ [f.key]: v })} field={f.field} />
                    {f.key === "ladder" ? (
                      <label>
                        <span>Ladder stock</span>
                        <select aria-label="Ladder stock" data-field="h-ladder-stock" value={s.heights!.ladderStock} onChange={(e) => setHeight({ ladderStock: e.currentTarget.value === "plywood" ? "plywood" : "lumber" })}>
                          <option value="lumber">2x4 lumber</option>
                          <option value="plywood">Plywood strips</option>
                        </select>
                      </label>
                    ) : null}
                  </Fragment>
                ))}
              </div>
              <p className="note" data-readout="cabinets">{readout}</p>
            </>
          ) : null}
          <h5>Every cabinet</h5>
          <ProjectSharedFields value={s.shared} units={p.units} onChange={(shared) => set({ shared })} />
          <h5>Edges and faces</h5>
          <div className="setup-edges">
            <label className="check">
              <input type="radio" name="edges" checked={!s.facing && s.edgeBand === undefined} onChange={() => set({ facing: null, edgeBand: undefined })} data-field="facing-inherit" />
              <span>As each cabinet says</span>
            </label>
            <label className="check">
              <input type="radio" name="edges" checked={s.edgeBand === false} onChange={() => set({ facing: null, edgeBand: false })} data-field="facing-none" />
              <span>None</span>
            </label>
            <label className="check">
              <input type="radio" name="edges" checked={!!s.edgeBand} onChange={() => set({ facing: null, edgeBand: { name: "Edge banding", thickness: null } })} data-field="facing-band" />
              <span>Edge banding</span>
            </label>
            <label className="check">
              <input type="radio" name="edges" checked={!!s.facing} onChange={() => set({ edgeBand: undefined, facing: { thickness: null, name: FACING_NAME, sheets: { ...startSheets(), fronts: !s.dealer } } })} data-field="facing-on" />
              <span>{s.facing && !s.facing.sheets ? "Laminate roll" : "Laminate faces"}</span>
            </label>
          </div>
          {s.edgeBand && <div className="cam-form">
            <LenInput label="Band thickness" value={s.edgeBand.thickness} units={p.units} onCommit={thickness => s.edgeBand && set({ edgeBand: { ...s.edgeBand, thickness } })} placeholder="Measure the band" field="band-thickness" />
            {nameField("Band name", s.edgeBand.name, name => s.edgeBand && set({ edgeBand: { ...s.edgeBand, name } }), "Edge banding", "band-name")}
          </div>}
          {s.facing ? <ProjectLaminateFields dealer={!!s.dealer} value={s.facing} units={p.units} nameField={nameField} onChange={(facing) => set({ facing:s.dealer && facing.sheets ? {...facing,sheets:{...facing.sheets,fronts:false}}:facing })} /> : null}
          <p className="note">Each new cabinet starts from these.</p>
        </div>
      ) : null}

      {step === "check" ? (
        <div role="tabpanel" aria-label="Check" className="cam-panel">
          <section aria-label="Before cutting">
            <h5>Before cutting</h5>
            <ul className="project-list">
              <li>Check stock with calipers. {checkStock > 0 && <strong>Missing or mismatched thickness · {checkStock} parts. </strong>}
                {notes.length > 0 && <strong>Stock notes · {notes.length}. </strong>}{edit("stock", "Review stock")}</li>
              {!p.nesting?.pieces.length && <li>Open Nesting to check the full layout.</li>}
              {p.nesting?.visible_only && <li>Visible parts only. Check the full layout with hidden parts included.</li>}
              {!!p.nesting?.unplaced.length && <li>Unplaced parts · {p.nesting.unplaced.length}. Review in Nesting.</li>}
              {p.inventory && <li>
                <Deferred what="Hardware counts" fallback={<span>Counting hardware…</span>} fail={setNotice}>
                  <ProjectHardware {...p.inventory} kernel={p.kernel} rounding={p.rounding} summary />
                </Deferred>{" "}{edit("hardware", "Review hardware")}
              </li>}
              {p.wallData?.rooms != null && <li>
                <Deferred what="Room checks" fallback={<span>Checking room…</span>} fail={setNotice}>
                  <ProjectRoomCheck data={p.wallData} metric={metric} rounding={p.rounding} />
                </Deferred>{" "}
                <button type="button" className="linkish" onClick={() => showWalls(true)}>Check wall measurements</button></li>}
              {s.cnc && <li>Confirm the installed tools and workholding. Simulate in Carbide Create before cutting.</li>}
            </ul>
          </section>
          {s.cnc && blank && <>
            <h5>Preferred {blank.x?"X":"Y"} · {exactU(blank.size,p.rounding)}</h5>
            {plan && !problem && p.kernel && <Deferred what="Batch preview" fallback={<p>Loading batch preview…</p>} fail={setError}>
              <BlankPreview kernel={p.kernel} op={plan.op} units={p.rounding} current={p.nesting}/>
            </Deferred>}
          </>}
          <div className="setup-section"><h5>Default thicknesses</h5>{edit("stock", "Edit stock")}</div>
          <div className="setup-measures" role="group" aria-label="Measured thicknesses">
            {measure(s.carcassName.trim() || "Carcass", s.thickness.carcass, "main")}
            {s.dealer && measure("Double-faced fronts", s.dealer.thickness)}
            {s.moreCarcass.map((m, i) => measure(m.name || "Extra sheet", m.thickness, "extra-" + i))}
            {ROLES.slice(1).map(r => measure(r.label, s.thickness[r.id]))}
          </div>
          {noteList}
          <p className="note">Cabinets already made keep their sizes. Those drawn for another sheet are listed in Kitchen, with one button to redraw them.</p>
          <div className="setup-section"><h5>Cut order · {ORDERS[s.cutOrder ?? ""]}</h5>{edit("shop", "Edit order")}</div>
          {s.cnc && <>
            <div className="setup-section"><h5>{s.head === "spindle" ? "VFD spindle" : "Compact Router"}</h5>{edit("head", "Edit CNC preferences")}</div>
            <CncSummary stocks={stocks} d={cnc} metric={metric} />
            <div className="setup-section"><h5>Bits · {s.tableSaw && s.finishOnSaw ? "Finish on the saw" : automatic ? `Automatic · ${s.changeMinutes} min per change` : "Preferred outline bit"}{customBits && " · Overrides"}</h5>{edit("bits", "Edit bits")}</div>
          </>}
          <div className="setup-section"><h5>New cabinets</h5>{edit("cabinets", "Edit cabinet defaults")}</div>
          {readout ? <p className="note" data-readout="check">{readout}</p> : null}
          {s.base === "toekick" && <p className="note">Toe kick in each cabinet</p>}
          {s.base === "frame" || s.facing || s.edgeBand !== undefined || s.dealer || s.pulls || s.shared ? (
            <>
              <ul className="project-list" aria-label="Cabinet defaults">
                {s.base === "frame" ? <li>Ladder base, no toe kicks</li> : null}
                {s.shared ? <li>{sharedLine(s.shared, metric)}</li> : null}
                {s.pulls ? <li>{pullsLine(s.pulls, metric)}</li> : null}
                {s.dealer && <li>Dealer-faced doors and drawer fronts</li>}
                {s.edgeBand === false && <li>Bare edges</li>}
                {s.edgeBand && <li>{s.edgeBand.name.trim() || "Edge banding"} · {s.edgeBand.thickness === null ? "Unset" : caliper(s.edgeBand.thickness, metric)}</li>}
                {s.facing ? <li>{laminateLine(s.facing, metric)}</li> : null}
              </ul>
            </>
          ) : null}
          {plan ? (
            <>
              <h5>Sheet changes</h5>
              <ul className="project-list" aria-label="Sheet changes">
                {plan.lines.map((l) => (
                  <li key={l.name}>
                    {l.name}
                    {l.was ? <small> (was {l.was})</small> : null}
                    {l.note ? <small> ({l.note})</small> : null}: {l.from === null ? "added at " : l.from === l.to ? "" : `${caliper(l.from, metric)} → `}
                    <b>{caliper(l.to, metric)}</b>
                    {l.grain ? (l.grain === "none" ? ", no grain" : ", grain kept") : null}
                  </li>
                ))}
                {unchanged.map((m) => (
                  <li key={m.stock}>
                    {m.stock}: <b>{caliper(m.thickness, metric)}</b>
                  </li>
                ))}
                {plan.grain?.others ? <li>{plan.grain.others} other {plan.grain.others === 1 ? "sheet" : "sheets"} in Stock: {plan.grain.to === "none" ? "no grain" : "grain kept"}</li> : null}
                {plan.grain?.share ? <li>Doors, fronts and boxes on the same stock share its sheets</li> : null}
                {plan.lines.length + unchanged.length === 0 && !plan.grain?.others ? <li>Already at these thicknesses.</li> : null}
              </ul>
            </>
          ) : (
            <p className="note">{s.thickness.carcass === null ? "Type the carcass thickness under Stock first." : "Waiting for the stock library…"}</p>
          )}
          {drawn.length ? (
            <ProjectPartsCheck rows={drawn} units={p.rounding} />
          ) : null}
        </div>
      ) : null}

      {step === "bits" ? (
        <div role="tabpanel" aria-label="Bits" className="cam-panel">
          <h5>Outline planning</h5>
          <label className="check">
            <input type="checkbox" checked={automatic} onChange={e => set({ changeMinutes: e.target.checked ? CHANGE_MINUTES_START : null })} data-field="auto-bits" />
            <span>Choose outline bits automatically by sheet</span>
          </label>
          {automatic && <NumInput label="Minutes for a bit change" value={s.changeMinutes ?? null} onCommit={(v) => set({ changeMinutes: v })} placeholder="blank" field="change-minutes" />}
          <p className="note">{s.tableSaw && s.finishOnSaw ? "Finish on the saw skips outline planning." : automatic
            ? `On measured jobs, the planner minimizes cutting time plus bit changes across sheets. ${CHANGE_MINUTES_START} minutes is a starting value. Clear it to use your preferred outline bit.`
            : "Use the preferred outline bit wherever it can cut safely."}</p>
          <details className="cam-more cam-editor" open={customBits || !!problem?.includes("bit")}>
            <summary>Bit overrides{customBits && " · Custom assignments"}</summary>
            <p className="note">Automatic planning may substitute a safe outline bit. Turn it off to prefer your outline choice. The other assignments still apply.</p>
            <div className="cam-form">
              {bitPick("Outlines", "profile", false)}
              {bitPick("Dados", "pocket", true)}
              {bitPick("Dados it can't cut", "narrow", true)}
              {bitPick("Holes", "hole", true)}
            </div>
            {customBits && <button className="btn" type="button" onClick={() => set({ profile: bits.profile, pocket: bits.pocket, narrow: bits.narrow, hole: bits.hole })}>Reset assignments</button>}
          </details>
          <h5>In hand</h5>
          {p.tools.map((t) => {
            const pb = PROJECT_BITS.find((b) => b.id === t.id);
            return (
              <label key={t.id} className="check">
                <input type="checkbox" checked={s.owned.includes(t.id)} disabled={t.diameter === null} onChange={(e) => set({ owned: e.currentTarget.checked ? [...s.owned, t.id] : s.owned.filter((x) => x !== t.id) })} data-field={`own-${t.id}`} />
                <span>
                  {t.name}
                  {pb?.head === "spindle" ? <small> (spindle)</small> : null}
                </span>
              </label>
            );
          })}
        </div>
      ) : null}

      {last && (problem || error) ? <p className="note err" data-problem="">{rpmProblem ? RPM_RANGE : problem || error} {rpmProblem && edit("head", "Review spindle")}</p> : null}
      <div className="btnrow">
        {at > 0 ? (
          <button type="button" className="btn" onClick={() => setStep(steps[at - 1][0])}>
            Back
          </button>
        ) : null}
        {inventoryOpen ? (
          <button type="button" className="btn" onClick={() => setStep("shop")}>Back to setup</button>
        ) : last ? (
          <button type="button" className="btn primary" disabled={!!problem} title={problem ?? "Set the stock, nesting, CNC setup and cabinet panel to these answers"} onClick={apply} data-action="project-apply">
            Apply
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => setStep(steps[at + 1][0])} data-action="project-next">
            Next
          </button>
        )}
        <button type="button" className="btn" onClick={p.onClose}>
          {inventoryOpen ? "Close without applying setup" : "Cancel"}
        </button>
      </div>
    </section>
  );
}
