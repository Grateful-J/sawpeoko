import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { MICRO_KINDS, microDefaults, microFitted, microFloor, microMaterials, microOn, microShown } from "../../plugins/cabinet-generator/microwave.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { IDENTITY, translation } from "../../plugins/cabinet-generator/row.js";
import { between, sectionsOf } from "../../plugins/cabinet-generator/sections.js";
import { planCabinet, rowChecks, trimEnds } from "../../plugins/cabinet-generator/trim.js";
import { solidProblem } from "./solids.testkit.js";

const IN = 0.0254;
const MM = 0.001;
const TINY = 1e-6;
// A tall cabinet in three sections, the microwave's the middle one.
const TALL = (metric: boolean): Partial<Sizes> => ({ width: metric ? 0.71 : 28 * IN, depth: metric ? 0.6 : 23.25 * IN, sections: 3, sec1In: "shelves", sec1Count: 1, sec1High: metric ? 0.78 : 30.75 * IN, sec2In: "microwave", sec3In: "shelves", sec3Count: 2, sec1Front: "door", sec3Front: "door" });
const make = (o: Partial<Sizes> = {}, metric = false) => normalize({ ...applyPreset(defaults(metric), "pantry", metric), ...TALL(metric), ...o }, metric);
type Box = { name: string; a: number[]; b: number[] };
const boxesOf = (p: ReturnType<typeof plan>): Box[] => {
  expect(p.error).toBeNull();
  return p.parts.flatMap((q) => q.copies.map((c) => ({ name: c.name ?? q.name, a: [...c.at], b: c.at.map((v, k) => v + q.blank[k]) })));
};
const boxes = (s: Sizes, metric = false) => boxesOf(plan(s, metric));
const meet = (p: Box, q: Box) => Math.min(...[0, 1, 2].map((k) => Math.min(p.b[k], q.b[k]) - Math.max(p.a[k], q.a[k])));
const say = (m: number) => `${(m / IN).toFixed(3)} in`;

// Typed again from the makers' sheets (docs/research/built-in-microwave-sources.md), not from microwave.js. Inches.
// `over`: the frame past the cutout's top and bottom edges, worst case (the whole difference where it is not printed, with the least
// cutout); `doors`: the least to a door over and under.
const SHEET = {
  "gmbs3068-27": { wide: [24.75, 25], high: [16.75, 17], deep: 20, trim: [27, 18.142], doors: [0, 0], floor: 36 },
  "gmbs3068-30": { wide: [24.75, 25], high: [16.75, 17], deep: 20, trim: [29.882, 18.142], doors: [0, 0], floor: 36 },
  wmbt7030: { wide: [28.4375, 28.5625], high: [17.0625, 17.1875], deep: 16.75, trim: [29.875, 18.625], over: [1, 0.4375], doors: [2, 1.5625], floor: 36 },
  smbi24: { wide: [22.5, 22.625], high: [15.75, 15.875], deep: 18.25, trim: [24.25, 17], doors: [0, 0], floor: 0 },
} as const;
type Key = keyof typeof SHEET;
const KEYS = Object.keys(SHEET) as Key[];
const fitted = (s: Sizes, metric: boolean) => (plan(s, metric).error ? microFitted(s, sectionsOf, between(s), metric) : s);

/** The opening as the parts leave it: what no part stands in, at the carcass front. */
function opening(all: Box[], s: Sizes) {
  const mid = s.width / 2;
  const strips = all.filter((b) => /^Microwave side strip/.test(b.name));
  const uprights = strips.length ? strips : all.filter((b) => /left side|right side/i.test(b.name));
  const x0 = Math.max(...uprights.filter((b) => b.b[0] < mid).map((b) => b.b[0]));
  const x1 = Math.min(...uprights.filter((b) => b.a[0] > mid).map((b) => b.a[0]));
  const flat = all.filter((b) => b.b[2] - b.a[2] < 1 * IN && b.b[1] - b.a[1] > 10 * IN && b.b[0] - b.a[0] > 10 * IN).sort((p, q) => p.a[2] - q.a[2]);
  return { x0, x1, flat };
}

