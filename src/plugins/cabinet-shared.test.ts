// What a project says once for every cabinet (plugins/cabinet-generator/shared.js): fronts, the gap, hinges and shelves. A cabinet
// takes what it can, its own stay, and a project that says none is what it was.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { differences } from "../../plugins/cabinet-generator/differ.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { startedOver } from "../../plugins/cabinet-generator/overrowplan.js";
import { readProject, type Project } from "../../plugins/cabinet-generator/project.js";
import { GAP_MAX, markShared, readShared, sharedDiffers, sharedPatch, withMarks, type Shared } from "../../plugins/cabinet-generator/shared.js";
import { SPECIAL_UPPERS } from "../../plugins/cabinet-generator/specialuppers.js";
import { cabinetDraft, cabinetProject, defaultSetup, readSetup, setupProblem, withProjectBits } from "../cam/project";

const IN = 0.0254;
const sized = (o: object, metric = false) => normalize(o as Partial<Sizes> & Record<string, unknown>, metric);
const preset = (id: string, metric = false) => sized(applyPreset(defaults(metric), id, metric), metric);
const take = (s: Sizes, v: Shared, metric = false) => sized({ ...s, ...sharedPatch(s, v) }, metric);
const all: Shared = { front: "inset", gap: 2.5e-3, hingeClose: "self", shelfType: "fixed", hingeMarks: false };
const project = (shared?: Shared): Project => readProject({ v: 1, stocks: [], base: "toekick", facing: null, box: null, back: null, shared })!;

describe("a project's fronts, hinges and shelves", () => {
  it("every starting cabinet builds with each choice, inch and metric; those that take only overlay fronts keep them", () => {
    for (const metric of [false, true])
      for (const id of [...PRESETS.map((p) => p.id), ...SPECIAL_UPPERS.map((p) => p.id)])
        for (const v of [{ front: "overlay" }, { front: "inset" }, { gap: 2.5e-3 }, { gap: 4e-3 }, { hingeClose: "self" }, { shelfType: "fixed" }, { shelfType: "adjustable" }, { hingeMarks: true }, { ...all, hingeMarks: true }, all] as Shared[]) {
          const s = take(preset(id, metric), v, metric);
          expect(plan(s, metric).error, `${id} ${JSON.stringify(v)}`).toBeNull();
          expect(sharedDiffers(s, v), id).toBeNull();
        }
    const front = (id: string) => take(preset(id), all).front;
    expect(["base", "wall", "tall", "blind", "farmhouse", "pantry", "microwave"].map(front)).toEqual(["inset", "inset", "inset", "overlay", "overlay", "overlay", "overlay"]);
  });

  it("a cabinet takes only what it has: an open shelf unit no fronts or hinges, a drawer base no hinges or shelves", () => {
    expect(sharedPatch(preset("open"), all)).toEqual({ shelfType: "fixed" });
    expect(sharedPatch(preset("drawers"), all)).toEqual({ front: "inset", gap: 2.5e-3 });
    expect(sharedPatch(preset("spice"), { shelfType: "fixed" })).toEqual({});
    // Picked for one cabinet: push to open, and slots.
    const s = { ...preset("base"), hingeClose: "push" as const, shelfType: "slots" as const };
    expect(sharedPatch(s, { hingeClose: "self", shelfType: "fixed" })).toEqual({});
  });

  it("the next cabinet and an upper over a row take them, also after one with its own", () => {
    const own = { ...preset("base"), front: "overlay" as const, hingeClose: "soft" as const, ownShared: true };
    expect(nextDraft(own, project(all), false)).toMatchObject({ ...all, hingeMarks: false, ownShared: false });
    expect(startedOver(own, "wall", project(all), false, "Wall 1", 0.6, null)).toMatchObject({ ...all, ownShared: false });
  });

  it("one off the project is listed with its fix; one changed by hand is its own and is not", () => {
    const s = preset("base");
    expect(differences(s, project(all), String)).toEqual([{ text: "fronts, hinges and shelves not the project's", fix: "shared", label: "Use the project's fronts, hinges and shelves" }]);
    const on = take(s, all);
    expect(differences(on, project(all), String)).toEqual([]);
    expect(markShared({ ...on, front: "overlay" }, all).ownShared).toBe(true);
    expect(differences(markShared({ ...on, front: "overlay" }, all), project(all), String)).toEqual([]);
    expect(markShared({ ...on, ownShared: true }, all).ownShared).toBe(false);
  });

  it("reads only what it knows, and the widest gap the planner takes is the widest it reads", () => {
    expect(readShared({ front: "flush", gap: 0.02, hingeClose: "push", shelfType: 4 })).toBeNull();
    expect(readShared({ front: "constructor" })).toBeNull();
    expect(readShared({ front: "inset", gap: -1, x: 1 })).toEqual({ front: "inset" });
    expect(readShared({ gap: GAP_MAX })).toEqual({ gap: GAP_MAX });
    expect(plan(sized({ ...preset("base"), gap: GAP_MAX }), false).error ?? "").not.toMatch(/at most 1\/2 in/);
    expect(plan(sized({ ...preset("base"), gap: GAP_MAX + 1e-4 }), false).error).toMatch(/at most 1\/2 in/);
    for (const raw of [null, [], "x"]) expect(readShared(raw)).toBeNull();
  });
});

