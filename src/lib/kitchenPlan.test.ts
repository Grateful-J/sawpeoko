import { describe, expect, it } from "vitest";
import { kitchenPlan, nextStep, type KitchenState } from "./kitchenPlan";

const walls = { v: 1, walls: { pts: [[0, 0], [3, 0]] }, halves: [] };
const of = (over: Partial<KitchenState>): KitchenState => ({ setup: true, rooms: { g5: walls }, cabinets: null, nodes: [{ id: 5 }, { id: 7 }, { id: 8 }], sheets: null, log: null, ...over });
const said = (k: KitchenState) => kitchenPlan(k)!.map((s) => `${s.done ? "✓ " : ""}${s.label}`);

describe("where a kitchen stands", () => {
  it("a model with no room and no cabinets has no plan: it is not a kitchen", () => {
    expect(kitchenPlan(of({ rooms: null }))).toBeNull();
    // A room deleted from the model leaves its record behind.
    expect(kitchenPlan(of({ rooms: { g99: walls } }))).toBeNull();
    expect(kitchenPlan(of({ rooms: { g5: { walls: { pts: [] }, halves: [] } } }))).toBeNull();
    for (const junk of [1, "x", [], { g5: 3 }, { g5: { walls: 4 } }, { g5: { walls: { pts: "no" } } }]) expect(kitchenPlan(of({ rooms: junk, cabinets: junk === 1 ? 2 : null }))).toBeNull();
  });

  it("an empty house: the room is done and cabinets are next", () => {
    const k = of({});
    expect(said(k)).toEqual(["✓ Setup", "✓ Room", "Cabinets", "Sheets", "Cut", "Plans"]);
    expect(nextStep(kitchenPlan(k)!)).toBe("cabinet");
    expect(nextStep(kitchenPlan(of({ setup: false }))!)).toBe("setup");
  });

  it("counts the cabinets that stand in the model, not the records of deleted ones", () => {
    expect(said(of({ cabinets: { n7: { sizes: {} }, n8: { sizes: {} }, n99: { sizes: {} } } }))[2]).toBe("✓ 2 cabinets");
    expect(said(of({ cabinets: { n7: {} } }))[2]).toBe("✓ 1 cabinet");
    expect(said(of({ cabinets: { n99: {} } }))[2]).toBe("Cabinets");
    expect(said(of({ cabinets: { n7: {} }, voids: { n8: {}, n99: {} } }))[2]).toBe("✓ 2 cabinets");
    expect(said(of({ voids: { n8: {} } }))[2]).toBe("✓ 1 cabinet");
  });

  it("sheets: done when every part is on one; parts left off are named and stay next", () => {
    const cabinets = { n7: {} };
    const good = of({ cabinets, sheets: { sheets: 26, boards: 14, unplaced: 0 } });
    expect(said(good)[3]).toBe("✓ 26 sheets");
    expect(nextStep(kitchenPlan(good)!)).toBe("cut");
    const off = of({ cabinets, sheets: { sheets: 26, boards: 0, unplaced: 1 } });
    expect(said(off)[3]).toBe("1 left off");
    expect(kitchenPlan(off)![3].title).toBe("1 part on no sheet: the Nesting section says why");
    expect(said(of({ cabinets, sheets: { sheets: 0, boards: 2, unplaced: 0 } }))[3]).toBe("✓ 2 boards");
    expect(said(of({ cabinets, sheets: { sheets: 0, boards: 0, unplaced: 0 } }))[3]).toBe("Sheets");
    expect(nextStep(kitchenPlan(off)!)).toBe("sheets");
  });

  it("at the machine: how many sheets are cut, then the plans", () => {
    const sheet = (cut: boolean) => ({ cut: cut ? "2026-12-15" : undefined }) as never;
    const k = (n: number) => of({ cabinets: { n7: {} }, sheets: { sheets: 3, boards: 0, unplaced: 0 }, log: { sheets: [0, 1, 2].map((i) => sheet(i < n)) } });
    expect(said(k(1))[4]).toBe("Cut 1 of 3");
    // A failed part can remain after every sheet was marked, until a replacement is cut.
    expect(said({ ...k(3), partsComplete: false })[4]).toBe("Cut 3 of 3");
    expect(nextStep(kitchenPlan({ ...k(3), partsComplete: false })!)).toBe("cut");
    expect(said({ ...k(3), partsComplete: true })[4]).toBe("✓ Cut 3 of 3");
    expect(nextStep(kitchenPlan({ ...k(3), partsComplete: true })!)).toBe("plans");
  });
});
