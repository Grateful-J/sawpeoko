import { describe, expect, it } from "vitest";
import { emptyRoom, frameOnRun, readRoom, tops, type Cab, type Room, type Run } from "../../plugins/room-layout/room.js";
import { readEstimate, SQ_FT, topAreas, topCost, unionArea, WASTE, withWaste } from "../../plugins/room-layout/countertops.js";
import { FILL_NAME, wallFills, type Slab } from "../../plugins/room-layout/topfill.js";

const IN = 0.0254;
const D = 23 / 32;
type P2 = [number, number];
const P = (x: number, y: number): P2 => [x * IN, y * IN];
const sqin = (m2: number) => m2 / (IN * IN);
const base = (id: string, wall: number | string, from: number, to: number, depth = 24): Run => ({ id, wall, from: from * IN, to: to * IN, kind: "base", depth: depth * IN, height: 34.5 * IN, bottom: 0 });
const walls = (pts: P2[], closed = true): Room => {
  const r = emptyRoom(false);
  r.walls.pts = pts;
  r.walls.closed = closed;
  return r;
};
const cab = (rm: Room, r: Run, id: number, w: number, d: number, t: number, h = 34.5): Cab => {
  const b = { min: [0, -D * IN, 0] as [number, number, number], max: [w * IN, d * IN, h * IN] as [number, number, number] };
  return { id, name: `Base ${id}`, ...b, world: frameOnRun(rm, r, b, t * IN, 0, 0) };
};
const fills = (rm: Room, cabs: Cab[] = []) => wallFills(rm, cabs, tops(rm, cabs));
const areas = (f: Slab[]) => f.map((s) => sqin(unionArea([s.poly])));
const total = (f: Slab[]) => areas(f).reduce((a, b) => a + b, 0);
const box = (x0: number, y0: number, x1: number, y1: number, name = "Top X", z = 34.5): Slab => ({ name, poly: [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], z0: z * IN, z1: (z + 1.5) * IN });

/** A bay: 100 wide, straight up 40 at both sides, then in at 45 degrees by 20 to a back wall 60 long at y 60. The floor is below. */
const bay = () => walls([P(100, 0), P(100, 40), P(80, 60), P(20, 60), P(0, 40), P(0, 0)], false);

describe("a bay behind a straight row", () => {
  // The top runs from wall to wall, y 13 to 38. Behind it: 100 x 2 to where the walls turn in at y 40, then (100 + 60) / 2 x 20.
  // 200 + 1600 = 1800 sq in, beside the row's own 2500.
  const row = [box(0, 13, 100, 38)];
  it("is filled to all three walls, at the row's height", () => {
    const f = wallFills(bay(), [], row);
    expect(f.map((s) => s.name)).toEqual([FILL_NAME]);
    expect(total(f)).toBeCloseTo(1800, 4);
    expect([f[0].z0 / IN, f[0].z1 / IN]).toEqual([34.5, 36]);
    expect(sqin(topAreas([...row, ...f]).total)).toBeCloseTo(4300, 4);
  });
  it("is filled the same whichever way the walls were drawn", () => {
    const r = bay();
    r.walls.pts.reverse();
    r.walls.flip = !r.walls.flip;
    expect(total(wallFills(r, [], row))).toBeCloseTo(1800, 4);
  });
  it("is filled round a deeper piece in the middle (the wine fridge): its part is not counted twice", () => {
    // 24 x 7 of it stands behind the row.
    const f = wallFills(bay(), [], [...row, box(38, 20, 62, 45)]);
    expect(total(f)).toBeCloseTo(1800 - 24 * 7, 4);
  });
  it("is left open when the row stops short of a wall by more than a scribe, and shut when by less", () => {
    expect(wallFills(bay(), [], [box(3, 10, 100, 39)])).toEqual([]);
    // 1 1/2 in off the left wall over its whole 29: 43.5 sq in of slit, and the bay behind y 39: 100 x 1 and (100 + 60) / 2 x 20.
    // One piece: the lines across the slit are no seams, and leave no pinhole at the corner they meet at.
    const f = wallFills(bay(), [], [box(1.5, 10, 100, 39)]);
    expect(f).toHaveLength(1);
    expect(total(f)).toBeCloseTo(43.5 + 100 + 1600, 4);
  });
  it("is nothing with the countertops off, or with none", () => {
    const r = bay();
    expect(wallFills({ ...r, top: { ...r.top, on: false } }, [], row)).toEqual([]);
    expect(wallFills(r, [], [])).toEqual([]);
    expect(wallFills(r, [], [box(0, 20, 100, 45, "Bar H1", 40.5)])).toEqual([]);
  });
});

