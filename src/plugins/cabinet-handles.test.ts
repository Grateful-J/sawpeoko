// Drawn pulls (plugins/cabinet-generator/handles.js, pullstyle.js): each one sits on the holes drilled for it, measured back off
// the finished solids, and a cabinet from before is what it was.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { gripParts, HANDLE } from "../../plugins/cabinet-generator/handles.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { audit } from "../../plugins/cabinet-generator/mesh.js";
import { DRAWER_LOOKS, type Look } from "../../plugins/cabinet-generator/pullstyle.js";

type V3 = [number, number, number];
const MM = 0.001;
const IN = 0.0254;
const sized = (o: object, metric: boolean) => normalize(o as Partial<Sizes> & Record<string, unknown>, metric);
const preset = (id: string, metric = false) => sized(applyPreset(defaults(metric), id, metric), metric);
/** A cabinet with its pulls drawn. A door has no cup: a bar. */
const take = (s: Sizes, look: Look, metric = false) => sized({ ...s, doorLook: look === "cup" ? "bar" : look, drawerLook: look }, metric);
const mean = (pts: V3[], k: number) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length;
/** Every screw has a hole of its own within a hundredth of a millimetre, and none is left over. */
const matched = (at: V3[], holes: V3[], why: string) => {
  expect(at.length, why).toBe(holes.length);
  const near = at.map((p) => holes.findIndex((h) => Math.hypot(h[0] - p[0], h[2] - p[2]) < 1e-5));
  expect(near, why).not.toContain(-1);
  expect(new Set(near).size, why).toBe(holes.length);
};

/** Where each hole through a front's show face is in the cabinet: the middle of its ring. */
const drilled = (parts: Part[]): V3[] =>
  parts.filter((p) => /door$|^Drawer front$/i.test(p.name)).flatMap((part) =>
    part.copies.flatMap((c) =>
      part.mesh.faces.flatMap((f) => f.slice(1)).map((ring) => ring.map((i) => part.mesh.positions[i] as V3)).filter((pts) => pts.every((p) => Math.abs(p[1]) < 1e-7))
        .map((pts): V3 => [0, 1, 2].map((k) => mean(pts, k) + c.at[k]) as V3)));

/** Where each drawn pull's screws go: the middle of each foot it stands on the front with (a cup: its ends and its lower edge). */
const screws = (parts: Part[], look: Look, spacing: (p: Part) => number): V3[] =>
  parts.flatMap((part) =>
    part.copies.flatMap((c) => {
      const back = Math.max(...part.mesh.positions.map((p) => p[1]));
      const feet = part.mesh.positions.filter((p) => back - p[1] < 1e-7).map((p) => p.map((v, k) => v + c.at[k]) as V3);
      const upright = part.blank[2] > part.blank[0];
      const along = upright ? 2 : 0;
      if (look === "knob") return [[mean(feet, 0), feet[0][1], mean(feet, 2)] as V3];
      const mid = (Math.min(...feet.map((p) => p[along])) + Math.max(...feet.map((p) => p[along]))) / 2;
      if (look === "cup") return [-1, 1].map((side): V3 => [mid + (side * spacing(part)) / 2, feet[0][1], Math.min(...feet.map((p) => p[2])) + 20 * MM]);
      return [feet.filter((p) => p[along] < mid), feet.filter((p) => p[along] > mid)].map((f): V3 => [(Math.min(...f.map((p) => p[0])) + Math.max(...f.map((p) => p[0]))) / 2, f[0][1], (Math.min(...f.map((p) => p[2])) + Math.max(...f.map((p) => p[2]))) / 2]);
    }));

