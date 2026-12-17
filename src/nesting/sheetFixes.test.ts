import { describe, expect, it } from "vitest";
import { shopSetup, type ProjectSetup } from "../cam/project";
import type { StockDef, StockLibrary } from "../kernel/types";
import type { NestProblem } from "./cnc";
import { onSetupSheets, setSheetsLabel } from "./sheetFixes";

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
