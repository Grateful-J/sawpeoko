// The view's own drawing rules in plain numbers: where the ground grid fades.
import { describe, expect, it } from "vitest";
import { FADE_PX, gridFade } from "./gridfade";

describe("the ground grid far off", () => {
  // 1.6 m up, looking across the floor: 0.001 m to a CSS pixel for each metre away.
  const eye = [0, 0, 1.6];
  const at = (spacing: number, d: number) => gridFade(spacing, eye, [0, d, 0], 0.001, -1);

  it("is whole close by, gone where lines touch, and only ever goes down on the way", () => {
    expect(at(0.0254, 1)).toBe(1);
    expect(at(0.0254, 30)).toBe(0);
    const run = Array.from({ length: 60 }, (_, i) => at(0.0254, 0.5 * i));
    for (let i = 1; i < run.length; i++) expect(run[i]).toBeLessThanOrEqual(run[i - 1]);
    expect(run.some((v) => v > 0.05 && v < 0.95)).toBe(true);
  });

  it("a wider spacing is seen further", () => {
    expect(at(0.3048, 8)).toBeGreaterThan(at(0.0254, 8));
  });

  it("goes by how many pixels apart the lines are", () => {
    // Straight down, a parallel view of 1 mm a pixel.
    const down = (px: number) => gridFade(px * 0.001, [0, 0, 5], [0, 0, 0], 0.001, 1);
    expect(down(FADE_PX[0])).toBe(0);
    expect(down(FADE_PX[1])).toBe(1);
    expect(down((FADE_PX[0] + FADE_PX[1]) / 2)).toBeCloseTo(0.5, 9);
  });

  it("a front view, where the whole floor is one line, keeps it", () => {
    expect(gridFade(0.0254, [0, -5, 1], [0, 0, 0], 0.01, 0)).toBe(1);
  });
});
