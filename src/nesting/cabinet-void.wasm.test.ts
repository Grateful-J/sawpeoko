// @vitest-environment node
// A void filler all the way to the router, through the real kernel: its parts nested on 4 x 4 plywood with CNC spacing, its cuts
// measured, a DXF and a Carbide Create file for each sheet, held to the app's own checks. Its decks have as many sides as the space:
// each one's outline in the file is the deck's, side by side. Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { flatImportOp, MATERIALS } from "../../plugins/cabinet-generator/cabinet.js";
import { besideCorner, planned, type Space } from "../plugins/void.testkit";
import { defaultShop } from "../cam/store";
import { sheetC2d } from "./c2dJob";
import { partsNest, pkg } from "./cabinetNest.testkit";
import { nestingDxf } from "./dxf";
import { parseDxfEntities } from "./dxfVerify";
import { jobSheets } from "./jobsheet";
import { sheetGate } from "./sheetGate";
import { cncDxfOptions } from "./tool-layers";

const run = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const BIT = { diameter: 0.25 * 0.0254, name: "1/4 in" };
type Pt = readonly number[];
/** A closed outline's side lengths in mm, from the longest round, either way round. */
const sides = (p: readonly Pt[]) => {
  const l = p.map((a, i) => Math.hypot(p[(i + 1) % p.length][0] - a[0], p[(i + 1) % p.length][1] - a[1])).filter((x) => x > 1e-4);
  const turns = [l, [...l].reverse()].flatMap((x) => x.map((_, i) => [...x.slice(i), ...x.slice(0, i)].map((v) => v.toFixed(2)).join(" ")));
  return turns.sort()[0];
};

run("a void filler to the CNC router", () => {
  /** The sheets of a space's filler: the nest, a job sheet and a DXF each. */
  const sheetsOf = async (what: string, s: Space, extra = {}) => {
    const { parts } = planned(s);
    const { all, n, measured } = await partsNest(what, flatImportOp(parts, [0, 0, 0], Object.values(MATERIALS)), false, extra);
    expect(all.unplaced).toEqual([]);
    const shop = { ...defaultShop(), profileTool: "seed-downcut" };
    const sheets = jobSheets(all, measured, shop, "sixteenth", "Kitchen", () => "Void filler 1");
    const dxfs = n.pieces.map((_, i) => nestingDxf(n, "lwpolyline", measured.features, { piece: i, overcut: true, ...cncDxfOptions(sheets[i]) }));
    expect(sheetGate(n, dxfs.map((text, index) => ({ index, text })), BIT)).toEqual([]);
    const files = n.pieces.map((_, i) => sheetC2d({ n, index: i, sheet: sheets[i], dxf: dxfs[i], shop, options: { hold: "other", through: 0.5, chips: true } }));
    return { parts, sheets, dxfs, files };
  };

  for (const [what, s] of Object.entries(besideCorner) as [string, Space][])
    it(`${what}: nothing left out, every sheet's files pass the checks, and each deck is cut to the space's sides`, async () => {
      const { parts, dxfs, files } = await sheetsOf(what, s);
      for (const [i, res] of files.entries()) {
        if (!res.ok) throw new Error(`sheet ${i}: ${res.why.join(" | ")}`);
        expect(res.sheet.check.problems).toEqual([]);
      }
      const drawn = dxfs.flatMap((t) => parseDxfEntities(t)).filter((e) => e.kind === "poly" && e.layer.startsWith("PROFILE_THRU")).map((e) => sides(e.points));
      for (const p of parts.filter((x) => /^Void (bottom|top|shelf)$/.test(x.name))) {
        const ring = p.mesh.positions.slice(0, p.mesh.positions.length / 2).map((v) => [v[0] * 1000, v[1] * 1000]);
        expect(drawn, `${p.name}'s outline`).toContain(sides(ring));
      }
    }, 60_000);

  it("finished on the saw, the job sheet says which parts the router must cut out, and no file is written that would leave them in the sheet", async () => {
    const { sheets, dxfs, files } = await sheetsOf("bay", besideCorner.bay, { finishSaw: true, scoreDepth: 0.0625 * 0.0254 });
    const odd = sheets.map((x) => x.notes.join(" ")).map((x) => /the saw cannot finish .*Void (bottom|top|shelf)/.test(x));
    expect(odd).toContain(true);
    odd.forEach((has, i) => {
      if (has) expect(files[i].ok, `sheet ${i}`).toBe(false);
      expect(dxfs[i]).toContain("PROFILE_THRU");
    });
  }, 60_000);
});
