// Whether a new cabinet would stand in one already there (overrowplan.js standingIn), at any angle. Generate asks it (main.js), and
// so do the fills. Found on 2026-12-12: in a saved kitchen "Add another like this" beside Base 27 put Base 28 inside Base 29, a deep
// cabinet past the row's end: they shared 20,864 cubic centimetres and nothing was said.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { standingIn } from "../../plugins/cabinet-generator/overrowplan.js";
import { placeNext, type Cab, type Frame } from "../../plugins/cabinet-generator/row.js";

const IN = 0.0254;
const sizes = (name: string, width: number, depth: number, height = 34.5): Sizes => ({ ...normalize({ ...applyPreset(defaults(false), "base", false), width: width * IN, depth: depth * IN, height: height * IN }, false), name });
const turned = (deg: number, x: number, y: number, z = 0): Frame => {
  const a = (deg * Math.PI) / 180;
  return { linear: [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]], translation: [x * IN, y * IN, z * IN] };
};
const cab = (s: Sizes, world: Frame, id = 1): Cab => ({ id, name: s.name, width: s.width, depth: s.depth, height: s.height, world });

describe("standingIn", () => {
  const there = sizes("Base 29", 24, 36);
  it("refuses a cabinet that would stand in another, naming both", () => {
    expect(standingIn([{ sizes: sizes("Base 28", 24, 24), frame: turned(0, 24, 0) }], [cab(there, turned(0, 40, 0))])).toBe("Base 29 already stands where Base 28 would go: move it, or delete it first.");
  });
  it("takes one that only touches, side by side, back to back, or one over the other", () => {
    const s = sizes("New", 24, 24);
    const o = [cab(sizes("Old", 24, 24), turned(0, 0, 0))];
    for (const at of [turned(0, 24, 0), turned(0, -24, 0), turned(0, 0, 24), turned(180, 24, 48), turned(0, 0, 0, 34.5)]) expect(standingIn([{ sizes: s, frame: at }], o)).toBe("");
    for (const at of [turned(0, 23.9, 0), turned(180, 24, 47.9), turned(0, 0, 0, 34.4)]) expect(standingIn([{ sizes: s, frame: at }], o)).not.toBe("");
  });
  it("a row at any angle goes on: the next cabinet beside the last touches it and is not refused, and a quarter inch into it is", () => {
    for (let deg = 0; deg < 360; deg += 7.5) {
      const last = cab(sizes("Last", 30, 24), turned(deg, 50, -20));
      const s = sizes("Next", 18, 24);
      const next = { id: 2, name: "Next", width: s.width, depth: s.depth, height: s.height };
      for (const side of ["right", "left"] as const) {
        const frame = placeNext(last, next, side);
        expect(standingIn([{ sizes: s, frame }], [last]), `${side} at ${deg}`).toBe("");
        const in4 = (side === "right" ? -0.25 : 0.25) * IN;
        const into: Frame = { linear: frame.linear, translation: [0, 1, 2].map((r) => frame.translation[r] + frame.linear[r][0] * in4) as Frame["translation"] };
        expect(standingIn([{ sizes: s, frame: into }], [last]), `${side} at ${deg}, 1/4 in into it`).not.toBe("");
      }
    }
  });
});
