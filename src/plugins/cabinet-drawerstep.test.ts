// Drawer box corners > Step in the sides: off (no key), a cabinet is planned exactly as it was;
// on, each side of a drawer box or tray is cut down at both ends of its inside face, as deep as the
// bottom's groove, and the box's front and back walls are that much longer at each end, so the box
// keeps its outside width, its length and Blum's hook holes. Not on a trash pull-out.
// The numbers are worked out here by hand as well. Inch drawer base: 18 in wide, 23/32 in sides
// (0.71875), so the opening is 18 - 1.4375 = 16.5625 in; Blum's inside width is the opening less
// 42 mm (1.653543 in), 14.908957 in; the box sides are 15/32 in (0.46875), so the groove and the
// step are half of that, 0.234375 in (under 1/4 in); the walls are 14.908957 + 2 x 0.234375 =
// 15.377707 in, and the box is still 14.908957 + 2 x 0.46875 = 15.846457 in outside.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, drawerStep, normalize, plan, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { audit } from "../../plugins/cabinet-generator/mesh.js";
import { testCut } from "../../plugins/cabinet-generator/testcuts.js";

const IN = 0.0254;
const MM = 0.001;
const preset = (id: string, over: Partial<Sizes> = {}, m = false): Sizes => normalize({ ...applyPreset(defaults(m), id, m), ...over }, m);
const built = (s: Sizes, m = false) => {
  const p = plan(s, m);
  expect(p.error).toBeNull();
  return p;
};
type Planned = ReturnType<typeof built>;
/** A part by one of its copies' names, with that copy's place. */
const copy = (p: Planned, name: string) => {
  for (const part of p.parts) for (const c of part.copies) if (c.name === name) return { part, at: c.at };
  throw new Error(`no ${name}`);
};
/** Lowest and highest x, y, z of a part's mesh. */
const span = (positions: number[][]) => [0, 1, 2].map((k) => [Math.min(...positions.map((q) => q[k])), Math.max(...positions.map((q) => q[k]))]);
/** The mesh's x values on a line of constant y and z band: the wood's thickness there. */
const xsAt = (positions: number[][], y: number, z: number) => [...new Set(positions.filter((q) => Math.abs(q[1] - y) < 1e-9 && Math.abs(q[2] - z) < 1e-9).map((q) => Math.round(q[0] * 1e9) / 1e9))].sort((a, b) => a - b);

describe("drawer box corners are butt joints unless asked for", () => {
  it("a cabinet without the option, or with it set to anything else, is planned exactly as before, and keeps no key", () => {
    for (const m of [false, true]) {
      for (const id of ["base", "drawers", "mixed", "trash", "pantry", "wall"]) {
        const s = preset(id, {}, m);
        expect(s).not.toHaveProperty("drawerCorner");
        expect(plan(normalize({ ...s, drawerCorner: "butt" as never }, m), m)).toEqual(plan(s, m));
        expect(normalize({ ...s, drawerCorner: "butt" as never }, m)).toEqual(s);
      }
    }
  });

  it("a cabinet with no drawer box or tray is the same with the option on", () => {
    for (const id of ["base", "wall", "sink"]) {
      const s = preset(id);
      const on = plan(preset(id, { drawerCorner: "step" }), false);
      expect(on.parts).toEqual(plan(s, false).parts);
      expect(on.rows).toEqual(plan(s, false).rows);
    }
  });

  it("the step is as deep as the bottom's groove, and 0 when off", () => {
    expect(drawerStep({}, 6 * MM)).toBe(0);
    expect(drawerStep({ drawerCorner: "step" }, 6 * MM)).toBe(6 * MM);
  });
});

