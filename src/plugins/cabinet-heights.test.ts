// The project's heights (docs/PROJECT-DEFAULTS.md): what a starting cabinet's height is, which
// cabinets are not the project's, and where a new base frame starts. main.js cannot run here, so
// the preset test follows its handler step by step with the same pure helpers it calls.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { differences, sayBoth } from "../../plugins/cabinet-generator/differ.js";
import { heightKind, heightsOf, ladderFor, ladderSheet, ladderStart, projectHeight, readProject, withoutKick } from "../../plugins/cabinet-generator/project.js";
import { lumberDefaults, normalizeBase } from "../../plugins/cabinet-generator/row.js";

const IN = 0.0254;
const MM = 0.001;
const heights = { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 30 * MM, ladder: 3.5 * IN, ladderStock: "plywood", upperBottom: 54 * IN };
const make = (base: "toekick" | "frame", h: unknown = heights) => readProject({ v: 1, stocks: [], base, facing: null, box: null, back: null, heights: h, shared: { hingeMarks: false } })!;
const say = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;

/** What picking a preset does in main.js, with the project. */
function started(id: string, project: ReturnType<typeof make> | null): Sizes {
  const s = applyPreset(defaults(false), id, false);
  const out = project?.base === "frame" ? withoutKick(s) : s;
  const h = projectHeight(project, heightKind(s));
  return h === null ? out : { ...out, height: h };
}

describe("readProject heights", () => {
  it("reads good heights, and none when the project has none", () => {
    expect(make("frame").heights).toEqual(heights);
    expect(readProject({ v: 1, base: "frame" })!.heights).toBeUndefined();
    expect(readProject({ v: 1, base: "frame", heights: null })!.heights).toBeUndefined();
  });

  it("ignores bad heights whole", () => {
    const bad: unknown[] = [
      3, "x", [], {}, { ...heights, ceiling: 0 }, { ...heights, counter: -1 }, { ...heights, ladder: Number.NaN }, { ...heights, upperBottom: Infinity },
      { ...heights, ceilingGap: 96 * IN }, { ...heights, upperBottom: 36 * IN }, { ...heights, upperBottom: 93 * IN }, { ...heights, upperBottom: 95 * IN },
      { ...heights, ladderStock: "steel" }, { ...heights, ladderStock: undefined }, { ...heights, ceiling: "96" },
      { ...heights, counter: 14 * IN, upperBottom: 54 * IN }, // base box 14 - 1.2 - 3.5 in is under 12 in
    ];
    for (const h of bad) expect(make("frame", h).heights, JSON.stringify(h)).toBeNull();
    // A box of 12 in or more is kept (a toe-kick cabinet's box has no ladder taken off).
    expect(make("toekick", { ...heights, counter: 14 * IN }).heights).not.toBeNull();
  });
});

describe("heightsOf", () => {
  it("gives the worked numbers on a ladder base", () => {
    const r = heightsOf(heights as never, "frame");
    expect(r.cabinetTop / IN).toBeCloseTo(34.8189, 4);
    expect(r.baseBox / IN).toBeCloseTo(31.3189, 4);
    expect(r.upperTop / IN).toBeCloseTo(93, 9);
    expect(r.upperHeight / IN).toBeCloseTo(39, 9);
    expect(r.tallBox / IN).toBeCloseTo(89.5, 9);
  });
  it("keeps the kick in the box on toe kicks", () => {
    const r = heightsOf(heights as never, "toekick");
    expect(r.baseBox / IN).toBeCloseTo(34.8189, 4);
    expect(r.tallBox / IN).toBeCloseTo(93, 9);
  });
});

