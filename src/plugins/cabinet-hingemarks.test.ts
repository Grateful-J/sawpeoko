// The hinge cup's screw marks (`hingeMarks`): two shallow holes a cup, at the places Blum draws them.
// The places are worked out here from Blum's drawing, not with the planner's constants:
// cup centre 17.5 + the boring distance from the hinge edge, screws 45 apart, 9.5 further in.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";

const IN = 0.0254;
const MM = 0.001;
const clean = (s: object, metric = false) => normalize(s as Record<string, unknown>, metric);
const base = (patch: Partial<Sizes> = {}) => clean({ ...applyPreset(defaults(false), "base", false), doors: "one", ...patch });
/** Round holes whose mouths are in a door's back face: [across, up, diameter] in mm, sorted. */
function backHoles(door: Part): [number, number, number][] {
  const back = door.blank[1];
  const out: [number, number, number][] = [];
  for (const f of door.mesh.faces) for (const ring of f.slice(1)) {
    const pts = ring.map((i) => door.mesh.positions[i]);
    if (!pts.every((p) => Math.abs(p[1] - back) < 1e-7)) continue;
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]);
    const at = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
    out.push([at(xs) / MM, at(zs) / MM, (Math.max(...xs) - Math.min(...xs)) / MM]);
  }
  return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
const door = (p: ReturnType<typeof plan>) => p.parts.find((x) => /oor$/.test(x.name) && x.name.startsWith("D"))!;

describe("hinge screw marks", () => {
  for (const hingeSide of ["left", "right"] as const) {
    it(`hinged ${hingeSide}: two marks a cup, 45 mm apart and 9.5 mm past its centre, away from the hinge edge`, () => {
      const s = base({ hingeSide, hingeMarks: true, cupDistance: 5 * MM });
      const p = plan(s, false);
      expect(p.error).toBeNull();
      const d = door(p);
      const wide = d.blank[0] / MM;
      const fromHinge = (x: number) => (hingeSide === "left" ? x : wide - x);
      const all = backHoles(d);
      const cups = all.filter((h) => h[2] > 30);
      const marks = all.filter((h) => h[2] > 3.5 && h[2] < 4.1);
      expect(cups).toHaveLength(2);
      expect(marks).toHaveLength(4);
      cups.forEach((c, i) => {
        expect(fromHinge(c[0])).toBeCloseTo(22.5, 2);
        const mine = marks.slice(2 * i, 2 * i + 2);
        for (const m of mine) expect(fromHinge(m[0])).toBeCloseTo(32, 2);
        expect(mine.map((m) => m[1] - c[1]).map((v) => Math.round(v * 100) / 100)).toEqual([-22.5, 22.5]);
      });
      const rows = p.rows.filter((r) => r[1].startsWith("Hinge screw marks"));
      expect(rows).toHaveLength(2);
      expect(rows[0].slice(2)).toEqual(["4 mm", "2 mm", "CNC"]);
    });
  }

  it("nothing else on the cabinet changes, and a cabinet without them is what it was", () => {
    for (const metric of [false, true]) for (const { id } of PRESETS) {
      const s = clean(applyPreset(defaults(metric), id, metric), metric);
      expect("hingeMarks" in s, id).toBe(false);
      const off = plan(s, metric);
      expect(plan(clean({ ...s, hingeMarks: false }, metric), metric), id).toEqual(off);
      const on = plan({ ...s, hingeMarks: true }, metric);
      // A bought trash pull-out has no doors: its own screws are marked (cabinet-trashkit.test.ts).
      if (id === "trash-kit") continue;
      // Its hinges are 1 in from the doors' ends, so Blum's screw is 2.9 mm from the edge (25.4 - 22.5): refused, not cut.
      if (id === "farmhouse") {
        expect(on.error).toMatch(/hinge screw's mark lands on .*an edge\. Change the hinge inset\./);
        expect(on.parts).toEqual([]);
        continue;
      }
      expect(on.error, id).toBe(off.error);
      const rest = (p: typeof off) => p.parts.filter((x) => !/door/i.test(x.name));
      expect(rest(on), id).toEqual(rest(off));
      expect(on.parts.map((x) => [x.name, x.blank, x.copies, x.bom]), id).toEqual(off.parts.map((x) => [x.name, x.blank, x.copies, x.bom]));
      // The line that names the holes under the bit's size now has the 4 mm ones too.
      const others = (p: typeof off) => p.rows.filter((r) => !r[1].startsWith("Hinge screw marks") && r[4] !== "Change bit");
      expect(others(on), id).toEqual(others(off));
    }
  });

  it("is kept with the cabinet, and only a true one", () => {
    const s = base({ hingeMarks: true });
    expect(unpack(pack(s, false), false)).toEqual(s);
    for (const bad of ["yes", 1, null, {}]) expect("hingeMarks" in clean({ ...s, hingeMarks: bad })).toBe(false);
  });

  it("is left out where laminate is glued on after cutting, which would cover it, and with the holes off", () => {
    const lam = plan(base({ hingeMarks: true, lamName: "Laminate", lamThick: 1 * MM, lamFronts: true, lamEdges: true, band: true, bandCount: 1, band1Size: "custom", band1Thick: 1 * MM, band1Name: "Laminate", bandPremill: 0 } as Partial<Sizes>), false);
    expect(lam.error).toBeNull();
    expect(lam.rows.some((r) => r[1].startsWith("Hinge cup"))).toBe(true);
    expect(lam.rows.some((r) => r[1].startsWith("Hinge screw marks"))).toBe(false);
    expect(backHoles(door(lam)).filter((h) => Math.abs(h[2] - 4) < 0.1)).toEqual([]);
    expect(plan(base({ hingeMarks: true, hardware: false }), false).rows.some((r) => r[1].startsWith("Hinge screw marks"))).toBe(false);
  });

  it("refuses a pull on a mark, and cups too close for their marks", () => {
    const s = base({ hingeMarks: true });
    const cup = backHoles(door(plan(s, false))).find((h) => h[2] > 30)!;
    const wide = door(plan(s, false)).blank[0] / MM;
    // A vertical pull whose nearer hole is on the upper mark of the lower cup.
    const onMark = { ...s, doorPull: "vertical", doorPullFrom: "bottom", doorPullEdge: (wide - 32) * MM, doorPullEnd: (cup[1] + 22.5) * MM } as Sizes;
    const p = plan(onMark, false);
    expect(p.error).toMatch(/pull lands on a hinge screw's mark/);
    expect(p.parts).toEqual([]);
    expect(plan({ ...onMark, hingeMarks: undefined } as Sizes, false).error ?? "").not.toMatch(/mark/);
    // Two cups 42 mm apart fit by themselves; a mark would leave 1.6 mm of wood to the next cup.
    const short = base({ width: 8 * IN, height: 134.5 * MM, base: "none", shelves: 0, hingeInset: 44.5 * MM, gap: 3 * MM, top: "full", doorPull: "none" });
    expect(plan(short, false).error).toBeNull();
    expect(plan({ ...short, hingeMarks: true }, false).error).toMatch(/hinge screw's mark runs into another hole/);
  });
});
