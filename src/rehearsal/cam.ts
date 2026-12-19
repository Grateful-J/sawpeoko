import { describeLayer } from "../c2d/layers";
import { decodeC2d, type C2dModel } from "../c2d/model";
import { profileBit } from "../cam/shop";
import type { StockPiece } from "../kernel/types";
import { sheetC2d, type SheetC2dInput } from "../nesting/c2dJob";
import { nestingDxf } from "../nesting/dxf";
import type { MeasuredNest } from "../nesting/measure";
import { lastCheck, leadProblems } from "../nesting/sheetGate";
import { cncDxfOptions } from "../nesting/tool-layers";

export type Router = Omit<SheetC2dInput, "index" | "sheet" | "dxf"> & {
  measured: MeasuredNest | null;
  sheets: SheetC2dInput["sheet"][];
  units: Parameters<typeof leadProblems>[1];
};

const close = (a: number, b: number) => Math.abs(a - b) < 0.01;

// Check the written circles against the actual blank measurements, including
// the Y reversal from the top-left nest to the bottom-left machine origin.
export function checkCircles(model: C2dModel, piece: StockPiece, m: MeasuredNest, through: number) {
  const circles = model.shapes.filter((s) => describeLayer(s.layerName).kind === "hole");
  const warnings: string[] = [];
  for (const p of piece.placements) {
    const f = m.features.get(p.tag);
    if (f?.flip.drills.length) warnings.push("#" + p.tag + " needs a second drilling setup.");
    for (const h of f?.drills ?? []) {
      const x = (p.x + h.center[0]) * 1000,
        y = (piece.width - p.y - h.center[1]) * 1000,
        r = h.diameter * 500;
      const i = circles.findIndex((s) => {
        const l = describeLayer(s.layerName);
        const paths = model.toolpaths.filter((t) => t.enabled && !t.groupOff && (t.layers.includes(s.layer) || t.shapes.includes(s.id)));
        return (
          l.through === h.through &&
          paths.length === 1 &&
          paths[0].depth != null &&
          close(paths[0].depth, h.depth * 1000 + (h.through ? through : 0)) &&
          s.points.length >= 4 &&
          [
            [r, 0],
            [0, r],
            [-r, 0],
            [0, -r],
          ].every(([dx, dy], j) => close(s.points[j][0] + s.position[0], x + dx) && close(s.points[j][1] + s.position[1], y + dy))
        );
      });
      if (i < 0)
        warnings.push(
          "#" + p.tag + " · Check the " + +(2 * r).toFixed(3) + " mm hole at X " + x.toFixed(2) + ", Y " + y.toFixed(2) + " mm and its enabled depth.",
        );
      else circles.splice(i, 1);
    }
  }
  if (circles.length) warnings.push(circles.length + " unmatched hole shapes in this sheet.");
  return warnings;
}

export function preview(r: Router, index: number) {
  const { n, sheets, measured, shop, options, edges } = r;
  const sheet = sheets[index],
    piece = n.pieces[index];
  if (!measured || !sheet || !piece || piece.kind !== "sheet" || piece.saw || piece.index !== sheet.index)
    throw Error("Check the router layout and sheet measurements.");
  if (piece.placements.some((p) => Math.abs(p.size[0] - piece.thickness) > 1e-5)) throw Error("Check measured sheet thickness against the drawn parts.");
  if (piece.placements.some((p) => p.not_solid || !measured.axes?.has(p.tag))) throw Error("Check unmeasured parts before previewing this sheet.");
  const bit = profileBit(shop);
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: index, overcut: true, ...cncDxfOptions(sheet) });
  const issues = [...leadProblems(n, r.units, bit), ...lastCheck(n, [{ index, text: dxf }], bit)];
  if (issues.length) throw Error(issues[0].text);
  const made = sheetC2d({ n, index, sheet, dxf, shop, options, edges });
  if (!made.ok) throw Error(made.why.join(" "));
  const model = decodeC2d(made.sheet.file);
  const warnings = checkCircles(model, piece, measured, options.through);
  const paths = made.sheet.steps.map((s) => ({ ...s, shapes: model.shapes.filter((q) => q.layerName === s.layer) }));
  return { paths, warnings, piece };
}
