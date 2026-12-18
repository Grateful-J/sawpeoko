// A ladder base's sleepers (row.js sleepers), where a filler stands between two cabinets. Found on 2026-12-12: in random rows 212 of
// 3,995 ladders had two sleepers in one place, whenever a filler was narrower than the ladder's stock (a 1 in filler on 2x4s), and the
// cut list had both. Positions are worked out by hand, in inches, for a 1 1/2 in thick 2x4.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize } from "../../plugins/cabinet-generator/cabinet.js";
import { BASE_LUMBER, baseDefaults, frameName, normalizeBase, IDENTITY, lumberDefaults, placeNext, planBase, sleepers, type Cab } from "../../plugins/cabinet-generator/row.js";
import { trimEnds } from "../../plugins/cabinet-generator/trim.js";

const IN = 0.0254;
const T = 1.5;
const at = (b: number, joints: number[], t = T, spacing = 100) => sleepers(0, b * IN, joints.map((j) => j * IN), t * IN, spacing * IN).map((x) => Math.round((x / IN) * 1e4) / 1e4);
/** The old rule: one centred under each joint, whatever the next one does. */
const old = (a: number, b: number, joints: number[], t: number, spacing: number) => {
  const xs = [a, b - t, ...joints.filter((j) => j - t / 2 >= a + t + 0.0005 && j + t / 2 <= b - t - 0.0005).map((j) => j - t / 2)].sort((p, q) => p - q);
  return xs.slice(1).reduce((out, x, i) => {
    const k = Math.ceil((x - xs[i]) / spacing - 1e-9);
    for (let m = 1; m < k; m++) out.push(xs[i] + ((x - xs[i]) * m) / k);
    return [...out, x];
  }, [xs[0]]);
};

describe("sleepers at a filler", () => {
  it("narrower than the stock: one wholly under each cabinet's side, the filler's width between them", () => {
    // Cabinets 0 to 30 and 31 to 61, a 1 in filler: 28.5 to 30 and 31 to 32.5.
    expect(at(61, [30, 31])).toEqual([0, 28.5, 31, 59.5]);
  });
  it("as wide as the stock or wider: each centred under its joint, as ever", () => {
    expect(at(61.5, [30, 31.5])).toEqual([0, 29.25, 30.75, 60]);
    expect(at(63, [30, 33])).toEqual([0, 29.25, 32.25, 61.5]);
  });
  it("two fillers side by side: one under each cabinet, none between them in the same place", () => {
    expect(at(62, [30, 31, 32])).toEqual([0, 28.5, 32, 60.5]);
    // A wider one, then a narrow one: the narrow one's pair would reach the wide one's sleeper, so all three joints share a pair.
    expect(at(64, [30, 32, 33])).toEqual([0, 28.5, 33, 62.5]);
  });
  it("joints within 3 mm of each other share one sleeper, centred under both", () => {
    expect(at(60.1, [30, 30.1])).toEqual([0, 29.3, 58.6]);
  });
  it("beside a ladder's end, the end's own sleeper is enough", () => {
    expect(at(40, [2.5, 3.5])).toEqual([0, 3.5, 38.5]);
  });
});

describe("over random ladders", () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  it("no two sleepers share a place, none are further apart than the spacing, and a ladder that had no clash is what it was", () => {
    let same = 0;
    let mended = 0;
    for (let n = 0; n < 5000; n++) {
      const t = [1.5, 23 / 32, 0.5][Math.floor(rnd() * 3)] * IN;
      const spacing = [12, 16, 24][Math.floor(rnd() * 3)] * IN;
      const joints: number[] = [];
      let x = 0;
      for (let k = 0; k < 4; k++) {
        x += (9 + rnd() * 27) * IN;
        joints.push(x);
        for (let f = rnd(); f < 0.5; f += 0.3) joints.push((x += (0.1 + rnd() * 3) * IN));
      }
      const b = x + 12 * IN;
      const xs = sleepers(0, b, joints, t, spacing);
      for (let i = 1; i < xs.length; i++) {
        expect(xs[i] - xs[i - 1]).toBeGreaterThan(t - 0.0006);
        expect(xs[i] - xs[i - 1]).toBeLessThan(spacing + 1e-9);
      }
      const was = old(0, b, joints, t, spacing);
      if (was.every((v, i) => i === 0 || v - was[i - 1] > t - 0.0005)) {
        expect(xs).toEqual(was);
        same++;
      } else mended++;
    }
    expect([same > 1000, mended > 500]).toEqual([true, true]);
  });
});

describe("refitting a named lumber ladder", () => {
  it("keeps the component label when there is no separate instance name", () => {
    expect(frameName({ name: null, label: "Base frame I1" })).toBe("Base frame I1");
    expect(frameName({ name: "Base frame G1 to G2", label: "Base frame 3" })).toBe("Base frame G1 to G2");
  });

  it.each([false, true])("keeps lumber when the saved settings are read and the frame is resized, metric=%s", metric => {
    const base = baseDefaults(metric);
    const saved = { ...base, ...lumberDefaults(metric) };
    expect(saved.stock).toBe("lumber");
    const row = [{ id: 1, name: "I1", world: IDENTITY, width: 13.75 * IN, height: 30 * IN, depth: 23.875 * IN }];
    const settings = normalizeBase(JSON.parse(JSON.stringify(saved)), metric);
    const p = planBase(row, settings);
    expect(p.error).toBeNull();
    expect(p.parts.every(part => part.material === BASE_LUMBER.name)).toBe(true);
    expect(p.parts.flatMap(part => part.copies)).toHaveLength(4);
    const short = planBase(row, { ...settings, thickness: 0 });
    expect(short.error).toMatch(/thickness/);
    expect(short.parts).toEqual([]);
    const explicit = normalizeBase({ ...saved, stock: "plywood" }, metric);
    expect(planBase(row, explicit, "Sheet").parts.every(part => part.material === "Sheet")).toBe(true);
  });
});

describe("a row on 2x4s with a 1 in filler in it", () => {
  it("plans each sleeper once, 1 1/2 in of wood to itself, and a dado for each in both rails", () => {
    const make = (id: number, filler: number): Cab => {
      const s = normalize({ ...applyPreset(defaults(false), "base", false), base: "none", width: 30 * IN, ...(filler ? { endRight: "filler", fillerRight: filler * IN } : {}) }, false);
      return { id, name: `Base ${id}`, width: s.width, depth: s.depth, height: s.height, ends: trimEnds(s), world: IDENTITY };
    };
    const first = make(1, 1);
    const second = make(2, 0);
    const row = [first, { ...second, world: placeNext(first, second, "right") }];
    for (const joints of ["butt", "dado"] as const) {
      const p = planBase(row, { ...baseDefaults(false), ...lumberDefaults(false), joints });
      expect(p.error).toBeNull();
      const xs = p.layout.ladders[0].sleepers.map((x) => x / IN);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(1.5 - 1e-6);
      const sleeperParts = p.parts.filter((q) => q.name === "Base sleeper");
      expect(sleeperParts.reduce((n, q) => n + q.copies.length, 0)).toBe(xs.length);
    }
  });
});
