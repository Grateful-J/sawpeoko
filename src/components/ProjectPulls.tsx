// Project setup > Hardware: the pulls for the whole project. Four places (upper and lower, doors and drawers), each with its
// style and hole spacing, and one finish. Where exactly they sit is folded away. Stored as ProjectPulls (src/cam/project.ts).
import { Fragment, useState } from "react";
import { DOOR_LOOKS, DRAWER_LOOKS, LOOKS, PLACES, PULL_FINISHES, isDoorPlace, styleOf, type Place, type PlacePick, type PullFinish, type PullStyle } from "../../plugins/cabinet-generator/pullstyle.js";
import { NAME_MAX, SAVED_PULLS_MAX, type DoorPull, type DrawerPull, type ProjectPulls } from "../cam/project";
import type { UnitSystem } from "../lib/units";
import { LenInput, fieldText } from "./CncSetupDialog";

const NAMES: Record<Place, string> = { upperDoor: "Upper doors", upperDrawer: "Upper drawers", lowerDoor: "Lower doors", lowerDrawer: "Lower drawers" };
const isMetric = (u: UnitSystem) => u === "mm" || u === "cm" || u === "m";

const ruleOf = (p: ProjectPulls, place: Place): DoorPull | DrawerPull => (place === "upperDoor" ? p.wall : place === "lowerDoor" ? p.base : place === "upperDrawer" ? (p.upperDrawer ?? p.drawer) : p.drawer);
/** What a place shows: its style, or none. */
const pickOf = (p: ProjectPulls, place: Place): PlacePick | "none" => (styleOf(p)[place] !== "edge" && ruleOf(p, place).type === "none" ? "none" : styleOf(p)[place]);

/** A change to a place's rule. The lower doors' style, spacing and direction are the tall doors' too. */
function withRule(p: ProjectPulls, place: Place, patch: Partial<Pick<DoorPull, "type" | "spacing">>): ProjectPulls {
  if (place === "upperDoor") return { ...p, wall: { ...p.wall, ...patch } };
  if (place === "lowerDoor") return { ...p, base: { ...p.base, ...patch }, tall: { ...p.tall, ...patch } };
  const drawers = { ...ruleOf(p, place), ...patch } as DrawerPull;
  // The upper drawers have a rule of their own from the first change to either.
  return place === "upperDrawer" ? { ...p, upperDrawer: drawers } : { ...p, upperDrawer: p.upperDrawer ?? p.drawer, drawer: drawers };
}

/** A place set to a style, or to none. The edge pull's pilots are kept only while a place has it. */
export function withPick(p: ProjectPulls, place: Place, pick: PlacePick | "none"): ProjectPulls {
  const was = styleOf(p);
  const style: PullStyle = { ...was, [place]: pick === "none" ? (was[place] === "edge" ? "bar" : was[place]) : pick };
  const off = isDoorPlace(place) ? "vertical" : "center";
  const type = pick === "none" ? "none" : ruleOf(p, place).type === "none" ? off : ruleOf(p, place).type;
  const { goldenwarm, ...rest } = withRule(p, place, { type: type as DoorPull["type"] });
  const edge = PLACES.some((k) => style[k] === "edge");
  return { ...rest, style, ...(edge ? { goldenwarm: goldenwarm ?? { edgeSetback: 0, edgeDiameter: 0, edgeDepth: 0 } } : {}) };
}

/** The pulls in one line, as the Check step lists them: "upper doors bar, 128 mm · ... · champagne bronze". */
export function pullsLine(p: ProjectPulls, metric: boolean): string {
  const style = styleOf(p);
  const one = (place: Place) => {
    const pick = pickOf(p, place);
    return `${NAMES[place].toLowerCase()} ${pick === "none" ? "none" : pick === "edge" ? "edge pull" : pick === "knob" ? "knob" : `${pick === "holes" ? "holes only" : LOOKS[pick].toLowerCase()}, ${fieldText(ruleOf(p, place).spacing, metric)}`}`;
  };
  return `Pulls: ${PLACES.map(one).join(" · ")}${PLACES.some((k) => ["bar", "arch", "knob", "cup"].includes(pickOf(p, k))) ? ` · ${PULL_FINISHES[style.finish].label.toLowerCase()}` : ""}`;
}

