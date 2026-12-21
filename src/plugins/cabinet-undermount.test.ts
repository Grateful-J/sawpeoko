import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { BOWLS, bowlMaterials, bowlShown, bowlWidth } from "../../plugins/cabinet-generator/undermount.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { solidProblem } from "./solids.testkit.js";

const IN = 0.0254;
const make = (o: Partial<Sizes> = {}, metric = false) => normalize({ ...applyPreset(defaults(metric), "sink", metric), width: 40 * IN, ...(metric ? { depth: 0.6 } : {}), ...o }, metric);
type Box = { name: string; a: number[]; b: number[] };
const boxes = (s: Sizes, metric = false): Box[] => {
  const p = plan(s, metric);
  expect(p.error).toBeNull();
  return p.parts.flatMap((q) => q.copies.map((c) => ({ name: c.name ?? q.name, a: [...c.at], b: c.at.map((v, k) => v + q.blank[k]) })));
};
const meet = (p: Box, q: Box) => Math.min(...[0, 1, 2].map((k) => Math.min(p.b[k], q.b[k]) - Math.max(p.a[k], q.a[k])));

// Read again from the sheets, not from undermount.js: overall, bowl, least cabinet.
const SHEET = { "kwu110-36": [36, 19, 34, 16, 9, 39], "kwu110-32": [32, 19, 30, 16, 10, 36], rvg2080: [32, 19.25, 30.25, 16.75, 9.5, 36] } as const;

