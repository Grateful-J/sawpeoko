// What the Outliner's Doors off hides, and what a rebuilt cabinet keeps hidden (hidden.js).
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { gripParts } from "../../plugins/cabinet-generator/handles.js";
import { frontKind, stayHidden } from "../../plugins/cabinet-generator/hidden.js";

const names = (s: Sizes) => {
  const p = plan(s, false);
  if (p.error) throw new Error(p.error);
  return [...p.parts, ...gripParts(p.grips ?? [])].flatMap((x) => x.copies.map((c) => ({ name: c.name ?? x.name, material: x.material })));
};
const base = (id: string, more: Partial<Sizes> = {}): Sizes => ({ ...applyPreset(defaults(false), id, false), ...more });

describe("a cabinet's fronts, by name", () => {
  it("every preset: the parts in door and drawer front stock, less the fixed blind panel, and the pulls", () => {
    let faces = 0;
    let pulls = 0;
    for (const p of PRESETS)
      for (const more of [{}, { doorLook: "bar", drawerLook: "cup" }, { doorPull: "goldenwarm", drawerPull: "goldenwarm", edgeSetback: 0.008, edgeDiameter: 0.004, edgeDepth: 0.004 }] as Partial<Sizes>[])
        for (const { name, material } of names(base(p.id, more))) {
          const front = /^(Door|Drawer front) plywood/.test(material) && name !== "Blind panel";
          const pull = /^(Pull|Champagne bronze) · /.test(material);
          expect(frontKind(name), `${p.id}: ${name} in ${material}`).toBe(front ? "face" : pull ? "pull" : null);
          if (front) faces++;
          if (pull) pulls++;
        }
    expect(faces).toBeGreaterThan(20);
    expect(pulls).toBeGreaterThan(20);
  });

  it("leaves everything else on: boxes, trays, a blind panel, no name", () => {
    for (const n of ["Drawer 1 left", "Drawer 1 sub-front", "Drawer bottom", "Tray 1 front", "Blind panel", "Left side", "Front rail A", "Doorstop", "", null, undefined]) expect(frontKind(n)).toBe(null);
  });
});

describe("what stays hidden in a rebuilt cabinet", () => {
  const was = (list: [string, boolean][]) => list.map(([name, hidden]) => ({ name, hidden }));
  const kept = (a: [string, boolean][], now: string[]) => now.filter((_, i) => stayHidden(was(a), now)[i]);

  it("nothing hidden: nothing is", () => {
    expect(stayHidden(was([["Door", false], ["Left side", false]]), ["Door", "Left side"])).toEqual([false, false]);
  });
  it("a door off stays off, and one door made two stays off as both", () => {
    expect(kept([["Door", true], ["Left side", false]], ["Door", "Left side", "Shelf 1"])).toEqual(["Door"]);
    expect(kept([["Door", true], ["Left side", false]], ["Left door", "Right door", "Left side"])).toEqual(["Left door", "Right door"]);
  });
  it("all fronts and pulls off, doors made drawers: the drawer faces and their pulls are off, the boxes are not", () => {
    expect(kept([["Door", true], ["Goldenwarm edge pull", true], ["Bottom", false]], ["Drawer 1 front", "Drawer 2 front", "Goldenwarm edge pull", "Goldenwarm edge pull", "Drawer 1 left", "Bottom"])).toEqual([
      "Drawer 1 front",
      "Drawer 2 front",
      "Goldenwarm edge pull",
      "Goldenwarm edge pull",
    ]);
  });
  it("one of two doors off: that one, and its pull by place", () => {
    const one: [string, boolean][] = [["Left door", true], ["Right door", false], ["Goldenwarm edge pull", true], ["Goldenwarm edge pull", false]];
    expect(stayHidden(was(one), ["Left door", "Right door", "Goldenwarm edge pull", "Goldenwarm edge pull"])).toEqual([true, false, true, false]);
    // Fewer pulls than before: which is whose is not known, so they show.
    expect(stayHidden(was(one), ["Door", "Goldenwarm edge pull"])).toEqual([false, false]);
  });
  it("a shelf hidden by hand stays hidden; one added beside it shows", () => {
    expect(kept([["Shelf 1", true], ["Door", false]], ["Shelf 1", "Shelf 2", "Door"])).toEqual(["Shelf 1"]);
  });
});
