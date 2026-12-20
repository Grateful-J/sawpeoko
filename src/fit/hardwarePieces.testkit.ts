// Test helper (needs `npm run wasm`): the hardware test pieces and their Carbide Create files.
// Each piece is a part the planner makes for a real cabinet, only small, with butt joints and no
// back so nothing but hardware holes is cut in it. Nested on one piece of scrap with the shop's bits
// for the spindle and tabs, and written by the app's own writer. Not imported by the app.
import { defaults, importOp, materialsFor, normalize, plan, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop } from "../cam/store";
import type { Placement, StockPiece } from "../kernel/types";
import { sheetC2d, type SheetC2d } from "../nesting/c2dJob";
import { partsNest } from "../nesting/cabinetNest.testkit";
import { nestingDxf } from "../nesting/dxf";
import { jobSheets } from "../nesting/jobsheet";
import { lastCheck, leadProblems } from "../nesting/sheetGate";
import { renestPatch } from "../nesting/spacingFix";
import { edgeUses } from "../nesting/tabEdges";
import { cncDxfOptions } from "../nesting/tool-layers";

const IN = 0.0254;
const MM = 0.001;

export interface TestSheet {
  id: "hinges" | "door" | "drawer" | "thin";
  /** The file's name, without ".c2d". */
  file: string;
  /** The scrap's thickness the file is for, and the least size it can be, inches. */
  thick: number;
  scrap: [number, number];
  /** What the real scrap may measure, inches: at the top of it the file still cuts through, and at the
   * bottom, where Z is zeroed on a lower top, what is left of a tab still holds. */
  fits: [number, number];
  /** A probe: a sheet about as thick as the 1/4 in compression bit's up-cut part is long (5 mm, and 0.5 allowed
   * for reading it). The scrap says whether the top face chips. Here 0.3 is allowed; the app's own rule (the
   * outline goes past the bottom of the sheet) comes to the same file. Never a setting of the app. */
  probe?: true;
  /** Laminated on both faces by the dealer: the feeds are laminate-faced birch's, and the door is cut
   * as Project setup's "Dealer laminated both sides of the fronts" cuts it, its cups the full 13 mm. */
  faced?: true;
}
/** The thicknesses the owner typed, 0.72 and 0.21 (2026-12-15) and 0.752, 0.52 and 0.252 (before), and
 * what lies between, so a sheet that measures otherwise still has a file. None at the 0.45 typed for
 * 1/2 in: the planner refuses a drawer of it. The laminated sheet, typed at 0.78, gets a door alone,
 * to spend little of it: the same door as file 1's, so it hangs on that file's side. */
export const SHEETS: TestSheet[] = [
  { id: "hinges", file: "1 hinges - 3-4 scrap 0.720", thick: 0.72, scrap: [16, 16], fits: [0.7, 0.731] },
  { id: "hinges", file: "1 hinges - 3-4 scrap 0.752", thick: 0.752, scrap: [16, 16], fits: [0.732, 0.762] },
  { id: "door", file: "4 door - laminated 0.780", thick: 0.78, scrap: [10, 16], fits: [0.763, 0.794], faced: true },
  { id: "drawer", file: "2 drawer - 1-2 scrap 0.470", thick: 0.47, scrap: [10, 14], fits: [0.465, 0.48] },
  { id: "drawer", file: "2 drawer - 1-2 scrap 0.490", thick: 0.49, scrap: [10, 14], fits: [0.481, 0.5] },
  { id: "drawer", file: "2 drawer - 1-2 scrap 0.520", thick: 0.52, scrap: [10, 14], fits: [0.501, 0.53] },
  { id: "thin", file: "3 thin - 1-4 scrap 0.210", thick: 0.21, scrap: [10, 12], fits: [0.2, 0.218], probe: true },
  { id: "thin", file: "3 thin - 1-4 scrap 0.230", thick: 0.23, scrap: [10, 12], fits: [0.219, 0.24] },
  { id: "thin", file: "3 thin - 1-4 scrap 0.252", thick: 0.252, scrap: [10, 12], fits: [0.241, 0.262] },
];

