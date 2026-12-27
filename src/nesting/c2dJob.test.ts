// A router sheet as a Carbide Create file, without the kernel: a small sheet with dados, holes
// and an opening goes through the DXF writer, the job sheet and sheetC2d, and the file is read
// back. Which toolpath each layer gets, the order, the bits and depths, the outline on or off,
// and every refusal. Real cabinets go through the kernel in c2dJob.wasm.test.ts.
import { describe, expect, it, vi } from "vitest";
import { decodeC2d, readSource } from "../c2d/model";
import type { CheckOptions } from "../c2d/options";
import { defaultShop, type Shop } from "../cam/store";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { starterShop, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { OFF_FOR_SAW, sheetC2d, sheetTime, toolNumber, wholePasses, type SheetC2dInput, type SheetC2dResult } from "./c2dJob";
import { planBits } from "./bitPlan";
import { nestingDxf } from "./dxf";
import { parseDxfEntities } from "./dxfVerify";
import { jobSheets, sheetScoreDepth } from "./jobsheet";
import type { BlankFeatures, MachineDrill, MachineLoop } from "./machine";
import type { MeasuredNest } from "./measure";
import { tabWood } from "./sheetTabs";
import { cncDxfOptions } from "./tool-layers";

const MM = 0.001;
type P2 = [number, number];
const rect = (u0: number, v0: number, u1: number, v1: number): P2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const part = (tag: string, name: string, x: number, y: number, w: number, l: number, t = 18 * MM): Placement => ({ row: 0, copy: 1, tag, name, item: { node: 1 }, x, y, dx: l, dy: w, turned: false, grain: "length", size: [t, w, l] });
const pocket = (loop: P2[], depth: number): MachineLoop => ({ loop, depth });
const hole = (u: number, v: number, d: number, depth: number, through = false): MachineDrill => ({ loop: Array.from({ length: 16 }, (_, k): P2 => [u + (d / 2) * Math.cos((k * Math.PI) / 8), v + (d / 2) * Math.sin((k * Math.PI) / 8)]), depth, center: [u, v], diameter: d, through });
const feat = (f: Partial<BlankFeatures>): BlankFeatures => ({ profile: null, cutouts: [], pockets: [], drills: [], flip: { pockets: [], drills: [] }, skipped: false, ...f });

function nesting(placements: Placement[], finish: boolean, scoreDepth = 0.0015): Nesting {
  const piece: StockPiece = { index: 1, group: 0, seq: 1, count: 1, stock: "1220 x 1220 sheet, 18 mm", kind: "sheet", material: "Cabinet plywood", length: 1.22, width: 1.22, thickness: 18 * MM, grain: "length", trim: 0.012, kerf: 0.01, usable: [0.012, 0.012, 1.208, 1.208], placements, cuts: [], guillotine: false, parts_area: 0, stock_area: 0, waste_area: 0, efficiency: 0.5 };
  return {
    algorithm: "maxrects",
    settings: { algorithm: "maxrects", kerf: 0.01, trim: 0.012, ...(finish ? { finishSaw: true, scoreDepth } : { scoreDepth }) } as Nesting["settings"],
    visible_only: false,
    library: { stocks: [], settings: {} } as unknown as Nesting["library"],
    pieces: [piece],
    unplaced: [],
    totals: { sheets: 1, boards: 0, parts_in: 0, placed: 0, unplaced: 0, parts_area: 0, stock_area: 0, efficiency: 0, groups: [], by_nominal: [] },
    hash: "h",
  };
}

/** A side with an 18.4 mm dado 6 mm deep and two 5 mm holes 13 mm deep, and a rail with nothing. */
const SIDE = feat({ pockets: [pocket(rect(0.1, 0.05, 0.1184, 0.3), 6 * MM)], drills: [hole(0.3, 0.1, 5 * MM, 13 * MM), hole(0.3, 0.2, 5 * MM, 13 * MM)] });
const parts = () => [part("1", "Left side", 0.02, 0.02, 0.4, 0.7), part("2", "Rail", 0.02, 0.45, 0.1, 0.6)];

interface Setup { stock?: string; thickness?: number; finish?: boolean; hold?: CheckOptions["hold"]; features?: Record<string, BlankFeatures>; shop?: (s: Shop) => void; scoreDepth?: number; parts?: Placement[] }
function make(o: Setup = {}): { res: SheetC2dResult; dxf: string; shop: Shop; input: SheetC2dInput } {
  const n = nesting(o.parts ?? parts(), o.finish ?? true, o.scoreDepth);
  if (o.stock) n.pieces[0].stock = o.stock;
  if (o.thickness) n.pieces[0].thickness = o.thickness;
  const measured: MeasuredNest = { features: new Map(Object.entries(o.features ?? { "1": SIDE })), skipped: [], flipped: [] };
  const shop = { ...defaultShop(), profileTool: "seed-downcut" };
  o.shop?.(shop);
  const sheets = jobSheets(n, measured, shop, "half_mm", "Kitchen", () => "Base 1");
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
  const input = { n, index: 0, sheet: sheets[0], dxf, shop, options: { hold: o.hold ?? "skin", through: 0.5, chips: true } };
  return { res: sheetC2d(input), dxf, shop, input };
}
const ok = (r: SheetC2dResult) => {
  if (!r.ok) throw new Error(`refused: ${r.why.join(" | ")}`);
  return r.sheet;
};
const why = (r: SheetC2dResult) => (r.ok ? [] : r.why);

describe("a sheet finished on the saw", () => {
  const { res, dxf, shop } = make();
  const sheet = ok(res);
  const m = decodeC2d(sheet.file);

  it("is named for its DXF, sized as the sheet, and passes the check", () => {
    expect(sheet.name).toMatch(/^\d+ .+ - \d+ of \d+\.c2d$/);
    expect([m.width, m.height, m.thickness, sheet.thickness]).toEqual([1220, 1220, 18, 18]);
    expect(sheet.check.ready).toBe(true);
    expect(sheet.check.warnings.map((w) => w.layer)).toEqual(["PROFILE_THRU"]);
  });

  it("holds exactly the DXF's shapes, layer for layer, but the labels", () => {
    const want = parseDxfEntities(dxf).filter((e) => !e.layer.startsWith("LABELS")).map((e) => e.layer);
    expect(m.shapes.map((s) => s.layerName)).toEqual(want);
    expect(m.layers.map((l) => l.name.split("__")[0])).toEqual(["DEFAULT", "STOCK", "PROFILE_THRU", "SCORE_1.5MM", "DRILL_D5MM_13MM", "POCKET_6MM"]);
    // The side's blank is 700 x 400 mm with its corner 20 mm in from the sheet's left and far edges.
    const side = m.shapes.find((s) => s.layerName.startsWith("SCORE_"))!;
    expect(side.points.slice(0, 4)).toEqual([[20, 800], [720, 800], [720, 1200], [20, 1200]]);
    const drill = m.shapes.find((s) => s.layerName.startsWith("DRILL_"))!;
    expect(drill.points[0]).toEqual([322.5, 1100]);
  });

  it("gives every layer its toolpath, in the cut order, named in plain words, the outline last and off", () => {
    expect(sheet.steps.map((s) => [s.name, s.bit, s.shapes, s.enabled, s.changeBit])).toEqual([
      ["1. Holes 5 mm - pocket 13 mm deep", "1/8 in end mill", 2, true, false],
      ["2. Dados and grooves - pocket 6 mm deep", "1/4 in down-cut", 1, true, true],
      ["3. Score the outlines - outside, 1.5 mm deep", "1/4 in down-cut", 2, true, false],
      ["4. OFF - Outlines - outside, through 18.5 mm", "1/4 in down-cut", 2, false, false],
    ]);
    expect(sheet.groups).toEqual(["1 - 1/8 in end mill", "2 - CHANGE BIT - 1/4 in down-cut", `3 - SWITCHED OFF - ${OFF_FOR_SAW}`]);
    expect(sheet.steps.map((s) => s.group)).toEqual([0, 1, 1, 2]);
    expect(m.toolpaths.map((t) => [t.name, t.type, t.enabled, t.toolDiameter, t.depth, t.offsetDir, t.stockToLeave])).toEqual([
      ["1. Holes 5 mm - pocket 13 mm deep", "pocket_toolpath", true, 3.175, 13, null, 0],
      ["2. Dados and grooves - pocket 6 mm deep", "pocket_toolpath", true, 6.35, 6, null, 0],
      ["3. Score the outlines - outside, 1.5 mm deep", "contour", true, 6.35, 1.5, 1, 0],
      ["4. OFF - Outlines - outside, through 18.5 mm", "cutout", false, 6.35, 18.5, null, 0],
    ]);
    expect(m.toolpaths[3].breakThrough).toBe(0.5);
  });

  it("numbers each bit by its place in CNC setup's tool list, and writes the job sheet's speeds", () => {
    expect(shop.tools.map((t) => [t.name, toolNumber(shop, t)])).toEqual([["Amana 46170, 1/4 in compression", 1], ["1/4 in down-cut", 2], ["1/8 in end mill", 3]]);
    expect(m.toolpaths.map((t) => t.toolNumber)).toEqual(["3", "2", "2", "2"]);
    for (const [i, s] of sheet.steps.entries()) {
      const t = m.toolpaths[i];
      expect([t.feed, t.plunge, t.rpm, t.passDepth]).toEqual([s.feed, s.plunge, s.rpm, s.passDepth]);
      expect(s.feed).toBeGreaterThan(0);
      // A straight plunge at no more than a fifth of the feed, a pass no deeper than the bit is wide.
      expect(s.plunge).toBeLessThanOrEqual(s.feed * 0.2 + 0.05);
      expect(s.passDepth).toBeLessThanOrEqual(t.toolDiameter);
      expect(s.dial).not.toBeNull();
    }
    expect(m.toolpaths.every((t) => t.toolVendor === "Sawhorse" && t.toolType === 0)).toBe(true);
  });
});

describe("what each kind of layer gets", () => {
  it("a through hole is pocketed through, by the check's 'cut through by'", () => {
    const sheet = ok(make({ features: { "1": feat({ drills: [hole(0.3, 0.1, 5 * MM, 18 * MM, true)] }) } }).res);
    expect(sheet.steps[0].name).toBe("1. Holes 5 mm - pocket through, 18.5 mm");
    expect(decodeC2d(sheet.file).toolpaths[0]).toMatchObject({ type: "pocket_toolpath", depth: 18.5 });
  });

  it("a hole the bit's own size is drilled, never pocketed", () => {
    const { res, shop } = make({ features: { "1": feat({ drills: [hole(0.3, 0.1, 3.175 * MM, 10 * MM)] }) } });
    const sheet = ok(res);
    expect(sheet.steps[0]).toMatchObject({ name: "1. Holes 3.18 mm - drill 10 mm deep", bit: "1/8 in end mill", toolNumber: 3 });
    expect(decodeC2d(sheet.file).toolpaths[0]).toMatchObject({ type: "drilling_toolpath", toolDiameter: 3.175, depth: 10, toolNumber: String(toolNumber(shop, shop.tools[2])) });
    expect(sheet.check.ready).toBe(true);
  });

  it("a bit with no feeds chart is refused, not guessed", () => {
    const five = (s: Shop) => {
      s.tools.push({ id: "five", name: "5 mm end mill", type: "endmill", diameter: 5 * MM, flutes: 2, shank: null, cuttingLength: 0.02, upcut: null, upcutTol: null });
      s.jobs.tools.hole = "five";
    };
    expect(why(make({ shop: five }).res)).toEqual(["DRILL_D5MM_13MM: feeds for 5 mm end mill could not be worked out (CNC setup > Feeds)."]);
  });

  it("an opening is a contour on the inside, through, before the score", () => {
    const sheet = ok(make({ features: { "1": feat({ cutouts: [rect(0.2, 0.1, 0.4, 0.3)] }) } }).res);
    expect(sheet.steps.map((s) => s.name)).toEqual(["1. Openings - inside, through 18.5 mm", "2. Score the outlines - outside, 1.5 mm deep", "3. OFF - Outlines - outside, through 18.5 mm"]);
    expect(decodeC2d(sheet.file).toolpaths[0]).toMatchObject({ type: "contour", offsetDir: -1, depth: 18.5 });
    expect(sheet.check.ready).toBe(true);
  });

  it("an opening is told to the run sheet with its part and its box in the file's mm; a sheet with none says nothing", () => {
    const sheet = ok(make({ features: { "1": feat({ cutouts: [rect(0.2, 0.1, 0.4, 0.3)] }) } }).res);
    // By hand: the side lies 20 mm in from the left and 20 mm from the far edge, 700 long and 400 wide, so its near edge is
    // 1220 - 20 - 400 = 800 mm from 0,0. The opening is 200 to 400 mm along it, and 100 to 300 mm in from its far edge:
    // 1200 - 300 = 900 to 1200 - 100 = 1100 mm.
    expect(sheet.openings).toHaveLength(1);
    expect(sheet.openings![0].tag).toBe("1");
    [220, 900, 420, 1100].forEach((v, i) => expect(sheet.openings![0].box[i]).toBeCloseTo(v, 3));
    // The same box, read back out of the file itself: the one shape on the opening's layer.
    const m = decodeC2d(sheet.file);
    const layer = m.layers.find((l) => l.name.split("__")[0] === "CUTOUT_THRU")!;
    const pts = m.shapes.filter((x) => x.layerName === layer.name).flatMap((x) => x.points);
    expect([Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))].map((v) => Number(v.toFixed(3)))).toEqual(sheet.openings![0].box.map((v) => Number(v.toFixed(3))));
    // It holds no tab: nothing but the person keeps its middle still.
    expect(ok(make({ finish: false, hold: "tabs", features: { "1": feat({ cutouts: [rect(0.2, 0.1, 0.4, 0.3)] }) } }).res).tabs!.tabs.every((t) => !(t.at[0] > 220 && t.at[0] < 420 && t.at[1] > 900 && t.at[1] < 1100))).toBe(true);
    expect("openings" in ok(make().res)).toBe(false);
  });

  it("a notched part's notches are pocketed through, after the dados", () => {
    const notched = feat({ profile: [[0, 0], [0.7, 0], [0.7, 0.4], [0.05, 0.4], [0.05, 0.38], [0, 0.38]] });
    const sheet = ok(make({ features: { "1": notched } }).res);
    expect(sheet.steps.map((s) => s.name)).toEqual(["1. Notches - pocket through, 18.5 mm", "2. Score the outlines - outside, 1.5 mm deep", "3. OFF - Outlines - outside, through 18.5 mm"]);
  });
});

