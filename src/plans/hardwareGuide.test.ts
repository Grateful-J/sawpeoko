// The hardware guide: which guides a set of cabinets needs, their order, their words, and the face-screw length.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, PRESETS } from "../../plugins/cabinet-generator/cabinet.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { Run } from "../../plugins/room-layout/room.js";
import { kitchen } from "../review/kitchen.testkit";
import { assembly, type Assembly } from "./assembly";
import { factsOf, type Fact } from "./facts";
import { facePairs, faceScrewText, guidesFor, type GuideId } from "./hardwareGuide";
import { lengths } from "./units";

const L = lengths({ units: "frac-in" });
const M = lengths({ units: "mm" });

function alone(preset: string, over: Record<string, unknown> = {}): Fact {
  const sizes = { ...applyPreset(defaults(false), preset as never, false), name: `${preset} cabinet`, ...over };
  return factsOf(kitchen(null, [{ sizes: sizes as never, run: undefined as unknown as Run, t: 0, world: IDENTITY }])).facts[0];
}
const ids = (as: Assembly[]) => guidesFor(as, L).map((g) => g.id);
const IN = 0.0254;
const RESEARCH_KEY = /\b(BL-[A-Z0-9-]+|PW-[A-Z]+|QD-[A-Z]+|WW-[A-Z]+|AWS[0-9-]*|NKBA)\b/;

