import { describe, expect, it } from "vitest";
import { applyPreset, defaults, frontZones, normalize } from "../../plugins/cabinet-generator/cabinet.js";
import { bareRanges, frontLines, notChecked, obstaclesOf, pullRoom, wholeAppliances } from "../../plugins/cabinet-generator/clearance.js";
import { addAppliance, applianceAction, applianceChange, applianceFindings, applianceSection, applianceState } from "../../plugins/room-layout/appliances.js";
import { KINDS } from "../../plugins/room-layout/appliancekinds.js";
import { applianceBox, emptyRoom, readRoom, type Room, type Run } from "../../plugins/room-layout/room.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { solidProblem } from "./solids.testkit.js";

// The range as the owner measured it on 2026-12-15 (docs/research/bespoke-appliances.md): 27 1/2 in from the wall to the oven door, 30 in to
// the front of the handle. The pulls stand 7/8 in out of their fronts (docs/research/pulls-sources.md).
const IN = 0.0254;
const say = (m: number) => `${Math.round((m / IN) * 1000) / 1000} in`;
type Field = { id?: string; label?: string; text?: string; value?: unknown };

/** A 120 x 120 in room, a range on a base run of `wall`, 20 in from the run's left end. `saved`: as before either was measured. */
function withRange(wall = 0, saved = false): Room {
  const room = emptyRoom(false);
  room.walls.pts = [[0, 0], [120 * IN, 0], [120 * IN, 120 * IN], [0, 120 * IN]];
  room.walls.closed = true;
  room.runs = [{ id: "A", wall, from: 10 * IN, to: 110 * IN, kind: "base", depth: 24 * IN, height: 34.5 * IN, bottom: 0 } as Run];
  const x = addAppliance(room, [], "range", "A", { at: 20 * IN });
  if (!("room" in x)) throw new Error(x.error);
  applianceState.edit = x.appliance.id;
  return saved ? { ...x.room, appliances: x.room.appliances!.map(({ reach: _, ...a }) => ({ ...a, depth: 25 * IN })) } : x.room;
}
const solids = (room: Room) =>
  roomItems(room, [])
    .filter((i) => i.tag === "appliances")
    .map((i) => ({ name: i.name, min: [0, 1, 2].map((k) => Math.min(...i.positions.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...i.positions.map((p) => p[k]))) }));
const section = (room: Room) => applianceSection(room, true) as Field[];

