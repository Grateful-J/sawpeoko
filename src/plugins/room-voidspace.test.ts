// The space under a click (plugins/room-layout/voidspace.js): a bay with a 45 degree wall at each end, cabinets on either side. What is
// offered is held to the room itself (never over a wall or a neighbour, never in front of a door) and to the Cabinet generator, which
// takes every shape the room sends it: the two plugins meet only here and in the app. Inches, worked by hand.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planVoid, readVoid } from "../../plugins/cabinet-generator/voidbox.js";
import { apart, inside, outlineProblem } from "../../plugins/cabinet-generator/voidplan.js";
import { emptyRoom, segs, signedArea, type Cab, type Room, type V2 } from "../../plugins/room-layout/room.js";
import { askFor, besideOf, fillerTops, middle, MOST_FRONTS, refitOf, sameSpace, spacesAt, type Filler, type Space } from "../../plugins/room-layout/voidspace.js";
import { project, random } from "./void.testkit";

const IN = 0.0254;
const inch = (p: V2[]) => p.map((a) => a.map((v) => Math.round((v / IN) * 100) / 100 + 0));
/** A room whose walls go through these corners (inches), the room on their left. */
const roomOf = (pts: V2[], more: Partial<Room> = {}): Room => ({ ...emptyRoom(), walls: { ...emptyRoom().walls, pts: pts.map(([x, y]) => [x * IN, y * IN]), closed: false, flip: false }, ...more });
/** A base cabinet with its back left corner (facing it) at a place, turned: 0 faces -y, 90 faces +x, and so on. 3/4 in doors stand in front of its box. */
const base = (id: number, x: number, y: number, turn: number, w: number, d: number, name = `Base ${id}`): Cab => {
  const [c, s] = [Math.round(Math.cos((turn * Math.PI) / 180)), Math.round(Math.sin((turn * Math.PI) / 180))];
  return { id, name, kind: "base", sideDepth: d * IN, min: [0, -0.75 * IN, 0], max: [w * IN, d * IN, 31 * IN], world: { linear: [[c, -s, 0], [s, c, 0], [0, 0, 1]], translation: [(x + d * s) * IN, (y - d * c) * IN, 3.5 * IN] } };
};
/** A bay: a wall along y = 100 from x = 100 back to x = 22, 45 degrees down to (0, 78), along x = 0 to y = 22, 45 degrees to (22, 0). */
const BAY: V2[] = [[100, 100], [22, 100], [0, 78], [0, 22], [22, 0], [100, 0]];
const bay = roomOf(BAY);
/** On the back wall (x = 0, facing +x), 24 deep, from y = 54 to 78; and on the top wall (facing -y), 12 deep, from x = 34 on. */
const back = base(1, 0, 54, 90, 24, 24);
const top = base(2, 34, 100, 0, 30, 12);
const at = (cabs: Cab[], x: number, y: number, room = bay, fillers: Filler[] = []) => spacesAt(room, besideOf(room, cabs, fillers), [x * IN, y * IN]);
const plan = (s: Space) => planVoid(readVoid(askFor(s)), { draft: defaults(false), project: project(), metric: false });
const asFiller = (s: Space, id = 9): Filler => ({ id, name: `Void filler ${id}`, by: s.by, outline: s.outline, wall: s.wall, width: s.front.width, at: s.front.at, dir: s.front.dir, turn: s.turn, fillers: { left: null, right: null }, shelves: 1, hinge: null, height: s.top ?? 35 * IN, proud: 0.75 * IN });

