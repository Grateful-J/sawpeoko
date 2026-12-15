import { describe, expect, it } from "vitest";
import { addAppliance, applianceChange, applianceSection, applianceState } from "../../plugins/room-layout/appliances.js";
import { applianceBox, emptyRoom, readRoom, type Room, type Run } from "../../plugins/room-layout/room.js";
import { FINISHED, KIND_KEYS, KINDS, type ApplianceKind } from "../../plugins/room-layout/appliancekinds.js";
import { wholeAppliances } from "../../plugins/cabinet-generator/clearance.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { solidProblem } from "./solids.testkit.js";

const IN = 0.0254;
const DRAWN: ApplianceKind[] = ["range", "dishwasher", "wine", "winerack", "microwave"];

/** A 120 x 120 in room with a run of `kind` on `wall`, the appliance on it 20 in from its left end. */
function roomWith(kind: ApplianceKind, wall = 0): { room: Room; id: number } {
  const room = emptyRoom(false);
  room.walls.pts = [[0, 0], [120 * IN, 0], [120 * IN, 120 * IN], [0, 120 * IN]];
  room.walls.closed = true;
  const run = KINDS[kind].run;
  room.runs = [{ id: "A", wall, from: 10 * IN, to: 110 * IN, kind: run, depth: (run === "wall" ? 12 : 24) * IN, height: 34.5 * IN, bottom: run === "wall" ? 54 * IN : 0 } as Run];
  const x = addAppliance(room, [], kind, "A", { at: 20 * IN });
  if (!("room" in x)) throw new Error(x.error);
  return { room: x.room, id: x.appliance.id };
}
const partsOf = (room: Room) => roomItems(room, []).filter((i) => i.tag === "appliances");

