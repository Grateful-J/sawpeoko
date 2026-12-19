import { describe, expect, it } from "vitest";
import { check, looseRuns, membership } from "../../plugins/room-layout/room.js";
import { IN, ownerKitchen } from "./ownerKitchen.testkit";

// Cabinets against a wall with no run, in the owner's kitchen as the file opens: one button puts the ones that can go on runs on
// runs (looseRuns), first in the list, and the countertops are fitted in the same step (main.js build).
// Base 61 is one of them: as a base (the fix in kindFromParts) it is the bar that continues run D on the invisible wall, so D is
// lengthened to take it. Before that fix it was read as an upper, which the half wall refuses, and the button named three.

const fmt = (m: number) => `${Math.round((m / IN) * 1000) / 1000} in`;
const OWNER_LOOSE_ON = ["Base 61", "Drawer base 52", "Pantry 48", "Sink base 59"];

describe("the owner's kitchen as it opens: cabinets on no run", () => {
  it("the first finding is the one button, for the four that can be on runs", () => {
    const { room, cabs } = ownerKitchen();
    const first = check(room, cabs, fmt)[0];
    expect(first.text).toBe("4 cabinets stand on no run: no countertop, not in the install plan.");
    expect(first.tone).toBe("error");
    expect(first.fix?.kind).toBe("runs");
    expect((first.fix?.cabs ?? []).map((id) => cabs.find((c) => c.id === id)?.name).sort()).toEqual([...OWNER_LOOSE_ON].sort());
  });

  it("applying looseRuns makes E, A and F, lengthens A and D, and leaves none of those cabinets on no run", () => {
    const { room, cabs } = ownerKitchen();
    const loose = membership(room, cabs).loose;
    const x = looseRuns(room, loose, fmt);
    expect((x.on.map((id) => cabs.find((c) => c.id === id)?.name) ?? []).sort()).toEqual([...OWNER_LOOSE_ON].sort());
    expect(x.made.map((r) => r.id).sort()).toEqual(["A", "D", "E", "F"]);
    expect(x.left).toEqual([]);
    const after = check(x.room, cabs, fmt).map((f) => f.text);
    expect(after.some((t) => /stand on no run|have no run|has no run/.test(t))).toBe(false);
  });
});
