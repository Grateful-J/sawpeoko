import { describe, expect, it } from "vitest";
import { bendSide, closeGap, insideFindings, insideOut } from "../../plugins/room-layout/closure.js";
import { at, emptyRoom, face, readRoom, roomSide, seg, segs, signedArea, type Room, type V2 } from "../../plugins/room-layout/room.js";
import { addWalls, flipWalls, removeWall } from "../../plugins/room-layout/walledit.js";

// The shop's own floor plan (2026-12-15), in inches: eight walls drawn clockwise and left open, so the room was on their
// outside. A run on the 144 in wall, and its countertop, went outside the house and the check said "Layout fits".
const IN = 0.0254;
const HOUSE = ([[66.5, 232.34], [128.5, 232.34], [150.42, 210.42], [150.42, 160.42], [128.5, 138.5], [128.5, -0.5], [27.25, -0.5], [1, -0.5], [1, 143.5]] as V2[]).map(([x, y]): V2 => [x * IN, y * IN]);
const openings = [
  { id: 1, wall: 5, from: 70.5 * IN, to: 101.25 * IN, kind: "walkway" as const, sill: 0, head: 80 * IN },
  { id: 2, wall: 4, from: 49.5 * IN, to: 95.5 * IN, kind: "window" as const, sill: 42 * IN, head: 88 * IN },
];
const house = (flip: boolean, more: Partial<Room> = {}): Room => ({ ...emptyRoom(false), walls: { ...emptyRoom(false).walls, pts: HOUSE, flip }, openings, ...more });
/** The middle of the kitchen, between the 144 in and the 139 in wall. */
const MIDDLE: V2 = [64 * IN, 60 * IN];
/** Whether wall `i` faces a point. */
const faces = (r: Room, i: number, p: V2) => {
  const g = seg(r.walls, i);
  return (p[0] - g.a[0]) * g.n[0] + (p[1] - g.a[1]) * g.n[1] > 0;
};
/** The two ends of an opening on the floor. */
const spots = (r: Room) => r.openings.map((o) => [at(face(r, o.wall), o.from), at(face(r, o.wall), o.to)]);

describe("a room on the wrong side of its walls", () => {
  it("is an error on the shop's own plan, with a button, and its walls face away from the kitchen", () => {
    const r = house(false);
    expect(faces(r, 7, MIDDLE)).toBe(false);
    expect(insideFindings(r)).toEqual([{ tone: "error", text: "The room is set to the outside of these walls: cabinets would stand outside the house.", fix: { kind: "turn", wall: 0 } }]);
  });

  it("turned round: every wall of the kitchen faces it, every door and window stays where it was, nothing more to say", () => {
    const r = house(false);
    const t = flipWalls(r, 0);
    for (const i of [4, 5, 6, 7]) expect(faces(t, i, MIDDLE)).toBe(true);
    expect(t.openings).toEqual(r.openings);
    expect(spots(t)).toEqual(spots(r));
    // The inside faces are where the tape measured them: only the side they face changes.
    expect(segs(t.walls).map((g) => [g.a, g.b, g.len])).toEqual(segs(r.walls).map((g) => [g.a, g.b, g.len]));
    expect(insideFindings(t)).toEqual([]);
    expect(readRoom(JSON.parse(JSON.stringify(t)))).toEqual(t);
    // And back: the room as it was saved.
    expect(flipWalls(t, 0)).toEqual(r);
  });

  it("the side agrees with the one a closed room has, worked out from its area", () => {
    for (const pts of [HOUSE, [...HOUSE].reverse()]) {
      const open: Room = { ...emptyRoom(false), walls: { ...emptyRoom(false).walls, pts } };
      const side = bendSide(pts);
      expect(side).toBe(Math.sign(signedArea(pts)));
      const right: Room = { ...open, walls: { ...open.walls, flip: side < 0 } };
      expect(insideOut(right)).toEqual([]);
      expect(insideOut({ ...right, walls: { ...right.walls, flip: side > 0 } })).toEqual([0]);
      const closed = closeGap(right);
      expect("room" in closed && roomSide(closed.room.walls)).toBe(side);
    }
  });

  it("says nothing of a closed room, one wall, an L seen from outside, a jog, or a boxed-in column", () => {
    const of = (pts: V2[], flip: boolean, closed = false): Room => ({ ...emptyRoom(false), walls: { ...emptyRoom(false).walls, pts, flip, closed } });
    const quiet: [string, V2[]][] = [
      ["one wall", [[0, 0], [4, 0]]],
      ["an L", [[0, 0], [4, 0], [4, 3]]],
      ["a jog", [[0, 0], [2, 0], [2, 1], [4, 1]]],
      ["a chimney breast in a wall", [[0, 0], [2, 0], [2, 0.5], [3, 0.5], [3, 0], [5, 0]]],
      ["a column", [[0, 0], [0.6, 0], [0.6, 0.6], [0, 0.6]]],
    ];
    for (const [name, pts] of quiet) for (const flip of [false, true]) expect(insideOut(of(pts, flip)), name).toEqual([]);
    for (const flip of [false, true]) expect(insideOut(of([[0, 0], [4, 0], [4, 3], [0, 3]], flip, true))).toEqual([]);
  });

  it("names the wall of the piece that is wrong, among several", () => {
    const good: V2[] = [[0, 0], [4, 0], [4, 3], [0, 3]];
    const bad: V2[] = [[10, 3], [14, 3], [14, 0], [10, 0]];
    const r: Room = { ...emptyRoom(false), walls: { ...emptyRoom(false).walls, pts: good, more: [{ pts: bad, closed: false, flip: false }] } };
    expect(insideOut(r)).toEqual([3]);
    expect(insideOut(flipWalls(r, 3))).toEqual([]);
  });
});

describe("new walls have the room inside their corners", () => {
  it("whichever way round they are drawn, in one go or a wall at a time", () => {
    for (const pts of [HOUSE, [...HOUSE].reverse()]) {
      const whole = addWalls(emptyRoom(false), pts, false);
      let one = emptyRoom(false);
      for (let i = 0; i + 1 < pts.length; i++) one = addWalls(one, [pts[i], pts[i + 1]], false);
      for (const r of [whole, one]) {
        expect(insideOut(r)).toEqual([]);
        for (const g of segs(r.walls)) if (g.len > 2.5) expect(faces(r, g.i as number, MIDDLE)).toBe(true);
      }
    }
  });

  it("a person's own choice of side is kept as walls are added", () => {
    let r = addWalls(emptyRoom(false), [[0, 0], [4, 0], [4, 3]], false);
    expect(roomSide(r.walls)).toBe(1);
    r = flipWalls(r, 0);
    expect(roomSide(addWalls(r, [[4, 3], [2, 3]], false).walls)).toBe(-1);
  });

  it("a wall with a run or a door on it never changes sides", () => {
    const door = { id: 1, wall: 0, from: 1, to: 2, kind: "door" as const, sill: 0, head: 2 };
    const r: Room = { ...addWalls(emptyRoom(false), [[0, 3], [4, 3]], false), openings: [door] };
    const next = addWalls(addWalls(r, [[4, 3], [4, 0]], false), [[4, 0], [0, 0]], false);
    expect(seg(next.walls, 0).n).toEqual(seg(r.walls, 0).n);
    // It is then said instead, and the button keeps the door.
    expect(insideOut(next)).toEqual([0]);
    expect(flipWalls(next, 0).openings).toEqual([door]);
    expect(removeWall(next, 0).openings).toEqual([]);
  });
});
