// The run sheet for a sheet whose Carbide Create file is already set up: what to check, the
// toolpaths in the file's order with each bit change, where to stop, the map of the sheet, the
// parts to label, and every part by cabinet.
import { describe, expect, it } from "vitest";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { defaultShop, type Shop } from "../cam/store";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { sheetC2d } from "./c2dJob";
import { THICKNESS_TOLERANCE } from "./cnc";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import type { BlankFeatures } from "./machine";
import type { MeasuredNest } from "./measure";
import { openingText, runSheetsText, runSheetText, sheetMap, type RunSheet } from "./runsheet";
import { cncDxfOptions } from "./tool-layers";

/** A tick box line as the run sheet prints it: the count and the minutes at the right edge. */
function tick(text: string, count: string, step: { minutes: number }): string {
  const right = `${count}, ${step.minutes < 1 ? "<1" : Math.round(step.minutes)} min`;
  return `${text}${" ".repeat(Math.max(1, 80 - text.length - right.length))}${right}`;
}

const MM = 0.001;
const part = (tag: string, name: string, x: number, y: number, w: number, l: number): Placement => ({ row: 0, copy: 1, tag, name, item: { node: Number(tag) }, x, y, dx: l, dy: w, turned: false, grain: "length", size: [18 * MM, w, l] });
const piece = (placements: Placement[], extra: Partial<StockPiece> = {}): StockPiece => ({ index: 1, group: 0, seq: 1, count: 1, stock: "1220 x 1220 sheet, 18 mm", kind: "sheet", material: "Cabinet plywood", length: 1.22, width: 1.22, thickness: 18 * MM, grain: "length", trim: 0.012, kerf: 0.01, usable: [0.012, 0.012, 1.208, 1.208], placements, cuts: [], guillotine: false, parts_area: 0, stock_area: 0, waste_area: 0, efficiency: 0.5, ...extra });
const nesting = (pieces: StockPiece[], finish: boolean): Nesting => ({
  algorithm: "maxrects",
  settings: { algorithm: "maxrects", kerf: 0.01, trim: 0.012, ...(finish ? { finishSaw: true, scoreDepth: 0.0015 } : {}) } as Nesting["settings"],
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

function made(finish: boolean, hold?: "tabs", shop: Shop = { ...defaultShop(), profileTool: "seed-downcut" }, thickness = 18 * MM) {
  const sheet = piece([part("1", "Left side", 0.02, 0.02, 0.4, 0.7), part("2", "Rail", 0.02, 0.45, 0.1, 0.6), part("3", "Shelf", 0.74, 0.02, 0.4, 0.4)], { thickness });
  const saw = piece([part("4", "Tall side", 0, 0, 0.5, 2.2)], { index: 2, saw: true, length: 2.44 });
  const all = nesting([sheet, saw], finish);
  const measured: MeasuredNest = { features: new Map([["1", SIDE]]), skipped: [], flipped: [] };
  const sheets = jobSheets(all, measured, shop, "half_mm", "Kitchen", owner, (q) => (q.tag === "3" ? "front: Band 1" : null));
  const n = { ...all, pieces: [sheet] };
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
  const res = sheetC2d({ n, index: 0, sheet: sheets[0], dxf, shop, edges: (q) => (q.name === "Left side" ? { left: "end", right: "end", top: "hidden", bottom: "seen" } : { left: "shows", right: "shows", top: "shows", bottom: "shows" }), options: { hold: hold ?? (finish ? "skin" : "other"), through: 0.5, chips: true } });
  if (!res.ok) throw new Error(res.why.join(" | "));
  const run: RunSheet = { piece: sheet, job: sheets[0], c2d: res.sheet };
  return { all, run };
}

describe("a sheet's page, finished on the saw", () => {
  const { all, run } = made(true);
  const lines = runSheetText(run, all, "half_mm");
  const text = lines.join("\n");

  it("opens with the sheet, its stock and its file", () => {
    expect(lines.slice(0, 5)).toEqual(["=".repeat(80), "1. SHEET 1 OF 1", "1220 x 1220 sheet, 18 mm · Cabinet plywood: 1220 × 1220 mm", `File: ${run.c2d.name}`, "=".repeat(80)]);
  });

  it("says what to check first: the thickness the file is set to, the zero, the simulation", () => {
    expect(text).toContain("  [ ] Measure the thickness at four spots; the file is set to 18 mm. A spot over");
    expect(text).toContain("  [ ] Zero X and Y at the sheet's lower-left corner, Z on the top of the sheet.");
    expect(text).toContain("  [ ] Open the file in Carbide Create, watch the simulation, and save it there");
    expect(text).not.toContain("show face DOWN");
  });

  it("lists the toolpaths under their bit, with the bit change, the dial and the feeds, then stops for the saw", () => {
    const at = lines.indexOf("CUTS: already set up in the file, in this order");
    const [endmill, downcut] = [run.c2d.steps[0], run.c2d.steps[1]];
    expect(lines.slice(at + 1, at + 12)).toEqual([
      `  LOAD BIT 3: 1/8 in end mill - router dial ${endmill.dial} (${endmill.rpm.toLocaleString("en-US")} RPM)`,
      `        feed ${Math.round(endmill.feed).toLocaleString("en-US")} mm/min, plunge ${Math.round(endmill.plunge)}, ${Number(endmill.passDepth.toFixed(2))} mm a pass`,
      tick("  [ ] 1. Holes 5 mm - pocket 13 mm deep", "1 hole", run.c2d.steps[0]),
      `  CHANGE TO BIT 2: 1/4 in down-cut - router dial ${downcut.dial} (${downcut.rpm.toLocaleString("en-US")} RPM)`,
      `        feed ${Math.round(downcut.feed).toLocaleString("en-US")} mm/min, plunge ${Math.round(downcut.plunge)}, ${Number(downcut.passDepth.toFixed(2))} mm a pass`,
      tick("  [ ] 2. Dados and grooves - pocket 6 mm deep", "1 cut", run.c2d.steps[1]),
      tick("  [ ] 3. Score the outlines - outside, 1.5 mm deep", "3 parts", run.c2d.steps[2]),
      "",
      "  STOP: the router is done. Finish on the saw.",
      "  Lay the track's edge on the part side of each score line.",
      '  "4. OFF - Outlines - outside, through 18.5 mm" is in the file switched off:',
    ]);
    expect(text).not.toContain("Check: PROFILE_THRU");
  });

  it("lists the parts to label from the front row, left to right, with size, cabinet and banding", () => {
    const at = lines.indexOf("PARTS (3): label each as it comes off, front row first, left to right");
    expect(lines.slice(at + 1, at + 5)).toEqual([
      "  [ ] 2  Rail  (Base 1)                                        100 × 600 × 18 mm",
      "  [ ] 1  Left side  (Base 1)                                   400 × 700 × 18 mm",
      "  [ ] 3  Shelf  (Wall 2)                                       400 × 400 × 18 mm",
      "        Edge band: front: Band 1",
    ]);
  });

  it("keeps every line but the file's name to 80 columns", () => {
    expect(lines.filter((l) => l.length > 80 && !l.startsWith("File: "))).toEqual([]);
  });
});

describe("a sheet's page with holding tabs", () => {
  const { all, run } = made(false, "tabs");
  const lines = runSheetText(run, all, "half_mm");
  const text = lines.map((l) => l.trim()).join(" ");
  const tabs = run.c2d.tabs!.tabs;

  it("says how many and how big, what to clamp, and how to take them off flush", () => {
    expect(text).toContain(`TABS: ${tabs.length}, each 12 mm wide and 3 mm thick at the bottom of the sheet (T on the map)`);
    expect(text).toContain("[ ] Screw or clamp the wide waste too, not only the thin strip along the sheet's edge.");
    expect(text).toContain("turn the part over, tabs up, the router's base flat on it");
    expect(text).toContain("! Doors and fronts show all round, and the tabs are on the front, the face that was down: tape it along the edge before you saw and trim. 2 Rail, 3 Shelf.");
    expect(lines.filter((l) => l.length > 80 && !l.startsWith("File: "))).toEqual([]);
  });

  it("marks each on the map where it is on the sheet", () => {
    const map = sheetMap(run.piece, tabs);
    const rows = map.length - 2;
    for (const { at: [x, y] } of tabs) expect(map[Math.round(((1220 - y) / 1220) * rows)][2 + Math.round((x / 1220) * 48)]).toBe("T");
    expect(sheetMap(run.piece).join("")).not.toContain("T");
  });

  it("says nothing of tabs when the parts are held another way", () => {
    expect(runSheetText(made(false).run, made(false).all, "half_mm").join("\n")).not.toMatch(/tab/i);
  });
});

describe("a pass deeper than the bit is wide", () => {
  const spindle = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });
  // The thickest it still cuts: 3/4 in sheets get the 1/4 in bit.
  const HALF = 14 * MM;
  it("the 8 mm compression bit's is to be left as it is, said once under the bit, and no line says to lower it", () => {
    const { all, run } = made(false, undefined, spindle, HALF);
    const lines = runSheetText(run, all, "half_mm");
    const at = lines.findIndex((l) => /#214 8 mm compression/.test(l));
    expect(lines.slice(at + 1, at + 4)).toEqual([
      expect.stringMatching(/^ {8}feed 2,126 mm\/min, plunge \S+, 10\.58 mm a pass$/),
      "        Leave the 10.58 mm a pass: it has to reach past this bit's up-cut tip,",
      "        or the top face chips.",
    ]);
    const text = lines.join("\n");
    expect(text.split("Leave the ").length).toBe(2);
    expect(text).not.toMatch(/Set depth per pass|snap the bit/);
    expect(run.c2d.check.ready).toBe(true);
  });
  it("a tip length somebody typed is not vouched for: no line says to leave the pass, and the warning stays", () => {
    // 12 mm typed for the #214's 3/8 in, or its own 3/8 in with a wider tolerance: the pass is as deep as that says.
    for (const typed of [{ upcut: 12 * MM }, { upcutTol: 3 * MM }]) {
      const shop = { ...spindle, tools: spindle.tools.map((t) => (t.id === "c3d-214-compression-8" ? { ...t, ...typed } : t)) };
      const { all, run } = made(false, undefined, shop, HALF);
      const pass = run.c2d.steps.find((s) => /#214/.test(s.bit))!.passDepth;
      expect(pass).toBeGreaterThan(10.58);
      const text = runSheetText(run, all, "half_mm").join(" ").replace(/\s+/g, " ");
      expect(text).not.toContain("Leave the");
      expect(text).toContain("deeper can snap the bit");
      expect(run.c2d.check.warnings.filter((w) => w.rule === "deep-pass")).toHaveLength(1);
    }
  });
  it("a bit whose pass is no deeper than it is wide has no such line", () => {
    const { all, run } = made(false);
    expect(runSheetText(run, all, "half_mm").join("\n")).not.toContain("Leave the");
  });
});

describe("the thickness line and the first-sheet reminders", () => {
  const { all, run } = made(true);
  const tolMm = `${Number((THICKNESS_TOLERANCE * 1000).toFixed(2))} mm`;
  const flat = (lines: string[]) => lines.map((l) => l.trim()).join(" ").replace(/\[ \] /g, "");

  it("measures at four spots, with the file's thickness and the tolerance from the constant, in mm and in inches", () => {
    for (const [units, thick, tol] of [["half_mm", "18 mm", `${tolMm}`], [{ r: "sixteenth", style: "decimal" }, "18 mm (0.709 in)", `${tolMm} (0.004 in)`]] as const) {
      const lines = runSheetText(run, all, units);
      const at = lines.findIndex((l) => l.startsWith("  [ ] Measure the thickness at four spots;"));
      const item = lines.slice(at, lines.findIndex((l, i) => i > at && l.startsWith("  [ ] ")));
      expect(flat(item)).toBe(`Measure the thickness at four spots; the file is set to ${thick}. A spot over ${tol} off: set the stock's thickness in Sawhorse and save the files again (the joints and through cuts are cut for it).`);
      // Three wrapped rows at most, in millimetres and with the inches added.
      expect(item.length).toBeLessThanOrEqual(3);
    }
    expect(tolMm).toBe("0.1 mm");
  });

  it("puts BEFORE THE FIRST SHEET once, before the list of sheets and the first page, whatever the number of sheets", () => {
    const first = [
      "BEFORE THE FIRST SHEET",
      "  [ ] New lot of plywood: cut the joint ladder first and pick the dado that fits",
      "      (Cabinet panel, 9 · Test cuts).",
      "  [ ] New or resharpened bit: cut the machine check first; its slot is the bit's",
      "      real width (9 · Test cuts).",
      "  [ ] Print the part labels, one per part with its number and cabinet: Nesting's",
      "      PDF, the last pages.",
    ];
    for (const count of [1, 2]) {
      const sheets = Array.from({ length: count }, () => run);
      const text = runSheetsText(sheets, all, "half_mm", "Kitchen", owner);
      expect(text.split("BEFORE THE FIRST SHEET").length).toBe(2);
      const pages = text.split("\n\f\n");
      const head = pages[0].split("\n");
      const at = head.indexOf(first[0]);
      expect(head.slice(at, at + first.length)).toEqual(first);
      expect(at).toBeLessThan(head.findIndex((l) => l.startsWith("  1. Sheet 1 of 1: ")));
      expect(at).toBeGreaterThan(head.findIndex((l) => l.startsWith("Sheet 2 is cut on the track saw")));
      expect(pages.slice(1).join("\n")).not.toContain("BEFORE THE FIRST SHEET");
      expect(first.every((l) => l.length <= 80)).toBe(true);
    }
  });

  it("changes nothing else in the text: the intro, the list of sheets and every page after the thickness line are as before", () => {
    const text = runSheetsText([run, run], all, "half_mm", "Kitchen", owner);
    const [head, ...pages] = text.split("\n\f\n");
    const lines = head.split("\n");
    const at = lines.indexOf("BEFORE THE FIRST SHEET");
    expect(lines.slice(0, at)).toEqual([
      "Kitchen: run sheet for 2 router sheets", "",
      "Each sheet's Carbide Create file has its toolpaths set up: open it, review,",
      "save, cut. The feeds are CNC setup's starting points, not tested on your",
      "machine: watch the first cuts and slow the feed on the controller if the router",
      "labours.", "",
      "Sheet 2 is cut on the track saw: no file. See the PDF and the hand work list.", "",
    ]);
    expect(lines.slice(at + 7)).toEqual(["", `  1. Sheet 1 of 1: ${run.c2d.name}`, `  1. Sheet 1 of 1: ${run.c2d.name}`]);
    // Each page is the sheet's own text, and its checklist below the thickness line is as before.
    expect(pages[0].split("\n")).toEqual(runSheetText(run, all, "half_mm"));
    expect(pages[1].split("\n")).toEqual(runSheetText(run, all, "half_mm"));
    const page = pages[0].split("\n");
    const t = page.findIndex((l) => l.startsWith("  [ ] Measure the thickness"));
    const z = page.findIndex((l) => l.startsWith("  [ ] Zero X and Y"));
    expect(page.slice(0, t)).toEqual([...page.slice(0, 5), "", "BEFORE YOU CUT"]);
    expect(page.slice(z, z + 4)).toEqual([
      "  [ ] Zero X and Y at the sheet's lower-left corner, Z on the top of the sheet.",
      "  [ ] Open the file in Carbide Create, watch the simulation, and save it there",
      "      (that makes its G-code).",
      "  [ ] Screws and clamps only where the map below shows no part.",
    ]);
    expect(pages[2].split("\n").slice(0, 3)).toEqual(["=".repeat(80), "ASSEMBLY: every part by cabinet", "=".repeat(80)]);
  });
});

describe("a sheet with an opening cut through a part", () => {
  // A back 700 x 400 mm, 20 mm in from the left and from the far edge, with an opening 500 x 200 mm in it.
  const back: BlankFeatures = { profile: null, cutouts: [[[0.1, 0.1], [0.6, 0.1], [0.6, 0.3], [0.1, 0.3]]], pockets: [], drills: [], flip: { pockets: [], drills: [] }, skipped: false };
  function opened(features: Map<string, BlankFeatures>) {
    const shop: Shop = { ...defaultShop(), profileTool: "seed-downcut" };
    const sheet = piece([part("1", "Back", 0.02, 0.02, 0.4, 0.7), part("2", "Rail", 0.02, 0.45, 0.1, 0.6)]);
    const n = nesting([sheet], false);
    const measured: MeasuredNest = { features, skipped: [], flipped: [] };
    const sheets = jobSheets(n, measured, shop, "half_mm", "Kitchen", owner, () => null);
    const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(sheets[0]) });
    const res = sheetC2d({ n, index: 0, sheet: sheets[0], dxf, shop, edges: () => ({ left: "end", right: "end", top: "hidden", bottom: "seen" }), options: { hold: "tabs", through: 0.5, chips: true } });
    if (!res.ok) throw new Error(res.why.join(" | "));
    return { n, run: { piece: sheet, job: sheets[0], c2d: res.sheet } as RunSheet };
  }
  const { n, run } = opened(new Map([["1", back]]));
  const lines = runSheetText(run, n, "half_mm");
  const text = lines.map((l) => l.trim()).join(" ");

  it("says before the cut that its middle is cut free with no tabs, how big it is, and to hold it down", () => {
    expect(text).toContain("[ ] Screws and clamps only where the map below shows no part. [ ] The opening in 1 is cut free, with no tabs: its middle, 500 × 200 mm, is waste. Screw or tape that middle down before the cut.");
    expect(lines.indexOf("BEFORE YOU CUT")).toBeLessThan(lines.findIndex((l) => l.includes("The opening in 1")));
    expect(lines.findIndex((l) => l.includes("The opening in 1"))).toBeLessThan(lines.findIndex((l) => l.startsWith("CUTS:")));
    expect(lines.filter((l) => l.length > 80 && !l.startsWith("File: "))).toEqual([]);
  });

  it("draws it on the map as a dotted box inside its part, the tag still in the middle", () => {
    const map = sheetMap(run.piece, [], [], run.c2d.openings);
    // By hand, 48 columns and 24 rows for 1220 mm: the opening is 120 to 620 mm across (columns 5 to 24) and 120 to 320 mm
    // from the far edge (rows 2 to 6); the back's own box is columns 1 to 28, rows 0 to 8, its tag in row 4.
    expect(map[2].slice(2 + 5, 2 + 25)).toBe(".".repeat(20));
    expect(map[6].slice(2 + 5, 2 + 25)).toBe(".".repeat(20));
    expect([map[4][2 + 5], map[4][2 + 24], map[4][2 + 14]]).toEqual([".", ".", "1"]);
    expect(map[3].slice(2 + 6, 2 + 24).trim()).toBe("");
    expect(map[map.length - 1]).toBe("  A dotted box inside a part: an opening. Its middle is waste.");
    expect(lines).toContain("  A dotted box inside a part: an opening. Its middle is waste.");
  });

  it("a sheet with no opening reads exactly as it did: no line, no box, no legend", () => {
    const plain = opened(new Map());
    const was = runSheetText(plain.run, plain.n, "half_mm");
    expect(was.join("\n")).not.toMatch(/opening/i);
    expect(sheetMap(plain.run.piece, [], [], [])).toEqual(sheetMap(plain.run.piece));
    // The sheet with the opening differs from it only by the opening's toolpath, its line, its box and its legend.
    const extra = lines.filter((l) => !was.includes(l));
    expect(extra.filter((l) => !/opening|Openings|Screw or tape that middle down|^  [.| +\-T12]*$|ROUTER TIME|Outlines|min$/i.test(l))).toEqual([]);
  });

  it("an opening in no part's box is still said, without a tag", () => {
    expect(openingText({ tag: null, box: [10, 10, 110, 60] }, "half_mm")).toBe("The opening is cut free, with no tabs: its middle, 100 × 50 mm, is waste. Screw or tape that middle down before the cut.");
    // In inches, across (X) first: 762 mm is 30 in and 508 mm is 20 in.
    expect(openingText({ tag: "142", box: [50, 100, 812, 608] }, "sixteenth")).toBe("The opening in 142 is cut free, with no tabs: its middle, 30 × 20 in, is waste. Screw or tape that middle down before the cut.");
  });
});