describe("the outline when the router cuts it (Finish on the saw off)", () => {
  it("is on, last, a Cutout through the sheet, when the parts are held by tape, screws or vacuum", () => {
    const sheet = ok(make({ finish: false, hold: "other" }).res);
    expect(sheet.steps.map((s) => [s.name, s.enabled])).toEqual([
      ["1. Holes 5 mm - pocket 13 mm deep", true],
      ["2. Dados and grooves - pocket 6 mm deep", true],
      ["3. Outlines - outside, through 18.5 mm", true],
    ]);
    expect(sheet.groups).toEqual(["1 - 1/8 in end mill", "2 - CHANGE BIT - 1/4 in down-cut"]);
    expect(decodeC2d(sheet.file).toolpaths[2]).toMatchObject({ type: "cutout", enabled: true, depth: 18.5, breakThrough: 0.5, ignoreTabs: true });
    expect(sheet.check).toMatchObject({ ready: true, warnings: [] });
  });

  it("is a Contour outside that leaves tabs, when the parts are held by tabs", () => {
    const { res } = make({ finish: false, hold: "tabs" });
    const sheet = ok(res);
    const m = decodeC2d(sheet.file);
    expect(sheet.steps.map((s) => s.name)).toEqual(["1. Holes 5 mm - pocket 13 mm deep", "2. Dados and grooves - pocket 6 mm deep", "3. Outlines - outside, through 18.5 mm, tabs 3 mm thick"]);
    // Carbide Create measures a Contour's tabs from the bottom of the cut, 0.5 mm past the sheet.
    expect(m.toolpaths[2]).toMatchObject({ type: "contour", offsetDir: 1, enabled: true, depth: 18.5, ignoreTabs: false, tabHeight: 3.5, tabWidth: 12 });
    const outlines = m.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU"));
    expect(outlines.map((s) => s.tabs >= 4)).toEqual([true, true]);
    expect(sheet.tabs!.tabs).toHaveLength(outlines.reduce((n, s) => n + s.tabs, 0));
    // Nothing else on the sheet has any, and every other toolpath goes on ignoring them.
    expect(m.shapes.filter((s) => !outlines.includes(s)).every((s) => s.tabs === 0)).toBe(true);
    expect(sheet.check).toMatchObject({ ready: true, warnings: [] });
  });

  it("finished on the saw, or held another way, the file has no tabs", () => {
    for (const o of [{ finish: true, hold: "tabs" }, { finish: false, hold: "other" }] as const) {
      const sheet = ok(make(o).res);
      const m = decodeC2d(sheet.file);
      expect(sheet.tabs).toBeUndefined();
      expect([m.shapes.some((s) => s.tabs > 0), m.toolpaths[m.toolpaths.length - 1].type]).toEqual([false, "cutout"]);
    }
  });

  it("the time on screen counts four tabs a part without placing them, near the file's own", () => {
    const time = (o: Setup) => {
      const { res, input } = make(o);
      const [about, bare] = [sheetTime(input), sheetTime(input, false)];
      if (!about.ok || !bare.ok) throw new Error("not timed");
      return { about: about.time.total, bare: bare.time.total, file: ok(res).time.total, tabs: ok(res).tabs?.tabs.length ?? 0 };
    };
    const t = time({ finish: false, hold: "tabs" });
    const each = (t.file - t.bare) / t.tabs;
    expect(each).toBeGreaterThan(0);
    expect((t.about - t.bare) / each).toBeCloseTo(2 * 4, 6);
    // Held another way, or finished on the saw, there are none to count.
    for (const o of [{ finish: false, hold: "other" }, { finish: true, hold: "tabs" }] as const) {
      const r = time(o);
      expect([r.about, r.bare]).toEqual([r.file, r.file]);
    }
  });

  it("is refused, by the part's tag, when a part has no room for tabs", () => {
    const tiny = part("2", "Cleat", 0.02, 0.45, 0.03, 0.03);
    const r = make({ finish: false, hold: "tabs", parts: [parts()[0], tiny] }).res;
    expect(why(r)).toEqual(["PROFILE_THRU: 2 Cleat: no room for enough tabs clear of its corners, its cuts and the next part. Hold this sheet with tape, screws or vacuum (Project setup > Router > Parts held by)."]);
  });

  it("the tabs are as thick as the bit and the sheet allow, or the bit is refused", () => {
    expect(tabWood(11.5, { name: "8 mm", type: "compression", upcut: 9.525 * MM, upcutTol: 1 * MM })).toEqual({ why: expect.stringContaining("0.9 mm thick") });
    expect(tabWood(11.91, { name: "8 mm", type: "compression", upcut: 9.525 * MM, upcutTol: 1 * MM })).toEqual({ wood: 1.33, chips: false });
    expect(tabWood(18.26, { name: "8 mm", type: "compression", upcut: 9.525 * MM, upcutTol: 1 * MM })).toEqual({ wood: 3, chips: false });
    expect(tabWood(5.56, { name: "1/4 in", type: "compression", upcut: 5 * MM, upcutTol: 0.5 * MM })).toEqual({ wood: 1.5, chips: true });
    expect(tabWood(5.56, { name: "1/4 in", type: "downcut", upcut: null, upcutTol: null })).toEqual({ wood: 2.78, chips: false });
    expect(tabWood(2, { name: "1/4 in", type: "downcut", upcut: null, upcutTol: null })).toEqual({ why: expect.any(String) });
  });

  it("is refused for parts held by a skin, which Sawhorse cannot write", () => {
    expect(why(make({ finish: false, hold: "skin" }).res)).toEqual(["PROFILE_THRU: you hold the parts with a skin, and Sawhorse does not know how thick. Turn on Nesting > Finish on the saw, or use the DXF for this sheet."]);
  });
});