describe("a stepped drawer box (inch drawer base)", () => {
  const off = built(preset("drawers"));
  const s = preset("drawers", { drawerCorner: "step" });
  const on = built(s);
  const ds = s.drawerThickness;
  const d = ds / 2;
  const inside = 16.5625 * IN - 42 * MM;

  it("the settings are the ones the hand numbers assume", () => {
    expect(s.width).toBeCloseTo(18 * IN, 12);
    expect(s.thickness).toBeCloseTo((23 / 32) * IN, 12);
    expect(ds).toBeCloseTo((15 / 32) * IN, 12);
    expect(d).toBeCloseTo(0.234375 * IN, 12);
    expect(d).toBeLessThan(0.25 * IN);
  });

  it("the sides keep their size and place: the box's outside width and length do not change", () => {
    for (const n of [1, 2, 3]) {
      for (const side of ["left", "right"]) {
        const a = copy(off, `Drawer ${n} ${side}`);
        const b = copy(on, `Drawer ${n} ${side}`);
        expect(b.part.blank).toEqual(a.part.blank);
        expect(b.at).toEqual(a.at);
      }
      const l = copy(on, `Drawer ${n} left`);
      const r = copy(on, `Drawer ${n} right`);
      expect(r.at[0] + r.part.blank[0] - l.at[0]).toBeCloseTo(inside + 2 * ds, 9);
      expect(r.at[0] + r.part.blank[0] - l.at[0]).toBeCloseTo(15.846457 * IN, 7);
    }
  });

  it("the sub-front and the back are two steps longer and start a step further out; their height, thickness and place front to back and up are unchanged", () => {
    for (const n of [1, 2, 3]) {
      for (const wall of ["sub-front", "back"]) {
        const a = copy(off, `Drawer ${n} ${wall}`);
        const b = copy(on, `Drawer ${n} ${wall}`);
        expect(a.part.blank[0]).toBeCloseTo(inside, 9);
        expect(b.part.blank[0]).toBeCloseTo(inside + 2 * d, 9);
        expect(b.part.blank[0]).toBeCloseTo(15.377707 * IN, 7);
        expect([b.part.blank[1], b.part.blank[2]]).toEqual([a.part.blank[1], a.part.blank[2]]);
        expect(b.at[0]).toBeCloseTo(a.at[0] - d, 12);
        expect([b.at[1], b.at[2]]).toEqual([a.at[1], a.at[2]]);
        // Each wall's end is at the step's floor: half the side's thickness in from the side's outer face.
        const l = copy(on, `Drawer ${n} left`);
        expect(b.at[0]).toBeCloseTo(l.at[0] + ds - d, 12);
      }
    }
  });

  it("each side is cut down a step deep where the walls stand: the whole height at the front, from the groove's top up at the rear, and nowhere else", () => {
    const { part } = copy(on, "Drawer 1 left");
    const [, [, len], [, high]] = span(part.mesh.positions);
    const p = part.mesh.positions;
    // The left side's inside face is x = ds; the step's floor is x = ds - d.
    const faceAt = (y: number, z: number) => Math.max(...xsAt(p, y, z));
    // At the side's front end and its top edge: the step (its floor), and the same at the bottom edge.
    expect(faceAt(0, high)).toBeCloseTo(ds - d, 12);
    expect(faceAt(0, 0)).toBeCloseTo(ds - d, 12);
    // At the rear end: the step at the top edge, full thickness at the bottom edge (under the drawer's bottom).
    expect(faceAt(len, high)).toBeCloseTo(ds - d, 12);
    expect(faceAt(len, 0)).toBeCloseTo(ds, 12);
    // The steps are as wide as the walls: their shoulders are the wall's thickness in from each end.
    const ys = [...new Set(p.map((q) => Math.round(q[1] * 1e9) / 1e9))].sort((a, b) => a - b);
    expect(ys).toEqual([0, ds, len - ds, len].map((v) => Math.round(v * 1e9) / 1e9));
    // The butt-jointed side has no cut across it at all: only its ends.
    const flat = copy(off, "Drawer 1 left").part.mesh.positions;
    expect([...new Set(flat.map((q) => Math.round(q[1] * 1e9) / 1e9))].length).toBe(2);
  });

  it("the sub-front's groove for the bottom runs its whole new length, and the back's hook holes stay 7 mm from the sides' inside faces", () => {
    const sub = copy(on, "Drawer 1 sub-front").part;
    const grooveXs = [...new Set(sub.mesh.positions.filter((q) => q[1] > 1e-9 && q[1] < ds - 1e-9).map((q) => Math.round(q[0] * 1e9) / 1e9))];
    expect(Math.min(...grooveXs)).toBeCloseTo(0, 12);
    expect(Math.max(...grooveXs)).toBeCloseTo(inside + 2 * d, 9);
    // Hook holes: octagon-or-rounder rings in the back's rear face. Their centres, by the mean of each ring's x.
    const hookCentres = (pl: Planned) => {
      const b = copy(pl, "Drawer 1 back");
      const ring = b.part.mesh.positions.filter((q) => q[0] > 1e-9 && q[0] < b.part.blank[0] - 1e-9 && q[2] > 1e-9 && q[2] < b.part.blank[2] - 1e-9);
      const half = b.part.blank[0] / 2;
      const mean = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2;
      return [mean(ring.filter((q) => q[0] < half).map((q) => q[0])) + b.at[0], mean(ring.filter((q) => q[0] > half).map((q) => q[0])) + b.at[0]];
    };
    const l = copy(on, "Drawer 1 left");
    const r = copy(on, "Drawer 1 right");
    const [h0, h1] = hookCentres(on);
    expect(h0 - (l.at[0] + ds)).toBeCloseTo(7 * MM, 9);
    expect(r.at[0] - h1).toBeCloseTo(7 * MM, 9);
    // In the room they are where the butt-jointed box has them.
    const [g0, g1] = hookCentres(off);
    expect(h0).toBeCloseTo(g0, 9);
    expect(h1).toBeCloseTo(g1, 9);
  });

  it("the bottom, the drawer faces and every carcass part are unchanged", () => {
    const moved = /^Drawer \d+ (left|right|sub-front|back)$/;
    const others = (pl: Planned) => pl.parts.flatMap((part) => part.copies.filter((c) => !moved.test(c.name ?? part.name)).map((c) => [c.name ?? part.name, part.blank, c.at, part.mesh.positions.length]));
    expect(others(on)).toEqual(others(off));
  });

  it("every part is a closed solid, and the cut list says what the steps are and how the joint is fastened", () => {
    for (const part of on.parts) expect(audit(part.mesh).problems, part.name).toEqual([]);
    const row = on.rows.find((r) => r[0] === "Drawer box" && /stepped/.test(r[1]));
    // 15/32 in is 11.9 mm (0.469 in); the two steps together are the same; the step is 15/64 in, 6 mm (0.234 in).
    expect(row?.[1]).toBe("Sides stepped 11.9 mm (0.469 in) wide at both ends; the sub-front and the back sit in the steps, each 11.9 mm (0.469 in) longer. Glue and brads, 2 or more a joint, at most 76.2 mm (3.000 in) apart");
    expect(row?.[3]).toBe("6 mm (0.234 in)");
    // The panel's table shows a line's first 200 characters: all of this one.
    expect(row![1].length).toBeLessThanOrEqual(200);
    expect(off.rows.some((r) => /stepped/.test(r[1]))).toBe(false);
  });
});

