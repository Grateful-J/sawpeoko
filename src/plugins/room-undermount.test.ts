import { describe, expect, it } from "vitest";
import { emptyRoom, tops, type Cab, type Run } from "../../plugins/room-layout/room.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { plate } from "../../plugins/room-layout/solidplate.js";
import { WALL } from "../../plugins/cabinet-generator/undermount.js";
import { solidProblem, volumeOf } from "./solids.testkit.js";

const IN = 0.0254;

describe("a plate with holes", () => {
  it("is its outline less its holes, whichever way either is wound, and turned or mirrored", () => {
    const sq = (a: number, b: number): [number, number][] => [[a, a], [b, a], [b, b], [a, b]];
    for (const outer of [sq(0, 10), sq(0, 10).reverse()]) for (const hole of [sq(2, 5), sq(2, 5).reverse()])
      for (const place of [undefined, (u: number, v: number, w: number): [number, number, number] => [u, w, v], (u: number, v: number, w: number): [number, number, number] => [-u, v, w]]) {
        const m = plate(outer, [hole], 1, 3, place);
        expect(solidProblem(m)).toBeNull();
        expect(volumeOf(m)).toBeCloseTo((100 - 9) * 2, 9);
      }
  });
});

describe("the countertop over an undermount sink", () => {
  /** A 40 in sink base at `x` in on a run along wall 1, its sink's drawn box `w` x `d` in, `front` in from the wall at its near side. */
  function counter(under: boolean, w = 34.25, x = 30, dn = 4) {
    const room = emptyRoom(false);
    room.walls.pts = [[0, 0], [120 * IN, 0], [120 * IN, 120 * IN], [0, 120 * IN]];
    room.walls.closed = true;
    room.runs = [{ id: "A", wall: 0, from: 0, to: 100 * IN, kind: "base", depth: 24 * IN, height: 34.5 * IN, bottom: 0 } as Run];
    // The cabinet's own axes: x along its front from its left, y = 0 the front, the back to the wall.
    const cab: Cab = {
      id: 1, name: "A1 · Sink base 1", min: [0, -0.75 * IN, 0], max: [40 * IN, 23.25 * IN, 34.5 * IN],
      world: { linear: [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], translation: [(x + 40) * IN, 23.25 * IN, 0] },
      sink: { min: [(x + 20 - w / 2) * IN, dn * IN, 25 * IN], max: [(x + 20 + w / 2) * IN, (dn + 16.25) * IN, 34.5 * IN] }, ...(under ? { sinkUnder: true } : {}),
    };
    return { room, cab };
  }

  it("has a hole over the bowl, inside its walls, and its edge and area stay whole", () => {
    const { room, cab } = counter(true);
    const [top] = tops(room, [cab]);
    expect(top.shape).toBeUndefined();
    expect(top.holes).toHaveLength(1);
    const xs = top.holes![0].map((p) => p[0] / IN);
    const ys = top.holes![0].map((p) => p[1] / IN);
    expect(Math.min(...xs)).toBeCloseTo(33, 6);
    expect(Math.max(...xs)).toBeCloseTo(67, 6);
    expect(Math.min(...ys)).toBeCloseTo(4.125, 6);
    expect(Math.max(...ys)).toBeCloseTo(20.125, 6);
    // The wall the hole leaves round the bowl is the one the cabinet generator draws.
    expect(Math.min(...xs) - (50 - 34.25 / 2)).toBeCloseTo(WALL / IN, 6);
    const item = roomItems(room, [cab]).find((i) => i.tag === "tops")!;
    expect(solidProblem(item)).toBeNull();
    expect(item.name).toBe(top.solid);
    // Its corners are drawn round, 3/4 in, in four facets each: what a square leaves round a 16-sided shape.
    const round = 0.75 ** 2 * (4 - 8 * Math.sin(Math.PI / 8));
    const whole = roomItems(room, [{ ...cab, sink: undefined, sinkUnder: undefined }]).find((i) => i.tag === "tops")!;
    expect((volumeOf(whole) - volumeOf(item)) / IN ** 3).toBeCloseTo((34 * 16 - round) * (top.z1 - top.z0) / IN, 4);
  });

  it("is named for where the sink is and its size, so a sink that moves or changes is noticed", () => {
    const named = (w?: number, x?: number, dn?: number) => { const { room, cab } = counter(true, w, x, dn); return tops(room, [cab])[0].solid; };
    expect(new Set([named(), named(30.25), named(34.25, 32), named(34.25, 30, 3)]).size).toBe(4);
  });

  it("a top with no sink, or a farmhouse one, is what it was", () => {
    const { room, cab } = counter(false);
    expect(tops(room, [{ ...cab, sink: undefined }])[0]).not.toHaveProperty("holes");
    const farm = tops(room, [cab])[0];
    expect(farm).not.toHaveProperty("holes");
    expect(farm.shape).toBeDefined();
  });

  it("a bowl the top does not cover makes no hole", () => {
    const { room, cab } = counter(true, 34.25, 30, 12);
    expect(tops(room, [cab])[0]).not.toHaveProperty("holes");
  });
});