describe("an empty corner between two runs", () => {
  // Walls 144 x 120; run A on wall 1 from x 24, run B on wall 4 from the corner's 24 up. The corner is 24 x 24.
  const room = () => {
    const r = walls([P(0, 0), P(144, 0), P(144, 120), P(0, 120)]);
    r.runs = [base("A", 0, 24, 100), base("B", 3, 40, 96)];
    return r;
  };
  it("is filled: 24 x 24", () => expect(total(fills(room()))).toBeCloseTo(576, 4));
  it("is filled with no overhang, when the two tops only meet at a point", () => {
    const r = room();
    r.top.overhang = 0;
    expect(total(fills(r))).toBeCloseTo(576, 4);
  });
  it("is filled behind a 2 in gap a cabinet's front looks into, and not a 3 in one", () => {
    // A goes to the corner (0 to 100, 25 out). B stops 2 in short of A's edge: a slot 25 x 2 in front of A's first cabinet.
    const at = (gap: number) => {
      const r = room();
      r.runs = [base("A", 0, 0, 100), base("B", 3, 40, 120 - 25 - gap)];
      return fills(r, [cab(r, r.runs[0], 1, 50, 23.25, 0), cab(r, r.runs[0], 2, 50, 23.25, 50)]);
    };
    expect(total(at(2))).toBeCloseTo(25 * 2, 4);
    expect(at(3)).toEqual([]);
  });
  it("is left when a tall cabinet or a refrigerator stands in it, and filled over a low one", () => {
    const r = room();
    const corner = (h: number): Cab => ({ id: 9, name: "In the corner", min: [0, 0, 0], max: [20 * IN, 20 * IN, h * IN], world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [2 * IN, 2 * IN, 0] } });
    const slabs = tops(r);
    expect(wallFills(r, [corner(84)], slabs)).toEqual([]);
    expect(total(wallFills(r, [corner(30)], slabs))).toBeCloseTo(576, 4);
  });
});

describe("floor is never filled", () => {
  const closed = () => walls([P(0, 0), P(120, 0), P(120, 120), P(0, 120)]);
  it("inside four runs, all round", () => {
    const r = closed();
    r.runs = [0, 1, 2, 3].map((w) => base("ABCD"[w], w, 0, 120));
    expect(fills(r)).toEqual([]);
  });
  it("in a narrow aisle the cabinets open into, shut at both ends", () => {
    // Two rows 25 out in a room 80 wide: a 30 in aisle between two walls, narrower than a walkway, with no door drawn.
    const r = walls([P(0, 0), P(80, 0), P(80, 120), P(0, 120)]);
    r.runs = [base("A", 1, 0, 120), base("B", 3, 0, 120)];
    expect(fills(r)).toEqual([]);
  });
  it("behind a peninsula that cuts the room in two: no front there, and it is 36 in wide or more", () => {
    const r = closed();
    r.halves = [{ id: 1, a: P(0, 60), b: P(120, 60), thickness: 0, height: 34.5 * IN }];
    r.runs = [base("A", "h1a", 0, 120)];
    expect(fills(r)).toEqual([]);
  });
  it("in a small closed room with one cabinet and no door drawn: a place 67 in from its top is no gap", () => {
    // 96 x 30, narrower than a walkway, and 5 in in front of the cabinet: too little to stand in. It was all paved (2026-12-29).
    const r = walls([P(0, 0), P(96, 0), P(96, 30), P(0, 30)]);
    r.runs = [base("A", 0, 0, 28.5)];
    expect(fills(r, [cab(r, r.runs[0], 1, 28.5, 23.25, 0)])).toEqual([]);
  });
  it("past 24 in from every top, where stone needs carrying: a bay 24 deep is filled, one a half inch deeper is not", () => {
    // Behind a row to y 36 the bay is 24 deep, 100 x 4 and (100 + 60) / 2 x 20.
    expect(total(wallFills(bay(), [], [box(0, 11, 100, 36)]))).toBeCloseTo(2000, 4);
    expect(wallFills(bay(), [], [box(0, 10.5, 100, 35.5)])).toEqual([]);
  });
  it("where a doorway opens, however narrow; a window there is no doorway", () => {
    const r = bay();
    const row = [box(0, 13, 100, 38)];
    const hole = (kind: "door" | "walkway" | "window") => ({ ...r, openings: [{ id: 1, wall: 2, from: 10 * IN, to: 40 * IN, kind, sill: 0, head: 80 * IN }] });
    expect(wallFills(hole("door"), [], row)).toEqual([]);
    expect(wallFills(hole("walkway"), [], row)).toEqual([]);
    expect(total(wallFills(hole("window"), [], row))).toBeCloseTo(1800, 4);
  });
  it("behind a range the tops stop at", () => {
    const r = closed();
    r.runs = [base("A", 0, 0, 120)];
    const range = { id: 1, kind: "range", name: "Range", run: "A", at: 45 * IN, width: 30 * IN, height: 36 * IN, depth: 25 * IN, bottom: 0, clear: { left: 0, right: 0, above: 0 }, counter: "stop", opens: "front" };
    const read = readRoom({ ...r, appliances: [range] })!;
    expect(read.appliances).toHaveLength(1);
    expect(tops(read)).toHaveLength(2);
    expect(fills(read)).toEqual([]);
  });
});

