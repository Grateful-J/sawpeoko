// Room layout measures a cabinet with its laminate on (plugins/room-layout/laminated.js), from what the Cabinet generator says
// stands out past the wood (trim.js standOut). Checked against the sizes typed: wood plus laminate is the finished cabinet.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { applyPreset, defaults, normalize, PRESETS, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { between, sectionsOf } from "../../plugins/cabinet-generator/sections.js";
import { microFitted, microFloor, microShown } from "../../plugins/cabinet-generator/microwave.js";
import { spiceShown, spiceStyle } from "../../plugins/cabinet-generator/specialuppers.js";
import { frontProud, planCabinet, standOut, trimEnds } from "../../plugins/cabinet-generator/trim.js";
import { cabinetSaves } from "../../plugins/cabinet-generator/keep.js";
import { readLaminated, withLaminateOn } from "../../plugins/room-layout/laminated.js";
import { planLights, STRIPS } from "../../plugins/room-layout/lights.js";
import { emptyRoom, frameOnRun, membership, type Cab, type Room } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
const MM = 0.001;
const L = 0.9 * MM;
const U = 1.2 * MM;
type V3 = [number, number, number];
const ON = { lamName: "Test blue", lamThick: L, lamEdges: true, lamFronts: true, band: true, bandCount: 1, bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandPremill: 0 } as const;
const make = (preset: string, more: Partial<Sizes> = {}): Sizes => normalize({ ...applyPreset(defaults(false), preset as never, false), ...more }, false);
/** The box round the wood (or whatever `parts` are), as the model gives it. */
const hull = (parts: Part[]): { min: V3; max: V3 } => {
  const all = parts.flatMap((p) => p.copies.map((c) => [c.at, c.at.map((v, k) => v + p.blank[k])]));
  return { min: [0, 1, 2].map((k) => Math.min(...all.map((b) => b[0][k]))) as V3, max: [0, 1, 2].map((k) => Math.max(...all.map((b) => b[1][k]))) as V3 };
};

describe("room reads during a cabinet rebuild", () => {
  it("never fits the run to bare wood while the new id is waiting for its laminate settings", async () => {
    const edits = cabinetSaves();
    let finish = 0;
    let release!: () => void;
    const storage = new Promise<void>(resolve => { release = resolve; });
    const writing = edits.write(async () => { await storage; finish = .04; });
    const reading = edits.read(async () => 13.71 + finish);
    await Promise.resolve();
    release();
    await writing;
    expect(await reading).toBeCloseTo(13.75, 8);
  });

  it("rechecks a read spanning the change and does not leave readers stuck after a rejected batch", async () => {
    const edits = cabinetSaves();
    let width = 24;
    let ready!: () => void;
    let resume!: () => void;
    const started = new Promise<void>(resolve => { ready = resolve; });
    const hold = new Promise<void>(resolve => { resume = resolve; });
    const reading = edits.read(async () => {
      const old = width;
      ready();
      await hold;
      return old;
    });
    await started;
    await edits.write(async () => { width = 25; });
    resume();
    expect(await reading).toBe(25);
    await expect(edits.write(async () => { throw Error("locked"); })).rejects.toThrow("locked");
    expect(await edits.read(async () => width)).toBe(25);
  });
});

