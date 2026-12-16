// The ways out of a refusal (plugins/cabinet-generator/waysout.js): each button's cabinet can be built and fits together, the
// change is the one a person would make, and nothing that weakens or skips a cut is ever offered.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { waysOut } from "../../plugins/cabinet-generator/waysout.js";
import { randomCabinet } from "../fit/randomCabinet";
import { fitReport } from "../fit/report";

const IN = 0.0254;
const inches = (m: number) => `${Number((m / IN).toFixed(4))} in`;
const start = (id: string, to: Partial<Sizes> = {}) => normalize({ ...applyPreset(defaults(false), id, false), ...to } as never, false) as Sizes;
const labels = (s: Sizes) => waysOut(s, false, inches).map((w) => w.label);

describe("one mistake, and its way out", () => {
  it("has none for a cabinet that can be built", () => {
    for (const id of ["base", "drawers", "sink", "wall", "pantry"]) expect(labels(start(id))).toEqual([]);
  });

  const cases: [string, string, Partial<Sizes>, string][] = [
    ["nailers behind a back between the sides", "base", { nailers: "top", backMount: "butt" }, "Back in a groove"],
    ["dados through more than half the side", "base", { dadoDepth: 0.5 * IN }, "Dados 0.25 in deep"], // not 5/16 in: that is the back groove's depth
    ["a blind corner with drawers", "drawers", { blind: "left" }, "Not a blind corner"],
    ["a blind corner with inset doors", "blind", { front: "inset" }, "Full overlay fronts"],
    ["fronts closer than the hinges allow", "base", { gap: 0.03 * IN }, "0.0625 in gaps between fronts"],
    ["a farmhouse sink in a narrow cabinet", "farmhouse", { width: 30 * IN }, "Make it 36 in wide"],
    ["a shelf in a farmhouse sink's cabinet", "farmhouse", { shelves: 1 }, "No shelves"],
    ["a microwave in a narrow cabinet", "microwave", { width: 20 * IN }, "Make it 27.5 in wide"],
    ["a bought pull-out in a shallow cabinet", "trash-kit", { depth: 18 * IN }, "Make it 23 in deep"],
  ];
  for (const [what, id, to, first] of cases) {
    it(what, () => {
      const s = start(id, to);
      expect(planCabinet(s, false).error, "refused as typed").toBeTruthy();
      expect(labels(s)[0]).toBe(first);
    });
  }
});

describe("the ways out of random refused cabinets", () => {
  it("can all be built, fit together, and leave the sheets, the bit, the fit and the drilling alone", () => {
    const kept = ["thickness", "frontThickness", "doorThickness", "drawerThickness", "backThickness", "bit", "fit", "hardware", "stock", "layout", "lamThick", "shopStep", "base", "toeKick"] as const;
    let refused = 0;
    let cured = 0;
    const wrong: string[] = [];
    for (let i = 0; i < 400; i++) {
      const { metric, s } = randomCabinet(i);
      if (!planCabinet(s, metric).error) {
        expect(waysOut(s, metric, inches)).toEqual([]);
        continue;
      }
      refused++;
      const ways = waysOut(s, metric, inches);
      if (ways.length) cured++;
      expect(ways.length).toBeLessThanOrEqual(3);
      expect(new Set(ways.map((w) => w.label)).size).toBe(ways.length);
      for (const w of ways) {
        const planned = planCabinet(w.sizes, metric);
        if (planned.error) wrong.push(`${i} ${w.label}: ${planned.error}`);
        for (const k of kept) if (w.sizes[k] !== s[k]) wrong.push(`${i} ${w.label}: changed ${k}`);
        // Never less held together than it was: blind dados stay, a back stays.
        if (s.dados && !w.sizes.dados) wrong.push(`${i} ${w.label}: lost its dados`);
        if (s.back && !w.sizes.back) wrong.push(`${i} ${w.label}: lost its back`);
        // As many settings changed as the button says (two for "Back in a groove" of a cabinet with no back, and for "Blind dados").
        const changed = (Object.keys(w.sizes) as (keyof Sizes)[]).filter((k) => JSON.stringify(w.sizes[k]) !== JSON.stringify(s[k]));
        const said = w.label.split(", ").length;
        if (changed.length < said || changed.length > said * 2) wrong.push(`${i} ${w.label}: changed ${changed.join(", ")}`);
        if (!planned.error && !(w.sizes.shelfType === "slots" && w.sizes.band)) for (const x of fitReport(String(i), planned, w.sizes).rows) if (x.level === "error") wrong.push(`${i} ${w.label}: ${x.text}`);
      }
    }
    expect(wrong.slice(0, 12)).toEqual([]);
    // With a dozen settings changed at once. One wrong setting has its way out far more often.
    expect(cured / refused).toBeGreaterThan(0.85);
  }, 300_000);
});
