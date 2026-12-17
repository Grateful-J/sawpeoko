import { expect, it } from "vitest";
import { audit } from "../../plugins/cabinet-generator/mesh.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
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

const inch = .0254;
for (const style of ["angled","rail","twin"] as const) for (const metric of [true,false]) {
  it(`checks ${style} jar bounds and keeps purchased parts out of cuts, metric=${metric}`, ()=>{
    const rack = applyPreset(defaults(metric),"spice",metric);
    const s = { ...spiceStyle(rack,style,metric), depth:12*inch, width:13.75*inch, thickness:.752*inch,
      endLeft:"laminate" as const, endLaminate:.001, sec1Front:"door" as const };
    expect(unpack(pack(s,metric),metric)).toEqual(s);
    const p = planCabinet(s,metric);
    expect(p.error).toBeNull();
    expect(p.parts.some(x=>x.bought)).toBe(false);
    expect(p.parts.filter(x=>x.name==="Door").flatMap(x=>x.copies)).toHaveLength(2);
    const shown = spiceShown(s);
    for (const part of shown) {
      expect(part.bought).toBe(true);
      const {lo,hi,problems,volume} = audit(part.mesh);
      expect(problems).toEqual([]);
      expect(volume).toBeGreaterThan(0);
      for (const {at} of part.copies) {
        expect(at[0]+lo[0]).toBeGreaterThanOrEqual(s.thickness+s.endLaminate+.0225-1e-9);
        expect(at[0]+hi[0]).toBeLessThanOrEqual(s.width-s.thickness-.0225+1e-9);
        expect(at[1]+lo[1]).toBeGreaterThanOrEqual(.007-1e-9);
        expect(at[1]+hi[1]).toBeLessThan(s.depth-s.thickness-s.backThickness);
        expect(at[2]+lo[2]).toBeGreaterThanOrEqual(s.thickness-1e-9);
        expect(at[2]+hi[2]).toBeLessThan(s.thickness+s.sec1High);
      }
    }
    if (style === "angled") {
      const shelf = shown.find(x=>x.name==="Angled spice shelves")!;
      const rise = Math.max(...shelf.mesh.positions.map(p=>p[2]));
      expect(rise).toBeCloseTo((4*inch+.004)*Math.sin(Math.PI/9)+.004*Math.cos(Math.PI/9),9);
      for (const bad of [{jarWidth:0},{jarHeight:1},{spiceAngle:0},{spiceLevels:7}])
        expect(planCabinet({...s,...bad},metric).error).toBeTruthy();
    } else {
      const tracks = shown.find(x=>x.name==="Spice tracks")!;
      expect(tracks.copies).toHaveLength(style==="rail"?2:4);
      expect(tracks.blank[1]/inch).toBeCloseTo(10+19/32,9);
      expect(planCabinet({...s,sec1High:13*inch},metric).error).toMatch(/14 in/);
      expect(planCabinet({...s,spiceShort:true,sec1High:12*inch},metric).error).toBeNull();
      expect(planCabinet({...s,spiceShort:true,sec1High:11.99*inch},metric).error).toMatch(/12 in/);
      expect(planCabinet({...s,depth:11*inch},metric).error).toMatch(/Deepen/);
      const width = (style==="rail"?6:9)*inch+2*s.thickness;
      expect(planCabinet({...s,width,sec1Front:"open"},metric).error).toMatch(/Widen/);
    }
    const ordinary = applyPreset(defaults(metric),"wall",metric);
    expect(JSON.stringify(plan(applyPreset(spiceStyle(rack,style,metric),"wall",metric),metric))).toBe(JSON.stringify(plan(ordinary,metric)));
    expect(pack(applyPreset(spiceStyle(rack,style,metric),"wall",metric),metric)).toEqual(pack(ordinary,metric));
  });
}

// The part numbers are Rev-A-Shelf's (docs/research/upper-storage.md, "Spice pull-outs").
for (const metric of [true, false]) it(`lists the bought spice unit once, on the cabinet's bottom, and nothing for a rack that is only drawn, metric=${metric}`, () => {
  const rack = { ...applyPreset(defaults(metric), "spice", metric), depth: 12 * inch, width: 13.75 * inch, thickness: 0.752 * inch };
  type Bom = { item: string; sku?: string; qty: number; unit: string };
  const units = (s: typeof rack) => {
    const p = planCabinet(s, metric);
    expect(p.error).toBeNull();
    return p.parts.flatMap((x) => ((x.bom ?? []) as Bom[]).filter((b) => /spice/i.test(b.item) || /^5WU/.test(b.sku ?? "")).map((b) => [x.name, x.copies.length, b.sku, b.qty, b.unit]));
  };
  expect(units(spiceStyle(rack, "twin", metric))).toEqual([["Bottom", 1, "5WU2-9W2-1", 1, "each"]]);
  expect(units(spiceStyle(rack, "rail", metric))).toEqual([["Bottom", 1, "5WU2-5W1-1", 1, "each"]]);
  for (const drawn of ["pullout", "open", "door", "angled"] as const) expect(units(spiceStyle(rack, drawn, metric)), drawn).toEqual([]);
  // The wood does not know which unit stands on it: every blank, cut and hole is the same.
  const wood = (style: "twin" | "rail") => JSON.stringify(planCabinet(spiceStyle(rack, style, metric), metric).parts.map(({ bom: _bom, ...part }) => part));
  expect(wood("twin")).toBe(wood("rail"));
});
