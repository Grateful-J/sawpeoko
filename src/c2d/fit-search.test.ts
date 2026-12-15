// The fit search must not give up on a shape the bit plainly fits. From the owner's kitchen
// (2026-12-15): 16.2 x 19.5 mm pockets refused with a 1/4 in bit, by where they lay on the sheet.
import { describe, expect, it } from "vitest";
import { fitBit } from "./fit";
import type { Ring } from "./geometry";

const ring = (pts: [number, number][]): Ring[] => [{ pts, closed: true } as Ring];
const rectAt = (x: number, y: number, w: number, h: number) => ring([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
/** A repeatable run of numbers from 0 to 1 (mulberry32). */
const numbers = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("fitBit on ordinary pockets", () => {
  it("the pockets the owner's kitchen was refused for", () => {
    expect(fitBit(ring([[406.97785, 1193.9905], [406.97785, 1210.21875], [426.45965, 1210.21875], [426.45965, 1193.9905]]), 3.175)).toBe("fits");
    expect(fitBit(ring([[514.2103, 31.772], [514.2103, 15.54375], [533.6921, 15.54375], [533.6921, 31.772]]), 3.175)).toBe("fits");
  });
  it("any rectangle wider than the bit fits, wherever it lies; any narrower one does not", () => {
    const r = numbers(20261215);
    for (let i = 0; i < 4000; i++) {
      const [x, y, long] = [r() * 1200, r() * 1200, 10 + r() * 40];
      expect(fitBit(rectAt(x, y, 6.5 + r() * 30, long), 3.175)).toBe("fits");
      expect(fitBit(rectAt(x, y, 2 + r() * 4, long), 3.175)).toBe("no");
    }
  });
  it("a shape a hair under the bit's width is never said to fit", () => {
    const r = numbers(7);
    for (let i = 0; i < 300; i++) expect(fitBit(rectAt(r() * 1200, r() * 1200, 6.33 - r() * 0.002, 20), 3.175)).not.toBe("fits");
  });
});