describe("an undermount sink's base", () => {
  for (const metric of [false, true])
    for (const [bowl, [w, d, bw, bd, bh, base]] of Object.entries(SHEET))
      it(`${bowl} (${metric ? "mm" : "in"}): nothing of the cabinet stands where the whole sink goes`, () => {
        const s = make({ bowl: bowl as Sizes["bowl"] }, metric);
        // Mid way between the front and the rear edge (the back is in a groove), hung from the top.
        const at = (wide: number, deep: number): Box => ({ name: bowl, a: [s.width / 2 - (wide / 2) * IN, s.depth / 2 - (deep / 2) * IN, s.height - bh * IN], b: [s.width / 2 + (wide / 2) * IN, s.depth / 2 + (deep / 2) * IN, s.height] });
        for (const b of boxes(s, metric)) if (!/Back/.test(b.name)) expect(meet(b, at(w, d)), b.name).toBeLessThanOrEqual(1e-4);
        const [sink, drain, rim] = bowlShown(s);
        // Its drawn inside is the sheet's bowl: Kraus's is 17 in front to back over the ledges and the printed 16 in under them.
        const over = bowl === "rvg2080" ? bd : 17;
        expect(sink.blank[0] / IN).toBeCloseTo(bw + 0.25, 6);
        expect(sink.blank[1] / IN).toBeCloseTo(over + 0.25, 6);
        const wallAt = (z: number) => sink.mesh.positions.filter((p) => Math.abs(p[2] - z) < 1e-9 && p[1] > 0.125 * IN - 1e-9 && p[1] < sink.blank[1] - 1e-9).map((p) => p[1] / IN);
        const inner = wallAt(sink.blank[2] - IN);
        if (over !== bd) expect([Math.min(...inner), Math.max(...inner)].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.125, over + 0.125]);
        expect(rim.blank.slice(0, 2).map((v) => v / IN)).toEqual([expect.closeTo(w, 6), expect.closeTo(d, 6)]);
        expect(sink.copies[0].at[2] + sink.blank[2]).toBeCloseTo(s.height, 9);
        for (const p of [sink, drain, rim]) {
          expect(solidProblem(p.mesh)).toBeNull();
          expect(p.bought).toBe(true);
          expect(bowlMaterials(s).some((m) => m.name === p.material)).toBe(true);
        }
        expect(meet({ name: "drain", a: [...drain.copies[0].at], b: drain.copies[0].at.map((v, k) => v + drain.blank[k]) }, at(w, d))).toBeGreaterThan(0);
        expect(BOWLS[bowl as keyof typeof BOWLS].base).toBe(base);
      });

  it("the stretchers are narrower only for the sink, the setting is kept, and the shop sheet says so", () => {
    const s = make({ bowl: "kwu110-36" });
    const st = boxes(s).filter((b) => /stretcher/i.test(b.name));
    expect(st).toHaveLength(2);
    // 23 1/4 in less the 19 in sink, half each: 2 1/8 in.
    for (const b of st) expect((b.b[1] - b.a[1]) / IN).toBeCloseTo(2.125, 6);
    expect(s.stretcher).toBeCloseTo(4 * IN, 9);
    expect(JSON.stringify(plan(s, false).rows)).toContain("Narrowed from");
    for (const b of boxes(make()).filter((x) => /stretcher/i.test(x.name))) expect((b.b[1] - b.a[1]) / IN).toBeCloseTo(4, 6);
  });

  it("what cannot be built says what to change", () => {
    const why = (o: Partial<Sizes>) => plan(make({ bowl: "kwu110-36", ...o }), false).error;
    expect(why({})).toBeNull();
    expect(why({ width: 36 * IN })).toMatch(/at least .*39.* wide; this one is .*36/);
    expect(why({ width: 39 * IN })).toBeNull();
    expect(why({ shelves: 1 })).toMatch(/Shelves to 0/);
    expect(why({ top: "full" })).toMatch(/Two stretchers/);
    expect(why({ depth: 21 * IN })).toMatch(/does not fit between the stretchers: make the cabinet .* deeper/);
    expect(why({ apron: "k6489" })).not.toBeNull();
    expect(why({ bowl: "other" })).toMatch(/from its maker's sheet/);
    expect(why({ bowl: "other", bowlWide: 30 * IN, bowlDeep: 18 * IN, bowlHigh: 9 * IN, bowlBase: 33 * IN, width: 33 * IN })).toBeNull();
    // A typed sink with no least cabinet still has to go between the sides.
    const s = make({ bowl: "other", bowlWide: 39 * IN, bowlDeep: 18 * IN, bowlHigh: 9 * IN });
    expect(plan(s, false).error).toMatch(/at least/);
    expect(plan({ ...s, width: bowlWidth(s, false) }, false).error).toBeNull();
  });

  it("a sink comes only in the colours it is sold in", () => {
    expect(make({ bowl: "kwu110-36", bowlFinish: "black" }).bowlFinish).toBe("stainless");
    expect(make({ bowl: "kwu110-32", bowlFinish: "gunmetal" }).bowlFinish).toBe("gunmetal");
    expect(make({ bowl: "rvg2080" }).bowlFinish).toBe("black");
  });

  it("a cabinet with none is built and kept as it was, and the next cabinet starts with none", () => {
    for (const metric of [false, true]) for (const p of PRESETS) {
      const s = normalize({ ...applyPreset(defaults(metric), p.id, metric) }, metric);
      const before = Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith("bowl"))) as unknown as Sizes;
      expect(JSON.stringify(plan(s, metric))).toBe(JSON.stringify(plan(before, metric)));
      expect(bowlShown(s)).toEqual([]);
      expect(Object.keys(pack(s, metric).d).filter((k) => k.startsWith("bowl"))).toEqual([]);
    }
    const s = make({ bowl: "kwu110-32", bowlFinish: "gunmetal" });
    expect(unpack(JSON.parse(JSON.stringify(pack(s, false))), false)).toEqual(s);
    const next = nextDraft(s, null, false);
    expect(next.bowl).toBe("none");
    expect(next.stretcher).toBe(s.stretcher);
  });
});

it("keeps the Bellucci drain relative to the outer rim and refuses an undersized base", () => {
  const bowl = "kguw2-33mbl" as Sizes["bowl"];
  const s = make({bowl, depth:24*IN, width:36*IN});
  expect(s.bowl).toBe(bowl);
  expect(s.bowlFinish).toBe("black");
  const [sink,drain,rim] = bowlShown(s);
  expect(rim.blank[0]/IN).toBeCloseTo(32);
  expect(rim.blank[1]/IN).toBeCloseTo(19);
  expect(sink.blank[2]/IN).toBeCloseTo(10);
  for (const [axis, offset] of [[0,5.875],[1,6.375]]) {
    const center = drain.copies[0].at[axis] + drain.blank[axis]/2;
    expect((rim.copies[0].at[axis]+rim.blank[axis]-center)/IN).toBeCloseTo(offset,6);
  }
  expect(solidProblem(sink.mesh)).toBeNull();
  expect(plan(s,false).error).toBeNull();
  expect(plan(make({bowl,width:35*IN,depth:24*IN}),false).parts).toEqual([]);
  expect(plan(make({bowl,width:36*IN,depth:23.25*IN}),false).parts).toEqual([]);
});
