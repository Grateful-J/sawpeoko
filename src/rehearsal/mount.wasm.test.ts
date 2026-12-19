// @vitest-environment node
import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { defaults, importOp, MATERIALS } from "../../plugins/cabinet-generator/cabinet.js";
import { testCut } from "../../plugins/cabinet-generator/testcuts.js";
import { defaultShop } from "../cam/shop";
import { partsNest, pkg } from "../nesting/cabinetNest.testkit";
import { jobSheets } from "../nesting/jobsheet";
import { preview } from "./cam";

const s = { ...defaults(false), drawerThickness: 0.012, frontThickness: 0.019812, bit: 0.00635 };
it("rejects an impossible screw stack or oversized bit instead of adding scrap", () => {
  for (const patch of [{ drawerThickness: 0 }, { frontThickness: NaN }, { bit: 0.007 }, { frontThickness: 0.04 }]) {
    const t = testCut("mount", { ...s, ...patch }, false);
    expect(t.error).toBeTruthy();
    expect(t.parts).toEqual([]);
  }
  expect(testCut("mount", { ...s, frontThickness: 0.01905 }, false).rows[1][1]).toContain("#8 × 1 in");
});
it.skipIf(!existsSync(pkg + "/sawhorse_wasm_bg.wasm") && !process.env.REQUIRE_KERNEL)(
  "checks the four hole centres and through depths after the actual c2d round trip",
  async () => {
    const t = testCut("mount", s, false);
    expect(t.rows[2][1]).toBe("3.237 mm");
    expect(t.parts).toHaveLength(1);
    const { all, n, measured } = await partsNest(
      "scrap",
      importOp(t.parts, [0, 0, 0], t.name, t.name, Object.values(MATERIALS)),
      false,
      {},
      { name: "Measured box scrap", kind: "sheet", thickness: 0.012, length: 0.4064, width: 0.4064, grain: "none" },
    );
    const [piece] = n.pieces;
    const [part] = piece.placements;
    const holes = measured.features.get(part.tag)!.drills;
    expect(holes).toHaveLength(4);
    expect(holes.every((h) => h.through && Math.abs(h.depth - 0.012) < 1e-6 && Math.abs(h.diameter - 0.00635) < 1e-6)).toBe(true);
    const span = (i: number) => [...new Set(holes.map((h) => Math.round(h.center[i] * 1e5)))].sort((a, b) => a - b);
    expect([span(0), span(1)]).toEqual(
      expect.arrayContaining([
        [3810, 11430],
        [2540, 7620],
      ]),
    );
    const shop = { ...defaultShop(), profileTool: "seed-downcut" };
    const sheets = jobSheets(all, measured, shop, "sixteenth", "Trial", () => t.name);
    const router = { n, sheets, measured, shop, units: "sixteenth" as const, options: { hold: "tabs" as const, through: 0.5, chips: false } };
    const v = preview(router, 0);
    expect(v.warnings).toEqual([]);
    expect(v.paths.some((p) => p.enabled && p.shapes.length === 4)).toBe(true);
    expect(() => preview({ ...router, n: { ...n, pieces: [{ ...piece, thickness: 0.01190625 }] } }, 0)).toThrow(/sheet thickness/);
    expect(() => preview({ ...router, shop: { ...shop, profileTool: "" } }, 0)).toThrow();
  },
);