describe("a range's handle in the room", () => {
  it("a new range has the measured 30 in, and its drawn handle ends exactly there, on every wall", () => {
    for (const wall of [0, 1, 2, 3]) {
      const room = withRange(wall);
      expect(room.appliances![0].reach! / IN).toBeCloseTo(30, 9);
      const [x, y] = [wall % 2, 1 - (wall % 2)];
      const part = solids(room).find((s) => s.name === "Range, front handle")!;
      // Out from its wall: wall 1 is y = 0, wall 2 x = 120 in, wall 3 y = 120 in, wall 4 x = 0.
      const out = wall === 0 ? part.max[1] : wall === 1 ? 120 * IN - part.min[0] : wall === 2 ? 120 * IN - part.min[1] : part.max[0];
      expect(out / IN, `wall ${wall + 1}`).toBeCloseTo(30, 9);
      const [whole] = wholeAppliances(solids(room));
      expect((whole.max[y] - whole.min[y]) / IN).toBeCloseTo(30, 9);
      expect((whole.max[x] - whole.min[x]) / IN).toBeCloseTo(30, 9);
      for (const i of roomItems(room, [])) if (i.tag === "appliances") expect(solidProblem(i), i.name).toBeNull();
    }
  });

  it("is a closed solid that ends where it was typed, however near the front", () => {
    for (const reach of [27.5, 27.6, 28.2, 28.3, 28.75, 30, 34]) {
      const room = applianceChange(withRange(), [], "appReach", null, reach * IN).room!;
      const part = solids(room).find((s) => s.name === "Range, front handle")!;
      expect(part.max[1] / IN, `${reach} in`).toBeCloseTo(reach, 9);
      expect(roomItems(room, []).filter((i) => i.tag === "appliances").map((i) => solidProblem(i)).filter(Boolean)).toEqual([]);
    }
  });

  it("a range saved without it stays as it was: its parts, its box and its checks", () => {
    const saved = withRange(0, true);
    const back = readRoom(JSON.parse(JSON.stringify(saved)))!;
    expect(back.appliances![0]).not.toHaveProperty("reach");
    expect(solids(back).some((s) => s.name.includes("front handle"))).toBe(false);
    expect(solids(back).find((s) => s.name === "Range, door pull")!.max[1] / IN).toBeCloseTo(26, 9);
    expect(wholeAppliances(solids(back))[0].max[1] / IN).toBeCloseTo(25, 9);
    expect(applianceBox(back, back.appliances![0])!.space.poly).toEqual(applianceBox(back, back.appliances![0])!.box.poly);
  });

  it("the panel says it is not counted and one button sets it; saved and read back it is kept", () => {
    const saved = withRange(0, true);
    expect(section(saved).find((f) => f.id === "appNoHandle")?.text).toBe("Its handle is not counted in the door checks.");
    expect(section(saved).find((f) => f.id === "appHandle")?.label).toBe("Use measured depth: 27.5 in, handle 30 in");
    const fixed = applianceAction(saved, [], "appHandle", null).room!;
    expect(section(fixed).some((f) => f.id === "appNoHandle" || f.id === "appHandle")).toBe(false);
    expect(section(fixed).find((f) => f.id === "appReach")).toMatchObject({ label: "Depth to handle", value: 30 * IN });
    expect(readRoom(JSON.parse(JSON.stringify(fixed)))!.appliances![0]).toMatchObject({ depth: 27.5 * IN, reach: 30 * IN });
    // Set to the handle alone by the button as it was: the depth still has its button.
    const half = { ...saved, appliances: saved.appliances!.map((a) => ({ ...a, reach: 30 * IN })) };
    expect(section(half).some((f) => f.id === "appHandle")).toBe(true);
    expect(section(half).some((f) => f.id === "appNoHandle")).toBe(false);
  });

  it("a handle behind the front is refused, typed or read back", () => {
    const room = withRange();
    for (const n of [0, 24.9, -3, NaN, Infinity, 1e6]) expect(applianceChange(room, [], "appReach", null, n * IN).room, `${n}`).toBeUndefined();
    expect(applianceChange(room, [], "appReach", null, 24 * IN).error).toBe("Range's handle stands 24 in from the wall, behind its 27.5 in front: type a Depth to handle of 27.5 in or more.");
    // A front deeper than the handle is the same mistake from the other side.
    expect(applianceChange(room, [], "appDepth", null, 31 * IN).error).toContain("type a Depth to handle of 31 in or more");
    for (const bad of [24 * IN, 0, -1, 200, "30", null, {}]) {
      const raw = JSON.parse(JSON.stringify(room));
      raw.appliances[0].reach = bad;
      expect(readRoom(raw)!.appliances![0], String(bad)).not.toHaveProperty("reach");
    }
    const other = JSON.parse(JSON.stringify(room));
    other.appliances[0].kind = "dishwasher";
    expect(readRoom(other)!.appliances![0]).not.toHaveProperty("reach");
  });

  it("only a range has one", () => {
    expect(Object.entries(KINDS).filter(([, k]) => k.reach != null).map(([k]) => k)).toEqual(["range"]);
  });

  it("a cabinet standing where the handle is is found; one just past it is not", () => {
    const cab = (y0: number) => ({ id: 9, name: "Base 9", min: [0, 0, 0], max: [24, 24, 34.5].map((v) => v * IN), world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [40 * IN, y0 * IN, 0] } }) as never;
    const found = (room: Room, y0: number) => applianceFindings(room, [cab(y0)], say).map((f) => f.text);
    expect(found(withRange(), 28)).toEqual(["Base 9 is in the space range needs (0 in left, 0 in right, 0 in above, 30 in out to its handle)."]);
    expect(found(withRange(), 30.01)).toEqual([]);
    expect(found(withRange(0, true), 28)).toEqual([]);
  });
});

