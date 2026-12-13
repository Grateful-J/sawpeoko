// The plan of a void filler (plugins/cabinet-generator/voidplan.js): its uprights and its decks' outline, in any units. The numbers are
// worked by hand: uprights 1 thick, nothing left at the walls, tongues 1/4.
import { describe, expect, it } from "vitest";
import { flatImportOp, importOp, type Part } from "../../plugins/cabinet-generator/cabinet.js";
import { apart, area, footOf, inside, layout, mouth, outlineProblem, plate, reach, seated, squareSides, uprightsOf, type Shape, type V2 } from "../../plugins/cabinet-generator/voidplan.js";
import { solidProblem, volumeOf } from "./solids.testkit";

const shape = (outline: V2[], width: number): Shape => ({ outline, width, gaps: outline.map(() => 0), t: 1 });
const square = shape([[0, 0], [20, 0], [20, 12], [0, 12]], 20);
/** A 45 degree wall cut off the back right corner. */
const cut = shape([[0, 0], [20, 0], [20, 6], [14, 12], [0, 12]], 20);
/** A side that leans out at 45 degrees on the right. */
const lean = shape([[0, 0], [20, 0], [32, 12], [0, 12]], 20);
const round = (p: V2[]) => p.map((a) => a.map((v) => Math.round(v * 1e6) / 1e6 + 0));

describe("the plan of a void filler", () => {
  it("a square space: the sides run the whole depth and cover the back's ends", () => {
    const us = uprightsOf(square, { left: 0, right: 20 });
    expect(us.map((u) => round(footOf(u, 1)))).toEqual([
      [[20, 0], [20, 12], [19, 12], [19, 0]],
      [[19, 12], [1, 12], [1, 11], [19, 11]],
      [[0, 12], [0, 0], [1, 0], [1, 12]],
    ]);
    expect(squareSides(square)).toEqual({ left: 0, right: 20 });
  });

  it("an angled wall: square ends that meet at the inside corner", () => {
    const [right, angled] = uprightsOf(cut, { left: 0, right: 20 });
    const near = Math.SQRT2 - 1; // the inside corner is this far in front of the outside one
    expect(right.length).toBeCloseTo(6 - near, 9);
    expect(angled.length).toBeCloseTo(6 * Math.SQRT2 - 2 * near, 9);
    expect(apart(footOf(right, 1), footOf(angled, 1))).toBe(true);
  });

  it("a side that leans out starts behind the front, and says how far it reaches into the opening", () => {
    const [right] = uprightsOf(lean, { left: 0, right: 20 });
    for (const [, y] of footOf(right, 1)) expect(y).toBeGreaterThan(-1e-9);
    expect(reach(lean, 5).right).toBeCloseTo(20 - Math.SQRT1_2, 9);
    expect(squareSides(lean).right).toBeNull();
    // In front of the opening the wall goes on the other way: 2 in front of it, 2 nearer.
    expect(mouth(lean, -2).right).toBeCloseTo(18, 9);
  });

  it("the decks run into every dado, round a post, and are notched at it", () => {
    const o = { ...lean, tongue: 0.25, notch: 0.5, front: 0, clear: 0.1, least: 1, posts: { left: 0, right: 18, depth: 4 } };
    const { deck, uprights, own } = layout(o);
    expect(own).toEqual({ left: true, right: false });
    expect(area(deck)).toBeGreaterThan(0);
    // The post stands from 17 to 18, 4 deep: a tongue's depth into it, 1/10 clear behind it and beside it.
    expect(round(deck)).toEqual(expect.arrayContaining([[17, 0], [17, 0.5], [17.25, 0.5], [17.25, 4.1], [18.1, 4.1], [18.1, 0.5]]));
    for (const u of uprights.slice(0, 2)) expect(seated(deck, u, 0.75)).toBeGreaterThan(1);
  });

  it("says what is wrong with an outline", () => {
    expect(outlineProblem(square.outline)).toBe("");
    expect(outlineProblem([...square.outline].reverse())).not.toBe("");
    expect(outlineProblem([[0, 0], [20, 0], [10, 4], [20, 12], [0, 12]])).toMatch(/round a corner/);
    expect(outlineProblem([[0, 0], [20, 0], [20, 0], [0, 12]])).toMatch(/one place/);
    expect(inside(square.outline, [10, 6])).toBe(true);
    expect(inside(square.outline, [21, 6])).toBe(false);
  });

  it("a plate of any outline is a closed solid of its area times its thickness", () => {
    const { deck } = layout({ ...lean, tongue: 0.25, notch: 0.5, front: 0, clear: 0.1, least: 1, posts: { left: 0, right: 18, depth: 4 } });
    const p = plate("Deck", deck, 0.5);
    expect(solidProblem(p.mesh)).toBeNull();
    expect(volumeOf(p.mesh)).toBeCloseTo(area(deck) * 0.5, 9);
  });
});

it("a copy can be turned in its cabinet; one that is not imports as it always did", () => {
  const part = (turn?: number[][]): Part => ({ name: "P", material: "Cabinet plywood", blank: [1, 1, 1], copies: [{ at: [1, 2, 3], ...(turn ? { turn } : {}) }], mesh: { name: "P", positions: [], faces: [], merge_coplanar: false }, grain: "length" });
  const quarter = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
  const xform = (op: unknown, child = false) => { const o = op as { nodes: { xform: unknown }[]; definitions: { children?: { xform: unknown }[] }[] }; return child ? o.definitions[1].children![0].xform : o.nodes[0].xform; };
  const at = { linear: quarter, translation: [5, 0, 0] as [number, number, number] };
  expect(xform(flatImportOp([part()], at))).toEqual({ linear: quarter, translation: [3, 1, 3] });
  expect(xform(flatImportOp([part(quarter)], at))).toEqual({ linear: [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], translation: [3, 1, 3] });
  expect(xform(importOp([part()], undefined, "C", "C"), true)).toEqual({ linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [1, 2, 3] });
  expect(xform(importOp([part(quarter)], undefined, "C", "C"), true)).toEqual({ linear: quarter, translation: [1, 2, 3] });
});
