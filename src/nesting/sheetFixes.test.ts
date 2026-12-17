import { describe, expect, it } from "vitest";
import { applyToShop, shopSetup, stockPlan, switchHead, type ProjectSetup } from "../cam/project";
import { defaultShop } from "../cam/store";
import { profileBit } from "../cam/shop";
import { sheetPiece, smallNesting } from "./fixture";
import { blankProblem } from "./sheetGate";
import type { StockDef, StockLibrary } from "../kernel/types";
import type { NestProblem } from "./cnc";
import { onSetupSheets, repairSheets, setSheetsLabel } from "./sheetFixes";

const IN = 0.0254;
const sheet = (name: string, length: number, t: number): StockDef => ({ name, kind: "sheet", width: 48 * IN, length: length * IN, thickness: t * IN, nominal: null, grain: "length" });
const lib = (...stocks: StockDef[]) => ({ stocks, defaults: {}, settings: { kerf: IN / 8, trim: 0, algorithm: "guillotine" } }) as StockLibrary;
const drawn = (stock: string, t: number): NestProblem => ({ kind: "thickness", tag: "", name: "", text: "", sheet: { stock, drawn: t * IN } });
const setup = (carcass: number, box: number, back: number): ProjectSetup => ({ ...shopSetup(), thickness: { carcass: carcass * IN, box: box * IN, back: back * IN } });

describe("parts drawn for sheets the file does not have", () => {
  const file = lib(sheet("4 x 8 sheet, 3/4", 96, 23 / 32), sheet("4 x 8 sheet, 1/4", 96, 7 / 32));
  const problems = [drawn("4 x 8 sheet, 3/4", 0.78), drawn("4 x 8 sheet, 1/4", 0.21)];
  it("the owner's first file: Project setup's sheets are the fix", () => {
    expect(onSetupSheets(file, problems, setup(0.78, 0.45, 0.21))).toBe(true);
  });
  it("not when the parts are drawn for neither, or the file has them already", () => {
    expect(onSetupSheets(file, problems, setup(0.72, 0.45, 0.21))).toBe(false);
    expect(onSetupSheets(lib(...file.stocks, sheet("a", 48, 0.78), sheet("b", 48, 0.21)), problems, setup(0.78, 0.45, 0.21))).toBe(false);
    expect(onSetupSheets(file, [], setup(0.78, 0.45, 0.21))).toBe(false);
  });
  it("the other button says the numbers it sets, and is not there when there is nothing to set", () => {
    expect(setSheetsLabel(file, problems, "sixteenth")).toBe("Set sheets to 0.78 in and 0.21 in");
    expect(setSheetsLabel(file, problems.slice(0, 1), "sixteenth")).toBe("Set the sheet to 0.78 in");
    expect(setSheetsLabel(file, [...problems.slice(0, 1), drawn("4 x 8 sheet, 3/4", 0.75)], "sixteenth")).toBeNull();
    expect(setSheetsLabel(file, [drawn("Gone", 0.5)], "sixteenth")).toBeNull();
  });
});

describe("Use my Project setup sheets", () => {
  const project = switchHead(setup(0.78, 0.5, 0.22), "router");
  const shop = applyToShop(defaultShop(), project);
  const blank = { x: true, size: 45 * IN, band: 0.02, error: 0.003, bit: 0.008 };
  const sheetSize = { width: 47 * IN, length: 48 * IN };
  function limited() {
    const library = lib(sheet("Other footprint", 48, 0.78));
    library.settings = { ...library.settings, sheetSize, blank: { ...blank } };
    return library;
  }
  function repaired(library: StockLibrary, device = shop) {
    const batch = repairSheets(library, project, device, false);
    const edit = batch.op === "batch" && batch.ops.find(o => o.op === "set_nest_settings");
    if (!edit || edit.op !== "set_nest_settings") throw new Error("Missing nesting settings");
    return edit.settings;
  }

  it("checks and repairs the model's footprint even if the device has a matching sheet at another size", () => {
    const library = limited();
    const problems = [drawn("Old", 0.78)];
    expect(onSetupSheets(library, problems, project)).toBe(true);
    const settings = repaired(library);
    expect(settings.sheetSize).toEqual(sheetSize);
    expect(settings.blank).toEqual(blank);
    library.stocks.push({ ...sheet("Here", 48, 0.78), ...sheetSize });
    expect(onSetupSheets(library, problems, project)).toBe(false);

    // 20 mm holding space + 3 mm placement error + the saved 8 mm cutter.
    const n = smallNesting();
    const piece = sheetPiece();
    Object.assign(piece, sheetSize, { kerf: settings.kerf });
    const part = piece.placements[0];
    Object.assign(part, { x: 0.020, y: 0.04, dx: 0.3, dy: 0.4 });
    n.settings = settings;
    n.pieces = [piece];
    expect(blankProblem(n, profileBit(shop))?.kind).toBe("sheetcheck");
    part.x = 0.031;
    expect(blankProblem(n, profileBit(shop))).toBeNull();
  });

  it("grows the reserve for a wider cutter on the receiving device", () => {
    const library = limited();
    library.settings.blank!.bit = IN / 4;
    const spindle = applyToShop(defaultShop(), switchHead(project, "spindle"));
    expect(repaired(library, spindle).blank?.bit).toBe(0.008);
    const separate = applyToShop(defaultShop(), project);
    separate.jobs.tools.cutout = spindle.profileTool;
    expect(repaired(library, separate).blank?.bit).toBe(0.008);
  });

  it("refuses missing limits, invalid holding space and an unknown cutter", () => {
    const library = limited();
    const missing = limited();
    delete missing.settings.sheetSize;
    expect(() => repaired(missing)).toThrow(/maximum blank size/);
    library.settings.blank!.band = 0;
    expect(() => repaired(library)).toThrow(/hold-down band/);
    // A valid band for the smaller profile bit cannot eat into the saved reserve.
    library.settings.blank!.band = 0.091;
    expect(() => repaired(library)).toThrow(/edge/);
    const bad = applyToShop(defaultShop(), project);
    bad.jobs.tools.cutout = "missing";
    expect(() => repaired(limited(), bad)).toThrow(/cutout bit/);
  });

  it("leaves the ordinary sheet and spacing edit unchanged with the same bits", () => {
    const library = lib(sheet("Sheet", 96, 0.72));
    expect(repairSheets(library, project, shop, false)).toEqual(stockPlan(library, project, false, IN / 4, shop.tools).op);
  });
});
