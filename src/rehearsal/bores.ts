import { CUP, CUP_SCREW, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { applyVector, invert, type Frame } from "../../plugins/cabinet-generator/row.js";
import type { V3 } from "../kernel/types";
import type { BlankAxes, BlankFeatures } from "../nesting/machine";

const axes = [0, 1, 2] as const;
const near = (x: number, y: number) => Math.abs(x - y) < 1e-5;
const mm = (x: number) => +(x * 1000).toFixed(3);
type Bore = { center: V3; axis: number; diameter: number; depth: number; through: boolean };

// Independent of the nester: pair a round opening in the planned solid with its
// floor or opposite opening. Never equate two bores by count or diameter alone.
function planned(part: Part) {
  const { faces, positions } = part.mesh;
  const circles = faces.flatMap((f) =>
    f.flatMap((ids, index) => {
      if (ids.length < 8) return [];
      const pts = ids.map((i) => positions[i]);
      const axis = axes.find((k) => pts.every((p) => near(p[k], pts[0][k])));
      if (axis === undefined) return [];
      const c = axes.map((k) => pts.reduce((v, p) => v + p[k], 0) / pts.length) as V3;
      const radius = (p: V3) => Math.hypot(...axes.map((k) => p[k] - c[k]));
      const r = radius(pts[0]);
      return pts.every((p) => near(radius(p), r)) ? [{ c, axis, r, open: index > 0 }] : [];
    }),
  );
  const holes: Bore[] = [];
  const unresolved: string[] = [];
  for (const a of circles.filter((c) => c.open)) {
    const ends = circles.filter((b) => a !== b && a.axis === b.axis && near(a.r, b.r) && axes.every((k) => k === a.axis || near(a.c[k], b.c[k])));
    if (ends.length !== 1) {
      unresolved.push("Check ambiguous hole floor.");
      continue;
    }
    const b = ends[0];
    if (b.open && a.c[a.axis] > b.c[a.axis]) continue;
    holes.push({ center: a.c, axis: a.axis, diameter: 2 * a.r, depth: Math.abs(a.c[a.axis] - b.c[a.axis]), through: b.open });
  }
  return { holes, unresolved };
}

// Recover cabinet coordinates from a possibly turned and mirrored sheet blank.
// Sheet y goes down. The up face is normal to u crossed with minus v.
export function localBores(size: V3, world: Frame, frame: BlankAxes, f?: BlankFeatures): Bore[] {
  const inverse = invert(world);
  const u = applyVector(inverse, frame.u),
    v = applyVector(inverse, frame.v);
  const n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]];
  const axis = axes.findIndex((i) => near(Math.abs(n[i]), 1));
  if (axis < 0 || !f) return [];
  return [f, f.flip].flatMap((side, i) =>
    side.drills.map((h) => {
      const center = axes.map((k) =>
        k === axis ? ((i ? -1 : 1) * n[k] > 0 ? size[k] : 0) : (u[k] + v[k] < 0 ? size[k] : 0) + h.center[0] * u[k] + h.center[1] * v[k],
      ) as V3;
      return { axis, center, diameter: h.diameter, depth: h.depth, through: h.through };
    }),
  );
}

export function checkBores(part: Part, actual: Bore[], s: Sizes) {
  const { holes, unresolved } = planned(part);
  const left = [...actual];
  for (const h of holes) {
    const i = left.findIndex(
      (b) =>
        b.axis === h.axis &&
        b.through === h.through &&
        near(b.diameter, h.diameter) &&
        near(b.depth, h.depth) &&
        axes.every((k) => (k === h.axis && h.through) || near(b.center[k], h.center[k])),
    );
    if (i < 0)
      unresolved.push(
        "Missing or different " +
          mm(h.diameter) +
          " mm " +
          (h.through ? "through hole" : mm(h.depth) + " mm deep bore") +
          " at " +
          h.center.map(mm).join(", ") +
          " mm. Check face and setup.",
      );
    else left.splice(i, 1);
  }
  if (left.length) unresolved.push(left.length + " extra drill operations. Check this piece.");
  // The planner can omit both screws while keeping the cup. Derive the
  // required marks from the actual cup, independently of its rows.
  if (/^(Left door|Right door|Door)$/.test(part.name) && s.hardware && s.hingeMarks) {
    const cups = actual.filter(b => b.axis === 1 && near(b.diameter, CUP.dia / 1000));
    if (!cups.length) unresolved.push("Restore hinge cups and screw marks.");
    for (const cup of cups) {
      const [x, y, z] = cup.center;
      const inward = x < part.blank[0] / 2 ? 1 : -1;
      for (const sign of [-1, 1]) {
        if (!actual.some(b => b.axis === 1 && !b.through && near(b.center[1], y) &&
          near(b.center[0], x + inward * CUP_SCREW.back / 1000) &&
          near(b.center[2], z + sign * CUP_SCREW.spacing / 2000) &&
          near(b.diameter, CUP_SCREW.dia / 1000) && near(b.depth, CUP_SCREW.depth / 1000)))
          unresolved.push("Provide both CNC screw marks on the cup face. Check the finished sheet and rebuild.");
      }
    }
  }
  if (part.name === "Drawer front" && s.drawerPull === "goldenwarm") {
    const [w, , h] = part.finished ?? part.blank;
    const off = part.offset ?? [0, 0, 0];
    const centers = s.drawerTwoAt > 0 && w >= s.drawerTwoAt - 1e-9 ? [w / 4, (w * 3) / 4] : [w / 2];
    // 128 mm centres, docs/research/pulls-sources.md. Use the actual project pilot.
    for (const c of centers)
      for (const x of [c - 0.064, c + 0.064]) {
        if (
          !actual.some(
            (b) =>
              b.axis === 1 &&
              !b.through &&
              near(b.center[1], part.blank[1]) &&
              near(b.center[0] + off[0], x) &&
              near(h - off[2] - b.center[2], s.edgeSetback ?? NaN) &&
              near(b.diameter, s.edgeDiameter ?? NaN) &&
              near(b.depth + (off[1] || 0), s.edgeDepth ?? NaN),
          )
        )
          unresolved.push("Goldenwarm rear pilot missing or misplaced at " + mm(x) + " mm from the finished left edge. Check Hardware and rebuild.");
      }
  }
  return unresolved;
}
