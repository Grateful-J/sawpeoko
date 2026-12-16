// How the plans write a length: the app's own formatter in the document's units. The data stays
// in metres and exact; only the text is rounded (a leading "~ " marks a rounded size).
import { formatLength, formatLengthExact, unitInfo, type UnitSystem } from "../lib/units";
import type { ReviewInput } from "../review/packet";

export interface Lengths {
  /** A length as the document shows it ("23 7/8", "~ 23 15/16", "607.5"). */
  len: (m: number) => string;
  /** The same, never rounded further than 1/64 in or 0.0001 mm. */
  exact: (m: number) => string;
  /** The unit in words ("fractional inches"), for a page's footer. */
  unit: string;
  /** Short unit ("in", "mm") for a column's head. */
  short: string;
}

const known = (id: string): UnitSystem => {
  try {
    unitInfo(id as UnitSystem);
    return id as UnitSystem;
  } catch {
    return "frac-in";
  }
};

/** The writer for a document's input: its `format` when the app passes one, else `formatLength`. */
export function lengths(input: Pick<ReviewInput, "units" | "format">): Lengths {
  const id = known(input.units);
  const info = unitInfo(id);
  return { len: input.format ?? ((m) => formatLength(m, id)), exact: (m) => formatLengthExact(m, id), unit: info.name, short: info.short };
}

/** The planner writes inches to three places: a size this near a 64th is that 64th ("0.719" is 23/32). */
const WRITTEN = 0.0005 + 1e-9;
/** The planner's own text for this document: "101.6 mm (4.000 in)" as the one size its reader measures with. A size in
 * millimetres alone ("a 2.5 mm pilot hole") is the maker's, and stays. */
export const oneUnit = (t: string, L: Lengths): string =>
  t.replace(/(\d+(?:\.\d+)?) mm \((\d+(?:\.\d+)?) in\)/g, (_, mm: string, inch: string) => {
    if (L.short === "mm") return `${mm} mm`;
    const n = Number(inch);
    const near = Math.round(n * 64) / 64;
    return `${L.exact((Math.abs(near - n) <= WRITTEN ? near : n) * 0.0254)} ${L.short}`;
  });

/** What both diagonals of a square box read, measured across the back, where the sides run their full height: a toe kick
 * notches the front corners away. In the document's unit. */
export const squareText = (a: { diagonal: number }, L: Lengths): string => (L.short === "in" ? `${(a.diagonal / 0.0254).toFixed(2)} in` : `${(a.diagonal * 1000).toFixed(1)} mm`);

/** "2026-12-03". */
export const dateText = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
