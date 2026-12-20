import { describe, expect, it } from "vitest";
import { applyPreset, defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { differences, grouped, who, hungHigher } from "../../plugins/cabinet-generator/differ.js";
import { readProject } from "../../plugins/cabinet-generator/project.js";

const IN = 0.0254;

describe("what differs from the project, once for all the cabinets it is true of", () => {
  const line = (text: string, fix: "height" | "kick" | null = "height") => ({ text, fix, label: "Make it 31 5/16 in tall" });
  const cab = (id: number, ...lines: ReturnType<typeof line>[]) => ({ id, name: `C${id}`, lines });

  it("is a line each, in the order first met", () => {
    const g = grouped([cab(1, line("a hair tall"), line("has a toe kick", "kick")), cab(2, line("29 7/8 in tall")), cab(3, line("a hair tall"))]);
    expect(g.map((x) => [x.line.text, x.cabs.map((c) => c.id)])).toEqual([["a hair tall", [1, 3]], ["has a toe kick", [1]], ["29 7/8 in tall", [2]]]);
    // The same words with another fix are another line.
    expect(grouped([cab(1, line("x")), cab(2, line("x", null))])).toHaveLength(2);
    expect(grouped([cab(1, line("x")), cab(2, line("y", "kick"))], (l) => l.fix === "kick").map((x) => x.line.text)).toEqual(["y"]);
    expect(grouped([])).toEqual([]);
  });

  it("names up to three cabinets, then two and how many more", () => {
    expect(who(["A"])).toBe("A");
    expect(who(["A", "B", "C"])).toBe("A, B, C");
    expect(who(["A", "B", "C", "D"])).toBe("A, B and 2 more");
  });

  it("two heights that only differ in a ~ are written finer", () => {
    const project = readProject({ v: 1, stocks: [], base: "frame", facing: null, heights: { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 0.03, ladder: 3.5 * IN, upperBottom: 54 * IN, ladderStock: "lumber" } }, false)!;
    const s = { ...applyPreset(defaults(false), "base", false), base: "none" as const };
    const want = differences({ ...s, height: 20 * IN }, project, String).find((d) => d.fix === "height")!.want!;
    const len = (m: number) => (Math.abs(m - want) < 1e-9 ? "31 5/16 in" : "~ 31 5/16 in");
    const d = differences({ ...s, height: want + 0.0064 * IN }, project, String, len).find((x) => x.fix === "height")!;
    expect(d.text).toBe("31.319 in tall, the project's base boxes are 31.312 in");
    expect(d.label).toBe("Make it 31.312 in tall");
  });

  it("a cabinet over a microwave keeps its own height: no project height is offered for it", () => {
    const project = readProject({ v: 1, stocks: [], base: "frame", facing: null, heights: { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 0.03, ladder: 3.5 * IN, upperBottom: 54 * IN, ladderStock: "lumber" } }, false)!;
    const s = { ...applyPreset(defaults(false), "base", false), base: "none" as const, height: 20 * IN };
    expect(differences(s, project, String).some((d) => d.fix === "height")).toBe(true);
    expect(differences({ ...s, otr: true }, project, String).some((d) => d.fix === "height")).toBe(false);
  });

  it("an upper hung higher than the project's has its own height; a hair off, it is still compared", () => {
    const project = readProject({ v: 1, stocks: [], base: "frame", facing: null, heights: { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 0.03, ladder: 3.5 * IN, upperBottom: 54 * IN, ladderStock: "lumber" } }, false)!;
    const wall = applyPreset(defaults(false), "wall", false), base = applyPreset(defaults(false), "base", false);
    expect(hungHigher(wall, 73 * IN, project)).toBe(true);
    for (const z of [0, 53, 54, 54.4]) expect(hungHigher(wall, z * IN, project)).toBe(false);
    expect(hungHigher(base, 73 * IN, project)).toBe(false);
    expect(hungHigher(wall, 73 * IN, null)).toBe(false);
    expect(hungHigher(wall, 73 * IN, { ...project, heights: null })).toBe(false);
  });
});
