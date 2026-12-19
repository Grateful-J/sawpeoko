// Draft on the Router step. Apply writes the same two stores used by CNC setup and the file checker.
import { HOLDS, THROUGH_MAX, THROUGH_MIN, type CheckOptions, type Hold } from "../c2d/options";
import { loadOptions } from "../c2d/options-store";
import { MATERIALS } from "../cam/chipload";
import { bedOf, loadBed, type BedSetup } from "../cam/bed";
import { holdDownOf, type JobPrefs } from "../cam/jobs";
import { loadShop } from "../cam/store";
import type { UnitSystem } from "../lib/units";
import { HOLD_LABEL } from "./C2dCheckSettings";
import { JobFields, LabelFields, LenInput, fieldText } from "./CncSetupDialog";

export function cncDraft() {
  const options = loadOptions();
  return { options, through: String(options.through), jobs: loadShop().jobs, bed: loadBed() };
}
type Draft = ReturnType<typeof cncDraft>;
export type CncChanges = { options?: CheckOptions; bed?: BedSetup; jobs: Partial<JobPrefs> };

export function cncProblem(d: Draft) {
  const through = Number(d.through);
  if (!(through >= THROUGH_MIN && through <= THROUGH_MAX)) return `Under Router, set Cut through by between ${THROUGH_MIN} and ${THROUGH_MAX} mm.`;
  if (d.jobs.holdDown !== null && !(d.jobs.holdDown > 0 && d.jobs.holdDown <= 1)) return "Under Router, set the narrow part limit to at most 1 m.";
  const bed = d.bed.on ? bedOf(d.bed.first, d.bed.last) : null;
  if (bed && !bed.ok) return `Under Router, Screw holes: ${bed.why}`;
  return null;
}

// Patch only edited fields. In particular, never replace the tool assignments made by applyToShop.
export function cncChanges(before: Draft, d: Draft, stocks: string[]): CncChanges {
  const jobs: Partial<JobPrefs> = {};
  for (const k of ["material", "holdDown", "labels", "toolLayers"] as const)
    if (before.jobs[k] !== d.jobs[k]) Object.assign(jobs, { [k]: d.jobs[k] });
  if (before.jobs.materials !== d.jobs.materials) {
    // A sheet renamed or removed after editing has no pending override.
    const materials = { ...before.jobs.materials };
    for (const name of stocks) {
      const material = d.jobs.materials[name];
      if (material) materials[name] = material;
      else delete materials[name];
    }
    jobs.materials = materials;
  }
  const options = d.options === before.options && d.through === before.through ? undefined : { ...d.options, through: Number(d.through) };
  return { jobs, options, bed: d.bed === before.bed ? undefined : d.bed };
}

/** Screw holes in the waste: off until both T-tracks are measured (src/cam/bed.ts). */
function ScrewFields({ bed, units, set }: { bed: BedSetup; units: UnitSystem; set: (b: BedSetup) => void }) {
  const track = (key: "first" | "last", label: string) =>
    <LenInput label={label} value={bed[key] === null ? null : bed[key] / 1000} units={units} field={`track-${key}`} onCommit={v => set({ ...bed, [key]: v === null ? null : v * 1000 })} />;
  const checked = bed.on ? bedOf(bed.first, bed.last) : null;
  return <>
    <div className="cam-form">
      <label className="check">
        <input type="checkbox" data-field="screw-holes" checked={bed.on} onChange={e => set({ ...bed, on: e.target.checked })} />
        <span>Screw holes in the waste</span>
      </label>
      {bed.on && <>{track("first", "Sheet edge to first T-track")}{track("last", "Sheet edge to last T-track")}</>}
    </div>
    {bed.on && <>
      <p className="note" data-testid="screw-holes-note">{checked?.ok
        ? "Each Carbide Create sheet gets a second file to run first: holes for #8 screws, over the MDF and clear of every cut."
        : checked?.why}</p>
      <details className="cam-more">
        <summary>How to measure</summary>
        <p>Set X zero where the left edge of a sheet sits. Take the sheet off. Jog until the bit is over the middle of the first T-track right of zero and read X in Carbide Motion. Do the same at the last track the sheet covers. Use stops, so every sheet sits in the same place.</p>
      </details>
    </>}
  </>;
}

