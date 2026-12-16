// What a project says once for every cabinet (plugins/cabinet-generator/shared.js): fronts, the gap, hinges and shelves. A cabinet
// takes what it can, its own stay, and a project that says none is what it was.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { differences } from "../../plugins/cabinet-generator/differ.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { startedOver } from "../../plugins/cabinet-generator/overrowplan.js";
import { readProject, type Project } from "../../plugins/cabinet-generator/project.js";
import { GAP_MAX, markShared, readShared, sharedDiffers, sharedPatch, type Shared } from "../../plugins/cabinet-generator/shared.js";
import { SPECIAL_UPPERS } from "../../plugins/cabinet-generator/specialuppers.js";
import { cabinetDraft, cabinetProject, defaultSetup, readSetup, setupProblem, withProjectBits } from "../cam/project";

const IN = 0.0254;
const sized = (o: object, metric = false) => normalize(o as Partial<Sizes> & Record<string, unknown>, metric);
const preset = (id: string, metric = false) => sized(applyPreset(defaults(metric), id, metric), metric);
const take = (s: Sizes, v: Shared, metric = false) => sized({ ...s, ...sharedPatch(s, v) }, metric);
const all: Shared = { front: "inset", gap: 2.5e-3, hingeClose: "self", shelfType: "fixed" };
const project = (shared?: Shared): Project => readProject({ v: 1, stocks: [], base: "toekick", facing: null, box: null, back: null, shared })!;

describe("a project's fronts, hinges and shelves", () => {
  it("every starting cabinet builds with each choice, inch and metric; those that take only overlay fronts keep them", () => {
    for (const metric of [false, true])
      for (const id of [...PRESETS.map((p) => p.id), ...SPECIAL_UPPERS.map((p) => p.id)])
        for (const v of [{ front: "overlay" }, { front: "inset" }, { gap: 2.5e-3 }, { gap: 4e-3 }, { hingeClose: "self" }, { shelfType: "fixed" }, { shelfType: "adjustable" }, all] as Shared[]) {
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
    expect(nextDraft(own, project(all), false)).toMatchObject({ ...all, ownShared: false });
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

describe("a project that says none is what it was", () => {
  it("stores nothing, gives the panel nothing, and leaves every cabinet's settings as they are", () => {
    expect(cabinetProject(defaultSetup())).not.toHaveProperty("shared");
    expect(project()).not.toHaveProperty("shared");
    const out = cabinetDraft(defaultSetup(), withProjectBits([]));
    for (const k of ["front", "gap", "hingeClose", "shelfType", "ownShared"]) expect(out).not.toHaveProperty(k);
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