describe("guidesFor", () => {
  it("a drawer cabinet gets runners, locks, faces and drawers in that order, and no doors or cups", () => {
    const got = ids([assembly(alone("drawers"))]);
    for (const id of ["runners", "locks", "faces", "drawers"]) expect(got).toContain(id);
    const at = (id: GuideId) => got.indexOf(id);
    expect(at("runners")).toBeLessThan(at("locks"));
    expect(at("locks")).toBeLessThan(at("faces"));
    expect(at("faces")).toBeLessThan(at("drawers"));
    expect(got).not.toContain("doors");
    expect(got).not.toContain("cups");
  });

  it("a base cabinet with doors and a shelf gets plates, cups and doors in that order", () => {
    const got = ids([assembly(alone("base"))]);
    for (const id of ["plates", "cups", "doors"]) expect(got).toContain(id);
    expect(got.indexOf("plates")).toBeLessThan(got.indexOf("cups"));
    expect(got.indexOf("cups")).toBeLessThan(got.indexOf("doors"));
  });

  it("a mixed cabinet gets both drawer and door guides, each id once", () => {
    const got = ids([assembly(alone("mixed"))]);
    expect(got).toContain("drawers");
    expect(got).toContain("doors");
    expect(new Set(got).size).toBe(got.length);
  });

  describe.each(PRESETS.map((p) => p.id))("preset %s", (preset) => {
    const a = assembly(alone(preset));
    it.skipIf(a.error !== null)("has a title, what, source and steps, and no research key in any text", () => {
      const guides = guidesFor([a], L);
      for (const g of guides) {
        expect(g.title.trim()).not.toBe("");
        expect(g.what.trim()).not.toBe("");
        expect(g.source.trim()).not.toBe("");
        expect(g.steps.length).toBeGreaterThan(0);
        const texts = [g.title, g.what, ...g.tools, ...g.screws, ...g.steps, ...g.right, g.source];
        for (const t of texts) expect(t).not.toMatch(RESEARCH_KEY);
      }
    });
  });

  it("gives guides for all presets together in a stable order", () => {
    const all = PRESETS.map((p) => p.id).map((id) => assembly(alone(id))).filter((a) => !a.error);
    const order = ["confirmat", "plates", "runners", "cups", "locks", "faces", "drawers", "doors", "pulls", "edgepull", "tipon", "latch", "trash", "spice", "pins"];
    const got = ids(all).filter((id) => order.includes(id));
    let at = -1;
    for (const id of got) {
      const i = order.indexOf(id);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
  });

  it("the locks guide draws 'locks', the faces guide 'faces', the drawers guide 'hooks'", () => {
    const all = guidesFor([assembly(alone("drawers")), assembly(alone("base"))], L);
    const drawing = (id: string) => all.find((g) => g.id === id)?.drawing;
    expect(drawing("locks")).toBe("locks");
    expect(drawing("faces")).toBe("faces");
    expect(drawing("drawers")).toBe("hooks");
  });

  it("with hardware holes on it says the machine drilled the runner and hook holes, and asks for no template", () => {
    const g = guidesFor([assembly(alone("drawers"))], L);
    expect(g.find((x) => x.id === "runners")!.what).toContain("the machine drilled");
    const drawers = g.find((x) => x.id === "drawers")!;
    expect(drawers.what).toContain("the machine drilled");
    expect(drawers.tools.join(" ")).not.toContain("T65.1600");
  });

  it("with hardware holes off it never says the machine drilled them, and says where to bore the hook holes", () => {
    const g = guidesFor([assembly(alone("drawers", { hardware: false }))], L);
    const runners = g.find((x) => x.id === "runners")!;
    const drawers = g.find((x) => x.id === "drawers")!;
    for (const x of [runners, drawers]) expect(x.what).not.toContain("machine drilled");
    expect(runners.what).toMatch(/No runner holes \(hardware holes off, or inset fronts\)/);
    expect(drawers.tools[0]).toContain("T65.1600");
    expect(drawers.what).toMatch(/6 mm, 10 mm deep, 7 mm in from each side's inside face, 24 mm up from the bottom of the box/);
  });

  it("a refused cabinet gives no guides", () => {
    const refused = { ...assembly(alone("drawers")), error: "refused", hardware: [], parts: [] } as Assembly;
    expect(guidesFor([refused], L)).toEqual([]);
  });
});

describe("faceScrewText", () => {
  it("one pair, box 0.5 in and face 0.78 in gives 1 1/8 in", () => {
    const text = faceScrewText([{ box: 0.5 * IN, face: 0.78 * IN }], L);
    expect(text).toContain("#8 x 1 1/8 in");
  });

  it("one pair, box 0.45 in and face 0.78 in gives 1 in", () => {
    const text = faceScrewText([{ box: 0.45 * IN, face: 0.78 * IN }], L);
    expect(text).toContain("#8 x 1 in");
  });

  it("two pairs with no common length say 'between'", () => {
    const text = faceScrewText(
      [
        { box: 0.5 * IN, face: 0.78 * IN },
        { box: 0.45 * IN, face: 0.78 * IN },
      ],
      L,
    );
    expect(text).toContain("between");
  });

  it("in millimetres, box 0.5 in and face 0.75 in gives mm and #8", () => {
    const text = faceScrewText([{ box: 0.5 * IN, face: 0.75 * IN }], M);
    expect(text).toContain("mm");
    expect(text).toContain("#8");
  });
});

describe("facePairs", () => {
  it("a drawer cabinet gives one pair with the face thicker than the box front", () => {
    const pairs = facePairs([assembly(alone("drawers"))]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].box).toBeGreaterThan(0);
    expect(pairs[0].face).toBeGreaterThan(pairs[0].box);
  });
});

describe("runner holes not drilled", () => {
  it("inset drawer fronts: the runners guide says to place them by Blum's sheet, and the hook holes are still the machine's", () => {
    const g = guidesFor([assembly(alone("drawers", { front: "inset" }))], L);
    const runners = g.find((x) => x.id === "runners")!;
    expect(runners.what).not.toContain("machine drilled");
    expect(runners.what).toContain("place the runners by Blum's sheet");
    expect(g.find((x) => x.id === "drawers")!.what).toContain("the machine drilled");
  });
});

it("uses the shortest fitting screw and never rounds up a metric length", () => {
  expect(faceScrewText([{box: IN/2, face: IN*.75}],M)).toContain("25.4 mm");
  expect(faceScrewText([{box: .012, face: .019812}],M)).toContain("28.575 mm");
  expect(faceScrewText([],L)).toContain("Measure");
  expect(faceScrewText([{box: .03, face: .002}],L)).toContain("separately");
});
it("counts the finished face and distinguishes rear pilots from through holes", () => {
  const a = assembly(alone("drawers", { drawerPull:"goldenwarm", edgeSetback:.008, edgeDiameter:.004, edgeDepth:.004 }));
  const face = a.fact.plan!.parts.find(p=>p.name==="Drawer front")!;
  face.finished=[face.blank[0],.021,face.blank[2]];
  expect(facePairs([a])[0].face).toBe(.021);
  const guide = guidesFor([a],L).find(g=>g.id==="edgepull")!;
  expect(guide.what).toContain("blind pilots");
  expect(guide.steps.join(" ")).toContain("opening edge");
});
it("distinguishes the Value Line kit from the full kit and never assumes marks are present", () => {
  const value = assembly(alone("trash-kit", {trashUnit:"rv-4vlwcsc",valueLineMarks:"saved",hardware:true}));
  const full = assembly(alone("trash-kit", {trashUnit:"rv-4wcsc",hardware:false}));
  for(const group of [[value],[value,full]]) {
    const guide=guidesFor(group,L).find(g=>g.id==="trash")!;
    expect(guide.what).toContain("4VLWCSC");
    expect(guide.steps.join(" ")).toContain("Hold any sheet whose marks you have not checked");
    expect(guide.steps.join(" ")).not.toMatch(/282.8|nothing is marked/);
  }
  expect(guidesFor([full],L).find(g=>g.id==="trash")!.steps.join(" ")).not.toContain("machine marked");
});
it("keeps the catch transfer instructions on the sheet for a hand-fitted latch", () => {
  const a=assembly(alone("base",{zenyoung:true,doorPull:"none"}));
  expect(a.hand.some(h=>h.kind==="Hand" && h.text.includes("Transfer the catch"))).toBe(true);
});

it("separates a screw estimate from an order and waits for a fitted drawer", () => {
  const guide = guidesFor([assembly(alone("drawers"))], L).find(g => g.id === "faces")!;
  expect(guide.screws.join(" ")).toContain("Estimate only");
  expect(guide.steps.join(" ")).toContain("Drawer sliding freely");
  expect(JSON.stringify(guide)).not.toMatch(/two at each end|12 in from|each end, one high/);
});

it("uses the existing blind pilots on matched faces and distinguishes unbored pairs", () => {
  const a = assembly(alone("drawers", { drawerPull:"goldenwarm", edgeSetback:.008, edgeDiameter:.004, edgeDepth:.004,
    faceMount:true, facePairBelow:.1524, faceScrew:.026, faceReturn:.020, faceGap:.005, frontThickness:.0198, drawerThickness:.0116, backThickness:.0054 }));
  const steps = (as: Assembly[]) => guidesFor(as,L).find(g=>g.id==="faces")!.steps.join(" ");
  expect(guidesFor([a],L).find(g=>g.id==="faces")!.screws.join(" ")).toContain("#8 × 26 mm");
  expect(steps([a])).toContain("Fit the edge pull to the face first");
  // The screws go into the pilots the machine drilled, and the long words about it are folded under "About it".
  expect(steps([a])).toContain("Screws from inside, into the face's pilots");
  expect(guidesFor([a],L).find(g=>g.id==="faces")!.what).toContain("through the box's holes into the face's blind pilots");
  expect(guidesFor([assembly(alone("drawers"))],L).find(g=>g.id==="faces")!.what).not.toContain("blind pilots");
  expect(steps([a])).not.toContain("drill shallow pilots");
  expect(steps([a,assembly(alone("drawers"))])).toContain("Faces with no holes: drill");
});

describe("every guide is short enough for a phone", () => {
  const words = (s: string) => s.trim().split(/\s+/).length;
  const matchedFaces = { drawerPull:"goldenwarm", edgeSetback:.008, edgeDiameter:.004, edgeDepth:.004,
    faceMount:true, facePairBelow:.1524, faceScrew:.026, faceReturn:.020, faceGap:.005, frontThickness:.0198, drawerThickness:.0116, backThickness:.0054 };
  // Every preset, and the variants the tests above build: no holes, inset fronts, pulls, matched and unbored faces, trash kits, latches.
  const cases: Assembly[][] = [
    ...PRESETS.map((p) => [assembly(alone(p.id))]),
    [assembly(alone("drawers", { hardware: false }))],
    [assembly(alone("drawers", { front: "inset" }))],
    [assembly(alone("drawers", { drawerPull: "goldenwarm", edgeSetback: .008, edgeDiameter: .004, edgeDepth: .004 }))],
    [assembly(alone("drawers", matchedFaces))],
    [assembly(alone("drawers", matchedFaces)), assembly(alone("drawers"))],
    [assembly(alone("trash-kit", { trashUnit: "rv-4vlwcsc", valueLineMarks: "saved", hardware: true }))],
    [assembly(alone("trash-kit", { trashUnit: "rv-4wcsc", hardware: false }))],
    [assembly(alone("base", { zenyoung: true, doorPull: "none" }))],
  ];
  it("steps are at most five of at most twelve words, and right lines at most two of at most six", () => {
    let seen = 0;
    for (const group of cases) {
      for (const g of guidesFor(group, L)) {
        seen++;
        expect(g.steps.length, `${g.id}: steps`).toBeLessThanOrEqual(5);
        for (const s of g.steps) expect(words(s), `${g.id} step: ${s}`).toBeLessThanOrEqual(12);
        expect(g.right.length, `${g.id}: right`).toBeLessThanOrEqual(2);
        for (const r of g.right) expect(words(r), `${g.id} right: ${r}`).toBeLessThanOrEqual(6);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});
