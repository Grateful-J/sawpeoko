// Where a new cabinet stands beside a row's end of the other kind (row.js hangZ, hangRefusal): an upper beside a base hangs at the
// project's upper bottom, a base beside an upper stands on the floor (the ladder's top on a ladder project). Worked by hand in
// inches: a 54 in upper bottom, a 3 1/2 in ladder. A cabinet beside one of its own kind is left as it was (null).
import { describe, expect, it } from "vitest";
import { hangRefusal, hangZ, IDENTITY, placeNext, type Frame } from "../../plugins/cabinet-generator/row.js";

const IN = 0.0254;
const inch = (m: number) => Math.round((m / IN) * 1e6) / 1e6;
const WITH = { upperBottom: 54 * IN, ladder: 3.5 * IN };
const toekick = { base: "toekick", heights: WITH };
const frame = { base: "frame", heights: WITH };
const none = { base: "toekick", heights: null };

describe("hangZ: the height a cabinet beside the other kind stands at", () => {
  it("an upper beside a base (or a tall) hangs at the project's upper bottom, on either base", () => {
    expect(hangZ("wall", "base", toekick)).toBe(54 * IN);
    expect(hangZ("wall", "base", frame)).toBe(54 * IN);
    expect(hangZ("wall", "tall", toekick)).toBe(54 * IN);
  });

  it("a base or a tall beside an upper stands on the floor: the ladder's top on a ladder project, else 0", () => {
    expect(hangZ("base", "wall", toekick)).toBe(0);
    expect(hangZ("base", "wall", frame)).toBe(3.5 * IN);
    expect(hangZ("tall", "wall", toekick)).toBe(0);
    expect(hangZ("tall", "wall", frame)).toBe(3.5 * IN);
  });

  it("a cabinet beside one of its own kind is left where placeNext put it (null), and so is any with no end kind", () => {
    expect(hangZ("wall", "wall", toekick)).toBeNull();
    expect(hangZ("base", "base", frame)).toBeNull();
    expect(hangZ("tall", "tall", toekick)).toBeNull();
    expect(hangZ("base", "tall", toekick)).toBeNull();
    expect(hangZ("wall", null, toekick)).toBeNull();
    expect(hangZ("base", null, frame)).toBeNull();
  });

  it("with no project heights, an upper beside a base has no height to hang at: null, and the refusal says why", () => {
    expect(hangZ("wall", "base", none)).toBeNull();
    expect(hangRefusal("wall", "base", none)).toBe("How high your uppers hang is not set yet. Set it once for the kitchen: Shop > Project setup > Cabinets > Set the heights.");
    expect(hangRefusal("wall", "base", null)).toBe("How high your uppers hang is not set yet. Set it once for the kitchen: Shop > Project setup > Cabinets > Set the heights.");
  });

  it("the refusal is only for an upper beside a non-upper: nothing else is refused", () => {
    expect(hangRefusal("wall", "base", toekick)).toBeNull();
    expect(hangRefusal("wall", "wall", none)).toBeNull();
    expect(hangRefusal("base", "wall", none)).toBeNull();
    expect(hangRefusal("base", "base", none)).toBeNull();
    expect(hangRefusal("wall", null, none)).toBeNull();
  });

  it("the frame it gives: placeNext's, its z replaced (the world's z, the floor at 0)", () => {
    // A 24 in base at the origin, 23.25 in deep; a new 12 in upper to its right, placed as placeNext has it.
    const anchor = { id: 1, name: "Base 1", width: 24 * IN, depth: 23.25 * IN, height: 34.5 * IN, world: IDENTITY as Frame };
    const size = { width: 12 * IN, depth: 12 * IN };
    const next = placeNext(anchor, size, "right");
    expect(next.translation.map(inch)).toEqual([24, 11.25, 0]);
    const z = hangZ("wall", "base", toekick);
    expect(z).not.toBeNull();
    const hung = { ...next, translation: [next.translation[0], next.translation[1], z as number] };
    expect(hung.translation.map(inch)).toEqual([24, 11.25, 54]);
  });
});
