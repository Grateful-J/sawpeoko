import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import type { KernelOp, StockLibrary } from "../kernel/types";
import { newFileOp, newFileSetup, setUpNewFile, type NewFileKernel } from "./newFile";
import { shopSetup, startingSheets } from "./project";
import { defaultShop } from "./store";

const IN = 0.0254;
const bare = (): StockLibrary => ({ stocks: [], defaults: {}, settings: { kerf: IN / 8, trim: 0, algorithm: "guillotine" } });
const opsOf = (op: KernelOp) => (op as { op: "batch"; ops: KernelOp[] }).ops;

describe("a new file's sheets", () => {
  it("start at what the cabinet panel draws with, so a first cabinet has a sheet to be cut from", () => {
    for (const metric of [false, true]) {
      const d = defaults(metric);
      const t = startingSheets(metric);
      expect(t.carcass).toBeCloseTo(d.thickness, 9);
      expect(t.box).toBeCloseTo(d.drawerThickness, 9);
      expect(t.back).toBeCloseTo(d.backThickness, 9);
      expect(newFileSetup(null, metric).thickness).toEqual(t);
    }
  });
  it("are Project setup's where it measured them, and the starting ones where it did not", () => {
    const kept = { ...shopSetup(), thickness: { carcass: 0.78 * IN, box: null, back: 0.21 * IN } };
    expect(newFileSetup(kept, false).thickness).toEqual({ carcass: 0.78 * IN, box: (15 / 32) * IN, back: 0.21 * IN });
    const sheets = opsOf(newFileOp(bare(), kept, defaultShop(), false)).flatMap((o) => (o.op === "define_stock" && o.stock.length === 47 * IN && o.stock.width === 48 * IN ? [Number((o.stock.thickness / IN).toFixed(3))] : []));
    expect(sheets).toEqual([0.78, 0.469, 0.21]);
  });
  it("are there before the file is first shown: set, saved and opened again, so there is nothing to undo", async () => {
    const did: string[] = [];
    const k = {
      stockLibrary: async () => bare(),
      apply: async () => void did.push("apply"),
      saveShz: async () => (did.push("save"), new Uint8Array([1])),
      openShz: async (b: Uint8Array) => (did.push(`open ${b.length}`), "opened"),
    } as unknown as NewFileKernel;
    expect(await setUpNewFile(k, null, defaultShop(), "sixteenth", false)).toBe("opened");
    expect(did).toEqual(["apply", "save", "open 1"]);
  });
});