describe("hinge screw marks for the whole project", () => {
  const old = () => project();
  const marks = (s: Sizes) => plan(s, false).rows.filter((r) => /^Hinge screw marks/.test(r[1])).length;

  it("are on in a new setup, in one saved before there were marks, and in a file made before; off only when the project says so", () => {
    expect(defaultSetup().shared).toEqual({ hingeMarks: true });
    const { shared: _, ...before } = defaultSetup();
    expect(readSetup(before).shared).toEqual({ hingeMarks: true });
    expect(readSetup({ ...before, shared: { front: "overlay" } }).shared).toEqual({ front: "overlay", hingeMarks: true });
    expect(old().shared).toEqual({ hingeMarks: true });
    expect(withMarks({ hingeMarks: false })).toEqual({ hingeMarks: false });
    expect(project({ hingeMarks: false }).shared).toEqual({ hingeMarks: false });
    // Not a true or false: it never said.
    for (const bad of ["no", 0, null]) expect(readProject({ v: 1, stocks: [], shared: { hingeMarks: bad } })!.shared).toEqual({ hingeMarks: true });
  });

  it("a cabinet made before is left as it is and offered them; taking them marks every hinge and nothing else", () => {
    for (const id of ["base", "wall", "tall", "sink", "pantry"]) {
      if (!PRESETS.some((p) => p.id === id)) continue;
      const s = preset(id);
      expect(marks(s), id).toBe(0);
      expect(differences(s, old(), String), id).toEqual([{ text: "hinge screw marks not the project's", fix: "shared", label: "Use the project's hinge screw marks" }]);
      const on = take(s, old().shared!);
      expect(differences(on, old(), String), id).toEqual([]);
      const cups = plan(on, false).rows.filter((r) => /^Hinge cup/.test(r[1])).length;
      expect(cups, id).toBeGreaterThan(0);
      expect(marks(on), id).toBe(cups);
      expect({ ...on, hingeMarks: undefined }, id).toEqual({ ...s, hingeMarks: undefined });
    }
  });

  it("a new cabinet starts with them; one turned off by hand is its own and is not listed", () => {
    expect(marks(sized(nextDraft(preset("base"), old(), false)))).toBeGreaterThan(0);
    expect(marks(sized(startedOver(preset("base"), "wall", old(), false, "Wall 1", 24 * IN, null)))).toBeGreaterThan(0);
    const off = markShared({ ...take(preset("base"), old().shared!), hingeMarks: false }, old().shared!);
    expect(off.ownShared).toBe(true);
    expect(differences(off, old(), String)).toEqual([]);
  });

  it("are not asked of a cabinet with no doors, no holes, or a farmhouse base, whose screw would be 2.9 mm from the edge", () => {
    for (const s of [preset("drawers"), preset("open"), { ...preset("base"), hardware: false }, preset("farmhouse")]) {
      expect(sharedPatch(s, { hingeMarks: true })).toEqual({});
      expect(differences(s, old(), String)).toEqual([]);
    }
  });

  it("a bought trash pull-out made before is offered its screws' marks, only where the maker's drawing was read", () => {
    const s = preset("trash-kit");
    expect(differences(s, old(), String)).toEqual([{ text: "screw marks not the project's", fix: "shared", label: "Use the project's screw marks" }]);
    const on = take(s, old().shared!);
    expect(on.hingeMarks).toBe(true);
    expect(differences(on, old(), String)).toEqual([]);
    expect(sized(nextDraft(s, old(), false)).hingeMarks).toBe(true);
    for (const x of [{ ...s, trashUnit: "rv-4vlwcsc" as const }, { ...s, trashUnit: "built" as const }, { ...s, hardware: false }]) expect(sharedPatch(x, { hingeMarks: true })).toEqual({});
  });

  it("every starting cabinet builds from a panel that has them, inch and metric", () => {
    for (const metric of [false, true])
      for (const id of [...PRESETS.map((p) => p.id), ...SPECIAL_UPPERS.map((p) => p.id)]) {
        const started = sized(applyPreset({ ...defaults(metric), hingeMarks: true }, id, metric), metric);
        const s = take(started, { hingeMarks: true }, metric);
        expect(plan(s, metric).error, id).toBeNull();
        expect(s.hingeMarks === true, id).toBe(id !== "farmhouse");
      }
  });

  it("where laminate is glued on after cutting, none are cut and the list says why", () => {
    const lam = { lamName: "Laminate", lamThick: 1e-3, lamFronts: true, lamEdges: true, band: true, bandCount: 1, band1Size: "custom", band1Thick: 1e-3, band1Name: "Laminate", bandPremill: 0 };
    const said = (s: Sizes) => plan(s, false).rows.filter((r) => /hinge screws are not marked/.test(r[1]));
    const on = sized({ ...preset("base"), ...lam, hingeMarks: true });
    expect(plan(on, false).error).toBeNull();
    expect(marks(on)).toBe(0);
    expect(said(on)).toHaveLength(1);
    expect(said(on)[0]).toEqual([expect.any(String), expect.stringContaining("Project setup > Stock"), "-", "-", "Check"]);
    expect(said(sized({ ...preset("base"), ...lam }))).toHaveLength(0);
    expect(said(sized({ ...preset("base"), hingeMarks: true }))).toHaveLength(0);
  });
});

