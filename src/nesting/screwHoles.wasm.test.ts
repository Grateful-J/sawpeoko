// The screw holes of real cabinets, through the kernel: each hole file is read back, and where its
// holes are is worked out here again from the sheet's own file, without the placer.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bedOf } from "../cam/bed";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit, type Shop } from "../cam/shop";
import { defaultShop } from "../cam/store";
import { decodeC2d, type C2dModel } from "../c2d/model";
import { sheetC2d, type SheetC2dInput } from "./c2dJob";
import { cabinetNest, pkg } from "./cabinetNest.testkit";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import { runSheetText } from "./runsheet";
import { screwFor, screwHoles, type ScrewHoles } from "./screwHoles";
import { renestPatch } from "./spacingFix";
import { cncDxfOptions } from "./tool-layers";

const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const shop = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });
const bed = (first: number) => {
  const r = bedOf(first, first + 10 * 102.6);
  if (!r.ok) throw new Error(r.why);
  return r.bed;
};

async function sheets(id: string, with_: Shop = shop) {
  const { all, n, measured } = await cabinetNest(id, false, renestPatch(profileBit(with_)!.diameter, false, 0));
  const jobs = jobSheets(all, measured, with_, "sixteenth", "Kitchen", () => "Cabinet 1");
  return n.pieces.map((piece, index) => {
    const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: index, overcut: true, ...cncDxfOptions(jobs[index]) });
    const input: SheetC2dInput = { n, index, sheet: jobs[index], dxf, shop: with_, options: { hold: "tabs", through: 0.5, chips: true } };
    const made = sheetC2d(input);
    if (!made.ok) throw new Error(made.why.join(" | "));
    return { n, piece, input, sheet: made.sheet, job: jobs[index] };
  });
}

/** The nearest a point is to a shape's line, 0 inside it: stepped along the line, not worked out as the placer does. */
function near([x, y]: number[], s: C2dModel["shapes"][number]): number {
  const ring = s.points.slice(0, -1).map((p) => [p[0] + s.position[0], p[1] + s.position[1]]);
  let turn = 0;
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    turn += Math.atan2((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x), (a[0] - x) * (b[0] - x) + (a[1] - y) * (b[1] - y));
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k <= n; k++) best = Math.min(best, Math.hypot(a[0] + ((b[0] - a[0]) * k) / n - x, a[1] + ((b[1] - a[1]) * k) / n - y));
  });
  return Math.abs(turn) > Math.PI ? 0 : best;
}