describe("a built-in microwave's cabinet", () => {
  for (const metric of [false, true])
    for (const stack of ["one", "boxes"] as const)
      for (const key of KEYS)
        it(`${key} (${metric ? "mm" : "in"}, ${stack}): the opening, depth, height, doors, rails and strips are the maker's`, () => {
          const m = SHEET[key];
          const s = fitted(make({ micro: key, stack }, metric), metric)!;
          expect(s).not.toBeNull();
          const all = boxes(s, metric);
          const { x0, x1, flat } = opening(all, s);
          const eps = 0.06 * MM;
          expect(x1 - x0).toBeGreaterThanOrEqual(m.wide[0] * IN - eps);
          expect(x1 - x0).toBeLessThanOrEqual(m.wide[1] * IN + eps);
          // Centered, so the frame covers both sides alike; and the frame is no wider than the cabinet.
          expect((x0 + x1) / 2).toBeCloseTo(s.width / 2, 6);
          expect(s.width).toBeGreaterThanOrEqual(m.trim[0] * IN - 1e-4);
          const fronts = all.filter((b) => /door/i.test(b.name) && b.b[1] <= TINY);
          // The two shelves it stands between: a cutout's height apart, with no door before them.
          const pair = flat.flatMap((p) => flat.map((q) => [p, q])).filter(([p, q]) => q.a[2] - p.b[2] >= m.high[0] * IN - eps && q.a[2] - p.b[2] <= m.high[1] * IN + eps && !fronts.some((f) => f.b[2] > p.b[2] && f.a[2] < q.a[2]));
          expect(pair).toHaveLength(1);
          const [z0, z1] = [pair[0][0].b[2], pair[0][1].a[2]];
          expect(z0).toBeGreaterThanOrEqual(m.floor * IN - eps);
          expect(microFloor(s, sectionsOf(s), between(s))).toBeCloseTo(z0, 9);
          // Nothing stands in the opening, to the maker's depth.
          const hole: Box = { name: "opening", a: [x0, 0, z0], b: [x1, m.deep * IN, z1] };
          for (const b of all) expect(meet(b, hole), b.name).toBeLessThanOrEqual(1e-4);
          // The doors over and under: the maker's least from the opening, and clear of the frame wherever it may stand.
          const above = Math.min(...fronts.filter((b) => b.a[2] > z1).map((b) => b.a[2]));
          const below = Math.max(...fronts.filter((b) => b.b[2] < z0).map((b) => b.b[2]));
          expect(fronts.every((b) => b.a[2] > z1 || b.b[2] < z0)).toBe(true);
          const spare = m.trim[1] * IN - (z1 - z0);
          const [up, down] = "over" in m ? [m.over[0] * IN, m.over[1] * IN] : [spare, spare];
          expect(above - z1).toBeGreaterThan(Math.max(up, m.doors[0] * IN - TINY));
          expect(z0 - below).toBeGreaterThan(Math.max(down, m.doors[1] * IN - TINY));
          // No gap shows between the frame and a door: something flush with the front stands behind every height there.
          const flush = all.filter((b) => Math.abs(b.a[1]) < TINY && b.b[0] - b.a[0] > 10 * IN && !/side/i.test(b.name)).sort((p, q) => p.a[2] - q.a[2]);
          for (const [from, to] of [[z1, above], [below, z0]]) {
            let z = from;
            for (const b of flush) if (b.a[2] <= z + 1e-4 && b.b[2] > z) z = b.b[2];
            expect(z).toBeGreaterThanOrEqual(to);
          }
          // No two parts in one place, the new ones against everything.
          for (const r of all.filter((b) => /^Microwave/.test(b.name))) for (const b of all) if (b !== r) expect(meet(r, b), `${r.name} and ${b.name}`).toBeLessThanOrEqual(1e-4);
          // A strip stands flush with the front, full height of the opening, within 1/32 in (1 mm).
          for (const b of all.filter((x) => /^Microwave side strip/.test(x.name))) {
            expect(b.a[1]).toBeCloseTo(0, 9);
            expect(b.b[0] - b.a[0]).toBeGreaterThanOrEqual(0.375 * IN - TINY);
            expect(z1 - z0 - (b.b[2] - b.a[2])).toBeLessThanOrEqual((metric ? 1 * MM : IN / 32) + TINY);
          }
        });

  it("the starting cabinet can be built as it is in both unit systems, 84 in tall with doors over and under", () => {
    for (const metric of [false, true]) {
      const s = applyPreset(defaults(metric), "microwave", metric);
      expect({ ...normalize({ ...s }, metric), name: "" }).toEqual({ ...make({}, metric), name: "" });
      const names = boxes(s, metric).map((b) => b.name);
      expect(names.filter((n) => /^Microwave rail/.test(n)).sort()).toEqual(["Microwave rail, bottom", "Microwave rail, top"]);
      expect(names.filter((n) => /^Microwave side strip/.test(n)).sort()).toEqual(["Microwave side strip, left", "Microwave side strip, right"]);
      expect(s.width).toBeCloseTo(metric ? 0.71 : 28 * IN, 9);
      expect(microFitted(s, sectionsOf, between(s), metric)).toBeNull();
    }
  });

  it("its shelf carries it: the shop sheet names the model, the load, the outlet and the opening", () => {
    const rows = JSON.stringify(plan(make(), false).rows);
    expect(rows).toContain("GMBS3068BF with trim kit GMTK2768AF");
    expect(rows).toContain("100 lb (45 kg)");
    expect(rows).toContain("bottom 4 in");
    const s = make({ micro: "wmbt7030", microFinish: "black" });
    const wide = JSON.stringify(plan(fitted(s, false)!, false).rows);
    expect(wide).toContain("WMBT7030SV");
    expect(wide).toContain("150 lb (68 kg)");
    // No load is printed for Summit's: none is claimed.
    expect(JSON.stringify(plan(fitted(make({ micro: "smbi24" }), false)!, false).rows)).not.toMatch(/ lb \(/);
  });

  it("what cannot be built says what to change, and the button makes it so", () => {
    const why = (o: Partial<Sizes>) => plan(make(o), false).error;
    const fixes = (o: Partial<Sizes>) => {
      const s = make(o);
      const to = microFitted(s, sectionsOf, between(s), false)!;
      expect(plan(to, false).error).toBeNull();
      return to;
    };
    expect(why({})).toBeNull();
    expect(why({ width: 24 * IN })).toMatch(/needs a cabinet .*27.* wide; this one is .*24/);
    expect(fixes({ width: 24 * IN }).width / IN).toBeCloseTo(27.25, 6);
    expect(why({ micro: "wmbt7030" })).toMatch(/needs a cabinet .*30.* wide/);
    expect(fixes({ micro: "wmbt7030" }).width / IN).toBeCloseTo(30, 6);
    // A 25 in pantry takes the 24 in one as it is.
    expect(why({ micro: "smbi24", width: 25 * IN })).toBeNull();
    expect(why({ depth: 18 * IN })).toMatch(/needs .*20.* of depth inside/);
    expect(fixes({ depth: 18 * IN }).depth).toBeGreaterThan(20 * IN);
    expect(why({ sec1High: 24 * IN })).toMatch(/at least .*36.* from the floor to its opening.*Make section 1 .* taller/);
    expect(fixes({ sec1High: 24 * IN }).sec1High).toBeGreaterThan(30 * IN);
    expect(why({ dados: false, fastener: "none" } as Partial<Sizes>)).toMatch(/carries its weight/);
    expect(why({ sec1In: "microwave" })).toMatch(/One microwave to a cabinet/);
    expect(why({ sections: 2 })).toMatch(/top section takes the height that is left/);
    expect(why({ height: 56 * IN })).not.toBeNull();
    // Another: nothing is guessed for it.
    expect(why({ micro: "other" })).toMatch(/Type the microwave's opening/);
    const typed = { micro: "other", microWide: 24 * IN, microHigh: 16 * IN, microDeep: 18 * IN, microTrimWide: 26 * IN, microTrimHigh: 18 * IN } as const;
    expect(why(typed)).toBeNull();
    expect(why({ ...typed, microTrimWide: 20 * IN })).toMatch(/Type the microwave's opening/);
  });

  it("every width from 22 to 34 in is refused, or its opening is in the maker's range", () => {
    for (const key of KEYS)
      for (let w = 22; w <= 34; w += 1 / 16) {
        const s = make({ micro: key, width: w * IN });
        const p = plan(s, false);
        if (p.error) {
          expect(p.error).toMatch(/wide; this one is/);
          continue;
        }
        const { x0, x1 } = opening(boxesOf(p), s);
        expect((x1 - x0) / IN, `${key} ${w}`).toBeGreaterThanOrEqual(SHEET[key].wide[0] - 0.003);
        expect((x1 - x0) / IN, `${key} ${w}`).toBeLessThanOrEqual(SHEET[key].wide[1] + 0.003);
      }
  });

  it("a laminated side: the typed width is the finished one, and the opening stays the maker's", () => {
    const s = make({ endLeft: "laminate", endRight: "laminate" });
    const bare = { ...s, width: s.width - 2 * s.endLaminate };
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    const { x0, x1 } = opening(boxesOf(p), s);
    expect((x1 - x0) / IN).toBeGreaterThanOrEqual(24.75 - 0.003);
    expect((x1 - x0) / IN).toBeLessThanOrEqual(25 + 0.003);
    expect(plan(bare, false).error).toBeNull();
    // Just wide enough bare is not wide enough laminated: the button says the finished width.
    const tight = make({ micro: "wmbt7030", width: 30 * IN, endLeft: "laminate" });
    // The carcass is 0.035 in under the typed width: at 30 1/4 its inside is 28.777 in, over the 28 9/16 most, with strips of 0.139 in;
    // at 30 1/2, 0.264 in; at 30 3/4, 0.389 in, the first over 3/8.
    expect(planCabinet(tight, false).error).toMatch(/30\.750 in/);
    const to = microFitted(tight, sectionsOf, between(tight), false)!;
    expect(to.width / IN).toBeCloseTo(30.75, 6);
    expect(planCabinet(to, false).error).toBeNull();
  });

  it("is drawn and never cut: valid solids in its own materials, the frame over the opening and clear of the doors", () => {
    for (const metric of [false, true])
      for (const key of [...KEYS, "other"] as const) {
        const o: Partial<Sizes> = key === "other" ? { micro: key, microWide: 24 * IN, microHigh: 16 * IN, microDeep: 18 * IN, microTrimWide: 26 * IN, microTrimHigh: 18 * IN } : { micro: key };
        const s = fitted(make(o, metric), metric)!;
        const p = plan(s, metric);
        const all = boxesOf(p);
        const shown = microShown(s, microFloor(s, sectionsOf(s), between(s)));
        expect(shown.length).toBeGreaterThanOrEqual(4);
        for (const part of shown) {
          expect(solidProblem(part.mesh), `${key} ${part.name}`).toBeNull();
          expect(part.bought).toBe(true);
          expect(microMaterials(s).some((m) => m.name === part.material)).toBe(true);
          expect(p.parts.some((q) => q.name === part.name)).toBe(false);
          // No part of the cabinet stands in it.
          const b: Box = { name: part.name, a: [...part.copies[0].at], b: part.copies[0].at.map((v, k) => v + part.blank[k]) };
          for (const q of all) expect(meet(b, q), `${key}: ${part.name} and ${q.name}`).toBeLessThanOrEqual(1e-4);
        }
      }
    expect(microShown(make({ sec2In: "shelves" }), 0)).toEqual([]);
    expect(microMaterials(make({ sec2In: "shelves" }))).toEqual([]);
  });

  it("where it stands: an opening under its maker's least height is named, on a base or a lift", () => {
    const cab = (s: Sizes, lift: number) => ({ id: 1, name: "Cab 1", width: s.width, depth: s.depth, height: s.height, world: lift ? translation([0, 0, lift]) : IDENTITY, ends: trimEnds(s), sizes: s });
    const s = make({ base: "none", height: 80 * IN });
    const check = (lift: number) => rowChecks([cab(s, lift)], [cab(s, lift)], false, say).join();
    expect(plan(s, false).error).toBeNull();
    // A 23/32 in bottom, 30 3/4 in of section and the 23/32 in shelf: 32.188 in from its own bottom, 3.813 in short.
    expect(check(0)).toMatch(/microwave's maker asks for at least 36.000 in from the floor to its opening; here it is 32.188 in/);
    expect(check(3.8125 * IN)).toBe("");
    expect(check(3.75 * IN)).not.toBe("");
    // Summit prints none: nothing is claimed.
    const t = make({ base: "none", height: 80 * IN, micro: "smbi24" });
    expect(rowChecks([cab(t, 0)], [cab(t, 0)], false, say)).toEqual([]);
  });

  it("is kept with its cabinet, read back checked, and not carried to the next", () => {
    const s = make({ micro: "wmbt7030", microFinish: "black", width: 30 * IN });
    expect(unpack(JSON.parse(JSON.stringify(pack(s, false))), false)).toEqual(s);
    const next = nextDraft(s, null, false);
    expect(microOn(next)).toBe(false);
    expect(next.micro).toBe(microDefaults().micro);
    // Bad saved values: a known model, a colour it is sold in, no sizes for a listed one.
    const bad = make({ micro: "toaster", microFinish: "pink", microWide: -3, microHigh: Number.NaN } as unknown as Partial<Sizes>);
    expect(MICRO_KINDS).toContain(bad.micro);
    expect(bad.microFinish).toBe("stainless");
    expect(bad.microWide).toBe(0);
    expect(make({ micro: "smbi24", microFinish: "black" }).microFinish).toBe("stainless");
  });

  it("every other starting cabinet is planned as if the microwave's settings were not there, and stores none of them", () => {
    for (const metric of [false, true])
      for (const p of PRESETS) {
        if (p.id === "microwave") continue;
        const s = applyPreset(defaults(metric), p.id, metric);
        const before = Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith("micro"))) as unknown as Sizes;
        expect(JSON.stringify(plan(s, metric))).toBe(JSON.stringify(plan(before, metric)));
        expect(Object.keys(pack(s, metric).d).filter((k) => k.startsWith("micro"))).toEqual([]);
        expect(microShown(s, 0)).toEqual([]);
      }
  });
});
