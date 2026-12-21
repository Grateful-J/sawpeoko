// What the next new cabinet starts as (docs/ONE-FLOW.md, F7): from the project, with only size,
// layout, shelves, drawers, doors and the hinge side carried from the last cabinet; its row
// features (end pieces, fillers, openings, blind corner, sink) start over. And nothing else
// changes: for every starting point, with no project, a cabinet with no row features plans
// byte for byte as it did (the rule is on the path of a cabinet that follows a Generate only).
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { CARRIED, RESET, fitDraft, fitOf, nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { trimDefaults } from "../../plugins/cabinet-generator/trimsizes.js";
import type { Project } from "../../plugins/cabinet-generator/project.js";

const IN = 0.0254;
const rec = (s: Sizes) => s as unknown as Record<string, unknown>;
const door = { type: "vertical" as const, spacing: 0.1, end: 0.07, edge: 0.04 };
const project = (over: Partial<Project> = {}): Project => ({ v: 1, stocks: [{ name: "Laminated birch", thickness: 0.0191 }], base: "toekick", facing: null, box: null, back: null, ...over });
const heights = { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 1.5 * IN, ladder: 3.5 * IN, ladderStock: "plywood" as const, upperBottom: 54 * IN };
const pulls = { hole: 0.005, base: door, wall: { ...door, end: 0.06 }, tall: { ...door, end: 0.05 }, drawer: { type: "center" as const, spacing: 0.096, fromTop: 0.035, twoAt: 0 }, saved: [] };

/** A cabinet as left by a long session: row features, a sink, and its own sizes. */
const worn = (metric: boolean): Sizes => ({
  ...defaults(metric),
  name: "Sink base 1",
  width: 0.9, height: 0.8, depth: 0.5, layout: "mixed", shelves: 3, shelfType: "fixed", drawers: 2, drawerFronts: "stacked", doors: "double", hingeSide: "right",
  endLeft: "panel", endRight: "scribe", endScribe: 0.01, endLaminate: 0.002, fillerLeft: 0.08, fillerRight: 0.07, fillerHoles: true, openLeft: "dishwasher", openRight: "range", openLeftWidth: 0.6, openRightWidth: 0.76,
  blind: "left", blindWidth: 0.7, blindPanel: 0.3, sinkWidth: 0.8, sinkApron: true, otr: true,
} as unknown as Sizes);

describe("the next new cabinet's settings", () => {
  it("carries size, layout, shelves, drawers, doors and the hinge side; starts every row feature over", () => {
    for (const metric of [false, true]) {
      const typed = worn(metric);
      const next = rec(nextDraft(typed, null, metric));
      const d = rec(defaults(metric));
      for (const k of CARRIED) expect(next[k], k).toEqual(rec(typed)[k]);
      for (const k of RESET) expect(next[k], k).toEqual((trimDefaults(metric) as Record<string, unknown>)[k]);
      // The fillers are gone, and so is the setting that drilled for them.
      expect(next).not.toHaveProperty("fillerHoles");
      expect(next.endLeft).toBe("none");
      expect(next.blind).toBe("none");
      expect(next.sinkWidth).toBe(0);
      expect(next.fillerLeft).toBe(rec(d as unknown as Sizes).fillerLeft);
      // Nothing else is touched with no project: the name, the joinery, the back stay as typed.
      for (const k of Object.keys(next)) if (!RESET.includes(k)) expect(next[k], k).toEqual(rec(typed)[k]);
    }
  });

  it("takes the sheet, thicknesses, base, height for its kind, pulls and facing band from the project", () => {
    const typed = { ...worn(false), height: 0.9, thickness: 0.018, frontThickness: 0.018, stock: "Other", base: "toekick" as const };
    const p = project({ box: 0.0127, back: 0.006, base: "frame", heights, pulls, facing: { thickness: 0.0009, name: "HPL" } });
    const next = nextDraft(typed, p, false);
    expect(next).toMatchObject({ thickness: 0.0191, frontThickness: 0.0191, stock: "Laminated birch", drawerThickness: 0.0127, backThickness: 0.006 });
    // A ladder base: no toe kick, and the box the base box of the project's heights (36 - 1.5 - 3.5 in).
    expect(next.base).toBe("none");
    expect(next.height).toBeCloseTo(31 * IN, 9);
    expect(next.pullHole).toBe(0.005);
    expect(next).toMatchObject({ band: true, band1Thick: 0.0009, band1Name: "HPL" });
    // Still a base cabinet's own pulls, not the wall's.
    expect(next.doorPullEnd).toBe(0.07);
    // A wall cabinet takes the uppers' height and its own pull rule.
    const wall = nextDraft({ ...typed, nailers: "both", top: "full", base: "none" }, p, false);
    expect(wall.height).toBeCloseTo(39 * IN, 9);
    expect(wall.doorPullEnd).toBe(0.06);
    // A toe-kick project leaves the kick as typed; a project with no sheets leaves the sheet.
    const kick = nextDraft(typed, project({ stocks: [] }), false);
    expect(kick.base).toBe("toekick");
    expect(kick.thickness).toBe(0.018);
    expect(kick.stock).toBe("Other");
    // An unnamed sheet names none.
    expect(nextDraft(typed, project({ stocks: [{ name: "", thickness: 0.0191 }] }), false).stock).toBe("");
  });

  it("with no project, a cabinet with no row features plans byte for byte as before", () => {
    for (const metric of [false, true]) {
      for (const p of PRESETS) {
        const typed = applyPreset(defaults(metric), p.id, metric);
        const before = { ...typed, name: "Next 2" };
        const after = { ...nextDraft(typed, null, metric), name: "Next 2" };
        // One microwave to a kitchen: its section is shelves in the next cabinet, under the same doors.
        if (p.id === "microwave") {
          expect([after.sec1In, after.sec2In, after.sec3In]).toEqual(["shelves", "shelves", "shelves"]);
          expect(plan(after, metric).error).toBeNull();
          continue;
        }
        const plain = RESET.every((k) => JSON.stringify(rec(typed)[k]) === JSON.stringify((trimDefaults(metric) as Record<string, unknown>)[k]));
        if (plain) expect(JSON.stringify(plan(after, metric)), p.id).toBe(JSON.stringify(plan(before, metric)));
        // A starting point with a row feature (a blind corner, a sink, a microwave) is the same cabinet without it.
        else {
          const changed = Object.keys(after).filter((k) => JSON.stringify(rec(after)[k]) !== JSON.stringify(rec(before)[k]));
          expect(changed.every((k) => RESET.includes(k)), `${p.id}: ${changed.join(",")}`).toBe(true);
        }
        // Refused or not, it is the same.
        expect(plan(after, metric).error, p.id).toEqual(plan(before, metric).error);
      }
    }
  });
});

describe("the first cabinet of a project", () => {
  const ladder = project({ base: "frame", heights, grid: IN / 16, shopStep: IN / 32 });
  const inches = (m: number) => Math.round((m / IN) * 1e6) / 1e6;
  it("has the project's base, height and step, as the ones after it do", () => {
    const first = fitDraft(defaults(false), ladder, undefined, false);
    // 36 in counter, less 1 1/2 in of top and 3 1/2 in of ladder: 31 in, worked out by hand.
    expect([first.base, inches(first.height), first.shopStep]).toEqual(["none", 31, IN / 32]);
    const next = nextDraft(first, ladder, false);
    expect([next.base, next.height, next.shopStep]).toEqual([first.base, first.height, first.shopStep]);
    expect(plan(first, false).error).toBeNull();
    // Upper and pantry settings take their own kind's height.
    expect(inches(fitDraft(applyPreset(defaults(false), "wall", false), ladder, undefined, false).height)).toBe(39);
    // 96 - 3 - 3 1/2 of ladder: 89 1/2 in.
    expect(inches(fitDraft(applyPreset(defaults(false), "tall", false), ladder, undefined, false).height)).toBe(89.5);
    const mm = fitDraft(defaults(true), { ...ladder, grid: 0.001, shopStep: 0.001 }, undefined, true);
    expect([mm.base, Math.round(mm.height * 1e6)]).toEqual(["none", 787000]);
  });
  it("with no project, or one that says nothing of sheets, base, heights or step, is as it was, to the byte", () => {
    for (const metric of [false, true])
      for (const p of PRESETS) {
        const s = applyPreset(defaults(metric), p.id, metric);
        expect(fitDraft(s, null, undefined, metric)).toBe(s);
        expect(JSON.stringify(fitDraft(s, project({ stocks: [] }), undefined, metric)), p.id).toBe(JSON.stringify(s));
      }
  });
  // The owner's file on a computer that held another project: 0.78 and 0.72 in carcass sheets, 0.45 boxes, 0.21 backs.
  const mine = project({ stocks: [{ name: "Laminated carcass", thickness: 0.78 * IN }, { name: "Plain", thickness: 0.72 * IN }], box: 0.47 * IN, back: 0.21 * IN });
  const sheets = (s: Sizes) => [s.stock, ...[s.thickness, s.frontThickness, s.drawerThickness, s.backThickness].map(inches)];
  it("is made from the file's own sheets, as the ones after it are", () => {
    for (const p of PRESETS) {
      const s = { ...applyPreset(defaults(false), p.id, false), stock: "Someone else's", thickness: 0.018, frontThickness: 0.018 };
      const first = fitDraft(s, mine, undefined, false);
      expect(sheets(first), p.id).toEqual(["Laminated carcass", 0.78, 0.78, 0.47, 0.21]);
      expect(sheets(nextDraft(first, mine, false)), p.id).toEqual(sheets(first));
      // Nothing else of it changed.
      const kept = Object.keys(first).filter((k) => JSON.stringify(rec(first)[k]) !== JSON.stringify(rec(s)[k]));
      expect(kept.sort(), p.id).toEqual(["backThickness", "drawerThickness", "frontThickness", "stock", "thickness"]);
    }
    // The parts come out of that sheet: the side is 0.78 in thick.
    const t = (s: Sizes) => plan(s, false).parts.find((x) => /side/i.test(x.name))!.blank;
    expect(Math.min(...t(fitDraft(defaults(false), mine, undefined, false))) / IN).toBeCloseTo(0.78, 9);
  });
  it("keeps the project sheet picked for it, as the project measures it, and drops doors on a sheet the project does not have", () => {
    const plain = { ...defaults(false), stock: "Plain", thickness: 0.72 * IN, frontThickness: 0.72 * IN };
    expect(sheets(fitDraft(plain, mine, undefined, false)).slice(0, 3)).toEqual(["Plain", 0.72, 0.72]);
    expect(sheets(fitDraft({ ...plain, thickness: 0.7 * IN }, mine, undefined, false)).slice(0, 3)).toEqual(["Plain", 0.72, 0.72]);
    const doors = (doorStock: string, d: number) => {
      const s = fitDraft({ ...plain, doorStock, doorThickness: d * IN, frontThickness: d * IN }, mine, undefined, false);
      return [s.doorStock, inches(s.doorThickness), inches(s.frontThickness)];
    };
    expect(doors("Laminated carcass", 0.78)).toEqual(["Laminated carcass", 0.78, 0.78]);
    expect(doors("Laminated carcass", 0.7)).toEqual(["Laminated carcass", 0.78, 0.78]);
    expect(doors("Walnut", 0.7)).toEqual(["", 0, 0.72]);
  });
  it("takes the project's roll of edging, and is fitted again when only a sheet changed", () => {
    const roll = project({ facing: { thickness: 0.0009, name: "HPL" } });
    expect(fitDraft(defaults(false), roll, undefined, false)).toMatchObject({ band: true, band1Thick: 0.0009, band1Name: "HPL" });
    expect(JSON.stringify(fitOf(mine))).not.toBe(JSON.stringify(fitOf({ ...mine, back: 0.22 * IN })));
    expect(JSON.stringify(fitOf(mine))).toBe(JSON.stringify(fitOf({ ...mine })));
  });
  it("keeps a height that was typed, less the kick a ladder takes off the box", () => {
    expect(inches(fitDraft({ ...defaults(false), height: 40 * IN }, ladder, undefined, false).height)).toBe(36);
    expect(inches(fitDraft({ ...defaults(false), base: "none", height: 28 * IN }, ladder, undefined, false).height)).toBe(28);
  });
  it("a changed project: the height it gave before is taken to the new one, and the kick comes back with toe kicks", () => {
    const was = fitOf(ladder);
    const first = fitDraft(defaults(false), ladder, undefined, false);
    const taller = { ...ladder, heights: { ...heights, counter: 37 * IN } };
    expect(inches(fitDraft(first, taller, was, false).height)).toBe(32);
    const kicks = fitDraft(first, project({ heights, grid: IN / 16 }), was, false);
    expect([kicks.base, inches(kicks.height)]).toEqual(["toekick", 34.5]);
    expect(kicks).not.toHaveProperty("shopStep");
    // An upper has no kick to get back.
    const upper = fitDraft(applyPreset(defaults(false), "wall", false), ladder, undefined, false);
    expect(fitDraft(upper, project(), was, false).base).toBe("none");
  });
  it("what was kept is checked: junk is as if nothing was", () => {
    const right = fitDraft(defaults(false), ladder, undefined, false);
    for (const junk of [null, 5, "frame", [], {}, { base: "frame", heights: "x" }, { base: 3, heights: {} }, { base: "frame", heights: { counter: "a" }, grid: "x", shopStep: "y" }])
      expect(fitDraft(defaults(false), ladder, junk, false), JSON.stringify(junk)).toEqual(right);
  });
});

it("resets edges on a new cabinet, including laminate left by the previous cabinet", async () => {
  const { readProject, withSheets } = await import("../../plugins/cabinet-generator/project.js");
  const old = { ...worn(false), band: true, lamEdges: true as const, lamFronts: true as const };
  for (const edgeBand of [false, { thickness: 0.0008, name: "Oak" }] as const) {
    const p = readProject({ ...project(), edgeBand });
    for (const s of [nextDraft(old, p, false), withSheets(old, p)]) {
      expect(s.band).toBe(!!edgeBand);
      expect(s).not.toHaveProperty("lamEdges");
      expect(s).not.toHaveProperty("lamFronts");
      if (edgeBand) expect(s).toMatchObject({ band1Name: "Oak", band1Thick: 0.0008, band1Size: "custom" });
    }
  }
  expect(readProject({ ...project(), edgeBand: { name: "Oak", thickness: -0.01 } })).not.toHaveProperty("edgeBand");
  expect(withSheets(old, project())).toBe(old);
});
