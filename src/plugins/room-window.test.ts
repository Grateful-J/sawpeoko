import { describe, expect, it } from "vitest";
import { emptyRoom, footprint, IDENTITY, movedBox, readRoom, wallPieces, type Cab, type Room } from "../../plugins/room-layout/room.js";
import { measureWindow, underWindow, windowOnWall, type Measurement } from "../../plugins/room-layout/window.js";

const IN = 0.0254;
const m: Measurement = { wall: 0, right: true, offset: 44 * IN, width: 46 * IN, height: 46 * IN, sill: 40 * IN };
const base: Cab = { id: 1, name: "Sink base", min: [0, 0, 0], max: [36 * IN, 24 * IN, 34.5 * IN], world: IDENTITY };
function kitchen() {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [144 * IN, 0], [144 * IN, 96 * IN], [0, 96 * IN]];
  r.walls.closed = true;
  return r;
}
function place(r: Room, sizes = m) {
  const result = windowOnWall(r, sizes);
  if ("error" in result) throw Error(result.error);
  r.openings.push(result.opening);
  return result.opening;
}

describe("measured windows", () => {
  it("leaves the drawn wall alone, saves an ordinary opening, and leaves exactly 46 inches clear", () => {
    const r = kitchen();
    const before = JSON.stringify(r);
    const o = place(r);
    expect(o.from / IN).toBeCloseTo(44);
    expect(o.to / IN).toBeCloseTo(90);
    expect(o.head / IN).toBeCloseTo(86);
    expect(measureWindow(r, o, false).offset / IN).toBeCloseTo(54);
    expect(readRoom(JSON.parse(JSON.stringify(r)))).toEqual(r);
    const parts = wallPieces(r).filter((w) => w.wall === 0 && w.z1 - w.z0 < r.walls.height);
    expect(parts).toHaveLength(2);
    expect((parts[1].z0 - parts[0].z1) / IN).toBeCloseTo(46);
    r.openings.pop();
    expect(JSON.stringify(r)).toBe(before);
  });

  it("keeps the same physical corner when drawing the wall in reverse", () => {
    const r = kitchen();
    r.walls.pts = [[144 * IN, 0], [0, 0]];
    r.walls.closed = false;
    r.walls.flip = true;
    const o = place(r);
    expect(o.from / IN).toBeCloseTo(54);
    expect(o.to / IN).toBeCloseTo(100);
    const target = underWindow(r, o, base, [base], []);
    if ("error" in target) throw Error(target.error);
    const xs = footprint({ ...base, world: target.spot.frame }).corners.map((p) => p[0] / IN);
    expect(Math.min(...xs)).toBeCloseTo(49);
    expect(Math.max(...xs)).toBeCloseTo(85);
  });

  it("measures from the left on a vertical wall and holds the near edge on resize", () => {
    const r = kitchen();
    const o = place(r, { ...m, wall: 1, right: false });
    expect(o.from / IN).toBeCloseTo(6);
    expect(o.to / IN).toBeCloseTo(52);
    const change = windowOnWall(r, { ...measureWindow(r, o, false), width: 40 * IN, sill: 42 * IN }, o);
    if ("error" in change) throw Error(change.error);
    expect(change.opening.id).toBe(o.id);
    expect(change.opening.to).toBeCloseTo(o.to);
    expect(change.opening.head / IN).toBeCloseTo(88);
    const target = underWindow(r, o, base, [base], []);
    if ("error" in target) throw Error(target.error);
    const ys = footprint({ ...base, world: target.spot.frame }).corners.map((p) => p[1] / IN);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(29);
  });

  it("refuses bad sizes, overhang and overlap without clipping or mutating the room", () => {
    const r = kitchen();
    for (const invalid of [{ width: 0 }, { height: NaN }, { offset: -1 }, { sill: -1 }, { wall: 4 }, { offset: 99 * IN }, { sill: 51 * IN }])
      expect(windowOnWall(r, { ...m, ...invalid })).toHaveProperty("error");
    const o = place(r);
    expect(windowOnWall(r, m)).toHaveProperty("error");
    expect(windowOnWall(r, { ...m, sill: 50 * IN }, o)).toHaveProperty("opening");
    expect(windowOnWall(r, { ...m, offset: 90 * IN })).toHaveProperty("opening");
    expect(r.openings).toEqual([o]);
  });

  it("centers the actual bowl, even off grid on an existing run", () => {
    const r = kitchen();
    const o = place(r, { ...m, offset: 44.125 * IN });
    r.runs.push({ id: "B", wall: 0, kind: "base", from: 20 * IN, to: 120 * IN, bottom: 0, height: 34.5 * IN, depth: 24 * IN });
    const sink = { min: [2 * IN, 0, 24 * IN], max: [32 * IN, 18 * IN, 34 * IN] } as const;
    const c: Cab = { ...base, sink: { min: [...sink.min], max: [...sink.max] } };
    const target = underWindow(r, o, c, [c], []);
    if ("error" in target) throw Error(target.error);
    expect(target.spot.made).toBe(false);
    const bowl = movedBox(c.sink!, c.world, target.spot.frame);
    expect((bowl.min[0] + bowl.max[0]) / (2 * IN)).toBeCloseTo(67.125, 8);
  });

  it("never shifts to a nearby gap or puts the cabinet across a low sill", () => {
    const r = kitchen();
    const o = place(r);
    const other: Cab = { ...base, id: 2, name: "Drawer base", world: { ...IDENTITY, translation: [84 * IN, 0, 0] } };
    expect(underWindow(r, o, base, [base, other], [])).toHaveProperty("error", expect.stringContaining("Drawer base"));
    o.sill = 35 * IN;
    expect(underWindow(r, o, base, [base], [])).toHaveProperty("error", expect.stringContaining("countertop"));
    o.sill = 32 * IN;
    expect(underWindow(r, o, base, [base], [])).toHaveProperty("error", expect.stringContaining("window"));
  });
});
