// The laminate's sheets (src/cutlist/laminate.ts): counts worked out by hand, a checker that catches what it is for, and real
// cabinets laid out whole.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize } from "../../plugins/cabinet-generator/cabinet.js";
import { pieceItem } from "../../plugins/cabinet-generator/laminate.js";
import { withFacing } from "../../plugins/cabinet-generator/project.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import type { BomItem, CutList, CutRow } from "../kernel/types";
import { checkLaminate, laminateLayouts, laminateNeeds, layLaminate, MAX_PIECES, sheetWords, tooBigText, type LaminateNeed, type LaminateStock } from "./laminate";

const IN = 0.0254;
const MM = 0.001;
const BLUE = { name: "Test blue", thickness: 0.9 * MM };
const stock: LaminateStock = { name: BLUE.name, width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, kerf: 0.125 * IN };
const need = (along: number, across: number, qty: number, what = "door face"): LaminateNeed => ({ what, along: along * IN, across: across * IN, qty, on: [{ name: "Door", qty }] });
const lay = (needs: LaminateNeed[], more: Partial<LaminateStock> = {}) => layLaminate({ ...BLUE, needs }, { ...stock, ...more });

const row = (name: string, qty: number, bom: BomItem[], more: Partial<CutRow> = {}) => ({ name, qty, bom, included: true, occurrences: [], ...more }) as unknown as CutRow;
const list = (...rows: CutRow[]) => ({ rows }) as unknown as CutList;

describe("the count, by hand", () => {
  it("four pieces that fill a 4 x 10 ft sheet to the saw cut take one sheet, and a fifth takes another", () => {
    // Two across: 2 x 23 15/16 + 1/8 = 48. Two along: 2 x 59 15/16 + 1/8 = 120. Each is cut 1/2 in larger than it is finished.
    const four = lay([need(59.4375, 23.4375, 4)]);
    expect([four.error, four.sheets.length, four.least, four.tooBig]).toEqual([null, 1, 1, []]);
    expect(lay([need(59.4375, 23.4375, 5)]).sheets.length).toBe(2);
    // A thirty-second more, and only two go on a sheet.
    expect(lay([need(59.46875, 23.46875, 4)]).sheets.length).toBeGreaterThanOrEqual(2);
  });

  it("the extra for trimming and the saw cut both count", () => {
    // 12 in pieces with nothing extra and no kerf: 4 x 10 = 40 on a sheet. With 1/2 in and 1/8 in each takes 12.625 in: 3 x 9 = 27.
    expect(lay([need(12, 12, 40)], { extra: 0, kerf: 0 }).sheets.length).toBe(1);
    expect(lay([need(12, 12, 27)]).sheets.length).toBe(1);
    expect(lay([need(12, 12, 28)]).sheets.length).toBe(2);
  });

  it("strips: 3/4 in wide edges are cut 1 1/4 in wide, so 34 go across a sheet", () => {
    // n x 1.25 + (n - 1) x 0.125 <= 48: 34 x 1.375 = 46.75, 35 x 1.375 = 48.125 = the sheet and a kerf exactly.
    const across = lay([need(119, 0.75, 35, "edge strip")]);
    expect(across.sheets.length).toBe(1);
    expect(lay([need(119, 0.75, 36, "edge strip")]).sheets.length).toBe(2);
  });

  it("a plain color may turn, a pattern may not, and another laminate than the main one keeps its pattern", () => {
    // 47 in along and 100 in across only fits turned.
    const n = [need(47, 100, 1)];
    const plain = lay(n);
    expect([plain.sheets.length, plain.sheets[0][0].turned]).toEqual([1, true]);
    expect(lay(n, { noGrain: false })).toMatchObject({ tooBig: [0], sheets: [] });
    expect(layLaminate({ name: "Oak", thickness: BLUE.thickness, needs: n }, stock)).toMatchObject({ turns: false, tooBig: [0], sheets: [] });
  });

  it("a piece larger than the sheet is never counted as cut: it is named, with what to do", () => {
    const l = lay([need(120, 24, 2, "side"), need(30, 20, 1)]);
    expect([l.tooBig, l.sheets.length, l.error]).toEqual([[0], 1, null]);
    expect(tooBigText(l, (m) => `${Math.round(m / IN)} in`)).toBe("2 pieces of Test blue are larger than the sheet and not counted: side 120 in x 24 in. Use a bigger sheet, or plan a seam.");
    expect(tooBigText(lay([need(30, 20, 1)]), String)).toBeNull();
  });

  it("nothing to lay out is no sheet, half a piece and a runaway count are refused", () => {
    expect(lay([])).toMatchObject({ sheets: [], error: null });
    expect(lay([need(10, 10, 1.5)]).error).toMatch(/part of a piece/);
    expect(lay([need(1, 1, MAX_PIECES + 1)]).error).toMatch(/more than can be laid out/);
  });
});

