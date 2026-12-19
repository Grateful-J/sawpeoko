// What looks wrong in a sheet's thickness as it is typed in Project setup: a slipped decimal point, the drawer and back
// sheets the wrong way round, a sheet the drawer runners do not take, one too thin for the outline bit. It was only said
// after Apply, when every drawer cabinet was refused, or at the last step, when the Carbide Create files were. Nothing here
// stops an answer (`setupProblem` does that): it is a line to read and, where the digits typed say what was meant, one button.
import type { ProjectSetup } from "./project";
import type { Tool } from "./tools";
import { outlineTooShallow, thinOutline } from "../nesting/jobsheet";

const IN = 0.0254;
const MM = 0.001;

/** The sheets a cabinet shop buys (metres): 1/4, 3/8, 1/2, 5/8, 3/4 and 1 in. 6, 9, 12, 15, 16, 18, 19 and 25 mm are within
 * `FAR` of one; 22 mm is not, and is a size sold where sheets are sold by the millimetre. */
const INCH = [0.25, 0.375, 0.5, 0.625, 0.75, 1].map((x) => x * IN);
const METRIC = [...INCH, 22 * MM];
/** How far a measured sheet may be from the size it is sold as: 3/32 in. A starting value: a plywood sheet runs thin, and one
 * with a laminate on both faces runs about 1/16 in over. */
const FAR = (3 / 32) * IN;
/** What Blum's TANDEM and MOVENTO runners take of a drawer side: 12 to 16 mm (11 in Blum's European lists, which a metric
 * model starts on), with the plugin's own allowance. A test holds these to its `RUNNERS` and `RUNNERS_EU`. */
export const drawerSide = (metric: boolean) => ({ min: (metric ? 11 : 11.5) * MM, max: 16.2 * MM });

export interface StockNote {
  /** The field it is about (`data-field` in the dialog). */
  field: string;
  text: string;
  /** One button: what it says, and the answers it changes. */
  fix?: { label: string; patch: Partial<ProjectSetup> };
}

const near = (m: number, to: number) => Math.abs(m - to) <= FAR + 1e-9;

/** What was meant by a thickness of this kind of sheet with its decimal point slipped, or typed in the other units: the digits are the person's own. Null when none fits. */
function slipped(m: number, nominal: number): number | null {
  return [m * 10, m / 10, m / 100, m * 100, (m / IN) * MM, (m / MM) * IN].find((x) => near(x, nominal)) ?? null;
}

/** What to look at again among the thicknesses typed, in the order of the fields. At most one line for a field. */
export function stockNotes(s: ProjectSetup, tools: readonly Tool[], metric: boolean): StockNote[] {
  const say = (m: number) => (metric ? `${(m / MM).toFixed(2)} mm` : `${(m / IN).toFixed(3)} in`);
  const sold = (m: number) => (metric ? METRIC : INCH).some((x) => near(m, x));
  const { carcass, box, back } = s.thickness;
  const bit = (id: string | null) => tools.find((t) => t.id === id) ?? null;
  const profile = bit(s.profile);
  // The sheet's outlines go to the outline bit, or to another compression bit of the job or another you have
  // (jobsheet.ts `outlineFor`).
  const chips = (m: number) =>
    s.cnc && !(s.tableSaw && s.finishOnSaw) && !!profile && outlineTooShallow(profile, m) && ![bit(s.pocket), bit(s.narrow)].some((b) => b?.type === "compression" && !outlineTooShallow(b, m)) &&
    !(profile.diameter !== null && thinOutline(tools.map((b) => ({ ...b, confirmedOwned: s.owned.includes(b.id) })), m, profile));
  const rows: { field: string; m: number | null; nominal: number; put: (m: number) => Partial<ProjectSetup> }[] = [
    { field: "t-carcass", m: carcass, nominal: 0.75 * IN, put: (m) => ({ thickness: { ...s.thickness, carcass: m } }) },
    ...s.moreCarcass.map((x, i) => ({ field: `t-carcass-${i + 2}`, m: x.thickness, nominal: 0.75 * IN, put: (m: number) => ({ moreCarcass: s.moreCarcass.map((y, j) => (j === i ? { ...y, thickness: m } : y)) }) })),
    { field: "t-box", m: box, nominal: 0.5 * IN, put: (m) => ({ thickness: { ...s.thickness, box: m } }) },
    { field: "t-back", m: back, nominal: 0.25 * IN, put: (m) => ({ thickness: { ...s.thickness, back: m } }) },
    ...(s.dealer ? [{ field: "dealer-thickness", m: s.dealer.thickness, nominal: 0.75 * IN, put: (m: number) => ({ dealer: { ...s.dealer!, thickness: m } }) }] : []),
  ];
  const swapped = box !== null && back !== null && back > box + 1e-9 && sold(box) && sold(back);
  const side = drawerSide(metric);
  const out: StockNote[] = [];
  for (const { field, m, nominal, put } of rows) {
    if (m === null) continue;
    if (!sold(m)) {
      const meant = slipped(m, nominal);
      out.push(
        meant === null
          ? { field, text: `${say(m)} is not near any sheet sold. Measure it again.` }
          : { field, text: `${say(m)}? Check the decimal point.`, fix: { label: `Use ${say(meant)}`, patch: put(meant) } },
      );
    } else if (swapped && field === "t-box")
      out.push({ field, text: `The backs (${say(back!)}) are thicker than the drawer boxes (${say(m)}).`, fix: { label: "Swap them", patch: { thickness: { ...s.thickness, box: back, back: box } } } });
    else if (swapped && field === "t-back") continue;
    else if (field === "t-box" && (m < side.min - 1e-9 || m > side.max + 1e-9))
      out.push({ field, text: `${say(m)} drawer boxes will be refused: Blum's runners take sides ${metric ? "11 to 16 mm" : "12 to 16 mm (15/32 to 5/8 in)"} thick. Measure it again, or use another sheet.` });
    else if (chips(m))
      out.push({ field, text: `${say(m)} is too thin for the ${profile!.name.replace(/\s*\([^)]*\)$/, "")}: its tip would chip the top face, so this sheet's Carbide Create file will be refused. Cut it with a down-cut bit, or on the saw.` });
  }
  return out;
}