describe("a drawn pull", () => {
  for (const metric of [false, true])
    for (const look of DRAWER_LOOKS)
      it(`${look}, ${metric ? "metric" : "inch"}: on every starting cabinet its screws are where the holes are, it is a closed solid, and it is never cut`, () => {
        let seen = 0;
        for (const { id } of PRESETS) {
          const s = take(preset(id, metric), look, metric);
          const p = plan(s, metric);
          expect(p.error, id).toBeNull();
          const parts = gripParts(p.grips ?? []);
          for (const part of parts) {
            expect(part).toMatchObject({ name: HANDLE, bought: true });
            expect(audit(part.mesh).problems, id).toEqual([]);
            // It stands out from the front, its back on the face.
            for (const c of part.copies) expect(c.at[1] + part.blank[1], id).toBeCloseTo(Math.min(...p.parts.filter((x) => /door$|^Drawer front$/i.test(x.name)).flatMap((x) => x.copies.map((k) => k.at[1]))), 6);
          }
          const doors = parts.filter((x) => look === "cup" && x.blank[1] > 30 * MM), drawers = parts.filter((x) => !doors.includes(x));
          const at = [...screws(doors, "bar", () => 0), ...screws(drawers, look, () => s.pullSpacing)];
          matched(at, drilled(p.parts), id);
          seen += at.length;
        }
        expect(seen).toBeGreaterThan(20);
      });

  it("changes no part and no hole: a bar is the same cut as holes only", () => {
    for (const { id } of PRESETS) {
      const [bar, holes] = [take(preset(id), "bar"), preset(id)].map((s) => plan(s, false));
      const cut = (q: typeof bar) => JSON.stringify([q.parts.map(({ bom: _bom, ...x }) => x), q.rows]);
      expect(cut(bar), id).toBe(cut(holes));
      expect(holes.grips, id).toBeUndefined();
    }
  });

  it("moves with the front's holes on two pulls, level pulls, laminate and an inset front", () => {
    const mixed = take(preset("mixed"), "bar");
    for (const over of [{ drawerTwoAt: 20 * IN }, { doorPull: "horizontal" }, { front: "inset" }, { band: true, bandCount: 1, band1Size: "custom", band1Thick: 0.9 * MM, band1Name: "Laminate", bandFronts: "1", bandCarcass: "1", bandShelves: "1" }, { width: 33.3 * IN, gap: 4 * MM }, { drawerPull: "top" }, { doors: "one", width: 18 * IN, hingeSide: "right" }]) {
      const s = sized({ ...mixed, ...over }, false);
      const p = plan(s, false);
      expect(p.error, JSON.stringify(over)).toBeNull();
      matched(screws(gripParts(p.grips!), "bar", () => 0), drilled(p.parts), JSON.stringify(over));
    }
  });

  it("a knob has one hole and one screw; the shopping list names the style and finish", () => {
    const p = plan({ ...take(preset("mixed"), "knob"), pullFinish: "black" }, false);
    const bom = p.parts.flatMap((x) => x.bom ?? []).filter((b) => /^Pull/.test(b.item));
    const sum = (re: RegExp) => bom.filter((b) => re.test(b.item)).reduce((n, b) => n + b.qty, 0);
    expect(sum(/^Pull, knob, matte black$/)).toBeGreaterThan(0);
    expect(sum(/^Pull screw/)).toBe(sum(/^Pull, knob/));
    expect(p.rows.flat().join(" ")).toContain("Knob, 1 hole");
    expect(plan(take(preset("mixed"), "arch"), false).parts.flatMap((x) => x.bom ?? []).map((b) => b.item).join(" ")).toContain("Pull, arch, champagne bronze, 76.2 mm (3.000 in) hole centres");
  });
});

describe("what was there before", () => {
  it("a cabinet that has no drawn pulls draws none and stores nothing about them; one that has keeps them", () => {
    for (const metric of [false, true])
      for (const { id } of PRESETS) {
        const s = preset(id, metric);
        expect(plan(s, metric).grips, id).toBeUndefined();
        for (const k of ["doorLook", "drawerLook", "pullFinish"]) expect(JSON.stringify(pack(s, metric)), id).not.toContain(k);
      }
    const s = sized({ ...take(preset("mixed"), "cup"), pullFinish: "black" }, false);
    expect(unpack(pack(s, false), false)).toMatchObject({ doorLook: "bar", drawerLook: "cup", pullFinish: "black" });
  });
});
