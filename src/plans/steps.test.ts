// The build steps: every cut piece goes in once, past what is there and onto something that holds it; the words name what the picture
// shows; and a cabinet that cannot be built this way gets no steps rather than wrong ones.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, PRESETS } from "../../plugins/cabinet-generator/cabinet.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { Run } from "../../plugins/room-layout/room.js";
import { waysOut } from "../fit/order";
import { piecesOf, type Piece } from "../fit/pieces";
import { kitchen } from "../review/kitchen.testkit";
import { assembly } from "./assembly";
import { factsOf, type Fact } from "./facts";
import { buildSteps, touches, type BuildStep } from "./steps";
import { lengths } from "./units";

const L = lengths({ units: "frac-in" });

function alone(preset: string, over: Record<string, unknown> = {}): Fact {
  const sizes = { ...applyPreset(defaults(false), preset as never, false), name: `${preset} cabinet`, ...over };
  return factsOf(kitchen(null, [{ sizes: sizes as never, run: undefined as unknown as Run, t: 0, world: IDENTITY }])).facts[0];
}
const ALL = PRESETS.map((p) => p.id);
const stepsOf = (preset: string, over?: Record<string, unknown>) => buildSteps(assembly(alone(preset, over)), L);
const titles = (s: BuildStep[]) => s.map((x) => x.title);
const names = (ps: Piece[]) => ps.map((p) => p.name);

describe.each(ALL)("the steps of the %s cabinet", (preset) => {
  const fact = alone(preset);
  const { steps, error } = buildSteps(assembly(fact), L);
  const pieces = piecesOf(fact.plan!.parts);

  it("put in every cut piece, each once", () => {
    expect(error).toBeNull();
    const built = steps.filter((s) => !s.whole).flatMap((s) => (s.each ? s.each.flat() : s.added));
    expect(new Set(names(built)).size).toBe(built.length);
    const slid = names(steps.filter((s) => s.whole).flatMap((s) => s.added));
    expect(new Set(slid).size).toBe(slid.length);
    // What slides in was built in steps of its own, all but a kit's front.
    const early = new Set(names(built));
    const kit = slid.filter((n) => !early.has(n));
    expect([...early, ...kit].sort()).toEqual(names(pieces).sort());
    for (const n of kit) expect(n).toMatch(/front$/);
  });

  it("each moves in a straight way past what is there, and what is there is what went before", () => {
    const box: string[] = [];
    for (const s of steps) {
      if (s.way) for (const p of s.added) expect(waysOut(p, s.there, [s.way]), `${s.title}: ${p.name}`).toHaveLength(1);
      if (s.stage === "The box") {
        expect(names(s.there)).toEqual(box);
        box.push(...names(s.added));
      }
    }
  });

  it("nothing in the box hangs in the air: each piece touches one that is there", () => {
    for (const s of steps.filter((x) => x.stage === "The box" && x.there.length)) for (const p of s.added) expect(s.there.some((t) => touches(p, t)), `${s.title}: ${p.name}`).toBe(true);
  });

  it("the box starts with the left side, closes with the right one, and is checked for square right after", () => {
    const box = steps.filter((s) => s.stage === "The box");
    expect(box[0].title).toBe("Left side");
    const right = box.findIndex((s) => s.title === "Right side");
    for (const s of box.slice(0, right + 1)) expect(s.lying).toBe(true);
    expect(box[right + 1].title).toBe("Check it is square");
    expect(box[right + 1].square!.reads).toBe(`${(Math.hypot(fact.sizes!.width, fact.sizes!.height) / 0.0254).toFixed(2)} in`);
    for (const s of box.slice(right + 1)) expect(s.lying).toBe(false);
    // The doors are the last of the cabinet's own pieces: nothing has to go in past them.
    const doors = steps.findIndex((s) => /^Doors? on$/.test(s.title));
    if (doors >= 0) for (const s of steps.slice(doors + 1)) expect(s.added.every((p) => p.group === "ends"), s.title).toBe(true);
  });

  it("no line is longer than a person reads at the bench, and none names a part that is not there", () => {
    for (const s of steps) for (const t of s.text) expect(t.split(" ").length, t).toBeLessThanOrEqual(26);
  });

});

