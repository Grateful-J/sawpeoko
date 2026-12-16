import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bow, eased, loft, normalOf, rounded, tube, turned, type Mesh, type V3 } from "../../plugins/cabinet-generator/drawn.js";
import { bowlShown } from "../../plugins/cabinet-generator/undermount.js";
import { sinkShown } from "../../plugins/cabinet-generator/sinkbase.js";
import { applyPreset, defaults, normalize } from "../../plugins/cabinet-generator/cabinet.js";
import { addAppliance } from "../../plugins/room-layout/appliances.js";
import { FRIDGE_STYLES, KINDS, type ApplianceKind } from "../../plugins/room-layout/appliancekinds.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { emptyRoom, type Run } from "../../plugins/room-layout/room.js";
import { solidProblem, volumeOf } from "./solids.testkit.js";

const IN = 0.0254;
type Shape = { name: string; positions: V3[]; faces: number[][][]; edge_flags?: [number, number, number][] };

/** The farthest any corner of a face is off the plane of its first three: the kernel takes flat faces only. */
function bent(m: Shape): number {
  let worst = 0;
  for (const f of m.faces) {
    const pts = f.flat().map((i) => m.positions[i]);
    const n = normalOf(f[0].map((i) => m.positions[i]));
    const len = Math.hypot(...n);
    // A sliver with no area is no face: the kernel then takes the whole thing as a loose mesh, not a solid.
    if (!(len / 2 > 1e-9)) return Infinity;
    for (const p of pts) worst = Math.max(worst, Math.abs(p.reduce((s, v, k) => s + (v - pts[0][k]) * n[k], 0)) / len);
  }
  return worst;
}
/** Edges drawn as lines: those no flag softens or hides. */
const lines = (m: Shape) => {
  const all = new Set<string>();
  for (const f of m.faces) for (const l of f) l.forEach((a, i) => all.add([a, l[(i + 1) % l.length]].sort((x, y) => x - y).join()));
  const off = new Set((m.edge_flags ?? []).map(([a, b]) => [a, b].sort((x, y) => x - y).join()));
  for (const e of off) expect(all.has(e), `${m.name}: a flag on an edge that is not there`).toBe(true);
  return all.size - off.size;
};
const good = (m: Shape) => {
  expect(solidProblem(m), m.name).toBeNull();
  expect(bent(m), m.name).toBeLessThan(1e-6);
};

