// A sheet's PDF, beside its Carbide Create file: each part drawn where the file cuts it (read back
// out of the sheet's own DXF, the text the .c2d is made from), its tag as the sticker has it, and
// what to do first, the bits, the parts and the toolpaths.
import { describe, expect, it } from "vitest";
import { defaultShop, type Shop } from "../cam/store";
import { readPdf } from "../cutlist/pdf";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { sheetC2d, shapesOf } from "./c2dJob";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import type { BlankFeatures } from "./machine";
import type { MeasuredNest } from "./measure";
import type { RunSheet } from "./runsheet";
import { mapParts, sheetPdf } from "./sheetPdf";
import { cncDxfOptions } from "./tool-layers";

const MM = 0.001;
const part = (tag: string, name: string, x: number, y: number, w: number, l: number): Placement => ({ row: 0, copy: 1, tag, name, item: { node: Number(tag.replace(/\D/g, "")) }, x, y, dx: l, dy: w, turned: false, grain: "length", size: [18 * MM, w, l] });
const piece = (placements: Placement[]): StockPiece => ({ index: 16, group: 0, seq: 1, count: 1, stock: "1220 x 1220 sheet, 18 mm", kind: "sheet", material: "Cabinet plywood", length: 1.22, width: 1.22, thickness: 18 * MM, grain: "length", trim: 0.012, kerf: 0.01, usable: [0.012, 0.012, 1.208, 1.208], placements, cuts: [], guillotine: false, parts_area: 0, stock_area: 0, waste_area: 0, efficiency: 0.5 });
const nesting = (pieces: StockPiece[]): Nesting => ({
  algorithm: "maxrects",
  settings: { algorithm: "maxrects", kerf: 0.01, trim: 0.012 } as Nesting["settings"],
  visible_only: false,
  library: { stocks: [], settings: {} } as unknown as Nesting["library"],
  pieces,
  unplaced: [],
  totals: { sheets: pieces.length, boards: 0, parts_in: 0, placed: 0, unplaced: 0, parts_area: 0, stock_area: 0, efficiency: 0, groups: [], by_nominal: [] },
  hash: "h",
});
const circle = (u: number, v: number, d: number): [number, number][] => Array.from({ length: 16 }, (_, k) => [u + (d / 2) * Math.cos((k * Math.PI) / 8), v + (d / 2) * Math.sin((k * Math.PI) / 8)]);
const SIDE: BlankFeatures = { profile: null, cutouts: [], pockets: [{ loop: [[0.1, 0.05], [0.1184, 0.05], [0.1184, 0.3], [0.1, 0.3]], depth: 6 * MM }], drills: [{ loop: circle(0.3, 0.1, 5 * MM), depth: 13 * MM, center: [0.3, 0.1], diameter: 5 * MM, through: false }], flip: { pockets: [], drills: [] }, skipped: false };
const owner = (q: Placement) => (q.tag === "3" ? "Wall 2" : "Base 1");