describe("the space under a click", () => {
  it("a bay's corner: across it from one row to the other, its back on the angled wall", () => {
    const { spaces, error } = at([back, top], 14, 84);
    expect(error).toBe("");
    const s = spaces[0];
    expect(s.by).toBe("corner");
    // Facing the corner from the room, the row on the back wall is on the left: its front corner is (24, 78), the top row's (34, 88).
    expect(inch(s.outline)).toEqual([[24, 78], [34, 88], [34, 100], [22, 100], [0, 78]]);
    expect(s.wall).toEqual([false, false, true, true, false]);
    expect(s.front.width / IN).toBeCloseTo(Math.hypot(10, 10), 6);
    expect([s.turn.left, s.turn.right].map((v) => Math.round((v * 180) / Math.PI))).toEqual([45, 45]);
  });

  it("with nothing on one side, in line with the row that is there, to the wall", () => {
    const { spaces } = at([back], 14, 84);
    expect(spaces.map((s) => s.by)).toEqual(["line"]);
    // 24 in out from the back wall, from the row's end to the wall along the top; its 2 in of that wall is too short for an upright.
    expect(inch(spaces[0].outline)).toEqual([[24, 78], [24, 100], [0, 78]]);
    expect(spaces[0].turn).toEqual({ left: 0, right: 0 });
  });

  it("a wine fridge standing off its wall for air: the slot behind it is no way in, and 5 in is", () => {
    // Its back 2 3/4 in off the back wall: from its end to the wall along the top, in line with its front, the whole depth to the angled wall.
    const { spaces, error } = at([base(1, 2.75, 54, 90, 24, 21.25)], 14, 84);
    expect(error).toBe("");
    expect(inch(spaces[0].outline)).toEqual([[24, 78], [24, 100], [0, 78]]);
    expect(at([base(1, 5, 54, 90, 24, 19)], 14, 84).error).toMatch(/open on a side/);
    // Shut all along, as before: the same shape as with its back on the wall.
    expect(inch(at([back], 14, 84).spaces[0].outline)).toEqual(inch(spaces[0].outline));
  });

  it("a blind end: behind the end of a row round the corner, opening only where that row does not stand", () => {
    // A row out from the bottom wall's corner, facing +y (its end flush with x = 22), and the back wall's row from y = 40.
    const side = base(3, 46, 0, 180, 24, 12);
    const { spaces } = at([base(1, 0, 40, 90, 24, 24), side], 12, 25);
    const s = spaces.find((x) => x.by === "end")!;
    expect(inch(s.outline)).toEqual([[22, 0], [22, 40], [0, 40], [0, 22]]);
    expect(s.wall).toEqual([false, false, true, true]);
    // Facing it, left is the low end: it is shut for the 12 in the other row stands there.
    expect(inch([s.front.at])).toEqual([[22, 12]]);
    expect(s.front.width / IN).toBeCloseTo(28, 6);
    expect(Math.round((s.turn.left * 180) / Math.PI)).toBe(90);
    expect(plan(s).info.strips.left / IN).toBeCloseTo(3, 6);
  });

  it("an alcove between two cabinets on a straight wall is square", () => {
    const { spaces } = at([base(1, 30, 100, 0, 20, 24), base(2, 70, 100, 0, 20, 24)], 60, 90);
    expect(spaces.map((s) => s.by)).toEqual(["line"]);
    expect(inch(spaces[0].outline)).toEqual([[50, 76], [70, 76], [70, 100], [50, 100]]);
  });

  it("a run still empty, an appliance and another filler stand there too; uppers do not", () => {
    const run = { id: "K", wall: 0, from: 0, to: 66 * IN, kind: "base" as const, depth: 12 * IN, height: 31 * IN, bottom: 0 };
    const room = { ...bay, runs: [run] };
    expect(inch(at([back], 14, 84, room).spaces[0].outline)).toEqual(inch(at([back, top], 14, 84).spaces[0].outline));
    const wine = { id: 1, kind: "wine", name: "Wine fridge", run: "J", at: 0.25 * IN, width: 23.5 * IN, height: 33 * IN, depth: 24 * IN, bottom: 0, clear: { left: 0.25 * IN, right: 0.25 * IN, above: 0 }, counter: "over", opens: "front" };
    const cooled = { ...room, runs: [run, { ...run, id: "J", wall: 2, from: 0, to: 24 * IN, depth: 24 * IN }], appliances: [wine] } as unknown as Room;
    expect(inch(at([], 14, 84, cooled).spaces[0].outline)).toEqual([[24, 78], [34, 88], [34, 100], [22, 100], [0, 78]]);
    const first = at([back, top], 14, 84).spaces[0];
    expect(at([back, top], 14, 84, bay, [asFiller(first)]).error).toMatch(/^Void filler 9 stands here/);
    const upper: Cab = { ...top, kind: "wall", world: { ...top.world, translation: [top.world.translation[0], top.world.translation[1], 54 * IN] } };
    expect(at([back, upper], 14, 84).spaces.map((s) => s.by)).toEqual(["line"]);
  });

  it("lines up with a neighbour's box, not its doors, wherever the neighbour's own axes start", () => {
    // Made beside another, a cabinet's axes can start 1 1/2 in off its box (the owner's kitchen, 2026-12-12).
    const off = (c: Cab, by: number): Cab => ({ ...c, min: [c.min[0], c.min[1] - by * IN, c.min[2]], max: [c.max[0], c.max[1] - by * IN, c.max[2]], world: { ...c.world, translation: c.world.translation.map((v, k) => v + c.world.linear[k][1] * by * IN) as [number, number, number] } });
    const want = inch(at([back, top], 14, 84).spaces[0].outline);
    for (const by of [1.5, -1.5, 40]) expect(inch(at([off(back, by), off(top, by)], 14, 84).spaces[0].outline), `${by}`).toEqual(want);
    // With no sides to read (not the generator's), its front is as far out as anything on it.
    expect(inch(at([{ ...back, sideDepth: undefined }], 14, 84).spaces[0].outline)[0]).toEqual([24.75, 78]);
  });

  it("says what to do where there is no such space", () => {
    expect(at([], 14, 84).error).toMatch(/^Nothing stands beside this space/);
    expect(at([back, top], 12, 60).error).toBe("Base 1 stands here. Click the empty space beside it.");
    expect(at([back, top], 70, 50).error).toMatch(/open on a side/);
    expect(spacesAt(emptyRoom(), [], [0, 0]).error).toMatch(/^Draw the walls first/);
    const door = { id: 1, wall: 1, from: 2 * IN, to: 28 * IN, kind: "door" as const, sill: 0, head: 80 * IN };
    expect(at([back, top], 14, 84, { ...bay, openings: [door] }).error).toBe("A door opens into this space: leave it clear.");
    expect(at([back, top], 14, 84, { ...bay, openings: [{ ...door, kind: "window", sill: 40 * IN }] }).error).toBe("");
  });

  it("in 400 random bays: never over a wall, a neighbour or the floor in front of its doors, and the Cabinet generator takes every one", () => {
    const rnd = random(45);
    let offered = 0;
    let planned = 0;
    const lines = new Set<string>();
    for (let n = 0; n < 400; n++) {
      const [w, h, a, b] = [60 + rnd() * 80, 60 + rnd() * 80, 8 + rnd() * 24, 8 + rnd() * 24];
      const pts: V2[] = [[w + 60, h], [a, h], [0, h - b], [0, 0], [w + 60, 0]];
      const room = roomOf(pts);
      const one = base(1, 0, h - b - 18 - rnd() * 14 - (rnd() < 0.5 ? 0 : rnd() * 12), 90, 18, 12 + rnd() * 14);
      const two = base(2, a + (rnd() < 0.5 ? 0 : rnd() * 16) + rnd() * 10, h, 0, 24, 12 + rnd() * 14);
      const cabs = rnd() < 0.8 ? [one, two] : [one];
      const beside = besideOf(room, cabs);
      const { spaces, error } = spacesAt(room, beside, [(a / 2 + rnd() * 6) * IN, (h - b / 2 - rnd() * 6) * IN]);
      expect(spaces.length).toBeLessThanOrEqual(MOST_FRONTS);
      expect(!!error).toBe(!spaces.length);
      for (const s of spaces) {
        offered++;
        const say = `bay ${n} ${s.by} ${JSON.stringify(inch(s.outline))}`;
        for (const x of beside) {
          expect(apart(s.outline.map((p) => [p[0], p[1]]), x.poly) || overlap(s.outline, x.poly) < 0.01, `${say} in ${x.name}`).toBe(true);
          const f = x.front!;
          const before = [f.left, f.right].map((p): V2 => [p[0] + f.out[0] * 3 * IN, p[1] + f.out[1] * 3 * IN]);
          const mid: V2 = [(before[0][0] + before[1][0]) / 2, (before[0][1] + before[1][1]) / 2];
          expect(inside(s.outline, mid, 0), `${say} in front of ${x.name}`).toBe(false);
        }
        for (const g of segs(room.walls)) for (const p of s.outline) {
          const k = ((p[0] - g.a[0]) * g.dir[0] + (p[1] - g.a[1]) * g.dir[1]) / g.len;
          if (k > 0 && k < 1) expect((p[0] - g.a[0]) * g.n[0] + (p[1] - g.a[1]) * g.n[1], `${say} over a wall`).toBeGreaterThan(-1e-6);
        }
        const ask = readVoid(askFor(s));
        expect(outlineProblem(ask.outline), say).toBe("");
        try { plan(s); planned++; } catch (e) { lines.add((e as Error).message); }
      }
    }
    expect(offered).toBeGreaterThan(300);
    expect(planned).toBeGreaterThan(offered * 0.7);
    for (const l of lines) expect(l).toMatch(/^[A-Z].*\.$/);
  }, 60_000);
});

