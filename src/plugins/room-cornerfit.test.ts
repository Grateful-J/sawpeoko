// An upper across the corner between a window and a microwave (plugins/room-layout/cornerfit.js): how far it reaches, what is in its way, and
// the door that opens past the microwave. The kitchen is the owner's corner in inches, its two walls tried in both hands. The door numbers were
// worked out first by a separate program (a sweep in Python, its own geometry), and are held here to a hundredth of an inch.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planVoid, readVoid } from "../../plugins/cabinet-generator/voidbox.js";
import { backsOn, BESIDE, clears, cornerAsk, cornerFit, cornerNear, cornerOf, doorThings, inItsPlace, inPlace, inTheSlide, isPlace, keepCorners, nearestUppers, piecesOf, pullThings, roomAfter, supposed, swing, TRIM, widestDoor, type Leaf } from "../../plugins/room-layout/cornerfit.js";
import { IDENTITY, readRoom, type Cab, type Corner, type Room, type V2 } from "../../plugins/room-layout/room.js";
import { elevation, studFindings, type Feature } from "../../plugins/room-layout/survey.js";
import type { Filler } from "../../plugins/room-layout/voidspace.js";
import { hung, kitchen, onWindowWall, upper } from "./corner.testkit";
import { project } from "./void.testkit";

const IN = 0.0254;
const say = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;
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

  it("an upper close beside it counts as its real doors, not as a box out to its edges", () => {
    const at = { ...c, reach: 25.25 * IN };
    const ask = cornerAsk(room, at)!;
    const whole = planVoid(readVoid(ask), { draft: defaults(false), project: project(), metric: false }).leaves![0];
    const hinge = hand === 1 ? "right" : "left";
    const leaf = { ...widestDoor({ ...whole, hinge }, ask.front, doorThings(room, [], at), false)!.leaf, hinge } as Leaf;
    // Hinged beside this upper. Shut, the door's end there runs at 45 degrees from its back corner, across the front of an upper 12 3/4 in deep:
    // this is how far out from the microwave's wall it has got by then, in inches.
    const x = hand === 1 ? leaf.x1 : leaf.x0;
    const back = ask.front.at.map((v, k) => (v + ask.front.dir[k] * x) / IN);
    const most = back[1] + 12.75 - Math.abs(back[0]);
    // The upper's edge is 1/16 nearer than that, its door 1/8 in from its edge: shut, the two doors stand 1/16 clear.
    const u = most - 1 / 16;
    const p1 = onWindowWall(hand, "P1", u, 16);
    const met = (cab: Cab) => swing(leaf, ask.front, doorThings(room, [cab], at)).hits;
    expect(met({ ...p1, fronts: undefined })).toMatchObject({ name: "P1", degrees: 0 });
    expect(met({ ...p1, sideDepth: undefined })).toMatchObject({ name: "P1", degrees: 0 });
    expect(met(p1)).toBeNull();
    // Its door out to the edge is met.
    expect(met(onWindowWall(hand, "P1", u, 16, 0))).toMatchObject({ name: "P1", degrees: 0 });
  });
});