run("screw holes on real cabinets", () => {
  for (const id of ["base", "drawers", "wall", "pantry"]) {
    it(`${id}: every hole is in the waste, over a slat, short of the bottom, with the sheet's first bit`, async () => {
      let files = 0;
      for (const { input, sheet, piece } of await sheets(id)) {
        const before = sheet.file.slice();
        const own = decodeC2d(sheet.file);
        for (const first of [5, 37, 71, 99]) {
          const r = screwHoles(input, sheet, bed(first));
          const at = `${id}, sheet ${piece.index}, tracks from ${first}`;
          if (!r.ok) {
            expect(r.why, at).toBe("there is no room in the waste");
            continue;
          }
          files++;
          const m = decodeC2d(r.holes.file);
          expect([m.width, m.height, m.thickness], at).toEqual([own.width, own.height, own.thickness]);
          expect(m.toolpaths, at).toHaveLength(1);
          const [tp, start] = [m.toolpaths[0], own.toolpaths.filter((t) => t.enabled)[0]];
          expect([tp.type, tp.toolNumber, tp.rpm, tp.enabled], at).toEqual(["pocket_toolpath", start.toolNumber, start.rpm, true]);
          expect(tp.depth!, at).toBeLessThanOrEqual(own.thickness! - 1);
          const cuts = own.shapes.filter((s) => s.layerName !== "STOCK");
          const holes = m.shapes.filter((s) => s.layerName !== "LABELS");
          expect(m.shapes.length - holes.length, `${at}: the parts are drawn`).toBe(cuts.length);
          expect(holes, at).toHaveLength(r.holes.at.length);
          const wide = Math.max(...own.toolpaths.map((t) => t.toolDiameter));
          for (const h of holes) {
            const [xs, ys] = [h.points.map((p) => p[0]), h.points.map((p) => p[1])];
            const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
            expect(Math.max(...xs) - Math.min(...xs), at).toBeGreaterThan(tp.toolDiameter + 0.5);
            // An 11.2 mm head stays 3 mm off the widest bit's cut.
            expect(Math.min(...cuts.map((s) => near(c, s))), at).toBeGreaterThanOrEqual(wide + 5.6 + 3 - 0.01);
            const off = (((c[0] - first) % 102.6) + 102.6) % 102.6;
            expect(Math.min(off, 102.6 - off), `${at}: from a T-track's middle`).toBeGreaterThanOrEqual(23.5);
          }
        }
        expect(sheet.file, "the sheet's own file").toEqual(before);
      }
      expect(files).toBeGreaterThan(0);
    }, 120000);
  }

  it("the run sheet gives the file, the screws and their places; without screw holes it is what it was", async () => {
    const all = await sheets("base");
    const { n, input, sheet, piece, job } = all.find((s) => screwHoles(s.input, s.sheet, bed(37)).ok)!;
    const holes = screwHoles(input, sheet, bed(37));
    if (!holes.ok) throw new Error(holes.why);
    const plain = runSheetText({ piece, job, c2d: sheet }, n, "sixteenth");
    expect(plain.join("\n")).not.toContain("SCREW HOLES");
    const lines = runSheetText({ piece, job, c2d: sheet, holes }, n, "sixteenth");
    const at = lines.indexOf("SCREW HOLES: run this file first (S on the map)");
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(lines.findIndex((l) => l.startsWith("CUTS:")));
    const text = lines.map((l) => l.trim()).join(" ");
    expect(text).toContain(`Run "${sheet.name.replace(/\.c2d$/, "")} - screw holes.c2d"`);
    expect(text).toContain(`#8 x ${screwFor(sheet.thickness)!.length} in coarse-thread screw`);
    const map = lines.slice(lines.indexOf("THE SHEET, from above") + 1, lines.findIndex((l) => l.startsWith("  0,0:")));
    expect(map.join("").match(/S/g)?.length).toBe(holes.holes.at.length);
    expect(lines.every((l) => l.length <= 80 || !l.includes("crew"))).toBe(true);
    // Every line it had before is still there, the map aside.
    const kept = new Set(lines);
    for (const l of plain.slice(0, plain.indexOf("THE SHEET, from above"))) expect(kept.has(l), l).toBe(true);
  });

  it("refuses, in words, a bit nobody has in the list and a sheet no screw suits", async () => {
    const [s] = await sheets("base");
    const gone = screwHoles({ ...s.input, shop: { ...shop, tools: [] } }, s.sheet, bed(37));
    expect(gone).toEqual({ ok: false, why: "the sheet's first bit is not in CNC setup" });
    expect(screwHoles(s.input, { ...s.sheet, thickness: 45 }, bed(37))).toEqual({ ok: false, why: "no screw on the list suits this thickness" });
    const none = runSheetText({ piece: s.piece, job: s.job, c2d: s.sheet, holes: { ok: false, why: "there is no room in the waste" } }, s.n, "sixteenth").join("\n");
    expect(none).toContain("SCREW HOLES: none on this sheet, because there is no room in the waste.");
  });
});

describe("the hole, by the bit that is already in", () => {
  it("a screw stays 4 mm or more short of the 18 mm slat's underside, and 9 mm or more in it", () => {
    for (const [t, length] of [[5.5, "3/4"], [6, "3/4"], [12, "1"], [18.29, "1-1/4"], [19.81, "1-1/4"], [25.4, "1-1/2"]] as const) {
      const s = screwFor(t)!;
      expect([t, s.length]).toEqual([t, length]);
      expect(s.into).toBeGreaterThanOrEqual(9);
      expect(s.into).toBeLessThanOrEqual(14);
    }
    expect(screwFor(45)).toBeNull();
  });

  run("", () => {
    it("the 1/8 in bit stops where its flutes do and the rest is for a hand drill; the 8 mm bit only marks", async () => {
      const seen = new Map<string, ScrewHoles>();
      for (const id of ["base", "drawers", "wall", "pantry"])
        for (const s of await sheets(id)) {
          const r = screwHoles(s.input, s.sheet, bed(37));
          if (r.ok) seen.set(`${r.holes.step.bit.slice(0, 16)}|${s.piece.thickness > 0.015 ? "3/4" : "thin"}`, r.holes);
        }
      for (const [key, h] of seen) {
        const tool = shop.tools[h.step.toolNumber - 1];
        const deep = Number(/_(\d+(?:\.\d+)?)MM$/.exec(h.step.layer)![1]);
        expect(deep, key).toBeLessThanOrEqual((tool.cuttingLength ?? tool.diameter! * 3) * 1000 - 1);
        expect(h.byHand, key).toBe(h.left > 1.5);
        if (tool.diameter! > 0.0075) expect([deep, h.byHand], key).toEqual([2, true]);
      }
      expect(seen.size).toBeGreaterThan(1);
    }, 120000);
  });
});
