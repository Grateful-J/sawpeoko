import { describe, expect, it } from "vitest";
import { base, IN, kitchen, room12x10, run } from "./kitchen.testkit";
import { reviewPacket, type ReviewInput } from "./packet";

// The review's fit check reads the ladders (base frames) and the project's heights as the panel does: a cabinet on a 3 1/2 in
// base frame stands on the floor it should, and one 3 1/2 in up with no frame under it is said to be above the floor.

const A = run("A", 0, 0, 120);
const Z = 3.5 * IN;

/** The kitchen with one base cabinet 3 1/2 in up (no frame), and a copy of it that stands on a base frame of that height. */
function kitchenUp(): ReviewInput {
  const rm = room12x10();
  rm.runs = [A];
  return kitchen(rm, [{ sizes: base({ name: "Base 1" }), run: A, t: 0, z: Z }]);
}

/** The same input with a base frame (a ladder, a shown instance labelled "Base frame") under the cabinet: its box is the cabinet's
 * footprint, 3 1/2 in high, and it stands where the cabinet's transform puts it, down on the floor. */
function withFrame(input: ReviewInput): ReviewInput {
  const node = input.nodes.find((n) => n.id === 100)!;
  const def = input.definitions.find((d) => d.id === node.definition)!;
  const xform = { ...node.xform, translation: [node.xform.translation[0], node.xform.translation[1], 0] as [number, number, number] };
  return {
    ...input,
    nodes: [...input.nodes, { id: 900, kind: "instance", name: "Base frame 1", label: "Base frame 1", definition: 900, parent: null, tag: null, visible: true, xform }],
    definitions: [...input.definitions, { id: 900, name: "Base frame 1", min: [def.min[0], def.min[1], 0], max: [def.max[0], def.max[1], Z] }],
  };
}

const roomTexts = (input: ReviewInput) => {
  const room = reviewPacket(input).fitCheck.room;
  expect(room).not.toBeNull();
  return (room ?? []).map((f) => f.text);
};

describe("the review's fit check and the ladder", () => {
  it("says a cabinet 3 1/2 in up with no frame under it is above the floor", () => {
    expect(roomTexts(kitchenUp()).some((t) => /Base 1 is 3\.5 in above the floor/.test(t))).toBe(true);
  });
  it("gives no 'above the floor' finding for a cabinet standing on a 3 1/2 in base frame", () => {
    const texts = roomTexts(withFrame(kitchenUp()));
    expect(texts.filter((t) => /above the floor|below the floor/.test(t))).toEqual([]);
  });
});
