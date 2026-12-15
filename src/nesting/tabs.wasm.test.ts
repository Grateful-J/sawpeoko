// The holding tabs of real cabinets, through the kernel: every sheet saved with "Parts held by: Tabs"
// is cut out on a grid from its own file (cutout.testkit.ts), so what holds the parts is checked
// without the placer's own rules. And with any other hold the file is what it was without tabs.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop } from "../cam/store";
import { decodeC2d } from "../c2d/model";
import type { NestSettings, Placement } from "../kernel/types";
import { sheetC2d } from "./c2dJob";
import { cabinetNest, pkg } from "./cabinetNest.testkit";
import { cutOut } from "./cutout.testkit";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import { renestPatch } from "./spacingFix";
import { edgeUses } from "./tabEdges";
import { cncDxfOptions } from "./tool-layers";

const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const shop = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });

async function files(id: string, extra: Partial<NestSettings> = {}) {
  const { all, n, measured } = await cabinetNest(id, false, { ...renestPatch(profileBit(shop)!.diameter, false, 0), ...extra });
  const sheets = jobSheets(all, measured, shop, "sixteenth", "Kitchen", () => "Cabinet 1");
  const edges = (q: Placement) => edgeUses(q.name, measured.axes?.get(q.tag), IDENTITY);
  return n.pieces.map((piece, i) => {
    const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: i, overcut: true, ...cncDxfOptions(sheets[i]) });
    const made = (hold: "tabs" | "other") => {
      const r = sheetC2d({ n, index: i, sheet: sheets[i], dxf, shop, edges, options: { hold, through: 0.5, chips: true } });
      if (!r.ok) throw new Error(`${id} sheet ${i + 1}: ${r.why.join(" | ")}`);
      return r.sheet;
    };
    return { piece, made };
  });
}

run("holding tabs on real cabinets", () => {
  for (const id of ["base", "drawers", "wall", "pantry"]) {
    it(`${id}: every part is still joined to its sheet when all the outlines are cut, and no cut reaches its neighbour`, async () => {
      for (const { piece, made } of await files(id)) {
        const at = `${id}, sheet ${piece.index}`;
        const sheet = made("tabs");
        const m = decodeC2d(sheet.file);
        const t = piece.thickness * 1000;
        const tp = m.toolpaths[m.toolpaths.length - 1];
        expect([tp.type, tp.offsetDir, tp.ignoreTabs, tp.enabled], at).toEqual(["contour", 1, false, true]);
        // The wood left: the height less what the cut goes past the sheet; at most half the sheet.
        const wood = tp.tabHeight! - (tp.depth! - t);
        expect(wood, at).toBeGreaterThanOrEqual(1.2 - 0.001);
        expect(wood, at).toBeLessThanOrEqual(Math.min(3, t / 2) + 0.001);
        // The 8 mm bit's up-cut part (9.525 mm, and 1 mm for measuring it) stays under the top face
        // where it rises over a tab. A 1/4 in sheet is thinner than any bit's: it is said instead.
        if (tp.toolDiameter === 8) expect(tp.depth! - tp.tabHeight!, at).toBeGreaterThanOrEqual(10.525);
        expect(sheet.tabs!.chips, at).toBe(t < 6.5);
        const parts = m.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU"));
        expect(parts).toHaveLength(piece.placements.length);
        for (const s of parts) expect(s.tabs, at).toBeGreaterThanOrEqual(4);
        for (const narrow of [false, true]) {
          const cut = cutOut(m, { narrow });
          expect(cut.joined, `${at}: joined`).toEqual(parts.map(() => true));
          expect(cut.eaten, `${at}: eaten`).toEqual(parts.map(() => 0));
        }
        // The helper can tell: with no tabs at all, every part is loose.
        const none = cutOut({ ...m, shapes: m.shapes.map((s) => ({ ...s, tabsAt: undefined })) });
        expect(none.joined, `${at}: without tabs`).toEqual(parts.map(() => false));
      }
    }, 240000);
  }

  it("the parts are held with any two of a sheet's tabs gone", async () => {
    for (const { piece, made } of await files("wall")) {
      const m = decodeC2d(made("tabs").file);
      const parts = m.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU"));
      const all = parts.flatMap((s, i) => (s.tabsAt ?? []).map((_, k): [number, number] => [i, k]));
      // Each tab with the one after it on the same part, and with one further round the sheet.
      all.forEach((a, k) => {
        for (const b of [all[(k + 1) % all.length], all[(k + 5) % all.length]]) expect(cutOut(m, { without: [a, b] }).joined.every(Boolean), `sheet ${piece.index}: without ${a} and ${b}`).toBe(true);
      });
    }
  }, 240000);

  it("on a shorter blank the tabs are on its parts and hold them, as on a full sheet", async () => {
    const inch = 0.0254;
    const sheets = await files("base", { blank: { x: false, size: 45 * inch, band: inch / 2, error: inch / 4, bit: profileBit(shop)!.diameter } });
    expect(sheets.some(({ piece }) => Math.abs(piece.width - 45 * inch) < 1e-9)).toBe(true);
    for (const { piece, made } of sheets) {
      const cut = cutOut(decodeC2d(made("tabs").file), { narrow: true });
      expect(cut.joined, `sheet ${piece.index}`).toEqual(piece.placements.map(() => true));
      expect(cut.eaten, `sheet ${piece.index}`).toEqual(piece.placements.map(() => 0));
    }
  }, 240000);

  it("held any other way, the outline is the Cutout it was, with no tab anywhere", async () => {
    for (const { piece, made } of await files("base")) {
      const sheet = made("other");
      const m = decodeC2d(sheet.file);
      expect(sheet.tabs, `sheet ${piece.index}`).toBeUndefined();
      expect(m.toolpaths[m.toolpaths.length - 1]).toMatchObject({ type: "cutout", ignoreTabs: true, tabHeight: 6.35, breakThrough: 0.5 });
      expect(m.shapes.every((s) => s.tabs === 0)).toBe(true);
    }
  }, 240000);
});