describe("the map of the sheet", () => {
  it("draws each part where it lies, far edge on top, with its tag, inside the sheet's dotted edge", () => {
    const p = piece([part("1", "A", 0, 0, 0.61, 0.61), part("22", "B", 0.61, 0.61, 0.61, 0.61)]);
    const map = sheetMap(p);
    expect(map.length).toBe(26);
    expect(map[0]).toBe("  +-----------------------+........................");
    expect(map[6]).toBe("  |           1           |                       .");
    expect(map[12]).toBe("  +-----------------------+-----------------------+");
    expect(map[18]).toBe("  .                       |          22           |");
    expect(map[24]).toBe("  ........................+-----------------------+");
    expect(map[25]).toBe("  0,0: the lower-left corner, toward you on the left");
  });
});

describe("the whole run sheet", () => {
  it("names the files, says the feeds are starting points and which sheets the saw cuts, and ends with every part by cabinet", () => {
    const { all, run } = made(true);
    const text = runSheetsText([run], all, "half_mm", "Kitchen", owner);
    const pages = text.split("\n\f\n");
    expect(pages.length).toBe(3);
    expect(pages[0].split("\n")[0]).toBe("Kitchen: run sheet for 1 router sheet");
    expect(pages[0]).toContain("The feeds are CNC setup's starting points, not tested on your");
    expect(pages[0]).toContain("Sheet 2 is cut on the track saw: no file.");
    expect(pages[0]).toContain(`  1. Sheet 1 of 1: ${run.c2d.name}`);
    expect(pages[2].split("\n")).toEqual([
      "=".repeat(80), "ASSEMBLY: every part by cabinet", "=".repeat(80), "",
      "Base 1 (3 parts)",
      "  [ ] 1  Left side                            sheet 1",
      "  [ ] 2  Rail                                 sheet 1",
      "  [ ] 4  Tall side                            sheet 2 (track saw)",
      "",
      "Wall 2 (1 parts)",
      "  [ ] 3  Shelf                                sheet 1",
      "",
    ]);
  });

  it("with the router cutting the outlines: no stop for the saw, the outline is the last tick box", () => {
    const { all, run } = made(false);
    const text = runSheetText(run, all, "half_mm").join("\n");
    expect(text).toContain(tick("  [ ] 3. Outlines - outside, through 18.5 mm", "3 parts", run.c2d.steps[2]));
    expect(text).not.toContain("STOP: the router is done");
    expect(text).toContain("Narrow parts, hold them down most: 2.");
  });
});
