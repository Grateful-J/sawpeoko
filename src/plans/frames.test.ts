import { describe, expect, it } from "vitest";
import { frameOnRun } from "../../plugins/room-layout/room.js";
import { base, IN, kitchen, room12x10, run } from "../review/kitchen.testkit";
import type { ReviewInput } from "../review/packet";
import { checklistSections } from "./checklist";
import { factsOf } from "./facts";
import { frameChecks } from "./frames";
import { installPages } from "./installPages";
import { piece, placement, nestingOf } from "./sample.testkit";
import { lengths } from "./units";
import { installPlan } from "./walls";
import { planPages } from "./planFiles";
import { pagesToPdf } from "./pdf";
import { readPdf } from "../cutlist/pdf";

const FRAME_DEPTH = 3 * IN;
const FRAME_HEIGHT = 4 * IN;

/** Two 24 in base cabinets on run A (at 0 and 24 in), standing on the frame's top: a base frame of `length` on the
 * run from 0, on the floor, with the cabinets on it. `frameAt` puts the frame where no cabinet stands instead. */
function framed(length: number, frameAt = 0): ReviewInput {
  const rm = room12x10();
  const A = run("A", 0, 0, 120);
  rm.runs = [A];
  const input = kitchen(rm, [
    { sizes: base({ name: "Base 1", width: 24 * IN }), run: A, t: 0, z: FRAME_HEIGHT },
    { sizes: base({ name: "Base 2", width: 24 * IN }), run: A, t: 24 * IN, z: FRAME_HEIGHT },
  ]);
  const box = { min: [0, 0, 0] as [number, number, number], max: [length, FRAME_DEPTH, FRAME_HEIGHT] as [number, number, number] };
  const xform = frameOnRun(rm, A, box, frameAt, 0);
  input.nodes.push({ id: 60, kind: "instance", name: "Base frame 1", label: "Base frame 1", definition: 60, parent: null, tag: null, visible: true, xform });
  input.definitions.push({ id: 60, name: "Base frame 1", ...box });
  return input;
}

const check = (input: ReviewInput) => {
  const f = factsOf(input);
  const plan = installPlan(input, f);
  return frameChecks(input, f, plan, lengths(input));
};

describe("a base frame's header and stale check", () => {
  it("a frame exactly under two cabinets gets their names, where they stand, and no warning", () => {
    const [c] = check(framed(48 * IN));
    expect(c.heading).toBe("Base frame 1 — under A1 · Base 1, A2 · Base 2 (wall 1, run A); put in first");
    expect(c.warning).toBeNull();
    // Along the frame, from its origin: the first cabinet 0 to 24 in, the second 24 to 48 in.
    expect(c.under.map((x) => [x.x0, x.x1])).toEqual([
      [0, 24 * IN],
      [24 * IN, 48 * IN],
    ]);
  });

  it("a frame 26 1/2 in too long gets the warning with its numbers, and the install plan's wall page carries it", () => {
    const input = framed(74.5 * IN);
    const [c] = check(input);
    expect(c.warning).toContain("This frame no longer fits the cabinets on it (it runs 0 to 74 1/2 in; they need 0 to 48 in).");
    expect(c.warning).toContain("Fit the ladder to the row, then nest again.");
    // The same line is on the wall's page, above its elevation.
    const pages = installPages(installPlan(input, factsOf(input)), "Kitchen", new Date(2026, 11, 3), lengths(input), [c]);
    const text = pages.flatMap((p) => p.shapes.filter((s) => s.k === "text").map((s) => (s.k === "text" ? s.s : "")));
    expect(text.join(" ")).toContain("it runs 0 to 74 1/2 in; they need 0 to 48 in");
  });

  it("a frame under no cabinet says so, and has no warning", () => {
    const [c] = check(framed(24 * IN, 60 * IN));
    expect(c.under).toEqual([]);
    expect(c.heading).toBe("Base frame 1 — under no cabinet; put in first");
    expect(c.warning).toBeNull();
  });

  it("the parts checklist opens the frame's section with the same header and warning line", () => {
    const input0 = framed(74.5 * IN);
    const frameNestPieces = [0, 1].map((k) => placement(`F${k + 1}`, "Frame side", 9000 + k));
    const input = { ...input0, objects: [{ id: 9000, parent: 60 }, { id: 9001, parent: 60 }], nesting: nestingOf([piece(1, "board", frameNestPieces)]) };
    const sec = checklistSections(input)[0];
    expect(sec.heading).toBe("Base frame 1 — under A1 · Base 1, A2 · Base 2 (wall 1, run A); put in first");
    expect(sec.warning).toContain("it runs 0 to 74 1/2 in");
    expect(sec.rows.map((r) => r.tag)).toEqual(["F1", "F2"]);
  });

  it("the plan pages show the frame lines on the wall page and the checklist", () => {
    const input = framed(74.5 * IN);
    const p = planPages(input);
    const doc = readPdf(pagesToPdf("Kitchen", p.checklist));
    expect(doc.text.flat().join(" ")).toContain("Base frame 1 — under A1 · Base 1, A2 · Base 2 (wall 1, run A); put in first");
    expect(readPdf(pagesToPdf("Kitchen", p.install)).text.flat().join(" ")).toContain("This frame no longer fits");
  });
});
