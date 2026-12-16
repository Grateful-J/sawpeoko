import { describe, expect, it } from "vitest";
import { applyPreset, defaults, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { differences } from "../../plugins/cabinet-generator/differ.js";
import { readProject, type Project } from "../../plugins/cabinet-generator/project.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { remeasured } from "../../plugins/cabinet-generator/remeasured.js";
import { plan } from "../../plugins/cabinet-generator/cabinet.js";

const IN = 0.0254;
const say = (m: number) => `${(m / IN).toFixed(3)} in`;
/** The owner's kitchen on 2026-12-15: two 3/4 in sheets, drawers drawn for 0.520 in. */
const project = (over: object = {}): Project =>
  readProject({ v: 1, stocks: [{ name: "Laminated", thickness: 0.78 * IN }, { name: "Plain", thickness: 0.72 * IN }], base: "toekick", facing: null, box: 0.52 * IN, back: 0.21 * IN, ...over })!;
const made = (id: string, p = project(), over: Partial<Sizes> = {}): Sizes => ({ ...nextDraft(applyPreset(defaults(false), id, false), p, false), ...over }) as Sizes;

describe("a sheet measured again", () => {
  it("is nothing for a cabinet drawn for the project's sheets: the same object, no line", () => {
    for (const { id } of PRESETS) {
      const s = made(id);
      expect(remeasured(s, project()).sizes, id).toBe(s);
      expect(differences(s, project(), say).filter((d) => d.fix === "sheets"), id).toEqual([]);
    }
    const s = made("drawers");
    expect(remeasured(s, null)).toEqual({ sizes: s, changed: [] });
    // Under a tenth of a millimetre is the same sheet.
    expect(remeasured(s, project({ box: 0.52 * IN + 0.00009 })).changed).toEqual([]);
  });

  it("is said with both numbers, and changes only that sheet's thickness", () => {
    const s = made("drawers");
    const p = project({ box: 0.5 * IN });
    expect(differences(s, p, say).filter((d) => d.fix === "sheets")).toEqual([{ text: "drawer boxes drawn for 0.520 in, the sheet is 0.500 in", fix: "sheets" }]);
    expect(remeasured(s, p).sizes).toEqual({ ...s, drawerThickness: 0.5 * IN });
    // Drawn for it, nothing is left to say.
    expect(differences(remeasured(s, p).sizes, p, say).filter((d) => d.fix === "sheets")).toEqual([]);
  });

  it("goes by the sheet's name: the cabinets on the other one are left alone", () => {
    const p = project({ stocks: [{ name: "Laminated", thickness: 0.765 * IN }, { name: "Plain", thickness: 0.72 * IN }] });
    const on = remeasured(made("base"), p);
    expect(on.changed.map((c) => [c.part, say(c.from), say(c.to)])).toEqual([["carcass", "0.780 in", "0.765 in"]]);
    // Drawer faces are cut from the same sheet.
    expect([on.sizes.thickness, on.sizes.frontThickness]).toEqual([0.765 * IN, 0.765 * IN]);
    const plain = made("base", project(), { stock: "Plain", thickness: 0.72 * IN, frontThickness: 0.72 * IN });
    expect(remeasured(plain, p).sizes).toBe(plain);
    // Doors of their own sheet follow theirs, and the drawer faces with them.
    const mixed = made("drawers", project(), { stock: "Plain", thickness: 0.72 * IN, doorStock: "Laminated", doorThickness: 0.78 * IN, frontThickness: 0.78 * IN });
    expect(remeasured(mixed, p).sizes).toEqual({ ...mixed, doorThickness: 0.765 * IN, frontThickness: 0.765 * IN });
  });

  it("never guesses: a sheet the project does not have, or another nominal one with no name, keeps its line", () => {
    const other = made("base", project(), { stock: "Cherry", thickness: 0.75 * IN, frontThickness: 0.75 * IN });
    expect(remeasured(other, project()).changed).toEqual([]);
    expect(differences(other, project(), say)[0]).toMatchObject({ fix: null, text: expect.stringContaining("is not a project sheet") });
    const bare = project({ stocks: [{ name: "", thickness: 0.72 * IN }] });
    const half = made("base", bare, { thickness: 0.5 * IN, frontThickness: 0.5 * IN });
    expect(remeasured(half, bare).changed).toEqual([]);
    expect(remeasured({ ...half, thickness: 0.7 * IN, frontThickness: 0.7 * IN }, bare).sizes.thickness).toBe(0.72 * IN);
  });

  it("leaves a sheet the cabinet does not use: no drawer line without boxes, none for a bought trash pull-out", () => {
    const p = project({ box: 0.5 * IN, back: 0.25 * IN });
    const parts = (s: Sizes) => remeasured(s, p).changed.map((c) => c.part);
    expect(parts(made("wall"))).toEqual(["back"]);
    expect(parts(made("drawers"))).toEqual(["drawer boxes", "back"]);
    expect(parts(made("pantry"))).toEqual(["drawer boxes", "back"]);
    expect(parts({ ...made("drawers"), layout: "trash", trashUnit: "built", back: false } as Sizes)).toEqual(["drawer boxes", "back"]);
    const kit = { ...made("drawers"), layout: "trash", trashUnit: "rv-4wcsc", back: false } as Sizes;
    expect(parts(kit)).toEqual([]);
  });

  it("changes the parts as a cabinet made for that sheet has them, and refuses a sheet the runners do not take", () => {
    const p = project({ box: 0.5 * IN, back: 0.25 * IN, stocks: [{ name: "Laminated", thickness: 0.75 * IN }, { name: "Plain", thickness: 0.72 * IN }] });
    for (const id of ["base", "drawers", "pantry", "wall"]) {
      // Worked out the other way: the same cabinet started in a project that always had those numbers.
      const redrawn = plan(remeasured(made(id), p).sizes, false);
      const fresh = plan(made(id, p), false);
      expect(redrawn.error, id).toBeNull();
      expect(redrawn.parts, id).toEqual(fresh.parts);
    }
    expect(plan(remeasured(made("drawers"), project({ box: 0.45 * IN })).sizes, false).error).toMatch(/12 to 16 mm/);
  });
});
