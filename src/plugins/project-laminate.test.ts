// The project's laminate from sheets (docs/LAMINATE.md): read with care, put on every new cabinet of its kind, missed on none
// that differs, and settled by one fix. Nothing of a project without sheets changes.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { differences } from "../../plugins/cabinet-generator/differ.js";
import { frontLam, LAM_KEYS, lamStrips, underLam } from "../../plugins/cabinet-generator/laminate.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { startedOver } from "../../plugins/cabinet-generator/overrowplan.js";
import { facingPatch, heightKind, readProject, readSheets, sheetPatch, withFacing, withSheets, type Project } from "../../plugins/cabinet-generator/project.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { cabinetProject, defaultSetup, readSetup, setupProblem, startSheets, withProjectBits, type ProjectSetup } from "../cam/project";

const IN = 0.0254;
const MM = 0.001;
const sheets = { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: true, under: "same" as const };
const project: Project = { v: 1, stocks: [{ name: "", thickness: 18.4 * MM }], base: "frame", facing: { thickness: 0.9 * MM, name: "Test blue", sheets }, box: null, back: null };
const say = (m: number) => `${(m * 1000).toFixed(1)} mm`;
const start = (id: string, more: Partial<Sizes> = {}) => normalize({ ...applyPreset(defaults(false), id, false), thickness: 18.4 * MM, frontThickness: 18.4 * MM, base: "none", ...more }, false);

describe("the laminate's sheets as stored", () => {
  it("are read when they make sense, as undefined when there are none, and as null when they do not", () => {
    expect(readSheets(sheets)).toEqual(sheets);
    expect(readSheets(undefined)).toBeUndefined();
    expect(readSheets(null)).toBeUndefined();
    const oak = { ...sheets, under: "other", underName: "Oak", underThickness: 0.7 * MM };
    expect(readSheets(oak)).toEqual(oak);
    // A name and a thickness for a laminate that is not used are dropped.
    expect(readSheets({ ...oak, under: "none" })).toEqual({ ...sheets, under: "none" });
    for (const bad of [3, "x", [], { ...sheets, width: 0 }, { ...sheets, length: NaN }, { ...sheets, width: 5 }, { ...sheets, extra: -0.001 }, { ...sheets, extra: 0.1 }, { ...oak, underName: "" }, { ...oak, underThickness: 0.02 }, { ...oak, underThickness: null }]) expect(readSheets(bad), JSON.stringify(bad)).toBeNull();
  });

  it("that make no sense drop the whole facing: never a roll counted in place of the sheets", () => {
    expect(readProject(project)!.facing).toEqual(project.facing);
    expect(readProject({ ...project, facing: { ...project.facing, sheets: { width: 1 } } })!.facing).toBeNull();
    expect(readProject({ ...project, facing: { thickness: 0.9 * MM, name: "Test blue" } })!.facing).toEqual({ thickness: 0.9 * MM, name: "Test blue" });
  });
});

