// @vitest-environment node
// Drawer box corners > Step in the sides, all the way to the router through the real kernel: a drawer base with butt corners and
// the same base stepped, each nested on 4 x 4 plywood with the CNC spacing and measured. The step must be cut from the face the
// bottom's groove is cut from (nothing to turn over), take no sheet and no layer more, and be one shape with the groove at the
// groove's depth, whose size is worked out here from the settings. Needs `npm run wasm`; skipped without the kernel unless
// REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, plan, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { defaultShop } from "../cam/store";
import { partsNest, pkg } from "./cabinetNest.testkit";
import { cncFileName } from "./cnc";
import { dxfLayers, SMALL } from "./dxf";
import { jobSheet, narrowestWidth } from "./jobsheet";

const run = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const IN = 0.0254;
const MM = 0.001;
type P2 = [number, number];

/** A closed loop's area (shoelace), whichever way round. */
const area = (l: readonly P2[]) => Math.abs(l.reduce((a, p, i) => a + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0)) / 2;

async function nested(step: boolean) {
  const s = { ...applyPreset(defaults(false), "drawers", false), ...(step ? { drawerCorner: "step" } : {}) } as Sizes;
  const p = plan(s, false);
  expect(p.error).toBeNull();
  const { n, all, measured } = await partsNest(`drawers ${step ? "stepped" : "butt"}`, importOp(p.parts, [0, 0, 0], s.name, s.name, Object.values(MATERIALS)), false);
  const placed = n.pieces.flatMap((piece, index) => piece.placements.map((q) => ({ q, index, f: measured.features.get(q.tag)! })));
  const named = (name: string) => placed.filter((x) => x.q.name === name);
  const shop = defaultShop();
  const sheets = n.pieces.map((_, index) => jobSheet({ n, index, measured, shop, units: "sixteenth", file: cncFileName(n, index), ownerOf: () => s.name, all }));
  return { s, n, measured, named, sheets };
}

run("stepped drawer corners to the CNC router", () => {
  it("takes no sheet, no layer and no bit change more than butt corners, and nothing is turned over", async () => {
    const [butt, step] = [await nested(false), await nested(true)];
    for (const x of [butt, step]) {
      expect(x.n.unplaced).toEqual([]);
      expect(x.measured.flipped).toEqual([]);
    }
    expect(step.n.pieces.length).toBe(butt.n.pieces.length);
    const layers = (x: typeof butt) => x.n.pieces.map((_, piece) => dxfLayers(x.n, "lwpolyline", x.measured.features, { piece, small: new Set(x.sheets[piece].small) }));
    expect(layers(step)).toEqual(layers(butt));
    expect(step.sheets.map((j) => j.changes)).toEqual(butt.sheets.map((j) => j.changes));
    expect(step.sheets.map((j) => j.flip)).toEqual(butt.sheets.map((j) => j.flip));
  }, 120_000);

  it("each side: one shape in the groove's face, the groove and both steps, as the settings give", async () => {
    const { s, named } = await nested(true);
    const ds = s.drawerThickness;
    // The step and the bottom's groove: half the side or 1/4 in, the less. The groove: the bottom's stock and the Fit wide.
    const d = Math.min(ds / 2, 0.25 * IN);
    const groove = s.backThickness + s.fit;
    const sidesPlaced = named("Drawer side");
    expect(sidesPlaced).toHaveLength(6);
    for (const { q, f } of sidesPlaced) {
      expect(f.skipped).toBe(false);
      expect(f.profile).toBeNull();
      expect(f.flip.pockets).toEqual([]);
      expect(f.flip.drills).toEqual([]);
      expect(f.drills).toEqual([]);
      expect(f.pockets).toHaveLength(1);
      const [k] = f.pockets;
      expect(Math.abs(k.depth - d)).toBeLessThan(1e-6);
      const loop = k.loop as P2[];
      expect(loop).toHaveLength(10);
      // It runs out of both ends and both long edges: the walls' steps are open, so the bit cuts them square.
      const [long, high] = [Math.max(q.dx, q.dy), Math.min(q.dx, q.dy)];
      const along = q.dx >= q.dy ? 0 : 1;
      const span = (i: number) => Math.max(...loop.map((p) => p[i])) - Math.min(...loop.map((p) => p[i]));
      expect(Math.abs(span(along) - long)).toBeLessThan(1e-6);
      expect(Math.abs(span(1 - along) - high)).toBeLessThan(1e-6);
      // The front step is the side's whole height; the rear one starts at the groove's top; the groove runs between and under them.
      // Blum's recess under the bottom is where the groove starts: read from the shape, then checked against the sum.
      const low = [...new Set(loop.map((p) => Math.round(p[1 - along] / 1e-6)))].sort((a, b) => a - b).map((v) => v * 1e-6);
      const recess = Math.min(low[1], high - low[low.length - 2]);
      expect(Math.abs(recess - 13 * MM)).toBeLessThan(1e-6);
      const want = long * groove + ds * (high - groove) + ds * (high - recess - groove);
      expect(Math.abs(area(loop) - want)).toBeLessThan(1e-8);
      // Its narrowest place is still the groove: the job sheet gives it to the bit that cuts the groove.
      expect(Math.abs(narrowestWidth(loop).width - groove)).toBeLessThan(1e-6);
    }
  }, 120_000);

  it("the walls: two steps longer, the front wall's groove from end to end, the back's two hook holes and no pocket", async () => {
    const [butt, step] = [await nested(false), await nested(true)];
    const d = Math.min(step.s.drawerThickness / 2, 0.25 * IN);
    for (const name of ["Drawer sub-front", "Drawer back"]) {
      const [a, b] = [butt.named(name), step.named(name)];
      expect(b).toHaveLength(3);
      const lengths = (x: typeof a) => x.map((y) => Math.max(y.q.dx, y.q.dy)).sort();
      lengths(b).forEach((l, i) => expect(Math.abs(l - lengths(a)[i] - 2 * d)).toBeLessThan(1e-6));
      for (const { q, f } of b) {
        expect(f.flip.pockets).toEqual([]);
        expect(f.flip.drills).toEqual([]);
        expect(f.profile).toBeNull();
        if (name === "Drawer back") {
          expect(f.pockets).toEqual([]);
          expect(f.drills).toHaveLength(2);
        } else {
          expect(f.pockets).toHaveLength(1);
          const xs = f.pockets[0].loop.map((p) => p[q.dx >= q.dy ? 0 : 1]);
          expect(Math.abs(Math.max(...xs) - Math.min(...xs) - Math.max(q.dx, q.dy))).toBeLessThan(1e-6);
        }
      }
    }
  }, 120_000);

  it("the job sheet gives each stepped side to the small pocket bit, as it gives the groove alone", async () => {
    const [butt, step] = [await nested(false), await nested(true)];
    for (const x of [butt, step]) {
      const sides = x.named("Drawer side");
      for (const { q, index } of sides) {
        const js = x.sheets[index];
        expect(js.small.some((key) => key.startsWith(`${q.tag}|0|`)), `${q.name} is on a ${SMALL} layer`).toBe(true);
      }
      const narrow = x.sheets.flatMap((j) => j.layers).filter((l) => l.name.endsWith(SMALL));
      expect(narrow.length).toBeGreaterThan(0);
      for (const l of narrow) expect(l.fits).toBe(true);
    }
  }, 120_000);
});