describe("how far a cabinet's laminate stands out past its wood", () => {
  it("with it on, every preset is exactly as wide, as tall and as far out as it was typed", () => {
    let checked = 0;
    for (const { id } of PRESETS)
      for (const [endLeft, endRight] of [["laminate", "none"], ["none", "laminate"], ["laminate", "laminate"]] as const) {
        const s = make(id, { ...ON, endLeft, endRight, lamUnder: "other", lamUnderName: "Test oak", lamUnderThick: U });
        const p = planCabinet(s, false);
        if (p.error) continue;
        const by = standOut(s)!;
        expect(by, id).toEqual([endLeft === "laminate" ? L : 0, endRight === "laminate" ? L : 0, s.base === "none" ? U : 0, frontProud(s) > 0 ? L : 0]);
        const b = withLaminateOn(hull(p.parts), by);
        expect(b.min[0], `${id} left`).toBeCloseTo(0, 9);
        expect(b.max[0], `${id} right`).toBeCloseTo(s.width, 9);
        expect(b.min[2], `${id} bottom`).toBeCloseTo(0, 9);
        expect(b.max[2], `${id} top`).toBeCloseTo(s.height, 9);
        if (frontProud(s) > 0) expect(b.min[1], `${id} front`).toBeCloseTo(-frontProud(s), 9);
        checked++;
      }
    expect(checked).toBeGreaterThan(20);
  });

  it("with laminated end panels, it reaches as far as the row makes room for", () => {
    let checked = 0;
    for (const id of ["base", "wall", "pantry"] as const) {
      const s = make(id, { ...ON, endLeft: "panel", endRight: "panel" });
      const p = planCabinet(s, false);
      expect(p.error, id).toBeNull();
      const b = withLaminateOn(hull(p.parts), standOut(s)!);
      // A panel: its wood, and a layer on each face.
      const panel = s.thickness + 2 * L;
      expect(b.min[0], `${id} left`).toBeCloseTo(-panel, 9);
      expect(b.max[0], `${id} right`).toBeCloseTo(s.width + panel, 9);
      expect(trimEnds(s).left.reduce((n, x) => n + x.width, 0)).toBeCloseTo(panel, 9);
      checked++;
    }
    expect(checked).toBe(3);
  });

  it("is nothing for a cabinet with none, and its box is left as it was", () => {
    for (const { id } of PRESETS) expect(standOut(make(id)), id).toBeNull();
    const box = { min: [0, 0, 0] as V3, max: [1, 1, 1] as V3 };
    expect(withLaminateOn(box, undefined)).toBe(box);
    // Edges alone are inside the size the wood is cut to leave; nothing stands out at the sides.
    expect(standOut(make("wall", { ...ON, lamFronts: undefined }))).toBeNull();
  });

  it("is read with suspicion: only an id and four thicknesses, none over 1/4 in", () => {
    const ok = [7, L, 0, U, L];
    const bad = [[7.5, L, 0, 0, 0], ["7", L, 0, 0, 0], [8, L, 0, 0], [8, -L, 0, 0, 0], [8, NaN, 0, 0, 0], [8, Infinity, 0, 0, 0], [8, 0.01, 0, 0, 0], [8, "1", 0, 0, 0], [9, 0, 0, 0, 0], null, 3, {}];
    expect([...readLaminated([ok, ...bad])]).toEqual([[7, [L, 0, U, L]]]);
    for (const raw of [null, undefined, {}, "x", 5]) expect(readLaminated(raw).size).toBe(0);
  });

  it("is asked for and offered by name in both plugins' manifests", () => {
    const read = (p: string) => JSON.parse(readFileSync(`plugins/${p}/plugin.json`, "utf8"));
    expect(read("room-layout").asks).toContainEqual({ plugin: read("cabinet-generator").id, request: "laminated" });
    expect(read("cabinet-generator").contributes.requests.map((r: { id: string }) => r.id)).toContain("laminated");
  });
});

/** 12 ft of wall, a 36 in counter, uppers from 55 1/2 in. */
function kitchen(): Room {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [144 * IN, 0], [144 * IN, 120 * IN], [0, 120 * IN]];
  r.walls.closed = true;
  r.walls.height = 96 * IN;
  r.runs = [
    { id: "A", wall: 0, from: 0, to: 144 * IN, kind: "base", depth: 24 * IN, height: 34.5 * IN, bottom: 0 },
    { id: "B", wall: 0, from: 0, to: 144 * IN, kind: "wall", depth: 12 * IN, height: 38 * IN, bottom: 55.5 * IN },
  ];
  return r;
}
/** An upper planned from its settings, hung on run B at `t` as Place hangs it: from its box with the laminate on. */
function hung(rm: Room, id: number, s: Sizes, t: number): Cab {
  const wood = hull(planCabinet(s, false).parts);
  const by = standOut(s) ?? undefined;
  const box = withLaminateOn(wood, by);
  return { id, name: `Cab ${id}`, ...box, world: frameOnRun(rm, rm.runs[1], box, t, rm.runs[1].bottom), ...(by ? { wood, under: by[2] } : {}) };
}