describe("a cabinet that takes the project's laminate", () => {
  it("has strips, both faces of its fronts, and its underside only when it hangs on the wall", () => {
    const wall = withFacing(start("wall"), project.facing!);
    expect([lamStrips(wall), frontLam(wall), underLam(wall)]).toEqual([true, 0.9 * MM, { name: "Test blue", thickness: 0.9 * MM }]);
    const base = withFacing(start("base"), project.facing!);
    expect([heightKind(base), lamStrips(base), underLam(base)]).toEqual(["base", true, null]);
    // A microwave hangs under this one: nobody sees its bottom.
    expect(underLam(withFacing(start("wall", { otr: true }), project.facing!))).toBeNull();
    for (const s of [wall, base]) expect(planCabinet(s, false).error).toBeNull();
  });

  it("every preset takes it and can be built, or is refused for the same reason bare", () => {
    for (const { id } of PRESETS) {
      const bare = start(id);
      const s = normalize({ ...withFacing(bare, project.facing!) }, false);
      const [a, b] = [planCabinet(bare, false).error, planCabinet(s, false).error];
      expect(b === null, `${id}: ${b}`).toBe(a === null);
    }
  });

  it("loses what another project laminated, and keeps nothing of it under a roll", () => {
    const oak = withFacing(start("wall"), { ...project.facing!, sheets: { ...sheets, under: "other", underName: "Oak", underThickness: 0.7 * MM } });
    expect(underLam(oak)).toEqual({ name: "Oak", thickness: 0.7 * MM });
    expect(withFacing(oak, project.facing!)).toEqual(withFacing(start("wall"), project.facing!));
    const roll = withFacing(oak, { thickness: 0.9 * MM, name: "Test blue" });
    expect(LAM_KEYS.filter((k) => k in roll)).toEqual([]);
    expect(roll).toMatchObject(facingPatch(project.facing!));
  });

  it("a project with a roll or none gives a cabinet no sheet laminate and does not touch its banding", () => {
    const s = start("wall");
    expect(sheetPatch({ thickness: 0.9 * MM, name: "x" }, s)).toEqual({});
    expect(withSheets(s, { ...project, facing: { thickness: 0.9 * MM, name: "x" } })).toBe(s);
    expect(withSheets(s, null)).toBe(s);
  });

  it("is what the next cabinet, and one made over a row, start as", () => {
    const next = nextDraft(start("base", { endLeft: "laminate" }), project, false);
    expect([next.lamName, next.lamFronts, next.lamUnder, next.endLeft]).toEqual(["Test blue", true, undefined, "none"]);
    const over = startedOver(next, "wall", project, false, "Wall 1", 24 * IN, null);
    expect([over.lamName, over.lamUnder]).toEqual(["Test blue", "same"]);
    expect(startedOver(over, "base", project, false, "Base 1", 24 * IN, null).lamUnder).toBeUndefined();
  });
});

describe("a cabinet whose laminate is not the project's", () => {
  it("has one line and one fix, and the fix settles it", () => {
    const bare = start("wall");
    expect(differences(bare, project, say)).toEqual([{ text: "laminate is not the project's", fix: "facing", label: "Use the project's laminate" }]);
    const s = withFacing(bare, project.facing!);
    expect(differences(s, project, say)).toEqual([]);
    for (const off of [{ lamThick: 1.2 * MM }, { lamName: "Other" }, { lamFronts: undefined }, { lamEdges: undefined }, { lamUnder: undefined }, { bandShelves: "none" as const }]) {
      const t = normalize({ ...s, ...off }, false);
      expect(differences(t, project, say).map((d) => d.fix), JSON.stringify(off)).toEqual(["facing"]);
      expect(differences(withFacing(t, project.facing!), project, say)).toEqual([]);
    }
    // A bottom left bare on purpose is not a difference.
    expect(differences(normalize({ ...s, lamUnder: "none" }, false), project, say)).toEqual([]);
  });

  it("laminate from sheets under a project whose facing is a roll is one too", () => {
    const roll = { ...project, facing: { thickness: 0.9 * MM, name: "Test blue" } };
    const s = withFacing(start("wall"), project.facing!);
    expect(differences(s, roll, say).map((d) => d.fix)).toEqual(["facing"]);
    expect(differences(withFacing(s, roll.facing), roll, say)).toEqual([]);
  });
});