describe("refused, with the reason, and no file", () => {
  it("no profile bit: nothing can score or cut the outlines", () => {
    const w = why(make({ shop: (s) => (s.profileTool = null) }).res);
    expect(w).toEqual(["SCORE_1.5MM: no profile bit is chosen (CNC setup > Bits > Outlines)."]);
  });

  it("a layer with no bit, or a bit that does not fit", () => {
    expect(why(make({ shop: (s) => (s.jobs.tools.hole = null) }).res)).toEqual(["DRILL_D5MM_13MM: no bit is set for holes (CNC setup > Bits > Which bit cuts what)."]);
    const w = why(make({ shop: (s) => (s.jobs.tools.hole = "seed-downcut") }).res);
    expect(w[0]).toMatch(/^DRILL_D5MM_13MM: 1\/4 in down-cut does not fit its narrowest shape, 5 mm/);
  });

  it("a cut the feeds calculator says to stop for", () => {
    const upcut = (s: Shop) => {
      s.tools.push({ id: "up", name: "1/4 in up-cut", type: "upcut", diameter: 0.00635, flutes: 2, shank: null, cuttingLength: 0.02, upcut: null, upcutTol: null });
      s.jobs.tools.pocket = "up";
    };
    const w = why(make({ shop: upcut }).res);
    expect(w.some((x) => /^POCKET_6MM: Never use an up-cut bit on a finished face/.test(x))).toBe(true);
  });

  it("a bit with no flute count", () => {
    const w = why(make({ shop: (s) => (s.tools.find((t) => t.id === "seed-endmill")!.flutes = null) }).res);
    expect(w).toContain("DRILL_D5MM_13MM: count 1/8 in end mill's flutes (CNC setup > Bits).");
  });

  it("cuts in the other face", () => {
    const flip = feat({ flip: { pockets: [pocket(rect(0.1, 0.05, 0.1184, 0.3), 6 * MM)], drills: [] } });
    expect(why(make({ features: { "1": flip } }).res)).toEqual(["FLIP_POCKET_6MM: cuts in the other face need a second setup, which Sawhorse does not write yet. Use the DXF for this sheet."]);
  });

  it("a track saw sheet", () => {
    const n = nesting(parts(), true);
    n.pieces[0].saw = true;
    const shop = defaultShop();
    const r = sheetC2d({ n, index: 0, sheet: {} as never, dxf: "", shop, options: { hold: "skin", through: 0.5, chips: false } });
    expect(why(r)).toEqual(["This sheet is cut on the track saw: it has no CNC file."]);
  });
});