export function ProjectPullsFields({ p, units, onChange }: { p: ProjectPulls; units: UnitSystem; onChange: (p: ProjectPulls) => void }) {
  const [name, setName] = useState("");
  const [spacing, setSpacing] = useState<number | null>(null);
  const style = styleOf(p);
  const pilot = p.goldenwarm;
  const onFace = PLACES.some((k) => pickOf(p, k) !== "edge" && pickOf(p, k) !== "none");
  const drawn = PLACES.some((k) => !["edge", "none", "holes"].includes(pickOf(p, k)));
  const door = (key: "base" | "wall" | "tall", patch: Partial<DoorPull>) => onChange({ ...p, [key]: { ...p[key], ...patch } });
  // Both kinds of drawer sit the same way on their fronts.
  const drawers = (patch: Partial<DrawerPull>) => onChange({ ...p, drawer: { ...p.drawer, ...patch }, ...(p.upperDrawer ? { upperDrawer: { ...p.upperDrawer, ...patch } } : {}) });
  const same = () => {
    const pick = pickOf(p, "upperDoor");
    onChange(PLACES.slice(1).reduce((q, k) => withRule(withPick(q, k, pick), k, { spacing: p.wall.spacing }), p));
  };
  const save = () => {
    const n = name.trim();
    if (!n || spacing === null || p.saved.length >= SAVED_PULLS_MAX || p.saved.some((k) => k.name === n)) return;
    onChange({ ...p, saved: [...p.saved, { name: n, spacing }] });
    setName("");
    setSpacing(null);
  };
  return (
    <>
      <div className="pull-table" data-saved={p.saved.length ? "" : undefined}>
        <b aria-hidden="true" />
        <b aria-hidden="true">Style</b>
        <b aria-hidden="true">Holes apart</b>
        <b aria-hidden="true">Direction</b>
        {p.saved.length ? <b aria-hidden="true">Saved pull</b> : null}
        {PLACES.map((place) => {
          const label = NAMES[place];
          const pick = pickOf(p, place);
          const rule = ruleOf(p, place);
          const looks = isDoorPlace(place) ? DOOR_LOOKS : DRAWER_LOOKS;
          const spaced = pick !== "none" && pick !== "edge" && pick !== "knob";
          return (
            <Fragment key={place}>
              <span>{label}</span>
              <select aria-label={label} data-field={`pull-${place}`} value={pick} onChange={(e) => onChange(withPick(p, place, e.currentTarget.value as PlacePick | "none"))}>
                {looks.map((k) => (
                  <option key={k} value={k}>{LOOKS[k]}</option>
                ))}
                <option value="edge">Edge pull · Goldenwarm</option>
                <option value="holes">Holes only</option>
                <option value="none">None</option>
              </select>
              {spaced ? <LenInput label={`${label}: hole spacing`} value={rule.spacing} units={units} onCommit={(v) => v !== null && onChange(withRule(p, place, { spacing: v }))} field={`pull-${place}-spacing`} /> : <i />}
              {spaced && isDoorPlace(place) ? (
                <select aria-label={`${label}: direction`} data-field={`pull-${place}-type`} value={rule.type} onChange={(e) => onChange(withRule(p, place, { type: e.currentTarget.value === "horizontal" ? "horizontal" : "vertical" }))}>
                  <option value="vertical">Upright</option>
                  <option value="horizontal">Level</option>
                </select>
              ) : <i />}
              {!p.saved.length ? null : spaced ? (
                <select aria-label={`${label}: saved pull`} value="" onChange={(e) => {
                  const x = p.saved.find((q) => q.name === e.currentTarget.value);
                  if (x) onChange(withRule(p, place, { spacing: x.spacing }));
                }}>
                  <option value="">Pick</option>
                  {p.saved.map((q) => (
                    <option key={q.name} value={q.name}>{q.name}</option>
                  ))}
                </select>
              ) : <i />}
            </Fragment>
          );
        })}
        {drawn ? (
          <>
            <span>Finish</span>
            <select aria-label="Pull finish" data-field="pull-finish" value={style.finish} onChange={(e) => onChange({ ...p, style: { ...style, finish: e.currentTarget.value as PullFinish } })}>
              {Object.entries(PULL_FINISHES).map(([k, f]) => (
                <option key={k} value={k}>{f.label}</option>
              ))}
            </select>
          </>
        ) : <><i /><i /></>}
        <button type="button" className="btn" data-action="pull-same" onClick={same}>Same on all four</button>
      </div>
      <p className="note">{onFace ? "Tall cabinets take the lower ones. A 5 in pull may be 127 or 128 mm: measure it." : "Tall cabinets take the lower ones."}</p>
      {pilot ? (
        <>
          <p className="note">Edge pull: 150 mm long, holes 128 mm apart, screwed from the back. Measure your own pull, and try it on scrap.</p>
          <div className="cam-form">
            {([["edgeSetback", "From finished edge to screw center"], ["edgeDiameter", "Pilot diameter"], ["edgeDepth", "Blind depth from back"]] as const).map(([key, label]) => (
              <LenInput key={key} label={label} units={units} field={key} value={pilot[key] || null} placeholder="Measured" onCommit={(n) => onChange({ ...p, goldenwarm: { ...pilot, [key]: n ?? 0 } })} />
            ))}
          </div>
        </>
      ) : null}
      <details className="cam-more">
        <summary>Where they sit</summary>
        {onFace ? (
          <div className="cam-form" data-pulls="sit">
            <LenInput label="Pull hole" value={p.hole} units={units} onCommit={(v) => v !== null && onChange({ ...p, hole: v })} field="pull-hole" />
            {([["wall", "Upper doors", "bottom"], ["base", "Lower doors", "top"], ["tall", "Tall doors", "bottom"]] as const).map(([key, label, end]) => [
              <LenInput key={`${key}-end`} label={`${label}: from the ${end}`} value={p[key].end} units={units} onCommit={(v) => v !== null && door(key, { end: v })} field={`pull-${key}-end`} />,
              <LenInput key={`${key}-edge`} label={`${label}: from the edge`} value={p[key].edge} units={units} onCommit={(v) => v !== null && door(key, { edge: v })} field={`pull-${key}-edge`} />,
            ])}
            {p.drawer.type !== "none" ? (
              <label>
                <span>Drawers: height</span>
                <select aria-label="Drawers: height" data-field="pull-drawer-type" value={p.drawer.type} onChange={(e) => drawers({ type: e.currentTarget.value === "top" ? "top" : "center" })}>
                  <option value="center">Centered</option>
                  <option value="top">Near the top</option>
                </select>
              </label>
            ) : null}
            {p.drawer.type === "top" ? <LenInput label="Drawers: from the top" value={p.drawer.fromTop} units={units} onCommit={(v) => v !== null && drawers({ fromTop: v })} field="pull-drawer-from-top" /> : null}
          </div>
        ) : null}
        <div className="cam-form">
          <LenInput label="Drawers: two pulls from" value={p.drawer.twoAt > 0 ? p.drawer.twoAt : null} units={units} placeholder="never" onCommit={(v) => drawers({ twoAt: v ?? 0 })} field="pull-drawer-two" />
        </div>
        {pilot ? <p className="note">Edge pulls: centered on a drawer's top, 25 mm in from a door's opening edge, and up to 760 mm up a tall door's free side. Check the flange and the reveal before cutting.</p> : null}
        {onFace ? (
          <>
            <p className="note">Saved pulls</p>
            {p.saved.length ? (
              <ul className="project-list" aria-label="Saved pulls">
                {p.saved.map((k) => (
                  <li key={k.name}>
                    {k.name}: <b>{fieldText(k.spacing, isMetric(units))}</b>
                    <button type="button" className="btn" aria-label={`Remove ${k.name}`} onClick={() => onChange({ ...p, saved: p.saved.filter((x) => x.name !== k.name) })}>Remove</button>
                  </li>
                ))}
              </ul>
            ) : null}
            {p.saved.length < SAVED_PULLS_MAX ? (
              <div className="cam-form">
                <label>
                  <span>Saved pull name</span>
                  <input aria-label="Saved pull name" value={name} maxLength={NAME_MAX} style={{ width: 150 }} onChange={(e) => setName(e.currentTarget.value)} />
                </label>
                <LenInput label="Saved pull spacing" value={spacing} units={units} onCommit={(v) => setSpacing(v)} field="pull-saved-spacing" />
                <button type="button" className="btn" disabled={!name.trim() || spacing === null} onClick={save} data-action="pull-save">Save pull</button>
              </div>
            ) : null}
          </>
        ) : null}
      </details>
    </>
  );
}
