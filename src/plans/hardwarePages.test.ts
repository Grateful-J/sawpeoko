import { describe, expect, it } from "vitest";
import type { HardwareGuide } from "./hardwareGuide";
import { hardwarePages } from "./hardwarePages";
import { BOTTOM } from "./pageframe";
import { MIN_PT, type Page, type Shape } from "./shapes";

const guide = (over: Partial<HardwareGuide> = {}): HardwareGuide => ({
  id: "locks",
  title: "Locking devices",
  what: "What it is.",
  tools: ["A template"],
  screws: ["Two screws"],
  steps: ["One.", "Two."],
  right: ["Flat."],
  source: "Blum, p. 11.",
  drawing: "locks",
  ...over,
});
const NOW = new Date(2026, 11, 18);

type Text = Extract<Shape, { k: "text" }>;
const textsOf = (pages: Page[]): Text[] => pages.flatMap((p) => p.shapes.filter((s): s is Text => s.k === "text"));

describe("hardwarePages", () => {
  it("gives no pages for no guides", () => {
    const { pages, first } = hardwarePages([], "T", NOW);
    expect(pages).toEqual([]);
    expect(first.size).toBe(0);
  });

  it("starts one page a guide and indexes each guide's first page", () => {
    const { pages, first } = hardwarePages([guide(), guide({ id: "pins", title: "Shelves on pins", drawing: null })], "T", NOW);
    expect(pages).toHaveLength(2);
    expect(first.get("locks")).toBe(0);
    expect(first.get("pins")).toBe(1);
    for (const [i, title] of [[0, "Locking devices"], [1, "Shelves on pins"]] as const) {
      const heads = pages[i].shapes.filter((s): s is Text => s.k === "text" && s.tag === "heading");
      expect(heads.length).toBe(1);
      expect(heads[0].s).toContain("Hardware guide · ");
      expect(heads[0].s).toContain(title);
    }
  });

  it("keeps every text at or above MIN_PT and on the page", () => {
    const { pages } = hardwarePages(
      [guide(), guide({ id: "pins", title: "Shelves on pins", drawing: null }), guide({ id: "faces", title: "Faces", drawing: "faces" })],
      "T",
      NOW,
    );
    const all = textsOf(pages);
    expect(all.length).toBeGreaterThan(0);
    for (const t of all) {
      expect(t.size).toBeGreaterThanOrEqual(MIN_PT);
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThanOrEqual(792);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeLessThanOrEqual(612);
    }
  });

  it("numbers the steps", () => {
    const { pages } = hardwarePages([guide()], "T", NOW);
    const steps = textsOf(pages).filter((t) => t.tag === "guide-step").map((t) => t.s);
    expect(steps).toContain("1. ");
    expect(steps).toContain("2. ");
  });

  it("puts the source at the foot of the page", () => {
    const { pages } = hardwarePages([guide()], "T", NOW);
    const src = textsOf(pages).filter((t) => t.tag === "guide-source");
    expect(src.length).toBeGreaterThan(0);
    expect(src[0].s.startsWith("Who says so:")).toBe(true);
  });

  it("draws the drawing when a guide has one", () => {
    const withDrawing = hardwarePages([guide({ drawing: "locks" })], "T", NOW).pages[0].shapes.length;
    const without = hardwarePages([guide({ drawing: null })], "T", NOW).pages[0].shapes.length;
    expect(withDrawing).toBeGreaterThan(without);
  });

  it("runs a long guide onto continuation pages", () => {
    const steps = Array.from({ length: 60 }, (_, i) => `Item ${i}: ${Array(40).fill("word").join(" ")}.`);
    const { pages } = hardwarePages([guide({ drawing: null, steps })], "T", NOW);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const headOf = (p: Page) => p.shapes.find((s): s is Text => s.k === "text" && s.tag === "heading")!.s;
    expect(headOf(pages[1])).toContain("(continued)");
    for (const t of textsOf(pages)) expect(t.y).toBeLessThanOrEqual(BOTTOM);
  });

  it("puts the source once on every page of the run, the last page included", () => {
    const steps = Array.from({ length: 60 }, (_, i) => `Item ${i}: ${Array(40).fill("word").join(" ")}.`);
    const { pages } = hardwarePages([guide({ drawing: null, steps })], "T", NOW);
    const sourcesOn = (p: Page) => p.shapes.filter((s): s is Text => s.k === "text" && s.tag === "guide-source" && s.s.startsWith("Who says so:")).length;
    const total = pages.reduce((n, p) => n + sourcesOn(p), 0);
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBe(pages.length);
    expect(sourcesOn(pages[pages.length - 1])).toBe(1);
  });
});
