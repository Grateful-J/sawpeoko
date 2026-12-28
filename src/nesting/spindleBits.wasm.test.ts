// The VFD spindle with the owner's bits, through the real kernel: the 8 mm compression bit on the
// outlines of 1/2 in sheets, the 1/4 in on 3/4 in ones, where the 8 mm has bound and stopped the
// machine, and where its 3/8 in up-cut part would chip the prefinished face, the 1/8 in only where
// the 1/4 in does not fit, and each bit in once a sheet.
// The numbers are worked out here by hand, not with the app's formulas.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop } from "../cam/store";
import { sheetC2d } from "./c2dJob";
import { cabinetNest, pkg } from "./cabinetNest.testkit";
import { isBlocking } from "./cnc";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import { lastCheck, leadProblems } from "./sheetGate";
import { renestPatch } from "./spacingFix";
import { cncDxfOptions } from "./tool-layers";
import { cncToolProblems } from "./tool-preflight";

const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const EIGHT = /#214 8 mm compression/;
const QUARTER = /1\/4 in compression/;
const EIGHTH = /1\/8 in down-cut/;

const shopAt = (rpm: number) => applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: rpm, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });

async function files(id: string, rpm = 18000, finishSaw = false) {
  const shop = shopAt(rpm);
  const bit = profileBit(shop)!;
  const { all, n, measured } = await cabinetNest(id, false, { ...renestPatch(bit.diameter, false, 0), ...(finishSaw ? { finishSaw: true, scoreDepth: 0.0254 / 16 } : {}) });
  const sheets = jobSheets(all, measured, shop, "sixteenth", "Kitchen", () => "Cabinet 1");
  const dxfs = n.pieces.map((_, i) => nestingDxf(n, "lwpolyline", measured.features, { piece: i, overcut: true, ...cncDxfOptions(sheets[i]) }));
  expect(leadProblems(all, "sixteenth", bit)).toEqual([]);
  expect(lastCheck(n, dxfs.map((text, index) => ({ index, text })), bit)).toEqual([]);
  const made = n.pieces.map((_, i) => sheetC2d({ n, index: i, sheet: sheets[i], dxf: dxfs[i], shop, options: { hold: "other", through: 0.5, chips: true } }));
  return { n, sheets, made, blocked: isBlocking(cncToolProblems(n, measured, shop, "sixteenth", { profiles: true })) };
}

run("the spindle's bits, through the kernel", () => {
  for (const id of ["base", "drawers", "sink"]) {
    it(`${id}: every sheet has a checked file, each cut with the largest bit that is safe`, async () => {
      const { n, made, blocked } = await files(id);
      expect(blocked).toBe(false);
      // The drawer boxes are the 1/2 in sheets.
      expect(n.pieces.some((p) => p.thickness > 0.0106 && p.thickness < 0.014)).toBe(id === "drawers");
      made.forEach((m, i) => {
        if (!m.ok) throw new Error(`${id} sheet ${i + 1}: ${m.why.join(" | ")}`);
        const t = n.pieces[i].thickness * 1000;
        // The 8 mm's up-cut part is 9.525 mm, and 1 mm is allowed on the measurement. It binds over 1/2 in.
        const eight = t > 10.525 && t < 14;
        for (const s of m.sheet.steps) {
          const at = `${id} sheet ${i + 1}, ${s.name}`;
          if (s.layer.startsWith("PROFILE_THRU")) expect(s.bit, at).toMatch(eight ? EIGHT : QUARTER);
          else if (s.layer.startsWith("DRILL_D35MM")) expect(s.bit, at).toMatch(QUARTER);
          else if (s.layer.startsWith("DRILL_")) expect(s.bit, at).toMatch(EIGHTH);
          else if (/^POCKET_.*SMALL/.test(s.layer)) expect(s.bit, at).toMatch(EIGHTH);
          else if (s.layer.startsWith("POCKET_")) expect(s.bit, at).toMatch(QUARTER);
          else throw new Error(`${at}: a layer this test does not know`);
          // 18,000 RPM x 2 flutes x 0.0031 in = 111.6 in/min; a pass deeper than the bit is wide runs at
          // 75% of it, 83.7 in/min = 2,126 mm/min. The first pass is 9.525 + 1 + 0.05, rounded up.
          if (EIGHT.test(s.bit)) expect([s.passDepth, Math.round(s.feed), s.rpm], at).toEqual([10.58, 2126, 18000]);
          // Never plunged faster than a fifth of the feed.
          expect(s.plunge, at).toBeLessThanOrEqual(s.feed / 5 + 0.06);
        }
        // Fewest changes: each bit goes in once, so a change for every bit after the first.
        const bits = m.sheet.steps.map((s) => s.bit);
        expect(m.sheet.steps.filter((s) => s.changeBit).length, `${id} sheet ${i + 1}`).toBe(new Set(bits).size - 1);
      });
    }, 240000);
  }

  it("a speed the spindle cannot run writes no file, said once a sheet", async () => {
    for (const rpm of [500, 30000]) {
      const { made } = await files("base", rpm);
      for (const m of made) {
        expect(m.ok).toBe(false);
        if (!m.ok) expect(m.why.filter((w) => w.includes("The spindle runs 8,000 to 24,000 RPM"))).toHaveLength(1);
      }
    }
  }, 240000);

  it("sheets still spaced for the 1/4 in bit are stopped until they are re-nested for the 8 mm", async () => {
    const bit = profileBit(shopAt(18000))!;
    expect(bit.diameter).toBeCloseTo(0.008, 9);
    const { all } = await cabinetNest("base", false, renestPatch(0.00635, false, 0));
    expect(leadProblems(all, "sixteenth", bit).map((p) => p.kind)).toEqual(["spacing"]);
  }, 240000);

  it("finished on the saw: the 8 mm is not put in for the cups alone", async () => {
    const { made } = await files("base", 18000, true);
    for (const m of made) {
      if (!m.ok) throw new Error(m.why.join(" | "));
      for (const s of m.sheet.steps.filter((x) => x.enabled)) expect(s.bit, s.name).not.toMatch(EIGHT);
    }
  }, 240000);
});
