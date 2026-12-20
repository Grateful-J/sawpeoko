// An upper across the corner between a window and a microwave (plugins/room-layout/cornerfit.js): how far it reaches, what is in its way, and
// the door that opens past the microwave. The kitchen is the owner's corner in inches, its two walls tried in both hands. The door numbers were
// worked out first by a separate program (a sweep in Python, its own geometry), and are held here to a hundredth of an inch.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planVoid, readVoid } from "../../plugins/cabinet-generator/voidbox.js";
import { BESIDE, clears, cornerAsk, cornerFit, doorThings, supposed, swing, TRIM, widestDoor, type Leaf } from "../../plugins/room-layout/cornerfit.js";
import { cornerAt, emptyRoom, IDENTITY, type Cab, type Corner, type Room, type V2 } from "../../plugins/room-layout/room.js";
import { project } from "./void.testkit";

const IN = 0.0254;
/** The range wall (0) and the sink wall (1) meet at the origin: the microwave 25.75 to 55.75 in along one, the window 43.5 in along the other.
 * `hand` -1 is the same corner seen in a mirror. */
function kitchen(hand: 1 | -1, over: "hood" | "nothing" = "hood"): Room {
  const r = emptyRoom(false);
  const p = (u: number, v: number): V2 => [hand * u * IN, v * IN];
  // The room is on the inside of the corner whichever way the walls were drawn.
  r.walls.pts = [p(120, 0), p(0, 0), p(0, 140), p(120, 140)];
  r.walls.closed = true;
  r.walls.height = 96 * IN;
  const [range, sink] = [0, 1];
  const alongRange = (a: number, b: number) => ({ from: (120 - b) * IN, to: (120 - a) * IN });
  r.runs = [{ id: "H", wall: range, kind: "base", depth: 30 * IN, height: 34.5 * IN, bottom: 0, ...alongRange(25.75, 55.75) }];
  r.appliances = [{ id: 1, kind: "range", name: "Range", run: "H", at: 0, width: 30 * IN, height: 36 * IN, depth: 28 * IN, bottom: 0, clear: { left: 0, right: 0, above: 0 }, counter: "stop", opens: "front",
    ...(over === "hood" ? { hood: { width: 30 * IN, depth: 16.5 * IN, height: 17.0625 * IN, gap: 19 * IN } } : {}) }];
  r.openings = [{ id: 1, wall: sink, kind: "window", from: 43.5 * IN, to: 79.5 * IN, sill: 42 * IN, head: 90 * IN }];
  return r;
}
const upper = (r: Room, over: Partial<Corner> = {}): Corner => {
  const right = [false, true].find((x) => cornerAt(r.walls, 0, x)?.other === 1)!;
  return { wall: 0, other: 1, right, reach: 24 * IN, depth: 12 * IN, bottom: 54 * IN, height: 39 * IN, shelves: 2, open: false, ...over };
};
/** A cabinet `w` wide hung on the range wall, its near side `u` from the corner. */
const hung = (hand: 1 | -1, name: string, u: number, w: number): Cab => {
  const [a, b] = hand === 1 ? [u, u + w] : [-(u + w), -u];
  return { id: u, name, min: [a * IN, 0, 54 * IN], max: [b * IN, 12.75 * IN, 93 * IN], world: IDENTITY, kind: "wall" };
};