describe("other boxes", () => {
  it("metric drawer base: the step is half the 12 mm side, 6 mm, and the walls 12 mm longer", () => {
    const s = preset("drawers", { drawerCorner: "step" }, true);
    const on = built(s, true);
    const off = built(preset("drawers", {}, true), true);
    expect(s.drawerThickness).toBeCloseTo(12 * MM, 12);
    for (const wall of ["sub-front", "back"]) {
      expect(copy(on, `Drawer 1 ${wall}`).part.blank[0] - copy(off, `Drawer 1 ${wall}`).part.blank[0]).toBeCloseTo(12 * MM, 9);
    }
  });

  it("a 5/8 in side: the step is 1/4 in, not half the side", () => {
    const s = preset("drawers", { drawerCorner: "step", drawerThickness: 0.625 * IN });
    const on = built(s);
    const off = built(preset("drawers", { drawerThickness: 0.625 * IN }));
    expect(copy(on, "Drawer 1 back").part.blank[0] - copy(off, "Drawer 1 back").part.blank[0]).toBeCloseTo(0.5 * IN, 9);
  });

  it("pull-out pantry trays are stepped the same way", () => {
    const on = built(preset("pantry", { drawerCorner: "step" }));
    const off = built(preset("pantry"));
    const d = preset("pantry").drawerThickness / 2;
    for (const wall of ["front", "back"]) {
      const a = copy(off, `Tray 1 ${wall}`);
      const b = copy(on, `Tray 1 ${wall}`);
      expect(b.part.blank[0] - a.part.blank[0]).toBeCloseTo(2 * d, 9);
      expect(b.at[0]).toBeCloseTo(a.at[0] - d, 12);
    }
    for (const side of ["left", "right"]) expect(copy(on, `Tray 1 ${side}`).at).toEqual(copy(off, `Tray 1 ${side}`).at);
    expect(on.rows.some((r) => r[0] === "Tray" && /^Sides stepped .*; the front and the back sit in the steps/.test(r[1]))).toBe(true);
    for (const part of on.parts) expect(audit(part.mesh).problems, part.name).toEqual([]);
  });

  it("a finger notch stays centred behind the drawer face", () => {
    const over = { drawerPull: "notch" as const };
    const centre = (pl: Planned) => {
      const b = copy(pl, "Drawer 1 sub-front");
      const top = b.part.blank[2];
      const xs = b.part.mesh.positions.filter((q) => q[2] < top - 1e-9 && q[2] > top / 2 && q[0] > 1e-9 && q[0] < b.part.blank[0] - 1e-9).map((q) => q[0] + b.at[0]);
      return (Math.min(...xs) + Math.max(...xs)) / 2;
    };
    expect(centre(built(preset("drawers", { ...over, drawerCorner: "step" })))).toBeCloseTo(centre(built(preset("drawers", over))), 9);
  });

  it("the mini drawer test cut is stepped when its cabinet is, and not otherwise: the joint can be tried before the kitchen", () => {
    const wall = (s: Sizes) => {
      const t = testCut("drawer", s, false);
      expect(t.error).toBeNull();
      const sub = t.parts.find((x) => x.name === "Drawer sub-front")!;
      const side = t.parts.find((x) => x.name === "Drawer side")!;
      return { sub: sub.blank[0], sideCorners: side.mesh.positions.length };
    };
    const [butt, step] = [wall(preset("drawers")), wall(preset("drawers", { drawerCorner: "step" }))];
    expect(step.sub - butt.sub).toBeCloseTo(2 * 0.234375 * IN, 9);
    expect(step.sideCorners).toBeGreaterThan(butt.sideCorners);
  });

  it("a trash pull-out keeps its butt joints: its parts are the same with the option on", () => {
    const on = built(preset("trash", { drawerCorner: "step" }));
    const off = built(preset("trash"));
    expect(on.parts).toEqual(off.parts);
    expect(on.rows).toEqual(off.rows);
  });
});
