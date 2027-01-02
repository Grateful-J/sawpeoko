// A void filler in the document, and what the room asks about them (plugins/cabinet-generator/voidkeep.js): kept small, planned again
// the same, refused where something stands, and nothing read from a document or another plugin taken on trust.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { readVoid } from "../../plugins/cabinet-generator/voidbox.js";
import { footprint, MOST_ASKED, packVoid, planMakeVoid, rebuilt, unpackVoid, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { alcove, askOf, besideCorner, blind, IN, project } from "./void.testkit";

const at = (extra: object = {}) => ({ draft: defaults(false), project: project(), metric: false, others: [], fillers: [], taken: new Set<string>(), say: (m: number) => `${(m / IN).toFixed(2)} in`, ...extra });
const turned = { linear: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], translation: [1, 2, 0] as [number, number, number] };
const thrown = (f: () => unknown) => { try { f(); } catch (e) { return (e as Error).message; } return null; };
const near = (a: unknown, b: unknown, path = ""): void => {
  if (typeof a === "number" && typeof b === "number") return expect(Math.abs(a - b), path).toBeLessThan(3e-6);
  if (a && b && typeof a === "object" && typeof b === "object") {
    expect(Object.keys(a), path).toEqual(Object.keys(b));
    for (const k of Object.keys(a)) near((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
    return;
  }
  expect(a, path).toEqual(b);
};

describe("kept in the document", () => {
  it("is planned again the same cabinet, to a few micrometres, with any starting stock, and takes under 900 characters", () => {
    for (const [what, s] of Object.entries(besideCorner)) for (const metric of [false, true]) {
      const draft = { ...defaults(metric), thickness: metric ? 0.0177 : 0.752 * IN, band: true, stock: "Laminated" };
      const p = planMakeVoid({ ...askOf(s), by: "line:cab:12" }, at({ draft, metric }));
      const kept = JSON.parse(JSON.stringify({ ...packVoid(p.ask, p.from, metric, p.by), frame: p.frame }));
      expect(JSON.stringify(kept).length, what).toBeLessThan(900);
      const again = rebuilt(kept)!;
      near(again.parts.map((x) => ({ ...x, mesh: x.mesh.positions })), p.parts.map((x) => ({ ...x, mesh: x.mesh.positions })), what);
      expect(again.steps.map((x) => x.pieces)).toEqual(p.steps.map((x) => x.pieces));
      expect(unpackVoid(kept)!.by).toBe("line:cab:12");
    }
  });
  it("is not read from what is not one", () => {
    const p = planMakeVoid(askOf(alcove), at());
    const kept = { ...packVoid(p.ask, p.from, false), frame: p.frame };
    for (const bad of [null, 3, {}, { ...kept, v: undefined }, { ...kept, frame: null }, { ...kept, d: undefined }, { ...kept, v: { ...kept.v, o: [[0, 0]] } }, { ...kept, v: { ...kept.v, w: "1" } }, { ...kept, v: { ...kept.v, s: 99 } }]) expect(rebuilt(bad)).toBeNull();
  });
});

describe("what the room asks", () => {
  it("what would fit in each space, or why not, one answer each", () => {
    const [a, b, c] = voidOffers({ spaces: [askOf(alcove), askOf(blind), { ...askOf(alcove), outline: "x" }] }, at());
    expect(a).toMatchObject({ info: { doors: 2, goes: "any" } });
    expect(a).toMatchObject({ goes: "" });
    expect(b).toMatchObject({ info: { goes: "first" }, goes: "Set it in before the cabinets beside it." });
    // The build order comes with it, a line a step, in the document's lengths: the decks' tongues (1/4 in less 1/2 mm) go into the sides.
    expect((a as { steps: string[] }).steps).toEqual([
      "Lay back 1 down, its dados up and its top away from you. Dry fit everything first.",
      "Glue its dados and stand the bottom, top and shelf 1 in them: they go 0.23 in past its right end and 0.23 in past its left end.",
      "Press right side straight onto the decks' edges, its end against back 1. Hold for CNC screw locations at each deck.",
      "Press left side straight onto the decks' edges, its end against back 1. Hold for CNC screw locations at each deck.",
      "Hold back 1 for CNC screw locations at each deck.",
      "Glue the toe kick in between, under the bottom.",
      "Hang the left door.",
      "Hang the right door.",
    ]);
    expect(c).toEqual({ why: "The space needs 3 to 12 corners." });
    for (const bad of [null, {}, { spaces: [] }, { spaces: Array(MOST_ASKED + 1).fill(askOf(alcove)) }]) expect(thrown(() => voidOffers(bad, at()))).toMatch(/^Ask about/);
  });
  it("makes nothing in a cabinet, or in another filler; a cabinet that only touches, or hangs above, is no bar", () => {
    const box = (x: number, z = 0, name = "Base 4") => ({ id: 1, name, width: 24 * IN, depth: 24 * IN, height: 31 * IN, world: { ...turned, linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [x * IN, 0, z * IN] as [number, number, number] } });
    const ask = askOf(alcove);
    expect(thrown(() => planMakeVoid(ask, at({ others: [box(29)] })))).toBe("Base 4 stands in this space. Move it, then click the space again.");
    expect(thrown(() => planMakeVoid(ask, at({ others: [box(30), box(-24), box(5, 54, "Wall 2")] })))).toBeNull();
    const foot = footprint(readVoid(ask).outline, readVoid(ask).frame);
    expect(thrown(() => planMakeVoid(ask, at({ fillers: [{ name: "Void filler 1", foot }] })))).toMatch(/^Void filler 1 is already/);
  });
  it("takes the place of the cabinets it is told of, the ones that stand there and no other", () => {
    const box = (id: number, x: number, z = 0) => ({ id, name: `Wall ${id}`, width: 24 * IN, depth: 12 * IN, height: 31 * IN, world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [x * IN, 0, z * IN] as [number, number, number] } });
    const others = [box(1, -2), box(2, 20), box(3, 60), box(4, 5, 54)];
    const named = (instead: unknown) => () => planMakeVoid({ ...askOf(alcove), instead }, at({ others }));
    // 3 stands elsewhere and 4 hangs above: named or not, they stay.
    expect(named([1, 2, 3, 4])().gone.map((c) => c.id)).toEqual([1, 2]);
    expect(thrown(named([1]))).toBe("Wall 2 stands in this space. Move it, then click the space again.");
    expect(planMakeVoid(askOf(alcove), at({ others: [box(3, 60)] })).gone).toEqual([]);
    for (const bad of ["1", [1.5], [null], {}, Array(MOST_ASKED + 1).fill(1)]) expect(thrown(named(bad))).toBe("Say which cabinets it takes the place of.");
  });
  it("leaves the settings of the panel's next cabinet as they were", () => {
    const draft = Object.freeze({ ...applyPreset(defaults(false), "drawers", false) });
    expect(() => planMakeVoid(askOf(alcove), at({ draft }))).not.toThrow();
  });
});
