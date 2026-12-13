// Drawn pulls (plugins/cabinet-generator/handles.js, pullstyle.js): each one sits on the holes drilled for it, measured back off
// the finished solids; each place of the project takes its own; and a cabinet or project from before is what it was.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, PRESETS, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { gripParts, HANDLE } from "../../plugins/cabinet-generator/handles.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { audit } from "../../plugins/cabinet-generator/mesh.js";
import { startedOver } from "../../plugins/cabinet-generator/overrowplan.js";
import { heightKind, readPulls as pluginRead } from "../../plugins/cabinet-generator/project.js";
import { DRAWER_LOOKS, PLACES, readStyle, styleOf, type Look, type PullStyle } from "../../plugins/cabinet-generator/pullstyle.js";
import { pullPatch, pullsDiffer } from "../../plugins/cabinet-generator/pulls.js";
import { readPulls, startPulls, type ProjectPulls } from "../cam/project";

type V3 = [number, number, number];
const MM = 0.001;
const IN = 0.0254;
const sized = (o: object, metric: boolean) => normalize(o as Partial<Sizes> & Record<string, unknown>, metric);
const preset = (id: string, metric = false) => sized(applyPreset(defaults(metric), id, metric), metric);
const everywhere = (look: Look, metric = false): ProjectPulls => {
  const p = startPulls(metric);
  const door = look === "cup" ? "bar" : look;
  return { ...p, style: { finish: "champagne", upperDoor: door, lowerDoor: door, upperDrawer: look, lowerDrawer: look } };
};
const take = (s: Sizes, p: ProjectPulls, metric = false) => sized({ ...s, ...pullPatch(s, p) }, metric);
const mean = (pts: V3[], k: number) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length;
/** Every screw has a hole of its own within a hundredth of a millimetre, and none is left over. */
const matched = (at: V3[], holes: V3[], why: string) => {
  expect(at.length, why).toBe(holes.length);
  const near = at.map((p) => holes.findIndex((h) => Math.hypot(h[0] - p[0], h[2] - p[2]) < 1e-5));
  expect(near, why).not.toContain(-1);
  expect(new Set(near).size, why).toBe(holes.length);
};

/** Where each hole through a front's show face is in the cabinet: the middle of its ring. */
const drilled = (parts: Part[]): V3[] =>
  parts.filter((p) => /door$|^Drawer front$/i.test(p.name)).flatMap((part) =>
    part.copies.flatMap((c) =>
      part.mesh.faces.flatMap((f) => f.slice(1)).map((ring) => ring.map((i) => part.mesh.positions[i] as V3)).filter((pts) => pts.every((p) => Math.abs(p[1]) < 1e-7))
        .map((pts): V3 => [0, 1, 2].map((k) => mean(pts, k) + c.at[k]) as V3)));

/** Where each drawn pull's screws go: the middle of each foot it stands on the front with (a cup: its ends and its lower edge). */
const screws = (parts: Part[], look: Look, spacing: (p: Part) => number): V3[] =>
  parts.flatMap((part) =>
    part.copies.flatMap((c) => {
      const back = Math.max(...part.mesh.positions.map((p) => p[1]));
      const feet = part.mesh.positions.filter((p) => back - p[1] < 1e-7).map((p) => p.map((v, k) => v + c.at[k]) as V3);
      const upright = part.blank[2] > part.blank[0];
      const along = upright ? 2 : 0;
      if (look === "knob") return [[mean(feet, 0), feet[0][1], mean(feet, 2)] as V3];
      const mid = (Math.min(...feet.map((p) => p[along])) + Math.max(...feet.map((p) => p[along]))) / 2;
      if (look === "cup") return [-1, 1].map((side): V3 => [mid + (side * spacing(part)) / 2, feet[0][1], Math.min(...feet.map((p) => p[2])) + 20 * MM]);
      return [feet.filter((p) => p[along] < mid), feet.filter((p) => p[along] > mid)].map((f): V3 => [(Math.min(...f.map((p) => p[0])) + Math.max(...f.map((p) => p[0]))) / 2, f[0][1], (Math.min(...f.map((p) => p[2])) + Math.max(...f.map((p) => p[2]))) / 2]);
    }));

