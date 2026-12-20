// What is glued on a cut piece besides hardware: its edge bands (or strips of the laminate), and laminate on its faces. Read
// off the planner's own pieces and lists: the bands and laid faces it draws as solids (fit/pieces.ts), and, with no solid of
// their own, the side and underside laminated over the assembled box (trim.js) and a toe kick's face. For the phone card.
import type { Part, Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { lamStrips, readPiece } from "../../plugins/cabinet-generator/laminate.js";
import { laminateOf } from "../../plugins/cabinet-generator/trim.js";
import type { Piece } from "../fit/pieces";
import type { Trim } from "./stepView";

const ORDER = ["front", "top", "bottom", "left", "right"];
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/** A piece's edge and face work: how to draw it (`Trim`), and it in words. `middle`: the middle of the cabinet, which the
 * piece is seen from when no one face is the laminated one. Undefined for a piece with none. */
export function edgeWork(p: Piece, part: Part, sizes: Sizes, middle: readonly number[]): { trim: Trim; says: string[] } | undefined {
  const bands = p.solids.slice(1).flatMap((s) => { const m = / band (\w+)$/.exec(s.name); return m ? [{ edge: m[1], box: s }] : []; });
  const laid = p.solids.slice(1).filter((s) => / laminate \d+$/.test(s.name));
  const listed = (part.bom ?? []).flatMap((b) => { const piece = readPiece(b.item); return piece && piece.what !== "edge strip" ? [piece.what] : []; });
  const lam = laminateOf(sizes);
  const side = lam.left > 0 && /left side$/i.test(p.name) ? -1 : lam.right > 0 && /right side$/i.test(p.name) ? 1 : 0;
  const under = listed.includes("underside");
  const says: string[] = [];
  if (bands.length) {
    const edges = ORDER.filter((e) => bands.some((b) => b.edge === e));
    says.push(`${lamStrips(sizes) ? "Laminate strip" : "Edge band"} on ${edges.length === 4 ? "all 4 edges" : `the ${list(edges)} ${edges.length > 1 ? "edges" : "edge"}`}`);
  }
  const bare = listed.some((what) => what !== "side" && what !== "underside") && !laid.length;
  if (laid.length || bare) says.push(laid.length > 1 ? "Laminate on both faces" : "Laminate on its face");
  if (side || under) says.push(`After assembly: laminate ${side ? "the outer face" : "the underside"}`);
  if (!says.length) return undefined;
  const thin = p.blank.indexOf(Math.min(...p.blank)) as 0 | 1 | 2;
  const mid = p.solids[0].at[thin] + p.blank[thin] / 2;
  const inside = middle[thin] >= mid ? 1 : -1;
  // The one laminated face is the one to look at: a side's outer face, the underside, a filler's front.
  const faced = side || (under ? -1 : laid.length === 1 ? (laid[0].at[thin] < p.solids[0].at[thin] ? -1 : 1) : bare ? -inside : 0);
  return { trim: { axis: thin, toward: (faced || inside) as 1 | -1, bands: bands.map((b) => b.box), faced: faced !== 0 || laid.length > 1 }, says };
}
