import { expect, it } from "vitest";
import { applyPreset, defaults, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { spiceStyle, spiceShown } from "../../plugins/cabinet-generator/specialuppers.js";

for (const metric of [false, true]) {
  const preset = (id: string) => applyPreset(defaults(metric), id, metric);
  const rack = preset("spice");
  for (const style of ["pullout", "open", "door"] as const) {
    it(`stores and builds ${style} with a separate cupboard, metric=${metric}`, () => {
      expect(rack.spice).toBe("pullout");
      const s = spiceStyle(rack, style, metric);
      const saved = unpack(pack(s, metric), metric)!;
      expect(saved).toEqual(s);
      const p = plan(saved, metric);
      expect(p.error).toBeNull();
      const all = (name: string) => p.parts.filter(x => x.name === name).flatMap(x => x.copies);
      expect(all("Door")).toHaveLength(style === "door" ? 2 : 1);
      expect(all("Shelf")).toHaveLength(style === "open" ? 4 : 2);
      const divider = s.thickness + (metric ? 0.4 : 0.4064);
      expect(all("Shelf").some(c => Math.abs(c.at[2] - divider) < 1e-8)).toBe(true);
      expect(all("Door").some(c => c.at[2] >= divider)).toBe(true);
      expect(p.parts.some(x => x.name.includes("Spice"))).toBe(false);
      const shown = spiceShown(saved);
      expect(shown.every(x => x.bought)).toBe(true);
      expect(shown.filter(x => x.name === "Spice baskets").flatMap(x => x.copies)).toHaveLength(style === "open" ? 0 : 3);
    });
  }
  it(`mirrors the corner filler and door, metric=${metric}`, () => {
    const l = preset("upper-left"), r = preset("upper-right");
    const left = plan(l, metric), right = plan(r, metric);
    expect([left.error, right.error]).toEqual([null, null]);
    for (const name of ["Door", "Blind panel"]) {
      const a = left.parts.find(p => p.name === name)!, b = right.parts.find(p => p.name === name)!;
      expect(a.copies[0].at[0] + a.blank[0] + b.copies[0].at[0]).toBeCloseTo(l.width, 9);
    }
    expect(l.base).toBe("none");
    expect(r.nailers).toBe("both");
  });
  it(`rejects bad insert sizes and preserves ordinary cabinet output, metric=${metric}`, () => {
    expect(plan({ ...rack, spiceDepth: 1 }, metric).error).toMatch(/rack depth/);
    expect(plan({ ...rack, spiceLevels: 0 }, metric).error).toMatch(/tiers/);
    const ordinary = preset("wall"), reset = applyPreset(rack, "wall", metric);
    expect(spiceShown(ordinary)).toEqual([]);
    expect(JSON.stringify(plan(reset, metric))).toBe(JSON.stringify(plan(ordinary, metric)));
    expect(pack(reset, metric)).toEqual(pack(ordinary, metric));
  });
}