/** A crowded sheet: 30 drawer parts, 6 across and 5 deep. */
function crowded(shop: Shop = { ...defaultShop(), profileTool: "seed-downcut" }) {
  const sheet = piece(Array.from({ length: 30 }, (_, k) => part(`${100 + k}`, `Drawer side ${k + 1}`, 0.02 + (k % 6) * 0.2, 0.02 + Math.floor(k / 6) * 0.24, 0.2, 0.18)));
  const all = nesting([sheet]);
  const sheets = jobSheets(all, null, shop, "half_mm", "Kitchen", () => "C1 · Drawers", () => null);
  const dxf = nestingDxf(all, "lwpolyline", undefined, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
  const res = sheetC2d({ n: all, index: 0, sheet: sheets[0], dxf, shop, edges: () => ({ left: "end", right: "end", top: "hidden", bottom: "seen" }), options: { hold: "tabs", through: 0.5, chips: true } });
  if (!res.ok) throw new Error(res.why.join(" | "));
  return { all, run: { piece: sheet, job: sheets[0], c2d: res.sheet } as RunSheet };
}

/** Parts placed so no two are alike in x, y, width or length: a turned or flipped map shows. */
function made(shop: Shop = { ...defaultShop(), profileTool: "seed-downcut" }) {
  const sheet = piece([part("1", "Left side", 0.02, 0.02, 0.4, 0.7), part("2", "Rail", 0.03, 0.47, 0.1, 0.6), part("3", "Shelf", 0.76, 0.05, 0.35, 0.42), part("12b", "Cleat", 0.8, 0.9, 0.08, 0.3)]);
  const all = nesting([sheet]);
  const measured: MeasuredNest = { features: new Map([["1", SIDE]]), skipped: [], flipped: [] };
  const sheets = jobSheets(all, measured, shop, "half_mm", "Kitchen", owner, () => null);
  const dxf = nestingDxf(all, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
  const res = sheetC2d({ n: all, index: 0, sheet: sheets[0], dxf, shop, edges: () => ({ left: "end", right: "end", top: "hidden", bottom: "seen" }), options: { hold: "tabs", through: 0.5, chips: true } });
  if (!res.ok) throw new Error(res.why.join(" | "));
  const run: RunSheet = { piece: sheet, job: sheets[0], c2d: res.sheet };
  return { all, run, dxf };
}

const box = (pts: readonly (readonly [number, number])[]) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

describe("a sheet's PDF", () => {
  const { all, run, dxf } = made();

  it("draws each part where the sheet's file cuts it, 0,0 at the lower left", () => {
    // Worked out a second way: the outlines the file is made from, read out of its DXF.
    const outlines = shapesOf(dxf, []).filter((s) => s.layer.split("__")[0] === "PROFILE_THRU" && s.kind === "poly").map((s) => box((s as { points: [number, number][] }).points));
    const drawn = mapParts(run).map((p) => [p.x, p.y, p.x + p.w, p.y + p.h]);
    expect(outlines).toHaveLength(drawn.length);
    const key = (b: number[]) => b.map((v) => v.toFixed(2)).join(",");
    expect(drawn.map(key).sort()).toEqual(outlines.map(key).sort());
    // By hand: the rail lies 0.47 m from the far edge and 0.1 m wide, so its near edge is 1.22 - 0.57 = 0.65 m from you.
    expect(mapParts(run).find((p) => p.tag === "2")).toEqual({ tag: "2", x: 30, y: expect.closeTo(650, 6), w: 600, h: expect.closeTo(100, 6) });
  });

  it("puts every tab on its own part's outline", () => {
    const parts = new Map(mapParts(run).map((p) => [p.tag, p]));
    expect(run.c2d.tabs?.tabs.length).toBeGreaterThan(0);
    for (const t of run.c2d.tabs!.tabs) {
      const p = parts.get(t.tag)!;
      // Within the bit's width of an edge, and between that edge's ends.
      const edge = Math.min(Math.abs(t.at[0] - p.x), Math.abs(t.at[0] - p.x - p.w), Math.abs(t.at[1] - p.y), Math.abs(t.at[1] - p.y - p.h));
      expect(edge, `${t.tag} at ${t.at}`).toBeLessThan(7);
      expect(t.at[0]).toBeGreaterThan(p.x - 7);
      expect(t.at[0]).toBeLessThan(p.x + p.w + 7);
      expect(t.at[1]).toBeGreaterThan(p.y - 7);
      expect(t.at[1]).toBeLessThan(p.y + p.h + 7);
    }
  });

  it("says the step, the file, the bits, every part by its tag and every toolpath", () => {
    const pdf = readPdf(sheetPdf({ run, n: all, units: "half_mm", title: "Kitchen V25", step: 5, of: 83, batch: "4187E52E", labels: true }));
    // A sheet of a few parts is one page.
    expect(pdf.pages).toBe(1);
    const text = pdf.text.flat();
    const all1 = text.join("\n");
    expect(text).toContain("KITCHEN V25  ·  BATCH 4187E52E");
    expect(all1).toContain("STEP 5 OF 83");
    expect(text).toContain(run.c2d.name);
    expect(all1).toContain("Bits: #");
    for (const q of run.piece.placements) expect(text, q.tag).toContain(q.tag);
    for (const s of run.c2d.steps.filter((x) => x.enabled)) expect(all1).toContain(s.name.slice(0, 20));
    expect(all1).toContain("orange: tabs".replace(/^o/, "O"));
    expect(all1).toContain("Double-click Print labels");
    expect(all1).toContain("double-click Mark done");
    // The parts list goes front row first, the order they come off: by hand, each part's near edge
    // from the far edge is 12b 0.9 + 0.08, rail 0.47 + 0.1, side 0.02 + 0.4, shelf 0.05 + 0.35.
    const at = (tag: string) => text.lastIndexOf(tag);
    expect(["12b", "2", "1", "3"].map(at)).toEqual([...["12b", "2", "1", "3"].map(at)].sort((a, b) => a - b));
  });

  it("goes on to a second page for a crowded sheet, every part still listed", () => {
    const c = crowded();
    const pdf = readPdf(sheetPdf({ run: c.run, n: c.all, units: "half_mm", title: "Kitchen", step: 2, of: 9, labels: false }));
    expect(pdf.pages).toBeGreaterThan(1);
    expect(pdf.text[1][0]).toBe(`${c.run.c2d.name} · step 2 of 9 (continued)`);
    const text = pdf.text.flat();
    // Each tag twice: once on the map, once in the list.
    for (const q of c.run.piece.placements) expect(text.filter((t) => t === q.tag), q.tag).toHaveLength(2);
  });

  it("says an opening is cut free and to hold its middle down, and draws it; a sheet with none says nothing of one", () => {
    const shop: Shop = { ...defaultShop(), profileTool: "seed-downcut" };
    const sheet = piece([part("1", "Back", 0.02, 0.02, 0.4, 0.7), part("2", "Rail", 0.03, 0.47, 0.1, 0.6)]);
    const n = nesting([sheet]);
    const back: BlankFeatures = { profile: null, cutouts: [[[0.1, 0.1], [0.6, 0.1], [0.6, 0.3], [0.1, 0.3]]], pockets: [], drills: [], flip: { pockets: [], drills: [] }, skipped: false };
    const measured: MeasuredNest = { features: new Map([["1", back]]), skipped: [], flipped: [] };
    const sheets = jobSheets(n, measured, shop, "half_mm", "Kitchen", owner, () => null);
    const res = sheetC2d({ n, index: 0, sheet: sheets[0], dxf: nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) }), shop, edges: () => ({ left: "end", right: "end", top: "hidden", bottom: "seen" }), options: { hold: "tabs", through: 0.5, chips: true } });
    if (!res.ok) throw new Error(res.why.join(" | "));
    const page = (r: RunSheet) => readPdf(sheetPdf({ run: r, n, units: "half_mm", title: "Kitchen", step: 1, of: 1, labels: false })).text.flat().join("\n");
    const text = page({ piece: sheet, job: sheets[0], c2d: res.sheet });
    expect(text).toContain("The opening in 1 is cut free, with no tabs: its middle, 500 × 200 mm, is waste. Screw or tape that middle down");
    expect(text).toContain("OPENING: CUT FREE, NO TABS");
    expect(text).toContain("dashed: an opening, its middle is waste");
    // The opening lies inside its part on the map: by hand, 120 to 620 mm across and 900 to 1100 mm from 0,0.
    const part1 = mapParts({ piece: sheet, job: sheets[0], c2d: res.sheet }).find((p) => p.tag === "1")!;
    const [x0, y0, x1, y1] = res.sheet.openings![0].box;
    expect([x0 > part1.x, y0 > part1.y, x1 < part1.x + part1.w, y1 < part1.y + part1.h]).toEqual([true, true, true, true]);
    // The page of a sheet with no opening: not a word of one, and the same bytes whether the list is absent or empty.
    expect(page(run)).not.toMatch(/opening/i);
    const bytes = (r: RunSheet) => Buffer.from(sheetPdf({ run: r, n: all, units: "half_mm", title: "Kitchen", step: 1, of: 1, labels: false })).toString("latin1");
    expect(bytes(run)).toBe(bytes({ ...run, c2d: { ...run.c2d } }));
  });

  it("leaves Print labels out when the folder has no stickers", () => {
    const text = readPdf(sheetPdf({ run, n: all, units: "half_mm", title: "Kitchen", step: 1, of: 1, labels: false })).text.flat().join("\n");
    expect(text).not.toContain("Print labels");
    expect(text).not.toContain("BATCH");
    expect(text).toContain("double-click Mark done");
  });
});
