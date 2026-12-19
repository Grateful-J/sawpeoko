import { describe, expect, it } from "vitest";
import { BAYS, FACTS, PRESETS, START, layout, meets, moved, readDesign, spots } from "./bench";

describe("the bench", () => {
  it("adds its bays and 2x4s up to the opening between the legs", () => {
    const L = layout(START), f = START.facts;
    // By hand: (60 - 23 1/4 - 2 x 1 1/2) / 2 = 16 7/8 in each side.
    expect(L.sideBay).toBeCloseTo(16.875, 9);
    expect(L.bays.left.w + L.bays.middle.w + L.bays.right.w + 2 * f.stud).toBeCloseTo(f.clear, 9);
    expect(L.bays.right.x + L.bays.right.w + L.leg).toBeCloseTo(f.outer, 9);
    expect(L.opening).toBeCloseTo(18 - 2.92, 9);
  });

  it("makes a cabinet stop short of the rail when the E-stop is over it", () => {
    const at = (id: string) => layout({ ...START, gear: { ...START.gear, estop: spots(START).find((s) => s.id === id)!.at } });
    expect(at("middle").room.middle.h).toBeCloseTo(at("middle").opening - 4, 9);
    expect(at("right").room.middle.h).toBeCloseTo(at("right").opening, 9);
    expect(at("rail").room.middle.h).toBeCloseTo(at("rail").opening, 9);
  });

  it("asks for a notch in the grey panel only where the E-stop is behind it", () => {
    const notch = (id: string) => layout({ ...START, gear: { ...START.gear, estop: spots(START).find((s) => s.id === id)!.at } }).notch;
    expect(notch("right")).toMatchObject({ w: 4.75, h: 5 });
    expect(notch("rail")).toBeNull();
    expect(notch("middle")).toBeNull();
  });

  it("moves a thing to the half inch, and no farther than the top's edge", () => {
    expect(moved(START, "vfd", { x: 20.3, y: 40.1 }).gear.vfd).toEqual({ x: 20.5, y: 40 });
    // 7 in square, the top 1 in past the legs: its middle stops at 2 1/2 in.
    expect(moved(START, "vfd", { x: -50, y: -50 }).gear.vfd).toEqual({ x: 2.5, y: 2.5 });
    expect(START.gear.vfd).toEqual({ x: 8, y: 57 });
  });

  it("knows touching is not overlapping", () => {
    expect(meets({ x0: 0, x1: 2, y0: 0, y1: 2 }, { x0: 2, x1: 3, y0: 0, y1: 2 })).toBe(false);
    expect(meets({ x0: 0, x1: 2, y0: 0, y1: 2 }, { x0: 1.9, x1: 3, y0: 0, y1: 2 })).toBe(true);
  });
});

describe("a saved design", () => {
  it("comes back as it was", () => expect(readDesign(JSON.parse(JSON.stringify(START)))).toEqual(START));

  it("keeps the starting value for anything that is not one", () => {
    const bad = readDesign({ facts: { rail: "3", bay: -4, inside: Infinity }, sheets: { box: 9 }, slides: "toString", bays: { left: { kind: "panel", count: 1e9 }, right: null }, gear: { vfd: { x: 9999, y: "x" } }, cables: { estop: -1, usb: 120 } });
    expect(bad).toEqual({ ...START, cables: { ...START.cables, usb: 120 } });
    for (const raw of [null, 3, "x", []]) expect(readDesign(raw)).toEqual(START);
  });

  it("opens the planner page's designs, the E-stop where it was", () => {
    const old = { version: 2, estop: "stay", bays: { left: { kind: "open" }, middle: { kind: "drawers", count: 2, topFront: 0 }, right: { kind: "panel" } } };
    const d = readDesign(old);
    expect(d.version).toBe(3);
    expect(layout(d).stop.bay).toBe("middle");
    expect(d.bays.middle.count).toBe(2);
  });

  it("starts from numbers that can be typed", () => {
    for (const f of Object.values(FACTS)) expect(f.v >= f.range[0] && f.v <= f.range[1], f.label).toBe(true);
    for (const p of Object.values(PRESETS)) expect(Object.keys(p).sort()).toEqual([...BAYS].sort());
  });
});

it("never calls a missing or defaulted measurement verified", () => {
  const saved = { ...START, taped: true };
  expect(readDesign(saved).taped).toBe(true);
  expect(readDesign({ ...saved, facts: { ...saved.facts, rail: "3" } }).taped).toBe(false);
  expect(readDesign({ ...saved, sheets: { ...saved.sheets, drawer: 3 } }).taped).toBe(false);
  expect(readDesign({ ...saved, sheets: {} }).taped).toBe(false);
});