/** How far two outlines overlap, at most, across any side of either (inches). */
function overlap(p: V2[], q: V2[]) {
  let least = Infinity;
  for (const s of [p, q]) s.forEach((a, i) => {
    const b = s[(i + 1) % s.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: V2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const [x, y] = [p, q].map((t) => t.map((c) => c[0] * n[0] + c[1] * n[1]));
    least = Math.min(least, (Math.min(Math.max(...x), Math.max(...y)) - Math.max(Math.min(...x), Math.min(...y))) / IN);
  });
  return least;
}

describe("the countertop over a filler", () => {
  const topped: Room = { ...bay, top: { on: true, thickness: 1.5 * IN, overhang: 1 * IN } };
  const slab = (x0: number, y0: number, x1: number, y1: number) => ({ poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]): V2 => [x * IN, y * IN]), z0: 34.5 * IN, z1: 36 * IN });
  it("goes round the corner from one neighbour's top to the other's, to the walls behind", () => {
    const f = asFiller(at([back, top], 14, 84).spaces[0]);
    // The tops beside it are out 3/4 in of door and 1 in: x = 25.75 over the back row, y = 86.25 over the top row.
    const [t] = fillerTops(topped, [f], [slab(0, 54, 25.75, 78), slab(34, 86.25, 64, 100)]);
    expect(inch(t.poly)).toEqual([[25.75, 78], [34, 86.25], [34, 100], [22, 100], [0, 78]]);
    expect([t.z0 / IN, t.z1 / IN]).toEqual([34.5, 36]);
    expect(signedArea(t.poly)).toBeGreaterThan(0);
  });
  it("stops at a bar that is already there, beside a blind end", () => {
    const side = base(3, 46, 0, 180, 24, 12);
    const s = at([base(1, 0, 40, 90, 24, 24), side], 12, 25).spaces.find((x) => x.by === "end")!;
    // The other row's top runs out 12 in past its doors, to y = 24.75, over x = 22 to 46.
    const [t] = fillerTops(topped, [asFiller(s)], [slab(22, 0, 46, 24.75)]);
    expect(inch(t.poly)).toEqual([[23.75, 24.75], [23.75, 40], [0, 40], [0, 22], [22, 0], [22, 24.75]]);
  });
  it("is none with countertops off, and the plain outline where a slab covers all of its front", () => {
    const f = asFiller(at([back, top], 14, 84).spaces[0]);
    expect(fillerTops({ ...topped, top: { ...topped.top, on: false } }, [f], [])).toEqual([]);
    expect(inch(fillerTops(topped, [f], [slab(20, 70, 60, 92)])[0].poly)).toEqual(inch(f.outline));
  });
});