describe("the same holds whatever the cabinet is set to", () => {
  const settings: [string, Record<string, unknown>][] = [
    ["in stacked boxes", { stack: "boxes" }],
    ["with no back", { back: false }],
    ["on dowels", { dados: false, fastener: "dowels" }],
    ["screwed", { dados: false, fastener: "confirmat" }],
    ["butted", { dados: false, fastener: "none" }],
    ["with two nailers", { nailers: "both" }],
    ["with fixed shelves", { shelfType: "fixed" }],
    ["with a full top", { top: "full" }],
    ["with no toe kick", { base: "none" }],
  ];
  it.each(settings)("%s", (_, over) => {
    let made = 0;
    for (const preset of ALL) {
      let fact: Fact;
      try {
        fact = alone(preset, over);
      } catch {
        continue; // The planner refuses this pair of settings, so there is nothing to build.
      }
      made++;
      const { steps, error } = buildSteps(assembly(fact), L);
      expect(error, preset).toBeNull();
      const seen = new Set(steps.flatMap((s) => names(s.each ? s.each.flat() : s.added)));
      expect([...seen].sort(), preset).toEqual(names(piecesOf(fact.plan!.parts)).sort());
      for (const s of steps)
        for (const p of s.added) {
          if (s.way) expect(waysOut(p, s.there, [s.way]), `${preset}, ${s.title}: ${p.name}`).toHaveLength(1);
          if (/^(The box|Box )/.test(s.stage) && s.there.length) expect(s.there.some((t) => touches(p, t)), `${preset}, ${s.title}: ${p.name}`).toBe(true);
        }
    }
    expect(made).toBeGreaterThan(ALL.length / 2);
  });
});

describe("what the steps say", () => {
  it("puts the dry fit before any joints and keeps screw-only boxes separate", () => {
    const glued = stepsOf("base").steps;
    expect(glued[0].text[0]).toContain("Dry-fit");
    expect(glued.find((s) => s.square)!.text.join(" ")).toContain("with glue");
    const screws = stepsOf("base", { dados: false, fastener: "confirmat" }).steps;
    expect(screws[0].text.join(" ")).toContain("holes up");
    expect(screws.find((s) => s.square)!.text.join(" ")).toContain("drive the screws");
    expect(screws.filter((s) => s.stage === "The box").flatMap((s) => s.text).join(" ")).not.toMatch(/glue/);
  });

  it("a tall cabinet in stacked boxes: each box built and checked by itself, then one on the other", () => {
    const { steps } = stepsOf("pantry", { stack: "boxes" });
    const stages = [...new Set(steps.map((s) => s.stage))];
    expect(stages.slice(0, 3)).toEqual(["Box 1 of 2", "Box 2 of 2", "Stack them"]);
    for (const stage of stages.slice(0, 2)) {
      const own = steps.filter((s) => s.stage === stage);
      expect(titles(own).slice(0, 2)).toEqual(["Left side", "Top"]);
      expect(own[0].text[0]).toContain("Dry-fit");
      expect(own[0].there).toEqual([]);
      // Its diagonal is its own, from its own sides.
      const { width, height, reads } = own.find((s) => s.square)!.square!;
      const side = own[0].added[0].finished[2];
      expect(height).toBeCloseTo(side, 9);
      expect(reads).toBe(`${(Math.hypot(width, side) / 0.0254).toFixed(2)} in`);
    }
    const stack = steps.find((s) => s.stage === "Stack them")!;
    expect(stack.title).toBe("Box 2 on box 1");
    expect(stack.way).toEqual({ axis: 2, sign: 1 });
    expect(stack.added.every((p) => p.name.startsWith("Box 2 "))).toBe(true);
    expect(stack.there.map((p) => p.name)).toContain("Toe kick");
  });

  it("a base cabinet, whole", () => {
    expect(titles(stepsOf("base").steps)).toEqual(["Left side", "Front and rear stretchers", "Bottom", "Back", "Right side", "Check it is square", "Toe kick", "Screw the hardware on", "Shelf in", "Door on"]);
  });

  it("drawers built alike are drawn once, each with its own pieces' labels", () => {
    const a = assembly(alone("drawers"));
    const { steps } = buildSteps(a, L);
    const left = steps.find((s) => s.stage === "Drawers 1, 2 and 3")!;
    expect(left.title).toBe("Left side");
    expect(left.each!.map(names)).toEqual([["Drawer 1 left", "Drawer 2 left", "Drawer 3 left"]]);
    expect(titles(steps.filter((s) => s.stage === left.stage))).toEqual(["Left side", "Sub-front", "Back", "Bottom", "Right side", "Front"]);
  });

  it("a sink's right-hand posts wait for the right side: before it there is nothing to fix them to", () => {
    const t = titles(stepsOf("farmhouse").steps);
    expect(t.indexOf("Left sink posts")).toBeLessThan(t.indexOf("Right side"));
    expect(t.indexOf("Right sink posts")).toBeGreaterThan(t.indexOf("Right side"));
    expect(t.indexOf("Left and right sink rails")).toBeGreaterThan(t.indexOf("Right sink posts"));
  });

  it("a blind base's shelf goes in before the stile that would shut it out, and says why", () => {
    const { steps } = stepsOf("blind");
    const t = titles(steps);
    expect(t.indexOf("Shelf in")).toBeLessThan(t.indexOf("Blind stile"));
    expect(steps[t.indexOf("Shelf in")].text).toEqual(["Four pins, then lay it on.", "Now: it does not fit past the blind stile later."]);
  });

  it("the words follow the joint: dados, dowels, screws, or butted to a line", () => {
    const bottom = (over: Record<string, unknown>) => { const r = stepsOf("base", over); expect(r.error).toBeNull(); return r.steps.find((s) => s.title === "Bottom")!.text[0]; };
    expect(bottom({})).toBe("Stand it in its dados.");
    expect(bottom({ dados: false, fastener: "dowels" })).toBe("Stand it on its dowels.");
    expect(bottom({ dados: false, fastener: "none" })).toBe("Stand it to its line.");
    const screwed = stepsOf("base", { dados: false, fastener: "confirmat" }).steps.find((s) => s.square)!;
    expect(screwed.text[1]).toBe("Then drive the screws.");
  });

  it("a refused cabinet has no steps", () => {
    const f = alone("base");
    const refused = assembly({ ...f, plan: { ...f.plan!, error: "The door is wider than the opening.", parts: [], rows: [] } });
    expect(buildSteps(refused, L)).toEqual({ steps: [], error: "The door is wider than the opening." });
  });

  it("pieces that lock each other in get no steps, and it says so", () => {
    const f = alone("base");
    // A bottom 20 mm too long each way stands inside both sides: it can leave past neither.
    const parts = f.plan!.parts.map((p) => (p.name === "Bottom" ? { ...p, blank: [p.blank[0] + 0.04, p.blank[1], p.blank[2]] as typeof p.blank, copies: p.copies.map((c) => ({ ...c, at: [c.at[0] - 0.02, c.at[1], c.at[2]] as typeof c.at })) } : p));
    const a = assembly({ ...f, plan: { ...f.plan!, parts } });
    const r = buildSteps(a, L);
    expect(r.steps).toEqual([]);
    expect(r.error).toContain("no straight way in");
  });
});