describe("the checker", () => {
  const good = lay([need(59.4375, 23.4375, 4), need(20, 10, 3)]);
  it("passes the layout it was given, and fails one with a piece moved, missing, resized, turned or off the sheet", () => {
    expect(checkLaminate(good)).toBeNull();
    const edit = (f: (s: (typeof good)["sheets"]) => void) => {
      const l = structuredClone(good);
      f(l.sheets);
      return checkLaminate(l);
    };
    expect(edit((s) => void (s[0][1].x = s[0][0].x + 0.01, s[0][1].y = s[0][0].y))).toMatch(/closer than a saw cut|off its sheet/);
    expect(edit((s) => void s[0].pop())).toMatch(/not every piece/);
    expect(edit((s) => void (s[0][0].w -= 0.001))).toMatch(/another size/);
    expect(edit((s) => void (s[0][0].x = 2))).toMatch(/off its sheet/);
    expect(edit((s) => void (s[0][0].need = 9))).toMatch(/not one the parts ask for/);
    const t = structuredClone(good);
    const p = t.sheets.flat().find((x) => x.need === 1)!;
    [p.w, p.h, p.turned] = [p.h, p.w, !p.turned];
    t.stock.noGrain = false;
    expect(checkLaminate(t)).not.toBeNull();
  });

  it("finds nothing wrong with 60 made-up jobs, and none uses fewer sheets than its area", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) {
      const needs = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => (rnd() < 0.4 ? need(6 + rnd() * 90, 0.72, 1 + Math.floor(rnd() * 12), "edge strip") : need(5 + rnd() * 80, 5 + rnd() * 40, 1 + Math.floor(rnd() * 8))));
      for (const noGrain of [true, false]) {
        const l = lay(needs, { noGrain });
        expect(l.error, `job ${i}`).toBeNull();
        expect(checkLaminate(l)).toBeNull();
        expect(l.sheets.length).toBeGreaterThanOrEqual(l.least);
        expect(l.sheets.flat().length + l.tooBig.reduce((n, k) => n + needs[k].qty, 0)).toBe(needs.reduce((n, x) => n + x.qty, 0));
      }
    }
  });
});

describe("the pieces a cut list asks for", () => {
  const face = pieceItem(BLUE, "door face", 0.7652, 0.6064, 2);
  it("add up over copies and parts, by laminate, and leave out what is not laminate", () => {
    const l = list(row("Door", 3, [face, { item: "Blum hinge", qty: 2, unit: "each" }]), row("Door 2", 1, [face]), row("Bottom", 2, [pieceItem({ name: "Oak", thickness: 0.7 * MM }, "underside", 0.6, 0.3)]), row("Off", 5, [face], { included: false }), row("None", 0, [face]));
    const needs = laminateNeeds(l, false);
    expect(needs.map((n) => [n.name, n.needs.map((x) => [x.what, x.qty])])).toEqual([["Oak", [["underside", 2]]], ["Test blue", [["door face", 8]]]]);
    expect(needs[1].needs[0].on).toEqual([{ name: "Door", qty: 6 }, { name: "Door 2", qty: 2 }]);
    // Left out of the totals, its laminate is bought all the same unless the shop says not.
    expect(laminateNeeds(l)[1].needs[0].qty).toBe(18);
    expect(laminateNeeds(null)).toEqual([]);
  });

  it("are named by cabinet when every copy is at hand", () => {
    const occ = (node: number) => ({ item: { node } }) as unknown as CutRow["occurrences"][number];
    const l = list(row("Door", 2, [face], { occurrences: [occ(1), occ(2)] }), row("Side", 2, [pieceItem(BLUE, "side", 0.7, 0.6)], { occurrences: [occ(1)] }));
    const names = laminateNeeds(l, true, (i) => ("node" in i ? `A${i.node}` : null)).flatMap((n) => n.needs.map((x) => x.on));
    expect(names).toContainEqual([{ name: "A1: Door", qty: 2 }, { name: "A2: Door", qty: 2 }]);
    expect(names).toContainEqual([{ name: "Side", qty: 2 }]);
  });
});

describe("a kitchen of cabinets", () => {
  const sheets = { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: true, under: "same" as const };
  const kinds = ["base", "drawers", "wall", "mixed", "tall", "wall", "base", "drawers", "wall", "mixed"];
  const cabinets = kinds.map((id, i) => {
    const s = normalize({ ...withFacing(normalize({ ...applyPreset(defaults(false), id, false), width: (18 + 3 * (i % 5)) * IN, ...(i % 3 ? {} : { endLeft: "laminate" }) }, false), { ...BLUE, sheets }) }, false);
    const p = planCabinet(s, false);
    expect(p.error, id).toBeNull();
    return p.parts;
  });
  const all = list(...cabinets.flatMap((parts) => parts.filter((p) => p.bom).map((p) => row(p.name, p.copies.length, p.bom!))));

  it("is laid out whole, quickly, and within a sheet or two of what its area asks for", () => {
    const t = performance.now();
    const [l] = laminateLayouts(all, stock);
    const took = performance.now() - t;
    expect([l.error, l.tooBig]).toEqual([null, []]);
    expect(checkLaminate(l)).toBeNull();
    expect(l.sheets.length - l.least).toBeLessThanOrEqual(1);
    expect(l.used).toBeGreaterThan(0.75);
    expect(took).toBeLessThan(2000);
    // Every piece of every part, counted again from the plans.
    const pieces = cabinets.flat().reduce((n, p) => n + p.copies.length * (p.bom ?? []).filter((b) => b.item.startsWith("Laminate, ")).reduce((k, b) => k + b.qty, 0), 0);
    expect(l.sheets.flat().length).toBe(pieces);
  });
});

it("a sheet's size in words", () => {
  expect(sheetWords(stock, false)).toBe("4 x 10 ft");
  expect(sheetWords({ width: 30 * IN, length: 96 * IN }, false)).toBe("30 x 96 in");
  expect(sheetWords({ width: 1.22, length: 2.44 }, true)).toBe("1220 x 2440 mm");
});
