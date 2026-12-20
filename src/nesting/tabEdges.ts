// What each edge of a nested part is for once the cabinet is built, so a holding tab goes on one
// nobody looks at (tabs.ts). Told from the part's name and from which way its blank lies in its
// own cabinet (x across from the left side, y back from the front, z up), never guessed: a part that
// is not in a cabinet the generator made, or stands at an angle in it, has "unknown" edges.
import { applyVector, invert, type Frame } from "../../plugins/cabinet-generator/row.js";
import type { V3 } from "../kernel/types";
import { kindOf } from "../plans/assembly";
import type { BlankAxes } from "./machine";

/**
 * - "hidden": against the wall, in a groove, under a box: the first choice;
 * - "end": it meets another part or the floor, so what is left of a tab is trimmed flush there;
 * - "unknown": no cabinet to tell it from;
 * - "shows": a door's, a front's or a turntable's edge. All of them show, so one is as good as another;
 * - "seen": a carcass part's front edge, a drawer box's top: the last choice, and said so.
 */
export type EdgeUse = "hidden" | "end" | "unknown" | "shows" | "seen";

/** The sides of a part as the sheet's file has it: x to the right, y up. */
export type Side = "left" | "right" | "bottom" | "top";
export type EdgeUses = Record<Side, EdgeUse>;

/** The same for every edge. */
export const allEdges = (u: EdgeUse): EdgeUses => ({ left: u, right: u, bottom: u, top: u });

/** A round shelf: whichever edge it is, it comes round to the front. */
const TURNS = /turntable/i;

/** Parts at the back of a cabinet, whose front edge faces into it. */
const BEHIND = /^rear /i;

/** A direction within about 3 degrees of one of the cabinet's axes is along it. */
const ALONG = 0.9986;

/** What an edge facing `out` (the cabinet's axes) is for, on a part called `name`. */
export function edgeUse(name: string, out: V3): EdgeUse {
  const kind = kindOf(name);
  if (kind === "front" || TURNS.test(name)) return "shows";
  if (kind === "back") return "hidden";
  const len = Math.hypot(...out);
  const k = len > 0 ? [0, 1, 2].find((i) => Math.abs(out[i]) / len >= ALONG) : undefined;
  if (k === undefined) return "unknown";
  if (kind === "drawer") return k === 2 ? (out[2] > 0 ? "seen" : "hidden") : "end";
  if (k === 1) return out[1] > 0 ? "hidden" : BEHIND.test(name) ? "end" : "seen";
  return "end";
}

/** The four edges of a part on its sheet. `cabinet`: where its cabinet stands in the model (null:
 * it is in none). The file's x runs with the blank's u, and its y against v (dxf.ts). */
export function edgeUses(name: string, axes: BlankAxes | undefined, cabinet: Frame | null): EdgeUses {
  if (!axes || !cabinet) return allEdges(kindOf(name) === "front" ? "shows" : "unknown");
  const back = invert(cabinet);
  const into = (d: V3, sign: 1 | -1): EdgeUse => edgeUse(name, applyVector(back, [d[0] * sign, d[1] * sign, d[2] * sign]) as V3);
  return { right: into(axes.u, 1), left: into(axes.u, -1), top: into(axes.v, -1), bottom: into(axes.v, 1) };
}