describe("how high a space's cabinet is", () => {
  const tall = (c: Cab, h: number): Cab => ({ ...c, max: [c.max[0], c.max[1], h * IN] });
  const topOf = (cabs: Cab[]) => at(cabs, 14, 84).spaces[0].top;
  it("as high as the base cabinets beside it, above the floor; asked of the Cabinet generator with the space", () => {
    expect(topOf([back, top])! / IN).toBeCloseTo(34.5, 9);
    expect(topOf([tall(back, 29.875), tall(top, 29.875)])! / IN).toBeCloseTo(33.375, 9);
    expect(askFor(at([back, top], 14, 84).spaces[0]).top).toBe(34.5 * IN);
  });
  it("none when they differ, so the project's height stands; a tall cabinet beside it does not count", () => {
    const s = at([back, tall(top, 29.875)], 14, 84).spaces[0];
    expect(s.top).toBeUndefined();
    expect("top" in askFor(s)).toBe(false);
    expect(topOf([back, { ...tall(top, 84), kind: "tall" }])! / IN).toBeCloseTo(34.5, 9);
  });
  it("one made at another height than the cabinets beside it does not fit, whatever its shape", () => {
    const s = at([back, top], 14, 84).spaces[0];
    const high = { ...asFiller(s), height: 36 * IN };
    const r = refitOf(bay, [back, top], [high], high);
    if (r.fits || !r.space) throw new Error("passed over");
    expect(sameSpace(r.space, s)).toBe(true);
    expect(r.space.top).toBe(34.5 * IN);
  });
});

