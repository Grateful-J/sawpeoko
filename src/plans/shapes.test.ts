import { describe, expect, it } from "vitest";
import { textWidth } from "../cutlist/pdf";
import { pagesToPdf } from "./pdf";
import { hatch, newPage, poly, wrap } from "./shapes";

describe("wrap", () => {
  it("breaks at spaces so no line is wider than the width, keeping every word", () => {
    const s = "Glue it up with the back in place and check the diagonals before the glue sets";
    const lines = wrap(s, 7.5, 120);
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect(textWidth(l, 7.5)).toBeLessThanOrEqual(120);
    expect(lines.join(" ")).toBe(s);
  });
  it("leaves a word wider than the line alone on one, and gives one empty line for no text", () => {
    expect(wrap("Supercalifragilisticexpialidocious yes", 7.5, 30)).toEqual(["Supercalifragilisticexpialidocious", "yes"]);
    expect(wrap("", 7.5, 30)).toEqual([""]);
  });
});

describe("hatch", () => {
  it("runs 45 degree lines that stay inside the box", () => {
    const box = { x: 10, y: 20, w: 40, h: 25 };
    const h = hatch(box.x, box.y, box.w, box.h, 6);
    expect(h.length).toBeGreaterThan(8);
    for (const l of h) {
      for (const [x, y] of [[l.x1, l.y1], [l.x2, l.y2]]) {
        expect(x).toBeGreaterThanOrEqual(box.x - 1e-9);
        expect(x).toBeLessThanOrEqual(box.x + box.w + 1e-9);
        expect(y).toBeGreaterThanOrEqual(box.y - 1e-9);
        expect(y).toBeLessThanOrEqual(box.y + box.h + 1e-9);
      }
      expect(Math.abs(l.x2 - l.x1)).toBeCloseTo(Math.abs(l.y2 - l.y1), 9);
    }
  });
});

describe("poly", () => {
  it("is one path in the PDF, y turned up, its holes left open: filled, stroked, or both", () => {
    const ring: [number, number][] = [[10, 20], [30, 20], [30, 50]];
    const hole: [number, number][] = [[12, 22], [14, 22], [14, 24]];
    const ops = (o: Parameters<typeof poly>[1]) => {
      const page = { ...newPage(), shapes: [poly([ring, hole], o)] };
      return new TextDecoder("latin1").decode(pagesToPdf("t", [page])).split("\n").filter((l) => / [lm] /.test(l));
    };
    const path = "10 592 m 30 592 l 30 562 l h 12 590 m 14 590 l 14 588 l h";
    expect(ops({ fill: [255, 0, 0] })).toEqual([`q 1 0 0 rg ${path} f* Q`]);
    expect(ops({ stroke: [0, 0, 0], width: 0.4 })).toEqual([`q 0 0 0 RG 0.4 w 1 j ${path} S Q`]);
    expect(ops({ fill: [255, 0, 0], stroke: [0, 0, 0], width: 0.4 })).toEqual([`q 1 0 0 rg 0 0 0 RG 0.4 w 1 j ${path} B* Q`]);
    expect(ops({})).toEqual([]);
  });
});
