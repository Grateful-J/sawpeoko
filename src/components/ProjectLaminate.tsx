// Project setup's laminate: its name and measured thickness, whether it comes on a roll or as sheets, and for sheets what it goes
// on (docs/LAMINATE.md). Said once here; a cabinet can have its own in 10 · Edge banding.
import { FACING_NAME, startSheets, type LaminateSheets, type ProjectSetup } from "../cam/project";
import type { UnitSystem } from "../lib/units";
import { LenInput } from "./CncSetupDialog";
import { FoldedNote } from "./FoldedNote";

type Facing = NonNullable<ProjectSetup["facing"]>;

/** A layer as the calipers read it: 0.035 in, 0.90 mm. */
const caliper = (m: number, metric: boolean) => (metric ? `${(m * 1000).toFixed(2)} mm` : `${(m / 0.0254).toFixed(3)} in`);
/** A sheet's size: 4 x 10 ft when it is whole feet, else as typed. */
const sheetText = (h: LaminateSheets, metric: boolean) => {
  const ft = [h.width, h.length].map((m) => m / 0.3048);
  if (!metric && ft.every((f) => Math.abs(f - Math.round(f)) < 1e-6)) return `${ft.map(Math.round).join(" x ")} ft`;
  return metric ? `${[h.width, h.length].map((m) => Math.round(m * 1000)).join(" x ")} mm` : `${[h.width, h.length].map((m) => Math.round((m / 0.0254) * 100) / 100).join(" x ")} in`;
};

const NOTE = "Every size you type stays the finished one. Each layer comes off the wood: a door is its sheet with a layer on each face. Pick each side that shows on its cabinet (11 · Ends, fillers and openings › Laminated by hand). Tops, backs and insides get none. Wilsonart says to cut a piece 1/2 in larger than its surface and trim it flush. No edge banding is counted.";

export function ProjectLaminateFields({ dealer, value: f, units, nameField, onChange }: { dealer?:boolean; value: Facing; units: UnitSystem; nameField: (label: string, value: string, onChange: (v: string) => void, placeholder: string, field: string) => React.ReactNode; onChange: (f: Facing) => void }) {
  const metric = units === "mm" || units === "cm" || units === "m";
  const h = f.sheets;
  const set = (patch: Partial<LaminateSheets>) => h && onChange({ ...f, sheets: { ...h, ...patch } });
  const from = (to: string) => {
    const { sheets: _, ...roll } = f;
    onChange(to === "sheets" ? { ...roll, sheets: h ?? startSheets() } : roll);
  };
  return (
    <>
      <div className="cam-form">
        <LenInput label="Facing thickness" value={f.thickness} units={units} onCommit={(thickness) => onChange({ ...f, thickness })} placeholder={metric ? "e.g. 0.9 mm" : "measure it"} field="facing-thickness" />
        {nameField("Facing name", f.name, (name) => onChange({ ...f, name }), FACING_NAME, "facing-name")}
        <label>
          <span>Comes as</span>
          <select aria-label="Laminate comes as" data-field="facing-from" value={h ? "sheets" : "roll"} onChange={(e) => from(e.currentTarget.value)}>
            <option value="roll">A roll for the edges</option>
            <option value="sheets">Sheets I cut and glue</option>
          </select>
        </label>
        {h ? (
          <>
            <LenInput label="Laminate sheet width" value={h.width} units={units} onCommit={(v) => v !== null && set({ width: v })} field="lam-width" />
            <LenInput label="Laminate sheet length" value={h.length} units={units} onCommit={(v) => v !== null && set({ length: v })} field="lam-length" />
            <LenInput label="Cut larger by" value={h.extra} units={units} onCommit={(v) => v !== null && set({ extra: v })} field="lam-extra" />
            <label>
              <span>Doors and drawer faces</span>
              <select disabled={dealer} aria-label="Laminate on doors and drawer faces" data-field="lam-fronts" value={h.fronts ? "both" : "edges"} onChange={(e) => set({ fronts: e.currentTarget.value === "both" })}>
                <option value="both">Both faces</option>
                <option value="edges">{dealer?"Edges only · already faced":"Edges only"}</option>
              </select>
            </label>
            <label>
              <span>Under the uppers</span>
              <select aria-label="Laminate under the uppers" data-field="lam-under" value={h.under} onChange={(e) => set({ under: e.currentTarget.value as LaminateSheets["under"] })}>
                <option value="same">The same laminate</option>
                <option value="other">Another laminate</option>
                <option value="none">Bare</option>
              </select>
            </label>
            {h.under === "other" ? (
              <>
                {nameField("Name of the laminate under the uppers", h.underName, (underName) => set({ underName }), "Oak", "lam-under-name")}
                <LenInput label="Its thickness" value={h.underThickness} units={units} onCommit={(underThickness) => set({ underThickness })} placeholder={metric ? "e.g. 0.9 mm" : "measure it"} field="lam-under-thickness" />
              </>
            ) : null}
            <label className="check">
              <input type="checkbox" checked={h.noGrain} onChange={(e) => set({ noGrain: e.currentTarget.checked })} data-field="lam-no-grain" />
              <span>Plain color: pieces may turn on the sheet</span>
            </label>
          </>
        ) : null}
      </div>
      {h ? <FoldedNote text={dealer ? "The front sheet already includes both faces. Loose laminate covers edge strips, chosen sides and selected undersides. Cut larger by adds to the total width and length." : NOTE} testid="laminate-note" /> : null}
    </>
  );
}

/** Project setup's laminate in one line, for its Check step and the start card. */
export function laminateLine(f: Facing, metric: boolean): string {
  const name = f.name.trim() || FACING_NAME;
  const h = f.sheets;
  if (!h) return f.thickness === null ? "Laminate facing: measure it" : `${name} facing, ${caliper(f.thickness, metric)}`;
  if (f.thickness === null) return "Laminate: measure it";
  const on = ["edges", ...(h.fronts ? ["both faces of the fronts"] : []), ...(h.under === "same" ? ["under the uppers"] : [])];
  return `${name}, ${caliper(f.thickness, metric)}, from ${sheetText(h, metric)} sheets: ${on.join(", ")}${h.under === "other" ? `. Under the uppers: ${h.underName.trim()}${h.underThickness === null ? "" : `, ${caliper(h.underThickness, metric)}`}` : ""}`;
}