for (const hand of [1, -1] as const) describe(hand === 1 ? "the room round a corner upper" : "the room round one, in a mirror", () => {
  const room = kitchen(hand);
  const c = upper(room, { reach: 25.25 * IN });
  const fit = cornerFit(room, [], c, false);
  /** The sink wall's runs, from the corner out, in inches: wall 1 starts at the corner. */
  const sink = (r: Room) => r.runs.filter((x) => x.wall === 1).map((x) => [x.id, +(x.from / IN).toFixed(4), +(x.to / IN).toFixed(4)]);

  it("keeps its place, and draws an empty run from it to the window to fill", () => {
    const { room: next, fill } = roomAfter(room, [], c, fit);
    expect(next.corners).toEqual([{ ...c, cut: true }]);
    expect(sink(next)).toEqual([["A", 25.25, 42]]);
    expect(next.runs.find((r) => r.id === "A")).toMatchObject({ kind: "wall", depth: c.depth, height: c.height, bottom: c.bottom });
    expect(fill).toBe("A");
    // Nothing on the range wall: the microwave is there.
    expect(next.runs.filter((r) => r.wall === 0).map((r) => r.id)).toEqual(["H"]);
    // It is still so when the file is read again, and one drawn only as a plan is not taken for one that is cut.
    expect(readRoom(JSON.parse(JSON.stringify(next)))!.corners).toEqual([{ ...c, cut: true }]);
    expect(readRoom(JSON.parse(JSON.stringify({ ...next, corners: [c] })))!.corners![0]).not.toHaveProperty("cut");
  });

  it("cuts the runs that went through the corner back to it, and grows them again when it is made smaller", () => {
    const run = (id: string, wall: number, from: number, to: number) => ({ id, wall, from: from * IN, to: to * IN, kind: "wall" as const, depth: 12 * IN, height: 39 * IN, bottom: 54 * IN });
    const with_ = { ...room, runs: [...room.runs, run("Q", 0, 94.25, 118.5), run("K", 1, 0, 42)] };
    const one = roomAfter(with_, [], c, fit);
    // Q is all corner: gone. K goes on from the cabinet, and is empty, so it is what there is to fill.
    expect(one.room.runs.map((r) => r.id)).toEqual(["H", "K"]);
    expect(sink(one.room)).toEqual([["K", 25.25, 42]]);
    expect(one.fill).toBe("K");
    const less = roomAfter(one.room, [], { ...c, reach: 22 * IN }, fit);
    expect(sink(less.room)).toEqual([["K", 22, 42]]);
    expect(less.room.corners).toHaveLength(1);
  });

  it("a place with no cabinet is freed, a cabinet with no place gets one, and what is right is left as it is", () => {
    const kept = roomAfter(room, [], c, fit).room;
    expect(keepCorners(kept, [c])).toBe(kept);
    expect(keepCorners(room, [])).toBe(room);
    expect(keepCorners(kept, [])).not.toHaveProperty("corners");
    expect(keepCorners(room, [c]).corners).toEqual([{ ...c, cut: true }]);
    const base: Corner = { ...c, bottom: 0.1, height: 0.7, turn: { model: "6472", diameter: 0.7, pivot: 0.4, rise: 0.3 } };
    expect(keepCorners({ ...kept, corners: [base, ...kept.corners!] }, []).corners).toEqual([base]);
    expect(isPlace(c, { ...c, wall: 1, other: 0, right: !c.right })).toBe(true);
    expect(isPlace(c, { ...c, reach: 25 * IN })).toBe(false);
  });

  it("the cabinet is found in its corner from where it stands, and the corner from a click on the floor", () => {
    const a = cornerAsk(room, c)!;
    const f: Filler = { id: 7, name: "Corner upper 1", by: "upper", outline: a.outline, wall: a.wall, width: a.front.width, at: a.front.at, dir: a.front.dir, turn: a.turn, fillers: a.fillers, shelves: 2, hinge: null,
      height: 93 * IN, proud: 0.02, bottom: c.bottom, tall: c.height, open: false, leaves: [] };
    expect(isPlace(cornerOf(room, f)!, c)).toBe(true);
    expect(cornerOf(room, { ...f, outline: f.outline.map(([x, y]) => [x, y + 2 * IN] as V2) })).toBeNull();
    const at = cornerNear(room, [hand * 14 * IN, 10 * IN])!;
    expect([at.wall, at.other].sort()).toEqual([0, 1]);
    expect(cornerNear(room, [hand * 60 * IN, 60 * IN])).toBeNull();
  });

  it("its backs lie along both walls from the corner, and the studs behind them are counted together", () => {
    const spans = backsOn(room, c);
    // The room lies at +x, +y: facing the microwave's wall you look along -y, with +x on your left, so the corner is at its right end.
    // Facing the window's you look along -x, with the corner on your left. In the mirror it is the other way round.
    const at = (wall: number) => { const s = spans.find((x) => x.wall === wall)!; return [s.from / IN, s.to / IN].map((v) => +v.toFixed(4)); };
    const [range, sink] = hand === 1 ? [[94.75, 120], [0, 25.25]] : [[0, 25.25], [114.75, 140]];
    expect([at(0), at(1)].map((x) => x.join())).toEqual([range, sink].map((x) => x.join()));
    // A stud `u` from the corner to its centre, measured from that end of the wall.
    const stud = (wall: number, u: number): Feature => ({ kind: "stud", label: "Stud", wall, line: elevation(room, wall).line, movable: false, width: 1.5 * IN, height: 0, x: (u - 0.75) * IN, y: 0, right: at(wall)[0] !== 0, ceiling: false, across: -1, up: 0 });
    const said = (...studs: Feature[]) => studFindings(room, [], studs, say, [{ name: "Corner upper 1", spans }]).map((f) => f.text);
    expect(said(stud(0, 10), stud(1, 10))).toEqual([]);
    expect(said(stud(0, 10), stud(1, 40))).toEqual(["Corner upper 1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  });

  it("finds what stands where it hangs: trim by its own piece, nothing that only touches, nothing below or past it", () => {
    const a = cornerAsk(room, c)!;
    const f: Filler = { id: 7, name: "Corner upper 1", by: "upper", outline: a.outline, wall: a.wall, width: a.front.width, at: a.front.at, dir: a.front.dir, turn: a.turn, fillers: a.fillers, shelves: 2, hinge: null,
      height: 93 * IN, proud: 0.75 * IN, bottom: 54 * IN, tall: 39 * IN, open: false, leaves: [] };
    const box = (u: [number, number], v: [number, number], z: [number, number] = [54, 93]) => ({ min: [Math.min(...u.map((x) => hand * x)), v[0], z[0]].map((x) => x * IN), max: [Math.max(...u.map((x) => hand * x)), v[1], z[1]].map((x) => x * IN) });
    const nodes = [{ id: 1, kind: "group", label: "Room" }, { id: 2, kind: "group", name: "Trim", label: "Trim" }, { id: 3, kind: "instance", name: "Q1 side filler", label: "Filler", parent: 2 }, { id: 4, kind: "instance", name: "Rail", label: "Rail", parent: 2 },
      { id: 5, kind: "instance", name: "R1", label: "R1" }, { id: 6, kind: "instance", name: "Test", label: "Test", tag: "Test cuts" }, { id: 8, kind: "instance", label: "Screw", parent: 3 }];
    const solid = (id: number, parent: number | null, b: ReturnType<typeof box>, over: object = {}) => ({ id, name: `s${id}`, parent, visible: true, ...b, ...over });
    const inside = box([2, 3], [10, 12]);
    const solids = [solid(10, 3, inside), solid(11, 8, inside), solid(12, 4, box([2, 3], [10, 12], [93, 95])), solid(13, 1, inside), solid(14, 5, inside), solid(15, 6, inside), solid(16, 2, inside), solid(17, null, box([25.25, 27], [0, 5])),
      solid(18, 2, inside, { visible: false }), solid(19, null, inside, { tag: "Walls" })];
    const pieces = piecesOf(nodes, solids, new Set([1, 5, null]), ["Test cuts", "Walls"]);
    expect(pieces.map((p) => [p.kind, p.id, p.name, p.inside, p.boxes.length])).toEqual([["instance", 3, "Q1 side filler", "Trim", 2], ["instance", 4, "Rail", "Trim", 1], ["solid", 16, "s16", "Trim", 1], ["solid", 17, "s17", undefined, 1]]);
    expect(inItsPlace(f, pieces).map((p) => p.id)).toEqual([3, 16]);
    // In front of the box, where its shut door is: the middle of the front is (12 + 25.25) / 2 out along each wall, the door 3/4 in past it.
    const m = 37.25 / 2 + 0.3;
    const front = piecesOf([], [solid(20, null, box([m, m + 0.1], [m, m + 0.1]))], new Set(), []);
    expect(inItsPlace(f, front)).toHaveLength(1);
    expect(inItsPlace({ ...f, open: true }, front)).toEqual([]);
    expect(inItsPlace({ ...f, bottom: undefined }, pieces)).toEqual([]);
  });

  it("starts from the uppers nearest the corner, not the higher ones over the range", () => {
    const run = (id: string, wall: number, from: number, to: number, bottom: number) => ({ id, wall, from: from * IN, to: to * IN, kind: "wall" as const, depth: 12 * IN, height: (93 - bottom) * IN, bottom: bottom * IN });
    // Over the range first in the list; the window's run starts 2 in from the corner.
    const r = { ...room, runs: [run("O", 0, 64.25, 94.25, 72), ...room.runs, run("K", 1, 2, 42, 54)] };
    expect(nearestUppers(r, c)!.id).toBe("K");
    expect(nearestUppers(room, c)).toBeNull();
  });

  it("the uppers that hang there are the ones it takes the place of", () => {
    const low = { ...hung(hand, "B1", 1.5, 19), min: [1 * IN, 0, 0], max: [20 * IN, 12 * IN, 36 * IN] } as Cab;
    expect(inPlace(room, [hung(hand, "Q1", 1.5, 19), hung(hand, "R1", 56, 20), low], c).map((x) => x.name)).toEqual(["Q1"]);
  });
});

describe("a neighbour's pull", () => {
  const front = { at: [0, 0] as V2, dir: [1, 0] as V2 };
  const leaf: Leaf = { hinge: "left", x0: 0, x1: 15 * IN, back: 0, face: 0.75 * IN, pull: 0 };
  it("stops a door that turns on to it, at its height only", () => {
    const cab: Cab = { id: 3, name: "K1", min: [0, 0, 0], max: [1, 1, 1], world: IDENTITY, kind: "wall", pulls: [{ min: [-3 * IN, -6 * IN, 54 * IN], max: [-1 * IN, -3 * IN, 60 * IN] }] };
    const at = { bottom: 54 * IN, height: 39 * IN };
    const s = swing(leaf, front, pullThings([cab], at));
    expect(s.hits!.name).toBe("K1's pull");
    // Its near corner is 1 in past the hinge and 5 1/4 in out from it: the open door reaches it past square, by atan(1 / 5.25).
    expect(Math.abs(s.hits!.degrees - 90 - (Math.atan(1 / 5.25) * 180) / Math.PI)).toBeLessThan(1);
    expect(pullThings([cab], { bottom: 61 * IN, height: 30 * IN })).toEqual([]);
    expect(pullThings([cab], at, [3])).toEqual([]);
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

describe("a tray straight out of the front", () => {
  // The front runs at 45 degrees from (2, 1) in, its space up and to the left of it: out is down and to the right.
  const d = Math.SQRT1_2;
  const front = { at: [2 * IN, 1 * IN] as V2, dir: [d, d] as V2 };
  const slide = { x0: 1 * IN, x1: 11 * IN, out: 15 * IN };
  /** A 1 in square thing `x` along the front and `out` in front of it, at its near corner. */
  const thing = (x: number, out: number, keep = 0) => ({ name: "it", keep, poly: ([[x, out], [x + 1, out], [x + 1, out + 1], [x, out + 1]] as V2[]).map(([u, v]): V2 => [(2 + d * u + d * v) * IN, (1 + d * u - d * v) * IN]) });
  it("meets what is in its way and nothing beside, behind or past it; an appliance keeps its 1/4 in", () => {
    for (const [x, out] of [[5, 3], [0.5, 10], [10.9, 14.9]]) expect(inTheSlide(slide, front, [thing(x, out)]), `${x}, ${out}`).toBe("it");
    for (const [x, out] of [[11.01, 5], [-0.01, 5], [5, 15.01], [5, -1.01]]) expect(inTheSlide(slide, front, [thing(x, out)]), `${x}, ${out}`).toBe("");
    expect(inTheSlide(slide, front, [thing(11.2, 5, 0.25 * IN)])).toBe("it");
    expect(inTheSlide(slide, front, [thing(11.26, 5, 0.25 * IN)])).toBe("");
  });
});
