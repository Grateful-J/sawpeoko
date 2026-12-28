// The 8 mm compression bit bound in 3/4 in plywood and stopped the machine (2026-12-27): with it as
// the profile bit, sheets over 1/2 in are cut with the 1/4 in compression bit. With nothing else in
// hand the file is refused, and no other shop's files change.
import { describe, expect, it } from "vitest";
import { decodeC2d } from "../c2d/model";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { defaultShop, type Shop } from "../cam/store";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { sheetC2d } from "./c2dJob";
import { nestingDxf } from "./dxf";
import { jobSheets, outlineBits } from "./jobsheet";
import type { BlankFeatures } from "./machine";
import type { MeasuredNest } from "./measure";
import { cncDxfOptions } from "./tool-layers";
import { bitFixes, stoppedBits, withBit } from "./tool-preflight";

const E = "c3d-214-compression-8";
const Q = "sharpro-compression-14";
const spindle: Shop = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });
/** The 1/4 in not in hand and on no job: the #201 end mill on the dados. */
const without: Shop = { ...withBit(spindle, "pocket", "c3d-201-endmill-14"), tools: spindle.tools.filter((t) => t.id !== Q) };

const circle = (u: number, v: number, d: number): [number, number][] => Array.from({ length: 48 }, (_, k) => [u + (d / 2) * Math.cos((k * Math.PI) / 24), v + (d / 2) * Math.sin((k * Math.PI) / 24)]);
/** A door's hinge cup and a square opening through it. */
const DOOR: BlankFeatures = { profile: null, cutouts: [[[0.3, 0.1], [0.45, 0.1], [0.45, 0.25], [0.3, 0.25]]], pockets: [], drills: [{ loop: circle(0.1, 0.05, 0.035), depth: 0.011, center: [0.1, 0.05], diameter: 0.035, through: false }], flip: { pockets: [], drills: [] }, skipped: false };

function cut(shop: Shop, mm: number) {
  const thickness = mm / 1000;
  const door: Placement = { row: 0, copy: 1, tag: "1", name: "Door", item: { node: 1 }, x: 0.02, y: 0.02, dx: 0.7, dy: 0.4, turned: false, grain: "length", size: [thickness, 0.4, 0.7] };
  const piece: StockPiece = { index: 1, group: 0, seq: 1, count: 1, stock: `1220 x 1220 sheet, ${mm} mm`, kind: "sheet", material: "Birch", length: 1.22, width: 1.22, thickness, grain: "length", trim: 0.012, kerf: 0.01, usable: [0.012, 0.012, 1.208, 1.208], placements: [door], cuts: [], guillotine: false, parts_area: 0, stock_area: 0, waste_area: 0, efficiency: 0.5 };
  const n: Nesting = { algorithm: "maxrects", settings: { algorithm: "maxrects", kerf: 0.01, trim: 0.012 } as Nesting["settings"], visible_only: false, library: { stocks: [], settings: {} } as unknown as Nesting["library"], pieces: [piece], unplaced: [], totals: { sheets: 1, boards: 0, parts_in: 0, placed: 0, unplaced: 0, parts_area: 0, stock_area: 0, efficiency: 0, groups: [], by_nominal: [] }, hash: "h" };
  const measured: MeasuredNest = { features: new Map([["1", DOOR]]), skipped: [], flipped: [] };
  const [sheet] = jobSheets(n, measured, shop, "half_mm", "Kitchen", () => "Base 1");
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheet) });
  const made = sheetC2d({ n, index: 0, sheet, dxf, shop, options: { hold: "tabs", through: 0.5, chips: true } });
  const fix = made.ok ? undefined : bitFixes([{ kind: "sheetcheck", tag: "", name: "", text: "", ...stoppedBits(n, measured, shop, "half_mm") }])[0];
  return { made, fix, sheet };
}
/** The diameters the file is cut with, by toolpath, read back from the file. */
const bits = (shop: Shop, mm: number) => {
  const { made } = cut(shop, mm);
  if (!made.ok) throw new Error(made.why.join(" | "));
  return Object.fromEntries(decodeC2d(made.sheet.file).toolpaths.map((t) => [t.name.replace(/^\d+\. /, "").split(" ")[0], Math.round(t.toolDiameter! * 100) / 100]));
};

describe("the 8 mm bit in sheets over 1/2 in", () => {
  it("the owner's 18.30 and 20.40 mm sheets: outline, opening and hinge cup with the 1/4 in", () => {
    for (const mm of [18.3, 20.4]) {
      const got = bits(spindle, mm);
      expect(Object.keys(got).length, `${mm}`).toBe(3);
      expect(new Set(Object.values(got)), `${mm}`).toEqual(new Set([6.35]));
    }
  });

  it("1/2 in sheets keep the 8 mm, to 1.5 mm over", () => {
    expect(Object.values(bits(spindle, 12))).toContain(8);
    const first = (mm: number) => outlineBits(spindle, { thickness: mm / 1000 })[0].id;
    expect([11.75, 12.7, 14.2].map(first)).toEqual([E, E, E]);
    expect([14.21, 15, 24.5].map(first)).toEqual([Q, Q, Q]);
  });

  it("nothing else in hand: a 3/4 in sheet is refused and says what to do, a 1/2 in one is cut", () => {
    const { made, sheet } = cut(without, 18.3);
    expect(made.ok).toBe(false);
    if (!made.ok) expect(made.why.filter((w) => w.startsWith("PROFILE_THRU"))).toEqual([expect.stringMatching(/8 mm bit binds .* Use a 1\/4 in compression bit .* In hand/)]);
    expect(sheet.layers.find((l) => l.name === "PROFILE_THRU")!.warnings[0]).toMatchObject({ id: "binds", level: "stop" });
    expect(cut(without, 12).made.ok).toBe(true);
    // A 1 in sheet: the 1/4 in bit's 25 mm of flute does not reach through it either.
    expect(cut(spindle, 25.4).made.ok).toBe(false);
  });

  it("set by hand on the openings: refused, and one button puts it right", () => {
    const shop = withBit(spindle, "cutout", E);
    const { made, fix } = cut(shop, 18.3);
    expect(made.ok).toBe(false);
    expect(fix?.set).toEqual([{ kind: "cutout", id: Q }]);
    expect(cut(withBit(shop, "cutout", Q), 18.3).made.ok).toBe(true);
  });

  it("a shop with the 1/4 in on the outlines, or with another 8 mm bit, is cut as it was", () => {
    const quarter = withBit(spindle, "profile", Q);
    for (const mm of [12, 18.3, 20.4]) expect(outlineBits(quarter, { thickness: mm / 1000 }).map((t) => t.id)).toEqual([Q]);
    const other = { ...withBit(spindle, "profile", "mine"), tools: [...spindle.tools, { ...spindle.tools.find((t) => t.id === E)!, id: "mine", name: "Mine 8 mm" }] };
    expect(outlineBits(other, { thickness: 0.0183 })[0].id).toBe("mine");
    expect(Object.values(bits(other, 18.3))).toContain(8);
  });
});