describe("an outline that could not be set up on a sheet finished on the saw", () => {
  it("is left out, not a refusal: it is off there anyway", () => {
    // A compression bit on a 6 mm sheet: its profile is a 'stop' (the up-cut tip is deeper than the sheet).
    const n = nesting([part("8", "Back", 0.02, 0.02, 0.5, 0.6, 6 * MM)], true);
    n.pieces[0].thickness = 6 * MM;
    const shop = { ...defaultShop(), profileTool: "seed-compression" };
    const measured: MeasuredNest = { features: new Map(), skipped: [], flipped: [] };
    const sheets = jobSheets(n, measured, shop, "half_mm", "Kitchen", () => null);
    const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
    const sheet = ok(sheetC2d({ n, index: 0, sheet: sheets[0], dxf, shop, options: { hold: "skin", through: 0.5, chips: true } }));
    expect(sheet.steps.map((s) => [s.name, s.bit])).toEqual([["1. Score the outlines - outside, 1.5 mm deep", "1/4 in down-cut"]]);
    expect(sheet.check.ready).toBe(true);
  });
});

describe("project setup's bits: the compression bit on the outlines and dados, a 1/8 in down-cut for the rest", () => {
  const IN = 0.0254;
  const setup = { ...defaultSetup(), ...defaultBits("router"), thickness: { carcass: 18 * MM, box: null, back: null } };
  // The bits as project setup has them (measured: src/cam/project.ts); the score typed in Nesting.
  const bits = (s: Shop) => {
    Object.assign(s, applyToShop(s, setup));
    s.jobs = { ...s.jobs, scoreWithProfile: false };
  };
  const scoring = (s: Shop) => Object.assign(s, applyToShop(s, setup));
  const on = ok(make({ finish: true, hold: "other", shop: bits, scoreDepth: IN / 16 }).res);
  const off = ok(make({ finish: false, hold: "other", shop: bits, scoreDepth: IN / 16 }).res);

  it("finished on the saw: the score goes to the down-cut bit, not the compression bit's up-cut tip, with one bit change", () => {
    const score = on.steps.find((s) => s.layer.startsWith("SCORE_"))!;
    expect(score.bit).toMatch(/1\/8 in down-cut/);
    expect(on.steps.filter((s) => s.changeBit)).toHaveLength(1);
    expect(on.steps.find((s) => s.what === "Dados and grooves")!.bit).toMatch(/compression/);
  });

  it("a 1/16 in score is one pass of the 1/8 in bit, not two for the layer name's rounding (SCORE_1.59MM, a 1.5875 mm pass)", () => {
    const score = on.steps.find((s) => s.layer.startsWith("SCORE_"))!;
    expect(score.layer.split("__")[0]).toBe("SCORE_1.59MM");
    expect(score.passDepth).toBe(1.59);
  });

  it("what finishing on the saw saves is the difference between the two files", () => {
    expect(off.time.sawSaves!).toBeCloseTo(off.time.total - on.time.total, 3);
    expect(on.time.sawSaves).toBeNull();
  });

  describe("score with the outline bit (project setup turns it on for a compression bit with its up-cut length)", () => {
    const first = ok(make({ finish: true, hold: "other", shop: scoring, scoreDepth: IN / 16 }).res);
    const full = ok(make({ finish: false, hold: "other", shop: scoring, scoreDepth: IN / 16 }).res);

    it("an 18 mm sheet is scored by the compression bit's first pass: 5.55 mm, past its 5 mm up-cut part and the 0.5 mm it may be off, in one pass", () => {
      const score = first.steps.find((s) => s.layer.startsWith("SCORE_"))!;
      expect(score.layer.split("__")[0]).toBe("SCORE_5.55MM");
      expect(score.bit).toMatch(/1\/4 in compression/);
      expect(score.passDepth).toBeGreaterThanOrEqual(5.55);
      expect(score.passDepth).toBeLessThanOrEqual(6.35);
      expect(first.check.problems).toEqual([]);
    });

    it("is quicker than the 1/8 in bit's 1/16 in score, and the saving said on the full file is the difference", () => {
      const time = (r: typeof first) => r.steps.find((s) => s.layer.startsWith("SCORE_"))!.minutes;
      expect(time(first)).toBeLessThan(time(on));
      expect(full.time.sawSaves!).toBeCloseTo(full.time.total - first.time.total, 3);
    });
  });
});