function HoldingNote({ hold }: { hold: Hold }) {
  if (hold !== "tabs" && hold !== "skin") return null;
  return <p className="note cam-measure">
    {hold === "tabs"
      ? "The Carbide Create files come with the tabs in them, off the edges that show where it can be done. DXF files have none: add them in Carbide Create."
      : "Set the skin in Carbide Create. The checker flags outlines cut through. Automatic .c2d through-profiles are blocked. Use DXF or finish on the saw."}
  </p>;
}

export function ProjectCnc({ d, units, set, stocks, materials }: { materials?: boolean; d: Draft; stocks: string[]; units: UnitSystem; set: (d: Draft) => void }) {
  const change = (patch: Partial<CheckOptions>) => set({ ...d, options: { ...d.options, ...patch } });
  const job = { j: d.jobs, setJ: (patch: Partial<JobPrefs>) => set({ ...d, jobs: { ...d.jobs, ...patch } }) };
  if (materials) return <JobFields {...job} units={units} stocks={stocks} part="materials" />;
  return <>
    <h5>Carbide Create</h5>
    <div className="cam-form">
      <label>
        <span>Parts held by</span>
        <select data-field="project-hold" value={d.options.hold} onChange={e => change({ hold: e.target.value as Hold })}>
          {HOLDS.map(h => <option key={h} value={h}>{HOLD_LABEL[h]}</option>)}
        </select>
      </label>
      <label>
        <span>Cut through by (mm)</span>
        <input type="number" min={THROUGH_MIN} max={THROUGH_MAX} step="any" value={d.through}
          onChange={e => set({ ...d, through: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={d.options.chips} onChange={e => change({ chips: e.target.checked })} />
        <span>Sheet chips easily</span>
      </label>
    </div>
    <HoldingNote hold={d.options.hold} />
    <p className="note">These settings follow every job on this device. Through depth adds to the measured sheet thickness.</p>
    <JobFields {...job} units={units} part="hold" />
    <ScrewFields bed={d.bed} units={units} set={bed => set({ ...d, bed })} />
    <details className="cam-more cam-editor">
      <summary>Labels and DXF layers</summary>
      <LabelFields {...job} />
    </details>
    <details className="cam-more">
      <summary>Carbide Create samples for tabs and spindle</summary>
      <p>The shop has examples of tabs and toolpath RPM. For a new example, save a small practice job twice in cam-fixtures/, once without tabs and once with them. Record the Create build and tab settings. Choose the spindle in Carbide Motion. No cutting needed.</p>
    </details>
  </>;
}

export function CncSummary({ d, metric, stocks }: { d: Draft; stocks: string[]; metric: boolean }) {
  const label = (id: string) => MATERIALS.find(m => m.id === id)?.label;
  const overrides = stocks.filter(name => d.jobs.materials[name] && d.jobs.materials[name] !== d.jobs.material);
  return <>
    <dl className="setup-facts">
      <div><dt>Hold-down</dt><dd>{HOLD_LABEL[d.options.hold]}</dd></div>
      {d.bed.on && <div><dt>Screw holes</dt><dd>In the waste</dd></div>}
      <div><dt>Past stock</dt><dd>{d.through} mm</dd></div>
      <div><dt>Flag widths up to</dt><dd>{fieldText(holdDownOf(d.jobs, metric), metric)}</dd></div>
      <div><dt>Chips easily</dt><dd>{d.options.chips ? "Yes" : "No"}</dd></div>
    </dl>
    <HoldingNote hold={d.options.hold} />
    <p className="note">Default material · <b>{label(d.jobs.material)}</b></p>
    {overrides.map(name => <p className="setup-line" key={name}><span>{name}</span><b>{label(d.jobs.materials[name])}</b></p>)}
  </>;
}
