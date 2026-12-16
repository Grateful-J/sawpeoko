// The view's own drawing rules in plain numbers: where the ground grid fades, and how the corner shading samples.
import { describe, expect, it } from "vitest";
import { PASSES, shiftOf, softwareDrawn } from "./cornershade";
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

describe("corner shading", () => {
  it("each pass looks from its own place inside the pixel, and they balance", () => {
    const all = Array.from({ length: PASSES }, (_, i) => shiftOf(i));
    expect(new Set(all.map(String)).size).toBe(PASSES);
    for (const v of all.flat()) expect(Math.abs(v)).toBeLessThanOrEqual(0.5);
    for (const k of [0, 1]) expect(Math.abs(all.reduce((s, v) => s + v[k], 0) / PASSES)).toBeLessThan(0.08);
  });

  it("leaves a machine without a graphics chip alone", () => {
    const gl = (name: string) => ({ RENDERER: 1, getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }), getParameter: (k: number) => (k === 2 ? name : "WebKit WebGL") }) as unknown as WebGL2RenderingContext;
    expect(softwareDrawn(gl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"))).toBe(true);
    expect(softwareDrawn(gl("Microsoft Basic Render Driver"))).toBe(true);
    expect(softwareDrawn(gl("llvmpipe (LLVM 17.0.6, 256 bits)"))).toBe(true);
    expect(softwareDrawn(gl("ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)"))).toBe(false);
    expect(softwareDrawn(gl("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)"))).toBe(false);
  });
});
