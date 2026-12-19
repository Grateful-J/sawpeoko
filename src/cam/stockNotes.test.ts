// What Project setup says of a thickness as it is typed: each slip found by typing wrong numbers into
// the owner's own template (2026-12-15), and that a right one says nothing.
import { describe, expect, it } from "vitest";
import { RUNNERS, RUNNERS_EU } from "../../plugins/cabinet-generator/cabinet.js";
import { outlineBits, outlineTooShallow } from "../nesting/jobsheet";
import { applyToShop, shopSetup, switchHead, withProjectBits, type ProjectSetup } from "./project";
import { drawerSide, stockNotes } from "./stockNotes";
import { defaultShop } from "./store";

const IN = 0.0254;
const MM = 0.001;
const tools = withProjectBits([]);
const typed = (carcass: number | null, box: number | null, back: number | null, over: Partial<ProjectSetup> = {}): ProjectSetup => ({ ...shopSetup(), thickness: { carcass: carcass && carcass * IN, box: box && box * IN, back: back && back * IN }, ...over });
const notes = (s: ProjectSetup, metric = false) => stockNotes(s, tools, metric);
const fixed = (s: ProjectSetup, metric = false) => ({ ...s, ...notes(s, metric)[0].fix!.patch });

describe("stockNotes", () => {
  it("says nothing of sheets that measure what they are sold as, nothing typed, or a laminate on both faces", () => {
    for (const s of [typed(0.72, 0.47, 0.23), typed(0.78, 0.5, 0.25), typed(0.82, 0.48, null), typed(null, null, null), typed(0.61, 0.61, 0.35)]) expect(notes(s)).toEqual([]);
    expect(notes(typed(18 * MM / IN, 12 * MM / IN, 6 * MM / IN), true)).toEqual([]);
  });
  it("a slipped decimal point is one button, with the digits typed", () => {
    for (const slip of [78, 7.8, 0.078]) {
      const s = typed(slip, 0.47, 0.23);
      expect(notes(s)).toMatchObject([{ field: "t-carcass", fix: { label: "Use 0.780 in" } }]);
      expect(fixed(s).thickness.carcass! / IN).toBeCloseTo(0.78, 9);
      expect(notes(fixed(s))).toEqual([]);
    }
    expect(notes(typed(0.75, 4.7, 23)).map((n) => [n.field, n.fix?.label])).toEqual([["t-box", "Use 0.470 in"], ["t-back", "Use 0.230 in"]]);
    const more = typed(0.75, null, null, { moreCarcass: [{ name: "A", thickness: 0.72 * IN }, { name: "B", thickness: 7.2 * IN, noGrain: true }] });
    expect(notes(more)).toMatchObject([{ field: "t-carcass-3" }]);
    expect(fixed(more).moreCarcass).toEqual([{ name: "A", thickness: 0.72 * IN }, { name: "B", thickness: expect.closeTo(0.72 * IN, 9), noGrain: true }]);
    const dealt = typed(0.75, null, null, { dealer: { thickness: 8.1 * IN, noGrain: true } });
    expect(fixed(dealt).dealer).toEqual({ thickness: expect.closeTo(0.81 * IN, 9), noGrain: true });
  });
  it("millimetres typed in an inch model, and inches in a metric one", () => {
    expect(notes(typed(19.8, null, null))).toMatchObject([{ fix: { label: "Use 0.780 in" } }]);
    expect(notes(typed(0.75 * MM / IN, null, null), true)).toMatchObject([{ fix: { label: "Use 19.05 mm" } }]);
  });
  it("two digits swapped is asked about, and no number is put in its place", () => {
    const [n, ...rest] = notes(typed(0.87, 0.47, 0.23));
    expect(rest).toEqual([]);
    expect(n.text).toBe("0.870 in is not near any sheet sold. Measure it again.");
    expect(n.fix).toBeUndefined();
  });
  it("the drawer and back sheets the wrong way round: one line, one button", () => {
    const s = typed(0.78, 0.23, 0.47);
    expect(notes(s)).toMatchObject([{ field: "t-box", fix: { label: "Swap them" } }]);
    expect(fixed(s).thickness).toEqual({ carcass: 0.78 * IN, box: 0.47 * IN, back: 0.23 * IN });
  });
  it("a drawer sheet the runners refuse is said where it is typed, at the plugin's own limits", () => {
    expect(notes(typed(0.78, 0.45, 0.23))).toMatchObject([{ field: "t-box" }]);
    expect(notes(typed(0.78, 0.45, 0.23))[0].text).toContain("12 to 16 mm (15/32 to 5/8 in)");
    expect(notes(typed(0.78, 0.7, 0.23))).toMatchObject([{ field: "t-box" }]);
    for (const r of [RUNNERS.tandem, RUNNERS.movento]) expect([r.minSide * MM, r.maxSide * MM]).toEqual([drawerSide(false).min, drawerSide(false).max]);
    for (const r of [RUNNERS_EU.tandem, RUNNERS_EU.movento]) expect([r.minSide * MM, r.maxSide * MM]).toEqual([drawerSide(true).min, drawerSide(true).max]);
  });
  it("a sheet the outline bit would chip is named before any file is asked for, as the job sheet will have it", () => {
    for (const head of ["router", "spindle"] as const)
      for (const back of [0.19, 0.204, 0.205, 0.21, 0.216, 0.217, 0.23, 0.25]) {
        const s = { ...switchHead(typed(0.78, 0.47, back), head) };
        const shop = applyToShop(defaultShop(), s);
        // What the job sheet would cut this sheet's outlines with, worked out by the job sheet.
        const refused = outlineBits(shop, { thickness: back * IN }).every((t) => outlineTooShallow(t, back * IN));
        expect(notes(s).some((n) => n.field === "t-back"), `${head} ${back}`).toBe(refused);
        // Worked out by hand: 5 ± 0.5 mm of up-cut, in a cut 0.3 mm deeper than the sheet: 5.2 mm (0.2047 in) and thinner are refused.
        expect(refused, `${head} ${back}`).toBe(back * 25.4 + 0.3 <= 5.5);
      }
    expect(notes(typed(0.78, 0.47, 0.2))[0].text).toContain("too thin for the Carbide 3D #214 8 mm compression: its tip");
    expect(notes(switchHead(typed(0.78, 0.47, 0.2), "router"))[0].text).toContain("too thin for the Sharpro 1/4 in compression: its tip");
    // Not with no CNC, with the outlines cut on the saw, or with a down-cut on the outlines.
    expect(notes(typed(0.78, 0.47, 0.2, { cnc: false }))).toEqual([]);
    expect(notes(typed(0.78, 0.47, 0.2, { tableSaw: true, finishOnSaw: true }))).toEqual([]);
    expect(notes(typed(0.78, 0.47, 0.2, { profile: "sharpro-downcut-18" }))).toEqual([]);
  });
});