describe("a preset's starting height", () => {
  const frame = make("frame");
  const kinds: Record<string, "base" | "wall" | "tall"> = { base: "base", blind: "base", drawers: "base", sink: "base", farmhouse: "base", pantry: "tall", microwave: "tall", mixed: "base", trash: "base", "trash-kit": "base", wall: "wall", tall: "tall", open: "base" };
  const want = { base: 31.3189, wall: 39, tall: 89.5 };

  it("tells each preset's kind from its own fields", () => {
    for (const p of PRESETS) expect(heightKind(applyPreset(defaults(false), p.id, false)), p.id).toBe(kinds[p.id]);
  });

  it("starts each preset at the project's height under a ladder base, planned or refused by the planner", () => {
    const refused: string[] = [];
    for (const p of PRESETS) {
      const s = started(p.id, frame);
      expect(s.height / IN, p.id).toBeCloseTo(want[kinds[p.id]], 4);
      if (kinds[p.id] === "base") expect(s.base, p.id).toBe("none");
      const r = plan(normalizeSizes(s), false);
      if (r.error) refused.push(`${p.id}: ${r.error}`);
    }
    // Every preset plans (a tall box over the 4 x 4 sheet is the nesting's business, not the planner's).
    expect(refused).toEqual([]);
  });

  it("starts a toe-kick project's base at the cabinet top, kick in", () => {
    const s = started("base", make("toekick"));
    expect(s.base).toBe("toekick");
    expect(s.height / IN).toBeCloseTo(34.8189, 4);
    expect(started("tall", make("toekick")).height / IN).toBeCloseTo(93, 9);
  });

  it("is exactly as today with no heights or no project", () => {
    for (const p of PRESETS) {
      const today = applyPreset(defaults(false), p.id, false);
      expect(started(p.id, null), p.id).toEqual(today);
      expect(started(p.id, readProject({ v: 1, base: "toekick" })), p.id).toEqual(today);
      expect(started(p.id, make("toekick", { ceiling: 0 })), p.id).toEqual(today);
      expect(started(p.id, readProject({ v: 1, base: "frame" })), p.id).toEqual(withoutKick(today));
    }
  });
});

// The planner takes sizes as the panel reads them: normalized.
function normalizeSizes(s: Sizes): Sizes {
  return normalize({ ...s }, false);
}

describe("not the project's heights", () => {
  const frame = make("frame");
  const base = (h: number) => ({ ...started("base", frame), height: h });

  it("heights that print the same are written to the thousandth, so the line shows the difference", () => {
    // Shown to 1/16 in, as a document with fractions does, the two print the same (31 5/16 in); a box 0.02 in over the project's
    // height is still listed, and its line says the thousandth of each, the difference it is.
    const shown = (m: number) => `${Math.round((m / IN) * 16) / 16} in`;
    const want = projectHeight(frame, "base")!;
    const box = want + 0.02 * IN;
    const [d] = differences({ ...started("base", frame), height: box }, frame, shown, shown, false);
    expect(d.text).toBe(`${(box / IN).toFixed(3)} in tall, the project's base boxes are ${(want / IN).toFixed(3)} in`);
    expect(d.label).toBe(`Make it ${(want / IN).toFixed(3)} in tall`);
    expect(d.kind).toBe("base");
    expect(d.want).toBe(want);
    // A height that prints differently keeps the document's own writing.
    const far = differences({ ...started("base", frame), height: want + 0.5 * IN }, frame, shown, shown, false)[0];
    expect(far.text).toContain("tall, the project's base boxes are");
    expect(far.text).not.toContain("0.001");
    // Millimetres: one decimal more than the whole millimetre, and more only when that does not tell them apart.
    expect(sayBoth(800.4 * 0.001, 800 * 0.001, true)).toEqual(["800.4 mm", "800.0 mm"]);
    expect(sayBoth(31.819 * IN, 31.8125 * IN, false)).toEqual(["31.819 in", "31.813 in"]);
  });

  it("lists a cabinet of the wrong height for its kind, with the fix", () => {
    const d = differences(base(30.5 * IN), frame, say, say);
    expect(d).toEqual([{ text: "30.5 in tall, the project's base boxes are 31.32 in", fix: "height", label: "Make it 31.32 in tall", kind: "base", want: expect.any(Number) }]);
    expect(differences(started("wall", frame), frame, say)).toEqual([]);
    expect(differences({ ...started("wall", frame), height: 30 * IN }, frame, say)[0].text).toContain("wall cabinets are 39 in");
    expect(differences({ ...started("tall", frame), height: 84 * IN }, frame, say)[0].text).toContain("tall boxes are 89.5 in");
  });

  it("lists nothing at the project's height, within 0.5 mm, or without heights", () => {
    expect(differences(base(31.3189 * IN), frame, say)).toEqual([]);
    expect(differences(base(31.3189 * IN + 0.0004), frame, say)).toEqual([]);
    expect(differences(base(30.5 * IN), make("frame", null), say)).toEqual([]);
    expect(differences(base(30.5 * IN), readProject({ v: 1, base: "frame", shared: { hingeMarks: false } }), say)).toEqual([]);
    expect(differences(base(30.5 * IN), null, say)).toEqual([]);
  });

  it("leaves a toe kick under a ladder base to its own line", () => {
    const d = differences(applyPreset(defaults(false), "base", false), frame, say);
    expect(d.map((x) => x.fix)).toEqual(["kick"]);
  });

  it("the fix's settings are the project's height, and they plan", () => {
    const s = base(30.5 * IN);
    const want = projectHeight(frame, heightKind(s))!;
    const fixed = { ...s, height: want };
    expect(differences(fixed, frame, say)).toEqual([]);
    expect(plan(normalizeSizes(fixed), false).error).toBeNull();
  });
});