describe("shapes that are drawn and never cut", () => {
  it("both plugins have the same file", () => {
    expect(readFileSync("plugins/room-layout/drawn.js", "utf8")).toBe(readFileSync("plugins/cabinet-generator/drawn.js", "utf8"));
    expect(readFileSync("plugins/room-layout/drawn.d.ts", "utf8")).toBe(readFileSync("plugins/cabinet-generator/drawn.d.ts", "utf8"));
  });

  it("a round is closed, flat faced, the right size, and has lines only round its ends", () => {
    const m = turned("post", [[1, 0], [1, 2]], 32);
    good(m);
    expect(volumeOf(m)).toBeCloseTo(2 * 16 * Math.sin(Math.PI / 16), 9);
    expect(lines(m)).toBe(64);
  });

  it("a loft turned inside out comes out the right way round", () => {
    const up = (z: number) => rounded(0, 2, 0, 1, 0.2).map(([x, y]): V3 => [x, y, z]);
    good(loft("a", [up(0), up(1)]));
    good(loft("b", [up(1), up(0)]));
    good(eased("c", [0, 2, 0, 1], 0, 0.5, 0.2, 0.1, (u, v, w) => [-u, v, w]));
  });

  it("an eased panel keeps its outline and has no line round its face", () => {
    const m = eased("door", [0, 24, 0, 30], 0, 1, 0.5, 0.25);
    good(m);
    const span = (k: number) => [Math.min(...m.positions.map((p) => p[k])), Math.max(...m.positions.map((p) => p[k]))];
    expect([0, 1, 2].map(span)).toEqual([[0, 24], [0, 30], [0, 1]]);
    // The lines left are the back's outline.
    expect(lines(m)).toBe(16);
    // Too small for its easing: still a solid.
    good(eased("strip", [0, 24, 0, 0.1], 0, 0.02, 0.5, 0.25));
  });

  it("a round pull is as long and stands out as far as asked, with its ends on the face", () => {
    for (const [len, out, r] of [[12, 1.5, 0.25], [5, 1, 0.3], [2, 0.6, 0.2]]) {
      const m = tube("pull", bow(len, out, r, 3 * r), r, (a, b, c) => [a, b, c], 16);
      good(m);
      const span = (k: number) => [Math.min(...m.positions.map((p) => p[k])), Math.max(...m.positions.map((p) => p[k]))];
      expect(span(0)).toEqual([expect.closeTo(-len / 2, 9), expect.closeTo(len / 2, 9)]);
      expect(span(1)).toEqual([expect.closeTo(0, 9), expect.closeTo(out, 9)]);
      expect(span(2)).toEqual([expect.closeTo(-r, 9), expect.closeTo(r, 9)]);
      expect(lines(m)).toBe(32);
    }
  });

  it("every sink drawn is flat faced, and its round corners are not lines", () => {
    const sinks = [
      ...(["kwu110-36", "kwu110-32", "rvg2080"] as const).map((bowl) => bowlShown(normalize({ ...applyPreset(defaults(false), "sink", false), width: 40 * IN, bowl }, false))),
      ...[[8, 8, 4], [30, 20, 12], [48, 24, 10]].map(([w, d, h]) => bowlShown(normalize({ ...applyPreset(defaults(false), "sink", false), width: 52 * IN, depth: 30 * IN, bowl: "other", bowlWide: w * IN, bowlDeep: d * IN, bowlHigh: h * IN, bowlBase: 36 * IN }, false))),
      ...(["k6489", "k6488", "k6487"] as const).map((apron) => sinkShown(normalize({ ...applyPreset(defaults(false), "farmhouse", false), apron }, false))),
    ];
    for (const parts of sinks) {
      expect(parts.length).toBeGreaterThan(2);
      for (const p of parts) {
        good(p.mesh);
        expect(p.mesh.edge_flags?.length).toBeGreaterThan(0);
      }
    }
  });

  it("every appliance drawn is flat faced on every wall, and no facet of a knob or a handle is a line", () => {
    for (const kind of Object.keys(KINDS) as ApplianceKind[])
      for (const style of kind === "refrigerator" ? FRIDGE_STYLES : [undefined])
        for (const wall of [0, 1, 2, 3]) {
          const room = emptyRoom(false);
          room.walls.pts = [[0, 0], [120 * IN, 0], [120 * IN, 120 * IN], [0, 120 * IN]];
          room.walls.closed = true;
          const run = KINDS[kind].run;
          room.runs = [{ id: "A", wall, from: 10 * IN, to: 110 * IN, kind: run, depth: (run === "wall" ? 12 : 24) * IN, height: 34.5 * IN, bottom: run === "wall" ? 54 * IN : 0 } as Run];
          const x = addAppliance(room, [], kind, "A", { at: 20 * IN });
          if (!("room" in x)) throw new Error(x.error);
          const parts = roomItems({ ...x.room, appliances: x.room.appliances!.map((a) => ({ ...a, ...(style ? { style } : {}) })) }, []).filter((i) => i.tag === "appliances") as (Shape & Partial<Mesh>)[];
          for (const p of parts) good(p);
          for (const p of parts.filter((q) => /knob|dial|handle(?! \w*grille)/.test(q.name) && !/pocket/.test(q.name))) expect(lines(p) % 2 === 0 && lines(p) <= 128, `${p.name}: ${lines(p)} lines`).toBe(true);
        }
  });
});