describe("a hole at least twice the dado bit across goes to the dado bit", () => {
  const CUPS = feat({ pockets: SIDE.pockets, drills: [...SIDE.drills, hole(0.5, 0.1, 35 * MM, 13 * MM), hole(0.5, 0.3, 35 * MM, 13 * MM), hole(0.6, 0.2, 8 * MM, 13 * MM), hole(0.6, 0.3, 12.7 * MM, 4 * MM)] });
  const setup = { ...defaultSetup(), ...defaultBits("router") };
  const sheet = ok(make({ finish: true, hold: "other", features: { "1": CUPS }, shop: (s) => Object.assign(s, applyToShop(s, setup)) }).res);
  const step = (what: string) => sheet.steps.find((s) => s.what === what)!;

  it("35 mm hinge cups 13 mm deep: the 1/4 in compression bit in 3 passes, with the dados, and still one bit change", () => {
    expect(step("Holes 35 mm").bit).toMatch(/1\/4 in compression/);
    expect(Math.ceil(13 / step("Holes 35 mm").passDepth - 1e-9)).toBe(3);
    expect(sheet.steps.filter((s) => s.changeBit)).toHaveLength(1);
    expect(sheet.check.problems).toEqual([]);
  });

  it("5 and 8 mm holes stay with the 1/8 in bit, and so does a wide hole no deeper than the compression bit's up-cut part", () => {
    for (const what of ["Holes 5 mm", "Holes 8 mm", "Holes 12.7 mm"]) expect(step(what).bit, what).toMatch(/1\/8 in down-cut/);
  });
});

