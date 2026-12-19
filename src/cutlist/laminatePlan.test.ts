// The laminate on the shopping list and its cut plan: rows, overage, what is said when it cannot be counted, the CSV and the PDF.
import { describe, expect, it } from "vitest";
import { pieceItem } from "../../plugins/cabinet-generator/laminate.js";
import { cabinetProject, defaultSetup, laminateStock, startSheets, type ProjectSetup } from "../cam/project";
import type { BomItem, CutList } from "../kernel/types";
import { smallNesting } from "../nesting/fixture";
import { nestingPdf } from "../nesting/booklet";
import { bookshelf, row } from "./fixture";
import { laminateLayouts } from "./laminate";
import { laminatePdf, planFill, planRows, planTitle, sheetPieces } from "./laminatePlan";
import { defaultShopPrefs, priceList, shoppingCsv, shoppingList } from "./shopping";
import { readShopPrefs } from "./shop-store";

const IN = 0.0254;
const BLUE = { name: "Test blue", thickness: 0.0009 };
const setup: ProjectSetup = { ...defaultSetup(), thickness: { carcass: 0.0184, box: null, back: null }, facing: { ...BLUE, sheets: { ...startSheets(), noGrain: true } } };
const stock = laminateStock(cabinetProject(setup), 0.125 * IN)!;
const HINGE: BomItem = { item: "Blum hinge", qty: 2, unit: "each" };
/** `doors` doors with a 59 7/16 x 23 7/16 in face on each side: four faces fill a sheet. */
const kitchen = (doors: number, more: BomItem[] = []): CutList => ({ ...bookshelf(), rows: [row("Door", doors, [18, 595, 1509], { sheet: true, bom: [HINGE, pieceItem(BLUE, "door face", 59.4375 * IN, 23.4375 * IN, 2), ...more] })] });
const text = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

describe("the laminate's sheets, read from the project in the document", () => {
  it("are the project's, and null when there are none or they make no sense", () => {
    expect(stock).toEqual({ name: "Test blue", width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, kerf: 0.125 * IN });
    const p = cabinetProject(setup);
    for (const bad of [null, 3, {}, { facing: null }, { facing: BLUE }, { ...p, facing: { ...p.facing, name: "" } }, { ...p, facing: { ...p.facing, sheets: { ...p.facing!.sheets, width: 99 } } }, { ...p, facing: { ...p.facing, sheets: { ...p.facing!.sheets, extra: "x" } } }]) expect(laminateStock(bad, 0.003)).toBeNull();
  });
});

describe("the laminate on the shopping list", () => {
  it("is a row of whole sheets with a spare, in no hardware row", () => {
    const shop = shoppingList(kitchen(5), null, { laminate: stock });
    // 10 faces, four to a sheet: 3 sheets.
    expect(shop.rows.map((r) => [r.category, r.name, r.need, r.unit])).toEqual([
      ["laminate", "Test blue, 0.9 mm, 4 x 10 ft sheet", 3, "sheet"],
      ["hardware", "Blum hinge", 10, "each"],
    ]);
    expect(shop.rows[0].parts).toEqual([{ name: "door face", qty: 10 }]);
    expect(shop.laminateProblems).toEqual([]);
    const priced = priceList(shop, { ...defaultShopPrefs("USD"), prices: { [shop.rows[0].key]: 100 } });
    // 10% over 3 sheets is 3.3: four are bought.
    expect([priced.rows[0].buy.count, priced.rows[0].buyOver.count, priced.rows[0].cost, priced.rows[0].costOver]).toEqual([3, 4, 300, 400]);
    expect(shoppingCsv(priced, defaultShopPrefs("USD"))).toMatch(/\r\nLaminate,"?Test blue, 0\.9 mm, 4 x 10 ft sheet"?,,,3 sheets,10,3 sheets,4 sheets,100\.00,sheet,300\.00,400\.00,door face \(10\),/);
  });

  it("a model with no laminate has the list it had", () => {
    const l = bookshelf();
    l.rows = [row("Door", 2, [12, 280, 500], { sheet: true, bom: [HINGE] })];
    expect(shoppingList(l, smallNesting(), { laminate: stock })).toEqual(shoppingList(l, smallNesting()));
    expect(Object.keys(shoppingList(l, null))).not.toContain("laminate");
    const prefs = defaultShopPrefs("USD");
    expect(shoppingCsv(priceList(shoppingList(l, null, { laminate: stock }), prefs), prefs)).not.toMatch(/aminate/);
  });

  it("says so, and counts nothing, when the sheets are not known or a piece is larger than one", () => {
    const none = shoppingList(kitchen(5), null, {});
    expect(none.rows.some((r) => r.category === "laminate")).toBe(false);
    expect(none.laminateProblems).toEqual(["The laminate is not counted: its sheets are not known. Set them in Project setup."]);
    const big = shoppingList(kitchen(2, [pieceItem(BLUE, "side", 3.2, 0.6)]), null, { laminate: stock });
    expect(big.laminateProblems![0]).toMatch(/^2 pieces of Test blue are larger than the sheet and not counted: side 3200 mm x 600 mm/);
    const prefs = defaultShopPrefs("USD");
    expect(shoppingCsv(priceList(big, prefs), prefs)).toMatch(/Not counted,.*larger than the sheet/);
    expect(text(nestingPdf(smallNesting(), "Kitchen", "sixteenth", { priced: priceList(big, prefs), prefs }))).toMatch(/Not counted: 2 pieces of Test blue/);
  });

  it("prices kept before there was laminate start it at 10% over", () => {
    expect(readShopPrefs({ overage: { sheet: 3, banding: 7 } }, "USD").overage).toEqual({ sheet: 3, lumber: 20, laminate: 10, banding: 7, hardware: 0, tools: 0 });
  });
});

describe("the cut plan", () => {
  const [l] = laminateLayouts(kitchen(5, [pieceItem(BLUE, "edge strip", 59.4375 * IN, 18.4 / 1000, 2), pieceItem(BLUE, "side", 3.2, 0.6)]), stock);
  it("numbers each size, cut 1/2 in larger than it is finished, and says what is too big", () => {
    const rows = planRows(l, "sixteenth");
    expect(rows.map((r) => [r.no, r.what, r.qty, r.tooBig])).toEqual([[1, "side", 5, true], [2, "door face", 10, false], [3, "edge strip", 10, false]]);
    expect([rows[1].finished, rows[1].cut]).toEqual(["59 7/16 in x 23 7/16 in", "59 15/16 in x 23 15/16 in"]);
    expect(rows[1].on).toBe("Door (10)");
    expect(planTitle(l, false)).toBe(`Test blue, 0.9 mm: ${l.sheets.length} sheets, 4 x 10 ft`);
    expect(planFill(l)).toMatch(/^\d+% of the sheets used\. .*Pieces may be turned\.$/);
    expect(sheetPieces(l.sheets[0])).toMatch(/^2 \(x4\)/);
  });

  it("is a PDF with every number on its drawings, once a piece", () => {
    const pdf = text(laminatePdf([l], "Kitchen", "sixteenth", false));
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    for (let i = 1; i <= l.sheets.length; i++) expect(pdf).toContain(`Sheet ${i} of ${l.sheets.length}: pieces`);
    expect(pdf).toContain("too big for a sheet");
    // One filled box for each piece placed.
    expect(pdf.match(/0\.95 g/g)).toHaveLength(l.sheets.flat().length);
    expect(text(laminatePdf([l], "Kitchen", "sixteenth", false))).toBe(pdf);
  });
});
