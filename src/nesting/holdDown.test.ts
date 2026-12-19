// Where screws may go on small sheets worked out by hand: over the slats, clear of the cuts.
import { describe, expect, it } from "vitest";
import { bedOf } from "../cam/bed";
import { placeScrews, slatLines, type P2, type ScrewSheet } from "./holdDown";

const bed = (first = 50) => {
  const r = bedOf(first, first + 11 * 102.6);
  if (!r.ok) throw new Error(r.why);
  return r.bed;
};
const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const sheet = (cuts: P2[][], o: Partial<ScrewSheet> = {}): ScrewSheet => ({ width: 1219.2, height: 1219.2, cuts, bit: 8, bed: bed(), ...o });

it("keeps to the slats: 23.8 to 39.3 mm from a track's middle, which is 12 mm or more from the slat's bolts", () => {
  for (const x of slatLines(bed(), 1219.2)) {
    const off = (x - 50) % 102.6;
    const track = Math.min(off, 102.6 - off);
    expect(track).toBeGreaterThanOrEqual(23.8 - 1e-6);
    expect(51.3 - track).toBeGreaterThanOrEqual(12 - 1e-6);
    // Never left of the first track measured or right of the last: nobody said what is there.
    expect(x).toBeGreaterThan(50);
    expect(x).toBeLessThan(50 + 11 * 102.6);
  }
});

describe("a sheet with one part in its far left corner", () => {
  // Waste 200 mm wide along the right and 150 mm along the near edge.
  const part = box(12.7, 150, 1000, 1056.5);
  const { at, loose } = placeScrews(sheet([part]));

  it("gets screws along both strips, apart from each other, and none near the part", () => {
    expect(at.length).toBeGreaterThanOrEqual(6);
    for (const [i, p] of at.entries()) {
      // Outside the part by the 8 mm bit, half an 11.2 mm head and 3 mm.
      expect(p[0] >= 1012.7 + 16.6 || p[1] <= 150 - 16.6).toBe(true);
      expect(Math.min(p[0], p[1], 1219.2 - p[0], 1219.2 - p[1])).toBeGreaterThanOrEqual(19);
      for (const q of at.slice(i + 1)) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThanOrEqual(250);
    }
  });

  it("says which corner no screw holds", () => expect(loose).toEqual(["far left"]));
  it("gives the same places every time", () => expect(placeScrews(sheet([part]))).toEqual({ at, loose }));
});

it("a wider bit needs more room: a strip that takes a screw beside a 1/4 in bit takes none beside a 10 mm one", () => {
  // The near strip is 35 mm: 19 from the sheet's edge leaves 16 to the line.
  const full = box(12.7, 35, 1193.8, 1171.5);
  expect(placeScrews(sheet([full], { bit: 6.35 })).at.length).toBeGreaterThan(0);
  expect(placeScrews(sheet([full], { bit: 10 }))).toEqual({ at: [], loose: ["near left", "near right", "far left", "far right"] });
});

it("a hole in a part is not waste: nothing goes inside an outline, not even in its opening", () => {
  expect(placeScrews(sheet([box(12.7, 12.7, 1193.8, 1193.8), box(300, 300, 600, 600)])).at).toEqual([]);
});

it("a small patch of waste gets more than one screw, 120 mm apart or more", () => {
  const cuts = [box(12.7, 12.7, 1193.8, 900), box(12.7, 930, 800, 276.5)];
  const { at } = placeScrews(sheet(cuts));
  expect(at.length).toBeGreaterThanOrEqual(2);
  expect(at.every((p) => p[0] > 812.7 && p[1] > 912.7)).toBe(true);
  for (const [i, p] of at.entries()) for (const q of at.slice(i + 1)) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThanOrEqual(120);
});
