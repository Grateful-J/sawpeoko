// A router sheet's screw holes: a second, small Carbide Create file, run before the sheet's own. It
// cuts the holes that screws go through, in the waste (holdDown.ts), with the bit the sheet's own
// file starts with, so nothing is changed or zeroed again between the two. The sheet's own file is
// read, never touched.
//
// The bit never goes below the sheet: every hole stops short of the bottom, so a T-track measured
// wrong costs a screw, not a bit. A bit too wide for a #8 screw's hole, or with flutes too short for
// the sheet, leaves the rest for a hand drill, and the run sheet says so.
import { checkC2d, problemLine } from "../c2d/check";
import type { CheckOptions } from "../c2d/options";
import { writeC2d, type WriteLayer, type WriteShape } from "../c2d/write";
import type { Bed } from "../cam/bed";
import type { JobLayer } from "./jobsheet";
import { colourOf, minutesOf, planCut, shapesOf, type C2dStep, type SheetC2d, type SheetC2dInput } from "./c2dJob";
import { placeScrews, type Corner, type P2 } from "./holdDown";

/** A hole's width for a #8 screw (its thread is 4.2 mm), and the widest its head still holds by: mm. */
const HOLE = 5;
const WIDEST = 7;
/** A pocket is this much wider than its bit, at least (mm). */
const ROOM = 0.6;
/** Left under a hole, for the screw to push through; and under a bit too wide for a hole, its mark's depth (mm). */
const SKIN = 1;
const MARK = 2;
/** More than this left under a hole is drilled out by hand, or the screw's thread lifts the sheet (mm). */
const BY_HAND = 1.5;

/** #8 screws by length, inches and mm, and how far one may go into the 18 mm slat: deep enough to
 * hold, and short of the aluminium under it. The lengths are sold; the two depths are our starting values. */
const LENGTHS = [["3/4", 19.05], ["1", 25.4], ["1-1/4", 31.75], ["1-1/2", 38.1]] as const;
const INTO = { least: 9, most: 14 };

/** The screw for a sheet this thick (mm), as a shop asks for it in inches; null: none of them fits. */
export function screwFor(thickness: number): { length: string; into: number } | null {
  const fit = LENGTHS.filter(([, l]) => l - thickness >= INTO.least && l - thickness <= INTO.most).pop();
  return fit ? { length: fit[0], into: fit[1] - thickness } : null;
}

export interface ScrewHoles {
  name: string;
  file: Uint8Array;
  at: P2[];
  /** The corners of the sheet no screw is near. */
  loose: Corner[];
  /** The one toolpath: its bit and speeds are the sheet's first. */
  step: C2dStep;
  /** Wood left under each hole, mm; too much for the screw to push through. */
  left: number;
  byHand: boolean;
  /** The screw's length, inches. */
  screw: string;
}
/** None, and why, in words for the run sheet. */
export type ScrewHolesResult = { ok: true; holes: ScrewHoles } | { ok: false; why: string };

const down = (v: number): number => Math.floor(v * 10 + 1e-6) / 10;

export function screwHoles(input: SheetC2dInput, made: SheetC2d, bed: Bed): ScrewHolesResult {
  const piece = input.n.pieces[input.index];
  const t = made.thickness;
  const screw = screwFor(t);
  if (!screw) return { ok: false, why: "no screw on the list suits this thickness" };
  const first = made.steps.find((s) => s.enabled);
  const tool = first && input.shop.tools[first.toolNumber - 1];
  if (!tool?.diameter) return { ok: false, why: "the sheet's first bit is not in CNC setup" };
  const bit = tool.diameter * 1000;

  const lost: string[] = [];
  const cuts = shapesOf(input.dxf, lost).filter((s) => s.layer.split("__")[0] !== "STOCK");
  if (lost.length) return { ok: false, why: "a line in the sheet could not be read" };
  // A circle by its box: that is never nearer than it looks.
  const ring = (s: WriteShape): P2[] => {
    if (s.kind === "poly") return s.points;
    const [[x, y], r] = [s.center, s.radius];
    return [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
  };
  const widest = Math.max(...input.sheet.layers.map((l) => (l.cut && l.tool?.diameter ? l.tool.diameter * 1000 : 0)), bit);
  const spots = placeScrews({ width: piece.length * 1000, height: piece.width * 1000, cuts: cuts.map(ring), bit: widest, bed });
  if (!spots.at.length) return { ok: false, why: "there is no room in the waste" };

  const fits = Math.max(HOLE, Math.ceil((bit + ROOM) * 2) / 2);
  const through = fits <= WIDEST;
  // The flutes' length, or the three diameters c2dJob.ts writes for a bit nobody measured.
  const reach = (tool.cuttingLength ?? tool.diameter * 3) * 1000;
  const wide = through ? fits : Math.ceil(bit + 2);
  const deep = down(through ? Math.min(t - SKIN, reach - SKIN) : Math.min(MARK, t - SKIN));
  if (!(deep > 0)) return { ok: false, why: "the sheet is too thin" };
  const name = `DRILL_D${wide}MM_${deep}MM`;
  const layer: JobLayer = { name, cut: true, toolpath: "", depth: "", flip: false, kind: "hole", tool, toolWhy: "", shapes: spots.at.length, narrowest: null, fits: true, tooWide: null, fitNotes: [], feeds: [], warnings: [] };
  const planned = planCut(layer, input, spots.at.length, true);
  if (Array.isArray(planned)) return { ok: false, why: planned.join(" ") };

  const what = "Screw holes";
  const path = { ...planned.path, name: `1. ${what} ${wide} mm - ${planned.step.how}`, group: 0 };
  // The parts are drawn on the layer that is never cut, to see in Carbide Create that the holes miss them.
  const shapes: WriteShape[] = [...cuts.map((s): WriteShape => ({ ...s, layer: "LABELS" })), ...spots.at.map((center): WriteShape => ({ layer: name, kind: "circle", center, radius: wide / 2 }))];
  const layers: WriteLayer[] = ["LABELS", name].map((l) => ({ name: l, rgb: colourOf(l) }));
  let file: Uint8Array;
  try {
    file = writeC2d({ width: Number((piece.length * 1000).toFixed(4)), height: Number((piece.width * 1000).toFixed(4)), thickness: t, layers, shapes, groups: [`1 - ${tool.name}`], toolpaths: [path] });
  } catch (e) {
    return { ok: false, why: `the file could not be written: ${e instanceof Error ? e.message : String(e)}` };
  }
  const options: CheckOptions = input.options;
  const check = checkC2d(file, options);
  if (!check.ready) return { ok: false, why: check.problems.map(problemLine).join(" ") };
  const step: C2dStep = { ...planned.step, what, n: 1, name: path.name, group: 0, changeBit: false, minutes: minutesOf(planned, shapes) };
  return { ok: true, holes: { name: made.name.replace(/\.c2d$/i, "") + " - screw holes.c2d", file, at: spots.at, loose: spots.loose, step, left: t - deep, byHand: t - deep > BY_HAND, screw: screw.length } };
}