/** The cabinets the pieces come from: the owner's fronts, pulls and shop sizes, hinge screws marked. */
const own = (): Partial<Sizes> => ({
  ...defaults(false), base: "none", nailers: "none", back: false, dados: false, fastener: "none", band: false, shopStep: IN / 32, hingeMarks: true,
  doorPull: "goldenwarm", drawerPull: "goldenwarm", edgeSetback: 8 * MM, edgeDiameter: 4 * MM, edgeDepth: 4 * MM,
});
/** What the planner calls the sheet of "Dealer laminated both sides of the fronts". */
const FACED = "Double-faced";
/** File 1's cabinet: one door on two hinges. */
const hung: Partial<Sizes> = { layout: "doors", doors: "one", hingeSide: "left", shelves: 1, shelfType: "adjustable", width: 8 * IN, height: 14 * IN, depth: 5 * IN, hingeInset: 3 * IN };
const sizesOf: Record<TestSheet["id"], (t: number) => { sizes: Partial<Sizes>; take: string[] }> = {
  hinges: (t) => ({ sizes: { ...hung, thickness: t, frontThickness: t }, take: ["Door", "Left side"] }),
  // A plain box at the 0.72 the owner typed, the door from the dealer's sheet (project.js dealerStock).
  door: (t) => ({ sizes: { ...hung, thickness: 0.72 * IN, frontThickness: t, doorThickness: t, doorStock: FACED, dealerFronts: true }, take: ["Door"] }),
  drawer: (t) => ({ sizes: { layout: "drawers", drawers: 1, drawerFronts: "equal", runner: 533, width: 10 * IN, height: 8 * IN, depth: 23.25 * IN, drawerThickness: t }, take: ["Drawer back", "Drawer sub-front"] }),
  thin: (t) => ({ sizes: { layout: "drawers", drawers: 1, drawerFronts: "equal", runner: 229, width: 10 * IN, height: 8 * IN, depth: 12 * IN, backThickness: t }, take: ["Drawer bottom"] }),
};

/** A sheet's parts as the planner makes them. */
export function piecesOf(sheet: TestSheet): Part[] {
  const { sizes, take } = sizesOf[sheet.id](sheet.thick * IN);
  const p = plan(normalize({ ...own(), ...sizes } as Record<string, unknown>, false), false);
  if (p.error) throw new Error(`${sheet.file}: ${p.error}`);
  return take.map((name) => {
    const part = p.parts.find((x) => x.name === name);
    if (!part) throw new Error(`${sheet.file}: no ${name}`);
    return { ...part, copies: part.copies.slice(0, 1) };
  });
}

/** A sheet's Carbide Create file, as the app would save it. `asApp`: a probe too is held to the app's own rule. */
export async function testFile(sheet: TestSheet, asApp = false, trial?: { part: Part; quarterProfile: boolean }): Promise<{ piece: StockPiece; made: SheetC2d }> {
  const start = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"),
    ...(trial?.quarterProfile && { profile: "sharpro-compression-14" }), owned: PROJECT_BITS.map((b) => b.id) });
  const bits = sheet.probe && !asApp ? { ...start, tools: start.tools.map((t) => (t.id === "sharpro-compression-14" ? { ...t, upcutTol: 0.3 * MM } : t)) } : start;
  const stock = `Scrap ${sheet.thick}`;
  const shop = sheet.faced ? { ...bits, jobs: { ...bits.jobs, materials: { ...bits.jobs.materials, [stock]: "laminate-bb" as const } } } : bits;
  const bit = profileBit(shop)!;
  const [width, length] = sheet.scrap;
  const { all, n, measured } = await partsNest(sheet.id, importOp(trial ? [trial.part] : piecesOf(sheet), [0, 0, 0], "Hardware test", "Hardware test", materialsFor("", sheet.faced ? FACED : "")), false, { ...renestPatch(bit.diameter, false, 0), mix: true }, {
    name: stock, kind: "sheet", width: width * IN, length: length * IN, thickness: sheet.thick * IN, nominal: null, grain: "none",
  });
  if (n.pieces.length !== 1) throw new Error(`${sheet.file}: ${n.pieces.length} pieces of scrap, not 1: ${JSON.stringify(n.pieces.map((p) => [p.stock, p.thickness, p.width, p.length, p.placements.map((q) => [q.name, q.dx, q.dy])]))}`);
  const piece = n.pieces[0];
  const [job] = jobSheets(all, measured, shop, "sixteenth", "Hardware test", () => null);
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(job) });
  const stops = [...leadProblems(all, "sixteenth", bit), ...lastCheck(n, [{ index: 0, text: dxf }], bit)];
  if (stops.length) throw new Error(`${sheet.file}: ${JSON.stringify(stops)}`);
  const edges = (q: Placement) => edgeUses(q.name, measured.axes?.get(q.tag), IDENTITY);
  const r = sheetC2d({ n, index: 0, sheet: job, dxf, shop, edges, options: { hold: "tabs", through: 0.5, chips: true } });
  if (!r.ok) throw new Error(`${sheet.file}: ${r.why.join(" | ")}`);
  return { piece, made: r.sheet };
}