describe("a lower cabinet near the range", () => {
  // The base cabinet stands on the next wall round the corner, its front looking along the wall the range is on. Worked by hand: its
  // carcass front is the plane x = `front`, and the range's near side is x1. The cabinet is 18 in wide, between y = `y0` and y0 + 18.
  const made = (preset: string) => normalize({ ...applyPreset(defaults(false), preset, false), width: 18 * IN, doors: "one", hingeSide: "left" } as never, false);
  /** Turned to look toward -x: its x axis runs along the model's -y, its own front (-y) toward the model's -x. */
  const lines = (preset: string, room: Room, front: number, y1: number) => {
    const base = made(preset);
    const zones = frontZones(base, false)!;
    const world = { linear: [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], translation: [front * IN, y1 * IN, 0] };
    const own = { id: 1, name: "Base 1", min: [0, 0, 0], max: [base.width, base.depth, base.height], world } as never;
    const self = { name: "Base 1", zones, travel: 21 * IN, runner: "563H5330B", blind: null };
    return frontLines(self, obstaclesOf(own, [], wholeAppliances(solids(room))), say).map((l) => ({ text: l.text, why: l.why }));
  };

  it("clears the range's front and is caught by its handle, 30 in out", () => {
    // The range takes x 60 to 90 in, so its right side is at x = 90. The cabinet's front is 6 in past that, its low edge at y = 28:
    // past the range's front (27 1/2), short of its handle (30). Its door and drawer open into the handle.
    expect(wholeAppliances(solids(withRange()))[0]).toMatchObject({ min: [expect.closeTo(60 * IN, 9), 0, 0] });
    const flush = { ...withRange(), appliances: withRange().appliances!.map(({ reach: _, ...a }) => a) };
    for (const preset of ["base", "drawers"]) expect(lines(preset, flush, 96, 46), preset).toEqual([]);
    expect(lines("base", withRange(), 96, 46).map((l) => l.text)).toEqual(["Base 1: Door hits Range when opened"]);
    const drawers = lines("drawers", withRange(), 96, 46);
    expect(drawers.map((l) => l.text)).toEqual([1, 2, 3].map((n) => `Base 1: drawer ${n} hits Range when pulled out`));
    // Its 23/32 in fronts stand 5 9/32 in (5.281) off the range's side at 90: the last 15 23/32 in (15.719) of 21 in is blocked.
    expect(drawers[0].why).toContain("after 5.281 in, so the last 15.719 in");
  });

  it("is passed once it stands clear of the handle", () => {
    for (const preset of ["base", "drawers"]) expect(lines(preset, withRange(), 96, 48.1), preset).toEqual([]);
  });
});

describe("what was not checked is said", () => {
  it("a bought pull-out, its travel not known, says the clear room in front of it", () => {
    const f = { x0: 0, x1: 12 * IN, z0: 4 * IN, z1: 34 * IN, y: -0.75 * IN };
    const wall = (y1: number) => ({ name: "Wall 2", x0: -20 * IN, x1: 60 * IN, y0: (y1 - 4) * IN, y1: y1 * IN, z0: 0, z1: 96 * IN, cab: false, turned: false });
    // Its face at 3/4 in, the nearer wall at 40 3/4 in: 40 in between.
    expect(pullRoom("Trash 3", 24 * IN, [f], [wall(-60.75), wall(-40.75)], say)?.text).toBe("Trash 3: 40 in clear in front of its pull-out");
    expect(pullRoom("Trash 3", 24 * IN, [f], [], say)).toBeNull();
    expect(pullRoom("Trash 3", 24 * IN, [f], [wall(-48.75)], say)).toBeNull();
  });

  it("a range without its handle is named, one with it is not", () => {
    const two = [...solids(withRange(0, true)), ...solids(withRange()).map((s) => ({ ...s, name: s.name.replace("Range", "Range 2") }))];
    expect(bareRanges(two)).toEqual(["Range"]);
    expect(bareRanges(solids(withRange()))).toEqual([]);
    expect(bareRanges([{ name: "Wall 1" }, { name: "Refrigerator, handle 1" }])).toEqual([]);
  });

  it("has a line for each thing left out, one line when nothing was checked, and none when all was", () => {
    expect(notChecked({})).toEqual([]);
    expect(notChecked({ failed: true, moved: true }).map((l) => l.text)).toEqual(["Doors and drawers were not checked"]);
    expect(notChecked({ moved: true, cabinets: ["Base 3"], ranges: ["Range"] }).map((l) => l.text)).toEqual([
      "Walls and appliances were not checked: the Room was moved",
      "Base 3's doors and drawers were not checked",
      "Range's handle is not counted",
    ]);
    for (const l of notChecked({ moved: true, cabinets: ["Base 3"], ranges: ["Range"] })) expect(l.why).toBeTruthy();
  });
});