describe("uppers laminated underneath, in the room", () => {
  const W = 30 * IN;
  const upper = (more: Partial<Sizes>) => make("wall", { width: W, height: 38 * IN, depth: 12 * IN, ...more });
  const BTF = STRIPS["btf-ws2814"];

  it("hang with the laminate's face at the run's height, the wood one layer above it", () => {
    const rm = kitchen();
    const c = hung(rm, 2, upper({ ...ON, lamUnder: "same", endLeft: "laminate" }), 0);
    expect(c.world.translation[2] + c.min[2]).toBeCloseTo(55.5 * IN, 9);
    expect(c.world.translation[2] + c.wood!.min[2]).toBeCloseTo(55.5 * IN + L, 9);
    expect(c.world.translation[2] + c.max[2]).toBeCloseTo(93.5 * IN, 9);
    expect(c.max[0] - c.min[0]).toBeCloseTo(W, 9);
    expect(c.wood!.max[0] - c.wood!.min[0]).toBeCloseTo(W - L, 9);
  });

  it("are one lit length with their bare neighbours, measured from the laminate, the same strip as bare ones", () => {
    const rm = kitchen();
    const lam = { ...ON, lamUnder: "same" } as const;
    const cabs = (list: Partial<Sizes>[]) => list.map((m, k) => hung(rm, 2 + k, upper(m), W * k));
    const plan = (list: Partial<Sizes>[]) => planLights(rm, membership(rm, cabs(list)).byRun, { strip: BTF, driverAt: "" });
    const bare = plan([{}, {}, {}]);
    const all = plan([{ ...lam, endLeft: "laminate" }, lam, { ...lam, endRight: "laminate" }]);
    const mixed = plan([{}, { ...ON, lamUnder: "other", lamUnderName: "Test oak", lamUnderThick: U }, lam]);
    for (const p of [bare, all, mixed]) {
      expect(p.lit.map((l) => l.labels)).toEqual([["B1", "B2", "B3"]]);
      expect(p.lit[0].span).toBeCloseTo(90 * IN, 9);
      // 55 1/2 in less the counter: the run's 34 1/2 in and the top.
      expect(p.lit[0].overCounter).toBeCloseTo(55.5 * IN - 34.5 * IN - (rm.top.on ? rm.top.thickness : 0), 9);
      expect(p.buy).toEqual(bare.buy);
    }
    expect([bare, all, mixed].map((p) => p.lit[0].laminated)).toEqual([false, true, true]);
  });
});

describe("what is drawn inside a laminated cabinet", () => {
  it("a microwave stays in the middle of its box and on its shelf, by the sheet's thickness and not the one typed by hand", () => {
    const tall = { width: 28 * IN, depth: 23.25 * IN, sections: 3, sec1In: "shelves", sec1Count: 1, sec1High: 30.75 * IN, sec2In: "microwave", sec3In: "shelves", sec3Count: 2, sec1Front: "door", sec3Front: "door" } as const;
    const thick = 2 * MM;
    const s = make("pantry", { ...tall, ...ON, lamThick: thick, endLeft: "laminate", endLaminate: L });
    const fit = microFitted(s, sectionsOf, between(s), false) ?? s;
    const p = planCabinet(fit, false);
    expect(p.error).toBeNull();
    const shown = hull(microShown(fit, microFloor(fit, sectionsOf(fit), between(fit))));
    // The left side's inner face and the right side's: the frame is centred between them.
    const left = p.parts.find((x) => x.name === "Left side")!;
    const right = p.parts.find((x) => x.name === "Right side")!;
    expect(left.copies[0].at[0]).toBeCloseTo(thick, 9);
    expect((shown.min[0] + shown.max[0]) / 2).toBeCloseTo((left.copies[0].at[0] + left.blank[0] + right.copies[0].at[0]) / 2, 9);
  });

  it("a spice rack is lifted with the wood it stands on, whichever way it is made", () => {
    const rack = applyPreset(defaults(false), "spice", false);
    for (const style of ["pullout", "door", "angled", "rail", "twin"] as const) {
      const s = { ...spiceStyle(rack, style, false), depth: 12 * IN, width: 13.75 * IN };
      const under = { ...s, ...ON, lamUnder: "same" as const };
      const [a, b] = [hull(spiceShown(s)), hull(spiceShown(under))];
      expect(b.min[2] - a.min[2], style).toBeCloseTo(L, 9);
      expect(b.min[0], style).toBeCloseTo(a.min[0], 9);
    }
  });
});
