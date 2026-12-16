// @vitest-environment node
// Two 3/4 in finishes a hair apart (Project setup's material assignments), through the real
// kernel with what else Project setup changes about a sheet: short CNC blanks and the track saw.
// Needs `npm run wasm`.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, materialsFor, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { shopSetup, stockPlan, withProjectBits } from "../cam/project";
import type { Nesting } from "../kernel/types";
import { newDoc, pkg } from "./cabinetNest.testkit";
import { routerSheetProblems, thicknessMismatches } from "./cnc";

const IN = 0.0254;
const run = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const names = ["Laminated carcass", "Unlaminated carcass"];
const blank = { x: false, size: 45 * IN, band: 0.5 * IN, error: 0.25 * IN };

/** A base cabinet of each finish, `width` in wide, nested after Project setup is applied. */
async function nest(gap: number, width: number, short: boolean): Promise<Nesting> {
  const d = await newDoc();
  const at = [0.75 * IN + gap, 0.75 * IN];
  names.forEach((stock, i) => {
    const t = at[i];
    const s = { ...applyPreset(defaults(false), "base", false), width: width * IN, stock, thickness: t, frontThickness: t, backThickness: 0.25 * IN };
    const p = plan(s, false);
    expect(p.error).toBeNull();
    d.apply_named_batch(JSON.stringify({ name: stock, ops: [importOp(p.parts, [i * 4, 0, 0], `C${i}`, `C${i}`, materialsFor(stock, ""))] }));
  });
  const setup = { ...shopSetup(), carcassName: names[0], moreCarcass: [{ name: names[1], thickness: at[1] }], thickness: { carcass: at[0], box: 0.5 * IN, back: 0.25 * IN }, ...(short ? { blank } : {}) };
  d.apply_op(JSON.stringify(stockPlan(JSON.parse(d.stock_library()), setup, false, 0.25 * IN, withProjectBits([])).op));
  return JSON.parse(d.nest("{}"));
}

run("two finishes of nearly one thickness", () => {
  for (const gap of [0, 0.002 * IN]) for (const short of [false, true]) {
    it(`${gap ? "0.002 in apart" : "the same thickness"}${short ? ", on short blanks" : ""}: every part is cut from its own finish`, async () => {
      const n = await nest(gap, 24, short);
      expect(n.unplaced).toEqual([]);
      expect(routerSheetProblems(n, "sixteenth")).toEqual([]);
      expect(thicknessMismatches(n)).toEqual([]);
      // The two cabinets are alike, so each finish's sheets hold the same parts.
      const on = names.map((x) => n.pieces.filter((p) => p.stock.includes(`(${x})`)).flatMap((p) => p.placements));
      expect(on[0].length).toBeGreaterThan(5);
      expect(on[0].map((q) => q.name).sort()).toEqual(on[1].map((q) => q.name).sort());
    });
  }
  it("a part too long for the CNC's sheet still goes to the track saw", async () => {
    const n = await nest(0.002 * IN, 60, false);
    expect(n.unplaced).toEqual([]);
    expect(n.pieces.some((p) => p.saw)).toBe(true);
    expect(thicknessMismatches(n)).toEqual([]);
  });
});
