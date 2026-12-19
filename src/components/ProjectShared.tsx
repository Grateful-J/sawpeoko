// Project setup > Cabinets: fronts, hinges and shelves, said once for every cabinet. Each starts at "Each cabinet says" and
// is then nobody's business but the cabinet's; the hinges' and the trash pull-out's screws start marked. Stored as Shared (plugins/cabinet-generator/shared.js).
import { SHARED, type Shared } from "../../plugins/cabinet-generator/shared.js";
import type { UnitSystem } from "../lib/units";
import { LenInput, fieldText } from "./CncSetupDialog";

const PICKS = [["front", "Fronts"], ["hingeClose", "Hinges"], ["shelfType", "Shelves"]] as const;

export function ProjectSharedFields({ value, units, onChange }: { value: Shared | null; units: UnitSystem; onChange: (v: Shared | null) => void }) {
  const set = (k: keyof Shared, v: string | number | boolean | null) => {
    const { [k]: _was, ...rest } = value ?? {};
    // A gap that is too wide stays as typed: the Check step says so.
    const next = v === null || v === "" ? rest : { ...rest, [k]: v };
    onChange(Object.keys(next).length ? next : null);
  };
  const pick = ([k, label]: (typeof PICKS)[number]) => (
    <label key={k}>
      <span>{label}</span>
      <select aria-label={label} data-field={`shared-${k}`} value={value?.[k] ?? ""} onChange={(e) => set(k, e.currentTarget.value)}>
        <option value="">Each cabinet says</option>
        {Object.entries(SHARED[k]).map(([id, text]) => (
          <option key={id} value={id}>{text}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="cam-form">
        {pick(PICKS[0])}
        <LenInput label="Gap between fronts" value={value?.gap ?? null} units={units} placeholder="Each cabinet says" onCommit={(v) => set("gap", v)} field="shared-gap" />
        {pick(PICKS[1])}
        <label>
          <span>Screw marks</span>
          <select aria-label="Screw marks" data-field="shared-hingeMarks" value={value?.hingeMarks === false ? "off" : "on"} onChange={(e) => set("hingeMarks", e.currentTarget.value === "on")}>
            {Object.entries(SHARED.hingeMarks).map(([id, text]) => (
              <option key={id} value={id}>{text}</option>
            ))}
          </select>
        </label>
        {pick(PICKS[2])}
      </div>
      <p className="note"><b>Full overlay</b> covers the front edges of the box, leaving small gaps between fronts. <b>Inset</b> fits inside the opening, flush with the box edges, which stay visible.</p>
      {value?.front === "inset" ? <p className="note">Inset drawer fronts sit inside the box, so their runners need a deeper one. Blind corners, farmhouse sinks and cabinets in sections stay full overlay.</p> : null}
    </>
  );
}

/** Them in one line for the Check step: "Every cabinet: inset, 1/8 in gaps, soft close". */
export function sharedLine(v: Shared, metric: boolean): string {
  return `Every cabinet: ${[
    ...(v.front ? [`${SHARED.front[v.front].toLowerCase()} fronts`] : []),
    ...(v.gap ? [`${fieldText(v.gap, metric)} gaps`] : []),
    ...(v.hingeClose ? [`${SHARED.hingeClose[v.hingeClose].toLowerCase()} hinges`] : []),
    ...(v.hingeMarks === undefined ? [] : [`hinge and trash pull-out screws ${v.hingeMarks ? "marked" : "not marked"}`]),
    ...(v.shelfType ? [`${v.shelfType} shelves`] : []),
  ].join(", ")}`;
}
