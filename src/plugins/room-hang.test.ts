// An upper standing on the floor: the room's check offers one fix, "Hang it at" the project's upper bottom (room.js check, hang).
// Worked by hand in inches: a 54 in upper bottom (96 in ceiling, 3 in gap, uppers to 93 in). A cabinet that is not an upper gets none.
import { describe, expect, it } from "vitest";
import { check, emptyRoom, type Cab, type Room } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
const MM = 0.001;
const fmt = (m: number) => `${Math.round((m / IN) * 1000) / 1000}`;
const project = { v: 1, base: "toekick", heights: { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 30 * MM, ladder: 3.5 * IN, ladderStock: "plywood", upperBottom: 54 * IN } };
const IDENT = { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [number, number, number][], translation: [0, 0, 0] as [number, number, number] };
function room(): Room {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [144 * IN, 0], [144 * IN, 120 * IN], [0, 120 * IN]];
  r.walls.closed = true;
  return r;
}
/** An upper, 24 in wide, 12 in deep (its back at y = 0 and its front at -12 in), 38 in high, its bottom at z0 (metres). */
const upper = (id: number, z0: number): Cab => ({ id, name: `Wall ${id}`, min: [0, -12 * IN, z0], max: [24 * IN, 0, z0 + 38 * IN], world: IDENT });
/** A base, 24 in wide, 23.25 in deep, 34.5 in high on the floor. */
const base = (id: number): Cab => ({ id, name: `Base ${id}`, min: [0, -23.25 * IN, 0], max: [24 * IN, 0, 34.5 * IN], world: IDENT, kind: "base" });
const hangs = (cabs: Cab[], p: unknown = project) => check(room(), cabs, fmt, p).filter((x) => x.fix?.kind === "hang");

describe("an upper standing on the floor", () => {
  it("is one error with a fix that hangs it at the project's upper bottom", () => {
    const [f] = hangs([upper(4, 0)]);
    expect(f).toBeDefined();
    expect(f.tone).toBe("error");
    expect(f.text).toBe("Wall 4 stands on the floor: an upper hangs at 54.");
    expect(f.fix).toEqual({ kind: "hang", cab: 4, to: 54 * IN });
  });

  it("is offered with its bottom at or below 12 in, as the band takes it for a base run; an upper hung higher gets none", () => {
    expect(hangs([upper(4, 12 * IN)])).toHaveLength(1);
    expect(hangs([upper(4, 12.5 * IN)])).toHaveLength(0);
    expect(hangs([upper(4, 54 * IN)])).toHaveLength(0);
  });

  it("is not offered without the project's heights: there is no height to hang it at", () => {
    expect(hangs([upper(4, 0)], null)).toHaveLength(0);
    expect(hangs([upper(4, 0)], { v: 1, base: "toekick" })).toHaveLength(0);
  });

  it("a cabinet that is not an upper gets none: a base on the floor is left to the floor check", () => {
    expect(hangs([base(5)])).toHaveLength(0);
  });

  it("with two uppers on the floor, each gets its own", () => {
    const fs = hangs([upper(4, 0), upper(6, 0)]);
    expect(fs.map((f) => f.fix)).toEqual([{ kind: "hang", cab: 4, to: 54 * IN }, { kind: "hang", cab: 6, to: 54 * IN }]);
  });

  // A shallow cabinet (24 x 12 x 31.82 in, a bar base) standing at 3.5 in, on its ladder, not on the floor. kindOf guesses a
  // cabinet 16 in deep or less is a wall when it carries no kind, so only the guess is in question here: in the app, the scan's
  // own kind (from the generator's parts) settles it, and the two cases with a kind are the ones the app makes.
  describe("a shallow cabinet on a ladder, by its kind", () => {
    const shallow = (kind?: "base" | "wall" | "tall"): Cab => ({ id: 8, name: "Bar base 8", min: [0, -12 * IN, 3.5 * IN], max: [24 * IN, 0, 3.5 * IN + 31.82 * IN], world: IDENT, ...(kind ? { kind } : {}) });

    it("kind base: a base, so no hang finding", () => {
      expect(hangs([shallow("base")])).toHaveLength(0);
    });

    it("kind wall: an upper, so one hang finding to the upper bottom", () => {
      const fs = hangs([shallow("wall")]);
      expect(fs).toHaveLength(1);
      expect(fs[0].fix).toEqual({ kind: "hang", cab: 8, to: 54 * IN });
    });

    it("no kind: the geometric guess (16 in deep or less, a wall) gives one hang finding", () => {
      const fs = hangs([shallow()]);
      expect(fs).toHaveLength(1);
      expect(fs[0].fix).toEqual({ kind: "hang", cab: 8, to: 54 * IN });
    });
  });
});
