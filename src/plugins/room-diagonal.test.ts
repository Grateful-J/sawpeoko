import { expect, it } from "vitest";
import { roomItems } from "../../plugins/room-layout/items.js";
import { addAppliance, changeAppliance } from "../../plugins/room-layout/appliances.js";
import { cornerAt, cornerBox, cornerProblem, defaults, emptyRoom, IDENTITY, readRoom, upperSpans, uppersOver, type Corner, type V2 } from "../../plugins/room-layout/room.js";
import { windowOnWall } from "../../plugins/room-layout/window.js";
import { removeWall, goesLine } from "../../plugins/room-layout/walledit.js";

const c: Corner = { wall: 0, other: 1, right: false, bottom: 1.4, height: 0.72, depth: 0.3, reach: 0.6, shelves: 2, open: false };
function kitchen() {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [3, 0], [3, 2], [0, 2]];
  r.walls.closed = true;
  r.corners = [c];
  return r;
}

it("finds both ends of every wall regardless of draw direction or rotation", () => {
  for (const reversed of [false, true]) {
    const { walls } = kitchen();
    walls.pts = walls.pts.map(([x,y]): V2 => [x*0.6-y*0.8, x*0.8+y*0.6]);
    if (reversed) walls.pts.reverse();
    for (let wall = 0; wall < 4; wall++) for (const right of [true, false]) {
      const at = cornerAt(walls, wall, right)!;
      const opposite = cornerAt(walls, at.other, !right)!;
      expect(opposite.other).toBe(wall);
      const b = cornerBox(walls, { ...c, wall, right, other: at.other })!;
      const fromOther = cornerBox(walls, { ...c, wall: at.other, right: !right, other: wall })!;
      expect(fromOther.poly[0]).toEqual(b.poly[0]);
      for (const [i, point] of b.poly.entries()) {
        const p = fromOther.poly[(5-i)%5];
        expect(p[0]).toBeCloseTo(point[0], 9);
        expect(p[1]).toBeCloseTo(point[1], 9);
      }
      const [a,b1] = b.poly.slice(2,4);
      expect(Math.hypot(a[0]-b1[0],a[1]-b1[1]) ** 2).toBeCloseTo(0.18, 9);
    }
  }
});

it("reserves the right lengths on both walls at upper height only", () => {
  const r = kitchen();
  expect(upperSpans(r, 0, 1.5, 2)).toEqual([[2.4,3]]);
  expect(upperSpans(r, 1, 1.5, 2)).toEqual([[0,0.6]]);
  expect(upperSpans(r, 0, 0, 1)).toEqual([]);
  r.runs = [{ id: "A", wall: 0, kind: "base", from: 0, to: 3, ...defaults(false).base }];
  expect(uppersOver(r, r.runs, defaults(false).wall)[0].to).toBeCloseTo(2.4);
  expect(cornerProblem(r, c, [])).toBe("");
  expect(cornerProblem(r, c, [{ id: 1, name: "Shelf", min: [2.5,0,1.5], max: [2.8,0.28,2], world: IDENTITY }])).toMatch(/Shelf/);
  const range = addAppliance(r, [], "range", "A", { at: 0.1 });
  if ("error" in range) throw Error(range.error);
  expect(changeAppliance(range.room, [], range.appliance.id, { hood: { gap: 0.76, width: 0.76, depth: 0.5, height: 0.6 } })).toHaveProperty("error", expect.stringMatching(/diagonal/));
  const m = { wall: 1, right: true, height: 1, width: 1, offset: 0.2, sill: 1 };
  expect(windowOnWall(r, m)).toHaveProperty("error", expect.stringMatching(/diagonal/));
  r.openings.push({ ...m, id: 2, kind: "window", from: 0.2, to: 1.2, head: 2 });
  expect(cornerProblem(r,c,[])).toMatch(/window/);
});

it("keeps the corner through save and wall renumbering, removes it with either wall", () => {
  const r = kitchen();
  const saved = readRoom(JSON.parse(JSON.stringify(r)))!;
  expect(saved.corners).toEqual([c]);
  expect(roomItems(saved).filter(i => i.name.startsWith("Diagonal upper"))).toHaveLength(9);
  const after = removeWall(saved, 2);
  expect(cornerBox(after.walls, after.corners![0])!.poly).toEqual(cornerBox(r.walls, c)!.poly);
  for (const i of [0,1]) {
    expect(goesLine(saved,i,true)).toContain("diagonal upper");
    expect(removeWall(saved,i).corners).toHaveLength(0);
  }
  delete r.corners;
  const original = JSON.stringify(roomItems(r));
  for (const patch of [{ reach: 2.1 }, { depth: 0.7 }, { height: Infinity }, { other: 3 }, { shelves: 999 }]) {
    const invalid = readRoom({ ...r, corners: [{...c, ...patch}] })!;
    expect(invalid.corners).toBeUndefined();
    expect(JSON.stringify(roomItems(invalid))).toBe(original);
  }
});