describe("a project that says none is what it was", () => {
  it("stores only the hinge marks, gives the panel only them, and leaves every cabinet's settings as they are", () => {
    expect(cabinetProject(defaultSetup()).shared).toEqual({ hingeMarks: true });
    expect(project().shared).toEqual({ hingeMarks: true });
    const out = cabinetDraft(defaultSetup(), withProjectBits([]));
    for (const k of ["front", "gap", "hingeClose", "shelfType"]) expect(out).not.toHaveProperty(k);
    for (const { id } of PRESETS) {
      expect(sharedPatch(preset(id), undefined)).toEqual({});
      expect(JSON.stringify(pack(preset(id), false))).not.toContain("ownShared");
    }
  });

  it("one that says some is kept on the device and in the document, and gives the panel them", () => {
    const s = { ...defaultSetup(), shared: all };
    expect(readSetup(JSON.parse(JSON.stringify(s))).shared).toEqual(all);
    expect(readProject(cabinetProject(s))!.shared).toEqual(all);
    expect(cabinetDraft(s, withProjectBits([]))).toMatchObject({ ...all, ownShared: false });
    expect(unpack(pack({ ...preset("base"), ownShared: true }, false), false)!.ownShared).toBe(true);
    const measured = { ...s, thickness: { carcass: 0.752 * IN, box: null, back: null } };
    expect(setupProblem(measured, withProjectBits([]))).toBeNull();
    expect(setupProblem({ ...measured, shared: { gap: 0.02 } }, withProjectBits([]))).toMatch(/at most 1\/2 in/);
  });
});