describe("Project setup's laminate", () => {
  const setup = (facing: ProjectSetup["facing"]): ProjectSetup => ({ ...defaultSetup(), thickness: { carcass: 18.4 * MM, box: null, back: null }, facing });
  const tools = withProjectBits([]);

  it("starts as 4 x 10 ft sheets with the pattern kept, cut 1/2 in larger, and is what the plugin reads", () => {
    const d = startSheets();
    expect(d).toMatchObject({ width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: false, fronts: true, under: "same" });
    const f = cabinetProject(setup({ thickness: 0.9 * MM, name: "Test blue", sheets: { ...d, noGrain: true } })).facing;
    expect(f).toEqual({ ...project.facing, sheets: { ...sheets, width: 48 * IN, length: 120 * IN } });
    expect(readProject({ ...project, facing: f })!.facing).toEqual(f);
  });

  it("is refused in one line until it is measured, named and possible, and then hands the plugin nothing", () => {
    const d = startSheets();
    const bad: [ProjectSetup["facing"], RegExp][] = [
      [{ thickness: null, name: "Blue", sheets: d }, /^Laminate: measure it/],
      [{ thickness: 0.9 * MM, name: "Blue", sheets: { ...d, width: 0.1 } }, /^Laminate sheet: each side/],
      [{ thickness: 0.9 * MM, name: "Blue", sheets: { ...d, extra: 0.1 } }, /^Laminate cut larger by/],
      [{ thickness: 0.9 * MM, name: "Blue", sheets: { ...d, under: "other", underThickness: 0.9 * MM } }, /^Name the laminate under/],
      [{ thickness: 0.9 * MM, name: "Blue", sheets: { ...d, under: "other", underName: "Oak" } }, /^Laminate under the uppers: measure it/],
    ];
    for (const [f, why] of bad) {
      expect(setupProblem(setup(f), tools)).toMatch(why);
      expect(cabinetProject(setup(f)).facing).toBeNull();
    }
    expect(setupProblem(setup({ thickness: 0.9 * MM, name: "Blue", sheets: d }), tools)).toBeNull();
  });

  it("comes back from storage as it was kept, and a setup saved before sheets has none", () => {
    const kept = setup({ thickness: 0.9 * MM, name: "Blue", sheets: { ...startSheets(), under: "other", underName: "Oak", underThickness: 0.7 * MM } });
    expect(readSetup(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    expect(readSetup({ version: 1, facing: { thickness: 0.9 * MM, name: "Blue" } }).facing).toEqual({ thickness: 0.9 * MM, name: "Blue" });
    expect(readSetup({ version: 1, facing: { thickness: 0.9 * MM, name: "Blue", sheets: { width: "x", under: "gold", extra: 9 } } }).facing!.sheets).toEqual({ ...startSheets(), fronts: false, under: "none" });
  });
});

describe("dealer-applied faces",()=>{
  const dealer = {...defaultSetup(), carcassName:"Baltic birch",thickness:{carcass:18*MM,box:12*MM,back:6*MM},
    dealer:{thickness:19.1*MM,noGrain:true}, facing:{name:"White",thickness:.9*MM,sheets:{...startSheets(),fronts:false}}};
  const project=readProject(cabinetProject(dealer))!;
  it("keeps the front sheet separate, including after a preset or another cabinet",()=>{
    expect(readSetup(JSON.parse(JSON.stringify(dealer)))).toEqual(dealer);
    const mixed=withSheets(start("mixed"),project);
    const p=planCabinet(mixed,false);
    expect(p.error).toBeNull();
    const fronts=p.parts.filter(p=>/door$|^Drawer front$/i.test(p.name));
    expect(fronts.length).toBeGreaterThanOrEqual(2);
    for(const f of fronts) {
      expect(f.material).toMatch(/plywood · Double-faced$/);
      expect(f.blank[1]).toBeCloseTo(19.1*MM,9);
      expect(f.bom?.some(b=>b.item.includes("edge strip"))).toBe(true);
      expect(f.bom?.some(b=>b.item.includes(" face "))).toBe(false);
    }
    expect(p.parts.find(p=>p.name==="Left side")?.blank[0]).toBeCloseTo(.018,9);
    expect(nextDraft(mixed,project,false)).toMatchObject({doorThickness:19.1*MM,frontThickness:19.1*MM,stock:"Baltic birch",dealerFronts:true});
    const plain=nextDraft(mixed,{...project,dealerFronts:undefined},false);
    expect(plain.dealerFronts).toBeUndefined();
    expect(plain.doorStock).toBe("");
    expect(plain.frontThickness).toBe(plain.thickness);
    expect(differences(mixed,project,say).some(d=>d.fix==="stock")).toBe(false);
    expect(planCabinet({...mixed,lamFronts:true},false).error).toMatch(/already faced/);
  });
  it("subtracts a painted end exactly once, uses the full depth and preserves previous builds",()=>{
    const old=start("wall");
    const before=JSON.stringify(planCabinet(old,false));
    expect(withSheets(old,null)).toBe(old);
    const wall=withSheets({...old,endLeft:"laminate" as const},project);
    const p=planCabinet(wall,false);
    expect(p.error).toBeNull();
    const sides=p.parts.filter(p=>/^(Left|Right) side$/.test(p.name));
    expect(sides[0].copies[0].at[0]).toBeCloseTo(.0009,9);
    expect(sides[1].copies[0].at[0]+.018).toBeCloseTo(wall.width,9);
    expect(sides[0].blank[2]+.0009).toBeCloseTo(wall.height,9);
    expect(p.parts.flatMap(p=>p.bom??[]).filter(b=>b.item.includes(": side "))).toHaveLength(1);
    expect(JSON.stringify(planCabinet(old,false))).toBe(before);
  });
});
