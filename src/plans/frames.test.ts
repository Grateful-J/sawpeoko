import { describe, expect, it } from "vitest";
import { frameOnRun } from "../../plugins/room-layout/room.js";
import { compose, type Frame } from "../../plugins/cabinet-generator/row.js";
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
const r6 = (m: number) => Math.round(m * 1e6) / 1e6;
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

/** Base cabinets on run A at `t`, each `width` wide, with a base frame of `length` from `frameAt`, all turned `turnDeg` about z (the world origin). */
function scene(length: number, cabs: { name: string; t: number; width: number }[], frameAt = 0, turnDeg = 0): ReviewInput {
  const rm = room12x10();
  const A = run("A", 0, 0, 120);
  rm.runs = [A];
  const input = kitchen(rm, cabs.map((c) => ({ sizes: base({ name: c.name, width: c.width }), run: A, t: c.t, z: FRAME_HEIGHT })));
  const box = { min: [0, 0, 0] as [number, number, number], max: [length, FRAME_DEPTH, FRAME_HEIGHT] as [number, number, number] };
  input.nodes.push({ id: 60, kind: "instance", name: "Base frame 1", label: "Base frame 1", definition: 60, parent: null, tag: null, visible: true, xform: frameOnRun(rm, A, box, frameAt, 0) });
  input.definitions.push({ id: 60, name: "Base frame 1", ...box });
  if (turnDeg) {
    const t = (turnDeg * Math.PI) / 180;
    const turn: Frame = { linear: [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]], translation: [0, 0, 0] };
    input.nodes = input.nodes.map((n) => (n.kind === "instance" && n.definition != null ? { ...n, xform: compose(turn, n.xform) } : n));
  }
  return input;
}

/** What the check says, without the wall and run (a turned scene is off the room's runs, so names are bare), extents to 1e-6 in. */
const verdict = (input: ReviewInput) => {
  const [c] = check(input);
  const r = (m: number) => Math.round(m * 1e6) / 1e6;
  return { under: c.under.map((x) => [x.name.replace(/^.* · /, ""), r(x.x0), r(x.x1)]), warning: c.warning };
};

describe("a base frame's fit is measured along its length, however it is turned", () => {
  const cabs = [
    { name: "Base 1", t: 0, width: 24 * IN },
    { name: "Base 2", t: 24 * IN, width: 24 * IN },
  ];
  it("(a) turned 90 and 180 degrees, the same frame and cabinets give the same results as at 0", () => {
    const straight = verdict(scene(48 * IN, cabs));
    expect(straight.warning).toBeNull();
    for (const turn of [90, 180]) expect(verdict(scene(48 * IN, cabs, 0, turn))).toEqual(straight);
    // A frame 26 1/2 in too long gives the same warning turned as straight.
    const long = verdict(scene(74.5 * IN, cabs));
    expect(long.warning).toContain("it runs 0 to 74 1/2 in; they need 0 to 48 in");
    for (const turn of [90, 180]) expect(verdict(scene(74.5 * IN, cabs, 0, turn))).toEqual(long);
  });

  it("(b) the owner's shape: a 90 degree frame 15 in long under a 15 in cabinet has no warning", () => {
    const v = verdict(scene(15 * IN, [{ name: "Trash", t: 0, width: 15 * IN }], 0, 90));
    expect(v.warning).toBeNull();
    expect(v.under).toEqual([["Trash", 0, r6(15 * IN)]]);
  });

  it("(c) a 90 degree frame 101 in long under cabinets at 0 to 24 and 61 to 111 1/2 in warns with those numbers", () => {
    const v = verdict(scene(101 * IN, [{ name: "Base 1", t: 0, width: 24 * IN }, { name: "Base 2", t: 61 * IN, width: 50.5 * IN }], 0, 90));
    expect(v.warning).toContain("it runs 0 to 101 in; they need 0 to 24 in and 61 to 111 1/2 in");
  });
});

/** The owner's shape: a frame whose instance is the identity and whose definition runs along world y (its turn is in
 * its members), under cabinets turned 90 degrees so that each one's width runs along world y. Cabinets are at `y` (their
 * left edge) and `width` wide, standing on the frame's top. */
function ownerShape(length: number, cabs: { name: string; y: number; width: number }[]): ReviewInput {
  const box = { min: [0, 0, 0] as [number, number, number], max: [FRAME_DEPTH, length, FRAME_HEIGHT] as [number, number, number] };
  const turn90 = { linear: [[0, -1, 0], [1, 0, 0], [0, 0, 1]] as Frame["linear"], translation: [0, 0, 0] as [number, number, number] };
  const input = kitchen(null, cabs.map((c) => ({ sizes: base({ name: c.name, width: c.width }), run: undefined as never, t: 0, world: { linear: turn90.linear, translation: [FRAME_DEPTH, c.y, FRAME_HEIGHT] } })));
  input.nodes.push({ id: 60, kind: "instance", name: "Base frame 1", label: "Base frame 1", definition: 60, parent: null, tag: null, visible: true, xform: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] } });
  input.definitions.push({ id: 60, name: "Base frame 1", ...box });
  return input;
}

describe("the owner's shape: an identity frame along world y, under cabinets turned 90 degrees", () => {
  it("(a) a 15 in frame under a 15 in cabinet has no warning", () => {
    const v = verdict(ownerShape(15 * IN, [{ name: "Trash", y: 0, width: 15 * IN }]));
    expect(v.under).toEqual([["Trash", 0, r6(15 * IN)]]);
    expect(v.warning).toBeNull();
  });

  it("(b) a 101 in frame under 0 to 24 and 61 to 111 1/2 in warns with those numbers", () => {
    const v = verdict(ownerShape(101 * IN, [{ name: "Base 1", y: 0, width: 24 * IN }, { name: "Base 2", y: 61 * IN, width: 50.5 * IN }]));
    expect(v.under).toEqual([["Base 1", 0, r6(24 * IN)], ["Base 2", r6(61 * IN), r6(111.5 * IN)]]);
    expect(v.warning).toContain("it runs 0 to 101 in; they need 0 to 24 in and 61 to 111 1/2 in");
  });

  it("a frame with no cabinet on it has nothing to compare: no warning", () => {
    const v = verdict(ownerShape(101 * IN, []));
    expect(v.under).toEqual([]);
    expect(v.warning).toBeNull();
  });
});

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