describe("whatever the layout", () => {
  // Tops thrown into the bay: what fills lies in the room, over no top and over no other fill, and every hole left is open floor.
  it("a fill never covers a top, another fill or a wall (400 layouts)", () => {
    let seed = 7;
    const rnd = (a: number, b: number) => a + (((seed = (seed * 16807) % 2147483647) - 1) / 2147483646) * (b - a);
    const room = bay();
    const floor: P2[] = room.walls.pts as P2[];
    let filled = 0;
    for (let n = 0; n < 400; n++) {
      const slabs = Array.from({ length: 1 + Math.floor(rnd(0, 4)) }, (_, i) => {
        const [x, y] = [rnd(0, 60), rnd(0, 25)];
        return box(x, y, Math.min(100, x + rnd(15, 100)), Math.min(39, y + rnd(8, 30)), `Top ${i}`);
      });
      const f = wallFills(room, [], slabs);
      filled += f.length;
      const polys = [...slabs, ...f].map((s) => s.poly);
      expect(unionArea(polys)).toBeCloseTo(unionArea(slabs.map((s) => s.poly)) + f.reduce((s, x) => s + unionArea([x.poly]), 0), 7);
      expect(unionArea([...polys, floor])).toBeCloseTo(unionArea([floor]), 7);
    }
    expect(filled).toBeGreaterThan(40);
  });
});

describe("a saved room", () => {
  it("keeps the choice, and one saved before says nothing", () => {
    const r = bay();
    expect(readRoom(JSON.parse(JSON.stringify(r)))!.top).toEqual({ on: true, thickness: 1.5 * IN, overhang: IN });
    expect(readRoom(JSON.parse(JSON.stringify({ ...r, top: { ...r.top, fill: true } })))!.top.fill).toBe(true);
    expect("fill" in readRoom({ ...r, top: { ...r.top, fill: "yes" } })!.top).toBe(false);
  });
});

describe("the estimate", () => {
  it("allows 15% to start, and refuses nonsense", () => {
    expect(readEstimate(null)).toEqual({ waste: WASTE, price: null });
    expect(readEstimate({ waste: 0, price: 80 })).toEqual({ waste: 0, price: 80 });
    for (const bad of [{ waste: -1, price: -5 }, { waste: 40, price: 0 }, { waste: "x", price: Infinity }]) expect(readEstimate(bad)).toEqual({ waste: WASTE, price: null });
  });
  it("is the area and its waste at the price", () => {
    expect(withWaste(100, 0.15)).toBeCloseTo(115, 12);
    // 50 sq ft at $65 is 3250, with 15% 3737.50.
    expect(topCost(50 * SQ_FT, 0.15, 65, "Stone")).toBe("About $3,250 to $3,740 installed: Stone at $65 a sq ft.");
    expect(topCost(50 * SQ_FT, 0, 65)).toBe("About $3,250 installed at $65 a sq ft.");
    expect(topCost(50 * SQ_FT, 0.15, null)).toBeNull();
    expect(topCost(0, 0.15, 65)).toBeNull();
  });
});
