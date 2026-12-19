// The rooms the document keeps (plugins/room-layout/roomstore.js), written to the store the app has (store.ts DocStore). Found on
// 2026-12-12: the last 20 rooms were kept whatever their size. A saved kitchen's room was 2,701 characters; with its range, its
// dishwasher, two windows and five more runs, 3,689, and 20 of those are over the plugin's 64 KB. The app refused the write, and
// from then on the room in the model was not known: no walls, runs or appliances to change, after one click on Countertops.
import { describe, expect, it } from "vitest";
import { BUDGET, KEEP, keepRoom } from "../../plugins/room-layout/roomstore.js";
import { readRoom, type Room } from "../../plugins/room-layout/room.js";
import { ownerKitchen } from "./ownerKitchen.testkit";
import { DOC_QUOTA, DocStore } from "./store";

const ROOM = "com.sawhorse3d.room-layout";
/** The owner's room with `n` runs, each as the plugin keeps one. */
const roomOf = (n: number): Room => {
  const { room } = ownerKitchen();
  const run = room.runs[0];
  return { ...room, runs: Array.from({ length: n }, (_, i) => ({ ...run, id: `R${i}`, from: 0.025399999999999978 + i / 7, to: 1.9812000000000003 + i / 7 })) };
};
/** The plugin's other keys in the document, larger than any seen. */
const others = { project: "p".repeat(1500), lights: "l".repeat(1500) };
const size = (v: unknown) => JSON.stringify(v).length;

describe("rooms in the document's store", () => {
  it.each([5, 15, 40, 120])("a room of %i runs is kept through 60 changes, and so is the one before it", (n) => {
    const doc = new DocStore();
    for (const [k, v] of Object.entries(others)) doc.set(ROOM, k, v);
    for (let change = 1; change <= 60; change++) {
      const all = structuredClone((doc.get(ROOM, "rooms") ?? {}) as Record<string, unknown>);
      const next = { ...roomOf(n), top: { on: change % 2 === 0, thickness: 0.0381, overhang: 0.0254 } };
      doc.set(ROOM, "rooms", keepRoom(all, `g${change}`, next, change > 1 ? `g${change - 1}` : null));
      const kept = doc.get(ROOM, "rooms") as Record<string, unknown>;
      expect(readRoom(kept[`g${change}`]), `change ${change}`).toEqual(next);
      if (change > 1) expect(kept[`g${change - 1}`], `Undo of change ${change}`).toBeDefined();
      expect(Object.keys(kept).length).toBeLessThanOrEqual(KEEP);
    }
  });

  it("the rule before this one fails there: 20 rooms of 40 runs are over the store's limit", () => {
    const all = Object.fromEntries(Array.from({ length: KEEP }, (_, i) => [`g${i}`, roomOf(40)]));
    expect(size(all)).toBeGreaterThan(DOC_QUOTA);
    expect(() => new DocStore().set(ROOM, "rooms", all)).toThrow(/over 64 KB/);
  });

  it("small rooms are kept as before: the last 20, oldest first out", () => {
    let all: Record<string, number> = {};
    for (let i = 1; i <= 25; i++) all = keepRoom(all, `g${i}`, i, i > 1 ? `g${i - 1}` : null);
    expect(Object.keys(all)).toEqual(Array.from({ length: 20 }, (_, i) => `g${i + 6}`));
  });

  it("after several Undos the room a change replaces is an old one, and it is still the last to go", () => {
    const all: Record<string, string> = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`g${i}`, "x".repeat(100)]));
    // Back at room 1, changed: room 6. There is space for two.
    expect(Object.keys(keepRoom(all, "g6", "y".repeat(100), "g1", { budget: 240 }))).toEqual(["g1", "g6"]);
  });

  it("never drops the room it keeps, even one over the budget by itself, and says nothing of a replaced room it never had", () => {
    expect(Object.keys(keepRoom({ g1: "a".repeat(50) }, "g2", "b".repeat(500), "g1", { budget: 100 }))).toEqual(["g2"]);
    expect(keepRoom<string>({}, "g2", "b", "g1")).toEqual({ g2: "b" });
    expect(BUDGET + size(others)).toBeLessThan(DOC_QUOTA);
  });
});
