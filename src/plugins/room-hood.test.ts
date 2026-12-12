import { describe, expect, it } from "vitest";
import { addAppliance, changeAppliance, removeAppliance } from "../../plugins/room-layout/appliances.js";
import { readAppliance } from "../../plugins/room-layout/appliancekinds.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { applianceRunSpans, defaults, emptyRoom, hoodBox, IDENTITY, readRoom, uppersOver } from "../../plugins/room-layout/room.js";

const I = 0.0254;
const hood = { width: 36 * I, height: 24 * I, depth: 20 * I, gap: 30 * I };
function kitchen() {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [120 * I, 0]];
  r.runs = [{ id: "A", wall: 0, from: 0, to: 120 * I, kind: "base", ...defaults(false).base }];
  const x = addAppliance(r, [], "range", "A", { at: 25 * I });
  if ("error" in x) throw Error(x.error);
  return x;
}

describe("range hood", () => {
  it("follows the range center on a reversed wall, saves and removes with it", () => {
    const { room, appliance } = kitchen();
    const before = JSON.stringify(roomItems(room));
    const x = changeAppliance(room, [], appliance.id, { hood });
    if ("error" in x) throw Error(x.error);
    const saved = readRoom(JSON.parse(JSON.stringify(x.room)))!;
    expect(saved.appliances![0].hood).toEqual(hood);
    const b = hoodBox(saved, saved.appliances![0])!;
    expect(b.from / I).toBeCloseTo(62);
    expect(b.to / I).toBeCloseTo(98);
    expect(b.z0 / I).toBeCloseTo(66);
    expect(b.z1 / I).toBeCloseTo(90);
    const moved = changeAppliance(saved, [], appliance.id, { at: 35 * I });
    if ("error" in moved) throw Error(moved.error);
    expect(hoodBox(moved.room, moved.room.appliances![0])!.from / I).toBeCloseTo(52);
    const items = roomItems(saved).filter((i) => i.name.includes("hood"));
    expect(items.map((i) => i.tag)).toEqual(["appliances", "appliances", "appliances"]);
    expect(roomItems(removeAppliance(saved, appliance.id)).some((i) => i.name.includes("hood"))).toBe(false);
    const off = changeAppliance(saved, [], appliance.id, { hood: undefined });
    if ("error" in off) throw Error(off.error);
    expect(JSON.stringify(roomItems(off.room))).toBe(before);
    expect(JSON.stringify(off.room)).toBe(JSON.stringify(room));
  });
  it("keeps the hood clear when packing or adding uppers", () => {
    const { room, appliance } = kitchen();
    appliance.hood = hood;
    const wall = defaults(false).wall;
    expect(uppersOver(room, room.runs, wall).map((r) => [r.from, r.to].map((x) => Math.round(x / I)))).toEqual([[0, 62], [98, 120]]);
    const r = { ...room.runs[0], ...wall, id: "B", kind: "wall" as const };
    expect(applianceRunSpans(room, r)[0].map((n) => Math.round(n / I))).toEqual([22, 58]);
  });
  it("refuses conflicts and ignores incomplete saved hoods", () => {
    const { room, appliance } = kitchen();
    expect(readAppliance({ ...appliance, hood: { ...hood, gap: NaN } })).toEqual(appliance);
    expect(changeAppliance(room, [], appliance.id, { hood: { ...hood, width: -1 } })).toHaveProperty("error");
    expect(changeAppliance(room, [], appliance.id, { hood: { ...hood, height: 31 * I } })).toHaveProperty("error");
    expect(changeAppliance(room, [], appliance.id, { hood, at: 0 })).toHaveProperty("error");
    expect(changeAppliance(room, [{ id: 5, name: "Upper", min: [2, 0, 1.6], max: [2.5, 0.3, 2], world: IDENTITY }], appliance.id, { hood })).toHaveProperty("error", expect.stringContaining("Upper"));
    room.openings.push({ id: 2, wall: 0, kind: "window", from: 2, to: 3, sill: 1, head: 2 });
    expect(changeAppliance(room, [], appliance.id, { hood })).toHaveProperty("error", expect.stringContaining("window"));
  });
});