describe("the base frame's start", () => {
  const lumber = lumberDefaults(false);
  it("is the ladder's height, and lumber with its own thickness, joints and length", () => {
    expect(ladderStart(make("frame"), null, lumber)).toEqual({ height: 3.5 * IN });
    const l = make("frame", { ...heights, ladderStock: "lumber" });
    const start = ladderStart(l, null, lumber);
    expect(start).toEqual({ height: 3.5 * IN, stock: "lumber", ...lumber });
    const n = normalizeBase({ ...normalizeBase(null, false), ...start }, false);
    expect(n).toMatchObject({ height: 3.5 * IN, stock: "lumber", thickness: 1.5 * IN, maxLength: 96 * IN, joints: "butt" });
  });
  it("a ladder made for the project is the project's height whatever the draft kept, and the draft's own without heights or a ladder base", () => {
    const draft = normalizeBase({ height: 4 * IN }, false);
    expect(ladderFor(draft, make("frame"))).toEqual({ ...draft, height: 3.5 * IN });
    const same = normalizeBase({ height: 3.5 * IN }, false);
    expect(ladderFor(same, make("frame"))).toBe(same);
    expect(ladderFor(draft, make("toekick"))).toBe(draft);
    expect(ladderFor(draft, make("frame", null))).toBe(draft);
    expect(ladderFor(draft, null)).toBe(draft);
  });
  it("a plywood ladder is drawn at its row's carcass sheet: the starting thickness, or another project's, is no sheet it has", () => {
    const start = normalizeBase(null, false).thickness;
    const p = readProject({ v: 1, stocks: [{ name: "Birch", thickness: 0.78 * IN }, { name: "Walnut", thickness: 0.709 * IN }], base: "frame", facing: null, box: 0.5 * IN, back: null, heights })!;
    const at = (thickness: number, more = {}) => normalizeBase({ height: 3.5 * IN, thickness, ...more }, false);
    const on = (b: ReturnType<typeof at>, carcass: number, project: typeof p | null = p) => ladderSheet(b, project, carcass * IN, start).thickness / IN;
    expect(on(at(start), 0.78)).toBeCloseTo(0.78, 9);
    // The sheet it is named for, not the project's main one.
    expect(on(at(start), 0.709)).toBeCloseTo(0.709, 9);
    expect(on(at(0.78 * IN), 0.709)).toBeCloseTo(0.709, 9);
    expect(on(at(0.7 * IN, { stock: "saw" }), 0.78)).toBeCloseTo(0.78, 9);
    // Typed for the drawer box sheet; lumber; and no project: what was typed stays, the starting one follows the cabinet.
    expect(on(at(0.5 * IN), 0.78)).toBeCloseTo(0.5, 9);
    expect(on(at(1.5 * IN, { stock: "lumber" }), 0.78)).toBeCloseTo(1.5, 9);
    expect(on(at(0.6 * IN), 0.75, null)).toBeCloseTo(0.6, 9);
    expect(on(at(start), 0.75, null)).toBeCloseTo(0.75, 9);
    const same = at(start);
    expect(ladderSheet(same, p, start, start)).toBe(same);
    expect(ladderSheet(same, p, undefined, start)).toBe(same);
  });
  it("leaves a field the draft already held, and everything without heights or a ladder base", () => {
    expect(ladderStart(make("frame"), { height: 0.1 }, lumber)).toEqual({});
    expect(ladderStart(make("frame", { ...heights, ladderStock: "lumber" }), { stock: "plywood" }, lumber)).toEqual({ height: 3.5 * IN, thickness: lumber.thickness, maxLength: lumber.maxLength, joints: "butt" });
    expect(ladderStart(make("toekick"), null, lumber)).toEqual({});
    expect(ladderStart(make("frame", null), null, lumber)).toEqual({});
    expect(ladderStart(null, null, lumber)).toEqual({});
  });
});