describe("the score's depth, sheet by sheet", () => {
  const IN = 0.0254;
  const shop = applyToShop(defaultShop(), { ...defaultSetup(), ...defaultBits("router") });
  const n = { settings: { scoreDepth: IN / 16 } } as Nesting;

  it("the outline bit's first pass on a sheet at least twice that thick, the typed depth on a thinner one or with the option off", () => {
    expect(shop.jobs.scoreWithProfile).toBe(true);
    expect(sheetScoreDepth(n, { thickness: 0.752 * IN }, shop)).toBeCloseTo(0.00555, 9);
    expect(sheetScoreDepth(n, { thickness: 0.5 * IN }, shop)).toBeCloseTo(0.00555, 9);
    expect(sheetScoreDepth(n, { thickness: 0.25 * IN }, shop)).toBe(IN / 16);
    expect(sheetScoreDepth(n, { thickness: 0.752 * IN }, { ...shop, jobs: { ...shop.jobs, scoreWithProfile: false } })).toBe(IN / 16);
  });

  it("the typed depth when the outline bit is not a compression bit, or its up-cut length is not known", () => {
    const blind = { ...shop, tools: shop.tools.map((t) => (t.id === shop.profileTool ? { ...t, upcut: null } : t)) };
    expect(sheetScoreDepth(n, { thickness: 0.752 * IN }, blind)).toBe(IN / 16);
    expect(sheetScoreDepth(n, { thickness: 0.752 * IN }, { ...shop, profileTool: "sharpro-downcut-18" })).toBe(IN / 16);
  });
});

