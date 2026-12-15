// Which edge of a part is which once the cabinet is built, from its name and which way its blank
// lies: worked out by hand for a cabinet as it stands, and for one turned to face another way.
import { describe, expect, it } from "vitest";
import { IDENTITY, TURN_RIGHT } from "../../plugins/cabinet-generator/row.js";
import type { V3 } from "../kernel/types";
import { edgeUse, edgeUses } from "./tabEdges";

const FRONT: V3 = [0, -1, 0];
const BACK: V3 = [0, 1, 0];
const UP: V3 = [0, 0, 1];
const DOWN: V3 = [0, 0, -1];
const RIGHT: V3 = [1, 0, 0];

describe("edgeUse", () => {
  it("a carcass part: its front edge is seen, its back edge hidden, the rest meet something", () => {
    for (const name of ["Left side", "Bottom", "Shelf", "Front stretcher", "Top"]) {
      expect([edgeUse(name, FRONT), edgeUse(name, BACK)], name).toEqual(["seen", "hidden"]);
      for (const d of [UP, DOWN, RIGHT]) expect(edgeUse(name, d), name).toBe("end");
    }
    expect(edgeUse("Rear stretcher", FRONT)).toBe("end");
  });

  it("a drawer box: its top is seen, its bottom hidden", () => {
    for (const name of ["Drawer side", "Tray back", "Drawer sub-front"]) expect([UP, DOWN, RIGHT, FRONT].map((d) => edgeUse(name, d)), name).toEqual(["seen", "hidden", "end", "end"]);
  });

  it("doors and fronts show all round; a back panel nowhere", () => {
    for (const name of ["Door", "Left door", "Drawer front"]) for (const d of [UP, DOWN, RIGHT, FRONT]) expect(edgeUse(name, d), name).toBe("shows");
    for (const d of [UP, DOWN, RIGHT]) expect(edgeUse("Back", d)).toBe("hidden");
  });

  it("an edge at an angle to the cabinet is not guessed", () => {
    expect(edgeUse("Shelf", [1, -1, 0])).toBe("unknown");
    expect(edgeUse("Shelf", [0, 0, 0])).toBe("unknown");
  });
});

describe("edgeUses, on the sheet", () => {
  // A left side lying with its height along the sheet and its depth down it (v runs against the file's y).
  const side = { u: UP, v: BACK };

  it("the file's y runs against v: the front edge is at the top of the sheet", () => {
    expect(edgeUses("Left side", side, IDENTITY)).toEqual({ right: "end", left: "end", top: "seen", bottom: "hidden" });
    expect(edgeUses("Left side", { u: FRONT, v: UP }, IDENTITY)).toEqual({ right: "seen", left: "hidden", top: "end", bottom: "end" });
  });

  it("a turned cabinet's front is its own, not the model's", () => {
    const turned = { linear: TURN_RIGHT as [V3, V3, V3], translation: [3, 1, 0] as V3 };
    // This turn takes the cabinet's back (0, 1, 0) to (1, 0, 0) in the model.
    expect(edgeUses("Left side", { u: UP, v: [1, 0, 0] }, turned)).toEqual({ right: "end", left: "end", top: "seen", bottom: "hidden" });
    expect(edgeUses("Left side", side, turned)).toEqual({ right: "end", left: "end", top: "end", bottom: "end" });
  });

  it("with no cabinet, or not measured: unknown, but a door still shows", () => {
    const all = (u: string) => ({ left: u, right: u, top: u, bottom: u });
    expect(edgeUses("Left side", side, null)).toEqual(all("unknown"));
    expect(edgeUses("Left side", undefined, IDENTITY)).toEqual(all("unknown"));
    expect(edgeUses("Door", undefined, null)).toEqual(all("shows"));
  });
});