describe("a drawn pull", () => {
  for (const metric of [false, true])
    for (const look of DRAWER_LOOKS)
      it(`${look}, ${metric ? "metric" : "inch"}: on every starting cabinet its screws are where the holes are, it is a closed solid, and it is never cut`, () => {
        let seen = 0;
        for (const { id } of PRESETS) {
          const s = take(preset(id, metric), everywhere(look, metric), metric);
          const p = plan(s, metric);
          expect(p.error, id).toBeNull();
          const parts = gripParts(p.grips ?? []);
          for (const part of parts) {
            expect(part).toMatchObject({ name: HANDLE, bought: true });
            expect(audit(part.mesh).problems, id).toEqual([]);
            // It stands out from the front, its back on the face.
            for (const c of part.copies) expect(c.at[1] + part.blank[1], id).toBeCloseTo(Math.min(...p.parts.filter((x) => /door$|^Drawer front$/i.test(x.name)).flatMap((x) => x.copies.map((k) => k.at[1]))), 6);
          }
          const doors = parts.filter((x) => look === "cup" && x.blank[1] > 30 * MM), drawers = parts.filter((x) => !doors.includes(x));
          const at = [...screws(doors, "bar", () => 0), ...screws(drawers, look, () => s.pullSpacing)];
          matched(at, drilled(p.parts), id);
          seen += at.length;
        }
        expect(seen).toBeGreaterThan(20);
      });

  it("changes no part and no hole: a bar is the same cut as holes only", () => {
    for (const { id } of PRESETS) {
      const [bar, holes] = (["bar", "holes"] as const).map((k) => {
        const p = everywhere("bar");
        return plan(take(preset(id), { ...p, style: Object.fromEntries([["finish", "champagne"], ...PLACES.map((x) => [x, k])]) as unknown as PullStyle }), false);
      });
      const cut = (q: typeof bar) => JSON.stringify([q.parts.map(({ bom: _bom, ...x }) => x), q.rows]);
      expect(cut(bar), id).toBe(cut(holes));
      expect(holes.grips, id).toBeUndefined();
    }
  });

  it("moves with the front's holes on two pulls, level pulls, laminate and an inset front", () => {
    const mixed = take(preset("mixed"), everywhere("bar"));
    for (const over of [{ drawerTwoAt: 20 * IN }, { doorPull: "horizontal" }, { front: "inset" }, { band: true, bandCount: 1, band1Size: "custom", band1Thick: 0.9 * MM, band1Name: "Laminate", bandFronts: "1", bandCarcass: "1", bandShelves: "1" }, { width: 33.3 * IN, gap: 4 * MM }, { drawerPull: "top" }, { doors: "one", width: 18 * IN, hingeSide: "right" }]) {
      const s = sized({ ...mixed, ...over }, false);
      const p = plan(s, false);
      expect(p.error, JSON.stringify(over)).toBeNull();
      matched(screws(gripParts(p.grips!), "bar", () => 0), drilled(p.parts), JSON.stringify(over));
    }
  });

  it("a round one's facets are one surface: only its real edges are lines", () => {
    // Every edge between two facets of the round has no line; a bar has none to hide.
    for (const [look, soft] of [["bar", 0], ["arch", 18], ["cup", 10]] as [Look, number][]) {
      const part = gripParts(plan(take(preset("drawers"), everywhere(look)), false).grips!)[0];
      expect((part.mesh.edge_flags ?? []).length, look).toBe(soft);
    }
    const knob = gripParts(plan(take(preset("drawers"), everywhere("knob")), false).grips!)[0];
    const flags = knob.mesh.edge_flags ?? [];
    // 16 round: every edge up its sides, four rings of them.
    for (const [a, b] of flags.filter(([a, b]) => Math.abs(a - b) === 16)) expect(Math.floor(a / 16)).not.toBe(Math.floor(b / 16));
    expect(flags.filter(([a, b]) => Math.abs(a - b) === 16)).toHaveLength(4 * 16);
  });

  it("a knob has one hole and one screw; the shopping list names the style and finish", () => {
    const p = plan(take(preset("mixed"), { ...everywhere("knob"), style: { ...everywhere("knob").style!, finish: "black" } }), false);
    const bom = p.parts.flatMap((x) => x.bom ?? []).filter((b) => /^Pull/.test(b.item));
    const sum = (re: RegExp) => bom.filter((b) => re.test(b.item)).reduce((n, b) => n + b.qty, 0);
    expect(sum(/^Pull, knob, matte black$/)).toBeGreaterThan(0);
    expect(sum(/^Pull screw/)).toBe(sum(/^Pull, knob/));
    expect(p.rows.flat().join(" ")).toContain("Knob, 1 hole");
    expect(plan(take(preset("mixed"), everywhere("arch")), false).parts.flatMap((x) => x.bom ?? []).map((b) => b.item).join(" ")).toContain("Pull, arch, champagne bronze, 76.2 mm (3.000 in) hole centres");
  });
});