describe("wholePasses", () => {
  it("takes a hair more a pass where that saves a whole pass, and never more than the bit", () => {
    expect(wholePasses(1.5875, 1.59, 3.175)).toBe(1.59);
    // 3/8 in is POCKET_9.53MM: three passes of 3.175 mm stop 0.005 mm short.
    expect(wholePasses(3.175, 9.53, 6.35)).toBe(3.177);
    expect(Math.ceil(9.53 / 3.177 - 1e-9)).toBe(3);
    // Not a hair: left alone.
    expect(wholePasses(3.175, 9.6, 6.35)).toBe(3.175);
    expect(wholePasses(6.35, 18.5, 6.35)).toBe(6.35);
    expect(wholePasses(6.35, 6, 6.35)).toBe(6.35);
    // A pass already the bit's diameter is not made deeper.
    expect(wholePasses(6.35, 6.355, 6.35)).toBe(6.35);
  });
});

describe("the shop's #214E three-pass outline", () => {
  const cut = (on: boolean, patch?: (s: Shop) => void, other?: Setup) => {
    let id = 0;
    const uuid = vi.spyOn(crypto, "randomUUID").mockImplementation(() => `00000000-0000-4000-8000-${String(++id).padStart(12, "0")}`);
    try {
      return make({
        finish: false, hold: "tabs", stock: "47 X by 48 Y in sheet, 3/4 (Plain birch)", thickness: .01830,
        features: { "1": feat({ drills: [hole(.3, .1, .035, .013)] }) },
        shop(s) {
          Object.assign(s, starterShop(defaultShop()));
          s.jobs.birch214 = on;
          patch?.(s);
        },
        ...other,
      });
    } finally {
      uuid.mockRestore();
    }
  };

  it("changes only the outline recipe and keeps the same lap, tabs and cup", () => {
    const old = cut(false), next = cut(true);
    expect(next.dxf).toBe(old.dxf);
    const before = decodeC2d(ok(old.res).file), sheet = ok(next.res), after = decodeC2d(sheet.file);
    expect(before.toolpaths.at(-1)?.passDepth).toBe(10.58);
    expect(after.toolpaths.at(-1)).toMatchObject({ passDepth: 6.35, depth: 18.8, feed: 2126, plunge: 350.52, rpm: 18000 });
    expect(after.toolpaths.slice(0, -1)).toEqual(before.toolpaths.slice(0, -1));
    expect(after.shapes).toEqual(before.shapes);
    expect(readSource(sheet.file).items.filter(i => i.type === "toolpath").at(-1)?.json?.tool).toMatchObject({ overall_length: 75 });
    expect(next.input.sheet.layers.find(l => l.name === "PROFILE_THRU")?.feeds.map(f => f.value).join(" ")).toContain("6.35 mm");
  });

  it("refuses a different speed, bit, holding method or breakthrough", () => {
    expect(why(cut(true, s => { s.rpm = 20000; }).res).join()).toContain("18,000");
    expect(why(cut(true, s => { s.tools.find(t => t.id === s.profileTool)!.flutes = 3; }).res).join()).toContain("#214E");
    expect(why(cut(true, undefined, {hold:"skin"}).res).join()).toContain("tabs");
    expect(why(cut(true, s => { s.tools.find(t => t.id === s.profileTool)!.upcut = .007; }).res).join()).toContain("#214E");
    const { input } = cut(true);
    input.options.through = 1;
    expect(why(sheetC2d(input)).join()).toContain("0.5 mm");
  });

  it("keeps the original bit plan and counts the extra lap", () => {
    const plan = (enabled: boolean) => {
      const { input: { n, shop } } = cut(enabled);
      return planBits({ n, shop, measured: { features: new Map(), skipped: [], flipped: [] }, units: "sixteenth", tabs: true, through: .5 })!;
    };
    const before = plan(false), after = plan(true);
    expect(after.bits).toEqual(before.bits);
    expect(after.minutes).toBeGreaterThan(before.minutes);
  });

  it("leaves other bits and other stock alone", () => {
    for (const options of [{stock:"3/4 (Double-faced)", thickness:.0204}, {thickness:.01845}, {}]) {
      const patch = "thickness" in options ? undefined : (s: Shop) => { s.profileTool = "sharpro-compression-14"; };
      const paths = (on: boolean) => ok(cut(on, patch, options).res).file;
      expect(paths(true)).toEqual(paths(false));
    }
  });
});