describe("an appliance drawn as what it is", () => {
  for (const kind of DRAWN)
    for (const wall of [0, 1, 2, 3])
      it(`${kind} on wall ${wall + 1}: closed solids, inside its width and height, and out from the wall by its depth`, () => {
        const { room } = roomWith(kind, wall);
        const a = room.appliances![0];
        const parts = partsOf(room);
        expect(parts.length).toBeGreaterThan(1);
        expect(parts.length).toBeLessThanOrEqual(24);
        expect(parts[0].name).toBe(a.name);
        expect(new Set(parts.map((p) => p.name)).size).toBe(parts.length);
        const box = applianceBox(room, a)!.box;
        // The axis along the wall, and the one out of it.
        const u = wall % 2 === 0 ? 0 : 1;
        const span = (ps: number[][], k: number) => [Math.min(...ps.map((p) => p[k])), Math.max(...ps.map((p) => p[k]))];
        const [u0, u1] = span(box.poly, u);
        const [d0, d1] = span(box.poly, 1 - u);
        for (const p of parts) {
          expect(solidProblem(p), p.name).toBeNull();
          expect(span(p.positions, u)[0]).toBeGreaterThanOrEqual(u0 - 1e-9);
          expect(span(p.positions, u)[1]).toBeLessThanOrEqual(u1 + 1e-9);
          expect(span(p.positions, 2)[0]).toBeGreaterThanOrEqual(box.z0 - 1e-9);
          // A range's burners and grates stand on its top; nothing else is above its box.
          expect(span(p.positions, 2)[1]).toBeLessThanOrEqual(box.z1 + (/burner|grates/.test(p.name) ? 0.85 * IN : 0) + 1e-9);
          // A pull or a knob stands at most 1 1/4 in out of the front; a range's handle where it was measured (below).
          if (p.name.endsWith(", front handle")) continue;
          expect(span(p.positions, 1 - u)[0]).toBeGreaterThanOrEqual(d0 - 1.25 * IN - 1e-9);
          expect(span(p.positions, 1 - u)[1]).toBeLessThanOrEqual(d1 + 1.25 * IN + 1e-9);
        }
        const all = parts.flatMap((p) => p.positions);
        expect(span(all, u)[0]).toBeCloseTo(u0, 6);
        expect(span(all, u)[1]).toBeCloseTo(u1, 6);
      });

  it("a 36 in range and a 33⅞ in dishwasher are in proportion: the door is the tallest front, the drawer and kick plate low", () => {
    const high = (kind: ApplianceKind, part: string) => {
      const z = partsOf(roomWith(kind).room).find((p) => p.name.endsWith(`, ${part}`))!.positions.map((p) => p[2] / IN);
      return [Math.min(...z), Math.max(...z)].map((v) => Math.round(v * 100) / 100);
    };
    expect(high("range", "control panel")).toEqual([31, 35.5]);
    expect(high("range", "oven glass")).toEqual([10, 28]);
    expect(high("range", "drawer")).toEqual([0.75, 5.5]);
    expect(high("dishwasher", "kick plate")).toEqual([0, 3.49]);
    expect(high("dishwasher", "door")).toEqual([3.49, 31.14]);
  });

  it("a range has Samsung's five knobs, dial and five burners, and no more", () => {
    const names = partsOf(roomWith("range").room).map((p) => p.name);
    expect(names.filter((n) => /knob/.test(n))).toHaveLength(5);
    expect(names.filter((n) => /dial/.test(n))).toHaveLength(1);
    expect(names.filter((n) => /burner/.test(n))).toHaveLength(5);
  });

  it("is white to start, in the colour picked after that, and the colour is kept with the room", () => {
    for (const kind of FINISHED) {
      const { room, id } = roomWith(kind);
      expect(partsOf(room).some((p) => p.mat === "appliance_white")).toBe(true);
      applianceState.edit = id;
      expect(applianceSection(room, true).find((f: { id?: string }) => f.id === "appFinish")).toMatchObject({ label: "Color", value: "white" });
      const x = applianceChange(room, [], "appFinish", "stainless", null);
      expect(partsOf(x.room!).some((p) => p.mat === "appliance_white")).toBe(false);
      expect(readRoom(JSON.parse(JSON.stringify(x.room)))!.appliances![0].finish).toBe("stainless");
      const odd = JSON.parse(JSON.stringify(x.room));
      odd.appliances[0].finish = "plaid";
      expect(readRoom(odd)!.appliances![0]).not.toHaveProperty("finish");
    }
  });

  it("the cabinet checks read each as its typed box, whatever is drawn on its front", () => {
    const boxOf = (i: { name: string; positions: number[][] }) => ({ name: i.name, min: [0, 1, 2].map((k) => Math.min(...i.positions.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...i.positions.map((p) => p[k]))) });
    for (const kind of [...DRAWN, "other" as const]) for (const wall of [0, 1, 2, 3]) {
      const { room } = roomWith(kind, wall);
      // As saved before its handle was measured.
      room.appliances = room.appliances!.map(({ reach: _, ...a }) => a);
      const a = room.appliances![0];
      const { box } = applianceBox(room, a)!;
      const seen = wholeAppliances(partsOf(room).map(boxOf));
      expect(seen.map((x) => x.name)).toEqual([a.name]);
      const want = [...[0, 1].map((k) => Math.min(...box.poly.map((p) => p[k]))), box.z0, ...[0, 1].map((k) => Math.max(...box.poly.map((p) => p[k]))), box.z1];
      [...seen[0].min, ...seen[0].max].forEach((v, k) => expect(v, `${kind} on wall ${wall + 1}`).toBeCloseTo(want[k], 9));
    }
    // A refrigerator keeps its parts, as before; two of a kind stay two.
    const fridge = partsOf(roomWith("refrigerator").room).map(boxOf);
    expect(wholeAppliances(fridge)).toEqual(fridge);
    const one = partsOf(roomWith("range").room).map(boxOf);
    expect(wholeAppliances([...one, ...one.map((x) => ({ ...x, name: x.name.replace("Range", "Range 2") }))]).map((x) => x.name)).toEqual(["Range", "Range 2"]);
  });

  it("another appliance is still one box, and no kind is left undrawn by mistake", () => {
    expect(partsOf(roomWith("other").room)).toHaveLength(1);
    expect(KIND_KEYS.filter((k) => !DRAWN.includes(k))).toEqual(["refrigerator", "other"]);
  });

  it("a small or odd size still draws closed solids", () => {
    for (const kind of DRAWN) for (const [w, h, d] of [[6, 8, 6], [60, 20, 30], [3, 90, 12]]) {
      const { room } = roomWith(kind);
      room.appliances = room.appliances!.map((a) => ({ ...a, width: w * IN, height: h * IN, depth: d * IN }));
      for (const p of partsOf(room)) expect(solidProblem(p), `${kind} ${w} x ${h} x ${d}: ${p.name}`).toBeNull();
    }
  });
});