describe("one that hangs on the wall", () => {
  const s = at([back, top], 14, 84).spaces[0];
  const up: Filler = { ...asFiller(s), name: "Corner upper 1", bottom: 54 * IN, height: 93 * IN };
  it("is nothing to the floor under it: the same space is there to fill, and no countertop goes over it", () => {
    expect(besideOf(bay, [back, top], [up])).toEqual(besideOf(bay, [back, top]));
    const topped = { ...bay, top: { ...bay.top, on: true } };
    expect(fillerTops(topped, [up], [])).toEqual([]);
    expect(fillerTops(topped, [asFiller(s), up], [])).toEqual(fillerTops(topped, [asFiller(s)], []));
  });
});

describe("a filler and what moves round it", () => {
  const s = at([back, top], 14, 84).spaces[0];
  const f = asFiller(s);
  it("still fits while nothing moves, read again from its own middle", () => {
    expect(refitOf(bay, [back, top], [f], f)).toEqual({ fits: true, top: 34.5 * IN });
    expect(inside(s.outline, middle(s.outline))).toBe(true);
  });
  it("a neighbour that moves away, or comes in, gives it a new shape with the same kind of front", () => {
    for (const x of [38, 30]) {
      const r = refitOf(bay, [back, base(2, x, 100, 0, 30, 12)], [f], f);
      if (r.fits || !r.space) throw new Error("no new shape");
      expect(r.space.by).toBe("corner");
      expect(inch(r.space.outline)[1]).toEqual([x, 88]);
      expect(sameSpace(r.space, s)).toBe(false);
    }
  });
  it("a wall that moves does too; a neighbour gone, or one on top of it, is said", () => {
    const deeper = roomOf(BAY.map(([x, y]) => [x, y === 100 ? 103 : y] as V2));
    expect(refitOf(deeper, [back, base(2, 34, 103, 0, 30, 12)], [f], f)).toMatchObject({ fits: false, space: { by: "corner" } });
    expect(refitOf(bay, [base(1, 2, 72, 90, 24, 24)], [f], f)).toMatchObject({ fits: false, space: null, why: expect.stringMatching(/stands here/) });
    expect(refitOf(bay, [], [f], f)).toMatchObject({ fits: false, space: null });
  });
});
