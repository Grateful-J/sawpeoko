// The parts of a nesting that are on no stock: what is wrong said once for all the parts it is true
// of, the one question that fixes it where there is one, and every part by name underneath.
import type { Nesting, Unplaced } from "../kernel/types";
import { exactU, reasonText, type Units } from "../nesting/format";
import type { MissingSheet } from "../nesting/missingSheet";

/** Parts with one reason, by name: "Drawer side" and its tags. */
function byReason(parts: readonly Unplaced[], units: Units): { reason: string; count: number; names: [string, string[]][] }[] {
  const groups = new Map<string, { count: number; names: Map<string, string[]> }>();
  for (const u of parts) {
    const reason = reasonText(u, units);
    const g = groups.get(reason) ?? { count: 0, names: new Map<string, string[]>() };
    groups.set(reason, g);
    g.count++;
    g.names.set(u.name, [...(g.names.get(u.name) ?? []), u.tag]);
  }
  return [...groups].map(([reason, g]) => ({ reason, count: g.count, names: [...g.names] }));
}

const parts = (k: number) => `${k} part${k === 1 ? "" : "s"}`;

export interface UnplacedPartsProps {
  n: Nesting;
  units: Units;
  missing: MissingSheet[];
  /** The sheet measures what the parts are drawn at: set it in Stock. */
  onMeasured?: (m: MissingSheet) => void;
  /** It measures something else: type it in Project setup. */
  onMeasuredOther?: () => void;
  children?: React.ReactNode;
}

export function UnplacedParts({ n, units, missing, onMeasured, onMeasuredOther, children }: UnplacedPartsProps) {
  const groups = byReason(n.unplaced, units);
  return (
    <div className="nest-unplaced" role="alert" data-testid="nest-unplaced">
      <b>{parts(n.unplaced.length)} on no stock</b>
      {missing.map((m) => (
        <div key={m.drawn} data-testid="missing-sheet">
          <p>
            {m.parts.length === n.unplaced.length ? (m.parts.length === 1 ? "It is" : "They are") : `${parts(m.parts.length)} ${m.parts.length === 1 ? "is" : "are"}`} drawn <b>{exactU(m.drawn, units)}</b> thick. Your {m.stock} is set to <b>{exactU(m.set, units)}</b>. What does it measure?
          </p>
          {onMeasured ? (
            <button type="button" className="btn" data-action="sheet-as-drawn" onClick={() => onMeasured(m)} title={`Measure it with calipers first. Sets ${m.stocks.join(" and ")} to ${exactU(m.drawn, units)} in Stock: one undo step.`}>
              {exactU(m.drawn, units)}
            </button>
          ) : null}{" "}
          {onMeasuredOther ? (
            <button type="button" className="btn" data-action="sheet-measured" onClick={onMeasuredOther} title="Type what you measured in Project setup. The cabinets are then drawn for another sheet: rebuild them before cutting.">
              Something else…
            </button>
          ) : null}
        </div>
      ))}
      <details open={n.unplaced.length <= 3}>
        <summary>View parts</summary>
        <ul>
          {groups.map((g) =>
            g.count === 1 ? (
              <li key={g.reason}>
                <span className="tag">{g.names[0][1][0]}</span> {g.names[0][0]}: {g.reason}
              </li>
            ) : (
              <li key={g.reason}>
                {parts(g.count)}: {g.reason}
                <ul>
                  {g.names.map(([name, tags]) => (
                    <li key={name}>
                      {name}{tags.length > 1 ? ` × ${tags.length}` : ""}: <span className="tag">{tags.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
      </details>
      {children}
    </div>
  );
}