for (const hand of [1, -1] as const) describe(hand === 1 ? "a corner, the range on the left as you face it" : "the same corner in a mirror", () => {
  const room = kitchen(hand);
  const c = upper(room);
  const fit = cornerFit(room, [], c, false)!;

  it("reaches to the microwave less 1/2 in, and leaves the rest to the window for a cabinet", () => {
    expect(fit.reach / IN).toBeCloseTo(25.25, 6);
    expect(fit.sides.map((s) => s.stop.name)).toEqual(["the hood", "the window"]);
    expect(BESIDE / IN).toBeCloseTo(0.5, 9);
    expect(TRIM / IN).toBeCloseTo(1.5, 9);
    // 43 1/2 less 1 1/2 at the window and 25 1/4.
    expect(fit.rest.map((v) => v / IN)).toEqual([0, expect.closeTo(16.75, 6)]);
  });

  it("with nothing drawn over the range it supposes a microwave, and says that it did", () => {
    const bare = kitchen(hand, "nothing");
    expect(supposed(bare, c)).toBe(true);
    expect(supposed(room, c)).toBe(false);
    const f = cornerFit(bare, [], c, false)!;
    expect(f.reach / IN).toBeCloseTo(25.25, 6);
    expect(f.sides[0].stop.name).toBe("the space over range");
  });

  it("names the cabinets that hang where it goes, and stops at the ones past it", () => {
    const f = cornerFit(room, [hung(hand, "Q1", 1.5, 19)], c, false)!;
    expect(f.sides[0].inWay.map((x) => x.name)).toEqual(["Q1"]);
    expect(f.reach / IN).toBeCloseTo(25.25, 6);
    const near = cornerFit(room, [hung(hand, "Q2", 22, 3)], c, false)!;
    expect(near.sides[0].inWay).toEqual([]);
    expect(near.sides[0].stop.name).toBe("Q2");
    expect(near.reach / IN).toBeCloseTo(22, 6);
    // One below it or above it is neither.
    const low = { ...hung(hand, "B1", 1.5, 19), min: [1 * IN, 0, 0], max: [20 * IN, 12 * IN, 36 * IN] } as Cab;
    expect(cornerFit(room, [low], c, false)!.sides[0].inWay).toEqual([]);
  });

  it("keeps to 24 in where both walls are long, and takes what is too little for another cabinet", () => {
    const free = { ...room, appliances: [], openings: [] };
    expect(cornerFit(free, [], c, false)!.reach / IN).toBeCloseTo(24, 6);
    expect(cornerFit(free, [], c, false)!.rest.every((v) => v > 1)).toBe(true);
    const tight = { ...free, openings: [{ ...room.openings[0], from: 32 * IN }] };
    // 32 less 1 1/2 is 30 1/2: 6 1/2 left past 24, so it goes as far as a 24 in front does, 12 + 24 / sqrt 2, to the quarter.
    expect(cornerFit(tight, [], c, false)!.reach / IN).toBeCloseTo(28.75, 6);
    expect(cornerFit({ ...room, walls: { ...room.walls, closed: false, pts: room.walls.pts.slice(0, 2) } }, [], c, false)).toBeNull();
  });

  it("asks for the corner's own shape, front first, and what is planned in it opens past the microwave", () => {
    const at = { ...c, reach: fit.reach };
    const ask = cornerAsk(room, at)!;
    const plan = planVoid(readVoid(ask), { draft: defaults(false), project: project(), metric: false });
    expect(ask.front.width / IN).toBeCloseTo(13.25 * Math.SQRT2, 6);
    const things = doorThings(room, [], at);
    const whole = plan.leaves![0];
    // The microwave's end of the front: the door hinges at the window's.
    const hinge = hand === 1 ? "right" : "left";
    const away = (["left", "right"] as const).map((h) => ({ h, s: swing({ ...whole, hinge: h }, ask.front, things) }));
    for (const { s } of away) expect(clears(s)).toBe(false);
    // The Python sweep: the whole door, 17.36 in, meets it at 2.5 degrees, hinged beside the microwave at 53 (to its quarter degree).
    const at_ = (h: "left" | "right") => away.find((x) => x.h === h)!.s.hits!.degrees;
    expect(at_(hinge)).toBeCloseTo(2.5, 1);
    expect(Math.abs(at_(hinge === "left" ? "right" : "left") - 53)).toBeLessThanOrEqual(0.5);
    const fits = (["left", "right"] as const).map((h) => ({ h, d: widestDoor({ ...whole, hinge: h }, ask.front, things, false) }));
    const best = fits.filter((x) => x.d).sort((a, b) => a.d!.strip - b.d!.strip)[0];
    expect(best.h).toBe(hinge);
    expect((best.d!.leaf.x1 - best.d!.leaf.x0) / IN).toBeCloseTo(15, 6);
    // 15 1/4 leaves 0.21, under the 1/4 kept; 15 leaves 0.46.
    expect(Math.abs(best.d!.swing.gap / IN - 0.46)).toBeLessThan(0.01);
    expect(best.d!.swing.near).toBe("the hood");
  });
});

describe("a door's swing", () => {
  const front = { at: [0, 0] as V2, dir: [1, 0] as V2 };
  const leaf: Leaf = { hinge: "left", x0: 0, x1: 15 * IN, back: 0, face: 0.75 * IN, pull: 0 };
  const post = (x: number, y: number) => [{ name: "a post", keep: 0.25 * IN, poly: [[x, y - 1], [x + 1, y - 1], [x + 1, y], [x, y]].map((p) => p.map((v) => v * IN)) as V2[] }];
  it("meets what stands in its arc, at the angle it stands at", () => {
    // Straight out from the hinge, 10 in along: the open door's face is on it at 90 degrees.
    const s = swing(leaf, front, post(0.2, -10));
    expect(s.hits!.name).toBe("a post");
    expect(s.hits!.degrees).toBeGreaterThan(80);
    expect(s.hits!.degrees).toBeLessThanOrEqual(90.5);
    expect(clears(s)).toBe(false);
  });
  it("misses what its edge passes, by the room left", () => {
    // Past its free edge at 15 in, 1 in further: the far front corner of the door is hypot(15, 0) from the hinge when shut.
    const s = swing(leaf, front, post(16, 0));
    expect(s.hits).toBeNull();
    expect(s.gap / IN).toBeGreaterThan(0.5);
    expect(s.gap / IN).toBeLessThanOrEqual(1);
    expect(clears(s)).toBe(true);
    expect(clears(swing(leaf, front, post(15.1, 0)))).toBe(false);
  });
  it("offers no door where none of 12 in would open", () => {
    expect(widestDoor(leaf, front, post(8, 0), false)).toBeNull();
  });
});
