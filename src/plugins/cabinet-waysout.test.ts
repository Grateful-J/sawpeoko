// The ways out of a refusal (plugins/cabinet-generator/waysout.js): each button's cabinet can be built and fits together, the
// change is the one a person would make, and nothing that weakens or skips a cut is ever offered.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { binsThatFit, waysOut } from "../../plugins/cabinet-generator/waysout.js";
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
    ["a 0.450 in sheet for drawers on the 563H", "drawers", { drawerThickness: 0.45 * IN, runner: 533 }, "Use Blum TANDEM 560H runners"],
    ["the same for a pantry's trays", "pantry", { drawerThickness: 0.45 * IN }, "Use Blum TANDEM 560H runners"],
    // Every choice of a menu that a starting cabinet refused with no button (a walk of all of them, 2026-12-17).
    ["two bins front to back", "trash", { trashBins: "deep" }, "One bin"],
    ["a trash pull-out of a blind corner", "blind", { layout: "trash" }, "Not a blind corner, one bin"],
    ["drawers under a farmhouse sink", "farmhouse", { layout: "drawers" }, "No farmhouse sink"],
    ["a TIP-ON hinge on a blind corner", "blind", { hingeClose: "push" }, "Soft-close hinges"],
    ["a TIP-ON hinge on inset doors", "base", { hingeClose: "push", front: "inset" }, "Soft-close hinges"],
    ["a TIP-ON hinge with the drilling off", "base", { hingeClose: "push", hardware: false }, "Soft-close hinges"],
    ["a TIP-ON hinge on a pan base", "pan", { hingeClose: "push" }, "Soft-close hinges"],
    ["two push openers", "base", { hingeClose: "push", zenyoung: true }, "Soft-close hinges"],
    ["a spice rack with other nailers", "spice", { nailers: "none" }, "Back to a spice rack"],
    ["a spice rack with a toe kick", "spice", { base: "toekick" }, "Back to a spice rack"],
    ["a pan base of another style", "pan", { layout: "drawers" }, "Back to a pan base"],
    ["a door shared with none under it", "microwave", { sec3Front: "shared" }, "Its own door"],
    ["a bought pull-out in a shallow cabinet", "trash-kit", { depth: 18 * IN }, "Make it 23 in deep"],
    ["a wide back groove in a spice rack", "spice", { wideGroove: true }, "No wide back groove"],
    ["a microwave in a pantry's bottom section", "pantry", { sec1In: "microwave" }, "Make it 27.5 in wide, microwave over a section"],
  ];
  for (const [what, id, to, first] of cases) {
    it(what, () => {
      const s = start(id, to);
      expect(planCabinet(s, false).error, "refused as typed").toBeTruthy();
      expect(labels(s)[0]).toBe(first);
    });
  }
});

describe("a trash pull-out picked under Style", () => {
  it("starts with bins that fit, in every floor cabinet that takes one, and keeps the ones that do", () => {
    for (const id of ["base", "drawers", "mixed", "sink", "tall"]) {
      const s = binsThatFit(start(id, { layout: "trash" }), false);
      expect(planCabinet(s, false).error, id).toBeNull();
      expect(s.trashBins, id).toBe("one");
    }
    const two = start("sink", { layout: "trash", trashBins: "side" });
    expect(binsThatFit(two, false)).toBe(two);
    // An upper is too shallow for any: as it was, with the refusal to say why.
    const upper = start("wall", { layout: "trash" });
    expect(binsThatFit(upper, false)).toBe(upper);
    expect(planCabinet(upper, false).error).toContain("bins do not fit");
  });
});

describe("a drawer sheet the runner does not take", () => {
  const thin = start("drawers", { drawerThickness: 0.45 * IN, runner: 533 });
  it("says how thick the sides are", () => {
    expect(planCabinet(thin, false).error).toBe("Blum TANDEM 563H takes drawer sides 12 to 16 mm (15/32 to 5/8 in) thick. These are 11.4 mm (0.450 in).");
  });
  it("the button's cabinet is drilled for the 560H and buys it", () => {
    const [way] = waysOut(thin, false, inches);
    const p = planCabinet(way.sizes, false);
    expect(p.runner?.part).toBe("560H5500B"); // 590.55 mm deep less 12.7 of inset and a 5.56 back: 572, and the 550 needs 553
    expect(JSON.stringify(p)).not.toContain("563H");
  });
  it("no button for a sheet no Blum runner takes", () => {
    expect(labels(start("drawers", { drawerThickness: 0.4 * IN })).filter((l) => /runners/.test(l))).toEqual([]);
  });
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

it("looks deeper for a specified runner, then clears the second shelf without changing stock or hardware", () => {
  const original = start("open", { layout: "mixed", runner: 533 });
  const typed = { ...original, depth: 23 * IN, hingeInset: 3.25 * IN };
  expect(planCabinet(original, false).error).toContain("557 mm");
  expect(planCabinet({ ...typed, depth: 22.5 * IN }, false).error).toContain("553 mm");
  expect(planCabinet({ ...original, depth: typed.depth }, false).error).toContain("Shelf 2");
  const [offer] = waysOut(original, false, inches);
  expect(offer?.label).toBe("Make it 23 in deep, hinges 3.25 in from the door's ends");
  expect(offer.sizes).toEqual(typed);
  const plan = planCabinet(offer.sizes, false);
  expect(plan.error).toBeNull();
  expect(fitReport("mixed", plan, typed).rows.filter(row => row.level === "error")).toEqual([]);
  expect(waysOut(typed, false, inches)).toEqual([]);
  expect(original).toEqual(start("open", { layout: "mixed", runner: 533 }));
});

it("keeps the ordered runner and clears the door screw when an inch draft takes the metric tall preset", () => {
  const preset = applyPreset({ ...defaults(false), runner: 533 }, "tall", true);
  const s = normalize({ ...preset, layout: "sections" }, true);
  const deep = { ...s, depth: 0.59 };
  expect(planCabinet(s, true).error).toContain("runner needs 557 mm");
  expect(planCabinet(deep, true).error).toContain("screw head");
  expect(planCabinet({ ...deep, doorPullEnd: 0.75 }, true).error).toContain("screw head");
  const [offer] = waysOut(s, true, m => Math.round(1000 * m) + " mm");
  expect(offer?.label).toBe("Make it 590 mm deep, door pulls 745 mm from the chosen end");
  expect(offer.sizes).toEqual({ ...deep, doorPullEnd: 0.745 });
  const planned = planCabinet(offer.sizes, true);
  expect(planned.error).toBeNull();
  expect(planned.runner?.part).toBe("563H5330B");
  expect(fitReport("tall", planned, offer.sizes).rows.filter(row => row.level === "error")).toEqual([]);
  expect(s.doorPullEnd).toBe(0.76);
});