describe("the project's four places", () => {
  const pulls: ProjectPulls = { ...startPulls(false), style: { finish: "nickel", upperDoor: "knob", upperDrawer: "arch", lowerDoor: "bar", lowerDrawer: "cup" }, upperDrawer: { ...startPulls(false).drawer, spacing: 5 * IN } };

  it("a wall cabinet takes the upper ones; base and tall the lower ones", () => {
    const got = (id: string) => take(preset(id), pulls);
    expect(got("wall")).toMatchObject({ doorLook: "knob", pullFinish: "nickel" });
    expect(got("mixed")).toMatchObject({ doorLook: "bar", drawerLook: "cup", pullSpacing: pulls.drawer.spacing });
    expect(got("tall")).toMatchObject({ doorLook: "bar" });
    const upper = sized({ ...preset("wall"), layout: "mixed", drawers: 1, height: 36 * IN }, false);
    expect(heightKind(upper)).toBe("wall");
    expect(take(upper, pulls)).toMatchObject({ doorLook: "knob", drawerLook: "arch", pullSpacing: 5 * IN });
  });

  it("one place an edge pull, the rest on the face: each gets its own", () => {
    const goldenwarm = { edgeSetback: 0.009, edgeDepth: 0.011, edgeDiameter: 0.0025 };
    const s = take(preset("mixed"), { ...pulls, goldenwarm, style: { ...pulls.style!, lowerDrawer: "edge" } });
    expect(s).toMatchObject({ doorPull: "vertical", doorLook: "bar", drawerPull: "goldenwarm", ...goldenwarm });
    const p = plan(s, false);
    expect(p.error).toBeNull();
    expect(new Set(gripParts(p.grips!).map((x) => x.name)).size).toBe(2);
  });

  it("a cabinet on the project's pulls is not listed, one off them is, and one with its own never is", () => {
    for (const { id } of PRESETS) expect(pullsDiffer(take(preset(id), pulls), pulls), id).toBeNull();
    const s = take(preset("mixed"), pulls);
    expect(pullsDiffer({ ...s, doorLook: "arch" }, pulls)).toBe("door pulls not the project's");
    expect(pullsDiffer({ ...s, pullFinish: "black" }, pulls)).toBe("the finish not the project's");
    expect(pullsDiffer({ ...s, doorLook: "arch", pullFinish: "black", ownPulls: true }, pulls)).toBeNull();
  });

  it("an upper made over a row takes the upper ones, also from a panel whose own cabinet has its own", () => {
    const draft = { ...preset("mixed"), doorLook: "arch" as const, pullFinish: "black" as const, ownPulls: true };
    const over = startedOver(draft, "wall", { v: 1, stocks: [], base: "toekick", facing: null, box: null, back: null, pulls } as never, false, "Wall 1", 0.6, null);
    expect(over).toMatchObject({ doorLook: "knob", pullFinish: "nickel", ownPulls: false });
  });

  it("a farmhouse sink's pulls stay clear of its front stretcher; a tall door is pulled 30 in up, doors over each other near where they meet", () => {
    const farm = preset("farmhouse");
    expect(farm.doorPullEnd).toBeGreaterThan(pulls.base.end);
    expect(take(farm, pulls).doorPullEnd).toBe(farm.doorPullEnd);
    expect(plan(take(farm, pulls), false).error).toBeNull();
    expect(take(preset("tall"), pulls).doorPullEnd).toBe(30 * IN);
    expect(take(preset("microwave"), pulls).doorPullEnd).toBe(pulls.base.end);
  });

  it("a style is read whole or not at all, the same by the generator and by Project setup", () => {
    expect(readPulls(pulls)).toEqual(pulls);
    expect(pluginRead(pulls)).toEqual(readPulls(pulls));
    for (const bad of [{ finish: "gold" }, { upperDoor: "cup" }, { lowerDrawer: "edge" }, { lowerDoor: 3 }, { upperDrawer: "<b>" }]) {
      const raw = { ...pulls, style: { ...pulls.style, ...bad } };
      expect(readPulls(raw), JSON.stringify(bad)).toBeNull();
      expect(pluginRead(raw), JSON.stringify(bad)).toBeNull();
    }
    expect(readStyle(null, false)).toBeNull();
    expect(readPulls({ ...pulls, upperDrawer: { type: "center" } })).toBeNull();
  });
});

describe("what was there before", () => {
  const { style: _style, ...before } = startPulls(false);

  it("a project saved before the styles gives a cabinet the same settings, and draws nothing new", () => {
    expect(styleOf(before)).toEqual({ finish: "champagne", upperDoor: "holes", upperDrawer: "holes", lowerDoor: "holes", lowerDrawer: "holes" });
    for (const { id } of PRESETS) {
      const patch = pullPatch(preset(id), before);
      for (const k of ["doorLook", "drawerLook", "pullFinish", "ownPulls"]) expect(patch, id).not.toHaveProperty(k);
      const p = plan(take(preset(id), before), false);
      if (!p.error) expect(p.grips, id).toBeUndefined();
    }
  });

  it("a cabinet that has no drawn pulls stores nothing about them; one that has keeps them", () => {
    for (const metric of [false, true])
      for (const { id } of PRESETS) {
        const kept = JSON.stringify(pack(preset(id, metric), metric));
        for (const k of ["doorLook", "drawerLook", "pullFinish", "ownPulls"]) expect(kept, id).not.toContain(k);
      }
    const s = sized({ ...take(preset("mixed"), everywhere("cup")), pullFinish: "black", ownPulls: true }, false);
    expect(unpack(pack(s, false), false)).toMatchObject({ doorLook: "bar", drawerLook: "cup", pullFinish: "black", ownPulls: true });
  });
});
