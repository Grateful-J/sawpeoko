// The build steps on paper: six to a page, each with its title, and a picture drawn from the back forward with a mark on what is new.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, PRESETS } from "../../plugins/cabinet-generator/cabinet.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { Run } from "../../plugins/room-layout/room.js";
import { textWidth } from "../cutlist/pdf";
import { kitchen } from "../review/kitchen.testkit";
import { assembly } from "./assembly";
import { factsOf, type Fact } from "./facts";
import { MIN_PT, type Shape } from "./shapes";
import { stepPages, takes } from "./stepPages";
import { buildSteps, type BuildStep } from "./steps";
import { backToFront, solidOf, stepView } from "./stepView";
import { lengths } from "./units";

const L = lengths({ units: "frac-in" });
const NOW = new Date(2026, 11, 3);

function alone(preset: string): Fact {
  const sizes = { ...applyPreset(defaults(false), preset as never, false), name: `${preset} cabinet` };
  return factsOf(kitchen(null, [{ sizes: sizes as never, run: undefined as unknown as Run, t: 0, world: IDENTITY }])).facts[0];
}
const stepsOf = (preset: string) => buildSteps(assembly(alone(preset)), L);

describe("the step pages", () => {
  it.each(PRESETS.map((p) => p.id))("%s: six to a page at most, every step's title, no text too small or past its cell, the same twice", (preset) => {
    const a = assembly(alone(preset));
    const { steps } = buildSteps(a, L);
    const pages = stepPages(a, "run A", "Kitchen", NOW, L, (p) => p.letter);
    expect(pages).toHaveLength(Math.ceil(steps.length / 6));
    const said = pages.flatMap((p) => p.shapes).filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text");
    expect(said.filter((t) => t.tag === "step").map((t) => t.s)).toEqual(steps.map((s, i) => `${i + 1}  ${s.title}`));
    for (const t of said) expect(t.size).toBeGreaterThanOrEqual(MIN_PT);
    for (const t of said.filter((x) => x.tag === "line" || x.tag === "step")) expect(textWidth(t.s, t.size, t.bold), t.s).toBeLessThanOrEqual((720 - 28) / 3 - 8);
    expect(stepPages(a, "run A", "Kitchen", NOW, L, (p) => p.letter)).toEqual(pages);
  });

  it("drawers built alike name each one's own piece in words", () => {
    const left = stepsOf("drawers").steps.find((s) => s.stage === "Drawers 1, 2 and 3")!;
    expect(takes(left, (p) => `#${p.name.split(" ")[1]}`)).toBe("Drawer 1: #1 · Drawer 2: #2 · Drawer 3: #3");
    expect(takes(stepsOf("base").steps[0], (p) => p.letter)).toBeNull();
  });

  it("a refused cabinet has none; pieces with no way in get a page that says why, and no guess", () => {
    const f = alone("base");
    const pagesOf = (plan: object) => stepPages(assembly({ ...f, plan: { ...f.plan!, ...plan } }), "", "Kitchen", NOW, L, (p) => p.letter);
    expect(pagesOf({ error: "The door is wider than the opening.", parts: [], rows: [] })).toEqual([]);
    const parts = f.plan!.parts.map((p) => (p.name === "Bottom" ? { ...p, copies: p.copies.map((c) => ({ ...c, at: [c.at[0] - 0.02, c.at[1], c.at[2]] as typeof c.at })) } : p));
    const locked = pagesOf({ parts });
    expect(locked).toHaveLength(1);
    expect(locked[0].shapes.some((s) => s.k === "text" && s.s.startsWith("No steps: These parts have no straight way in"))).toBe(true);
    expect(locked[0].shapes.some((s) => s.k === "poly")).toBe(false);
  });
});

describe("the picture", () => {
  const { steps } = stepsOf("base");
  const at = (title: string) => steps.find((s) => s.title === title)!;
  const box = { x: 0, y: 0, w: 220, h: 170 };

  it("marks each new piece with what is written on it, and nothing that was there", () => {
    const marks = (s: BuildStep) => stepView(s, box, (p) => p.name).flatMap((x) => (x.tag?.startsWith("id:") ? [x.tag.slice(3)] : []));
    expect(marks(at("Front and rear stretchers")).sort()).toEqual(["Front stretcher", "Rear stretcher"]);
    expect(marks(at("Bottom"))).toEqual(["Bottom"]);
    expect(marks(at("Screw the hardware on"))).toEqual([]);
  });

  it("stays inside its box", () => {
    for (const s of steps) for (const x of stepView(s, box, (p) => p.letter)) if (x.k === "poly" && x.tag !== "arrow") for (const r of x.rings) for (const [px, py] of r) {
      expect(px).toBeGreaterThanOrEqual(box.x);
      expect(px).toBeLessThanOrEqual(box.x + box.w);
      expect(py).toBeGreaterThanOrEqual(box.y);
      expect(py).toBeLessThanOrEqual(box.y + box.h);
    }
  });

  it("is drawn from the back forward: the door over the box, the back panel behind the bottom", () => {
    const door = at("Door on");
    const solids = [...door.there, ...door.added].map((p) => solidOf(p, false, [0, 0, 0], false));
    const pieces = [...door.there, ...door.added];
    const order = backToFront(solids).map((s) => pieces[solids.indexOf(s)].name);
    expect(order.at(-1)).toBe("Door");
    expect(order.indexOf("Back")).toBeLessThan(order.indexOf("Shelf 1"));
    expect(order.indexOf("Left side")).toBeLessThan(order.indexOf("Bottom"));
    expect(order.indexOf("Bottom")).toBeLessThan(order.indexOf("Right side"));
  });
});