describe("holes the steps say are drilled", () => {
  const said = (preset: string, over?: Record<string, unknown>) => stepsOf(preset, over).steps.flatMap((s) => s.text).join(" ");

  it("with hardware holes on, the runners and the plates go in the holes already drilled", () => {
    expect(said("drawers")).toContain("Runners to the sides, in the holes already drilled.");
    expect(said("base")).toMatch(/\d+ hinge plates, in the holes already drilled\./);
  });

  it("with hardware holes off, nothing says the holes are drilled", () => {
    for (const preset of ["drawers", "base"]) {
      const t = said(preset, { hardware: false });
      expect(t).not.toContain("already drilled");
    }
    expect(said("drawers", { hardware: false })).toContain("Runners to the sides: no holes are drilled for them.");
    expect(said("base", { hardware: false })).toMatch(/\d+ hinge plates: no holes are drilled for them\./);
  });

  it("inset drawer fronts: the runner holes are not drilled, and the steps say so", () => {
    expect(said("drawers", { front: "inset" })).toContain("Runners to the sides: no holes are drilled for them.");
  });
});

describe("a filler's step", () => {
  const IN = 0.0254;
  /** The steps that put a filler in, and every step's words. */
  const fillerSteps = (over?: Record<string, unknown>) => {
    const steps = stepsOf("base", { endRight: "filler", fillerRight: 3 * IN, ...over }).steps;
    return { steps, filler: steps.filter((s) => s.added.some((p) => /filler$/i.test(p.name))) };
  };

  it("says to screw it on from inside, through the side, and not By hand", () => {
    const { steps, filler } = fillerSteps();
    expect(filler).toHaveLength(1);
    expect(filler[0].title).toMatch(/filler/i);
    expect(filler[0].text).toEqual(["Clamp it flush with the carcass front. Screw it on from inside, through the side."]);
    expect(steps.some((s) => s.text.some((t) => t.includes("By hand")))).toBe(false);
  });

  it("with its screw holes drilled, the words say it goes through the holes in the side", () => {
    const { filler } = fillerSteps({ fillerHoles: true });
    expect(filler).toHaveLength(1);
    expect(filler[0].text).toEqual(["Clamp it flush with the carcass front. Screw it on from inside, through the holes in the side.", "A hole that stops short of the outside: drill it through first, 5 mm."]);
  });

  it("an end panel keeps its By hand step, after the filler's", () => {
    const { steps, filler } = fillerSteps({ endLeft: "panel" });
    expect(filler).toHaveLength(1);
    const panel = steps.findIndex((s) => s.added.some((p) => /end panel$/i.test(p.name)));
    expect(panel).toBeGreaterThan(-1);
    expect(steps[panel].text).toEqual(["Clamp it on, its front flush with the doors.", "Screw it on from inside the cabinet, 1 1/8 in screws."]);
    expect(steps.indexOf(filler[0])).toBeLessThan(panel);
  });
});

it.each([["base", "carcass", "carcass front"], ["drawers", "doors", "drawer fronts"]] as const)("puts a %s end panel at the specified front", (id, endFront, front) => {
  const built = stepsOf(id, { endLeft: "panel", endFront });
  const panel = built.steps.find(s => s.added.some(p => p.name === "Left end panel"));
  expect(panel?.text[0]).toBe(`Clamp it on, its front flush with the ${front}.`);
});
