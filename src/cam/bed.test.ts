// @vitest-environment jsdom
// Where the T-tracks are: two measurements that must agree with the maker's spacing, or no bed.
import { afterEach, expect, it } from "vitest";
import { bedOf, loadBed, readBed, saveBed, NO_BED } from "./bed";

afterEach(() => localStorage.clear());
const why = (a: number | null, b: number | null) => {
  const r = bedOf(a, b);
  return r.ok ? null : r.why;
};

it("takes two tracks a whole number of the maker's spaces apart, and works the spacing out from them", () => {
  // 11 spaces of 102.6 mm; then the same read 4 mm long, as a rounded tape gives it.
  expect(bedOf(50, 1178.6)).toEqual({ ok: true, bed: { first: 50, last: 1178.6, pitch: expect.closeTo(102.6, 6) } });
  expect(bedOf(50, 1182.6)).toEqual({ ok: true, bed: { first: 50, last: 1182.6, pitch: expect.closeTo(102.9636, 3) } });
});

it("refuses what cannot be right: nothing typed, a first track too far in, a pair that is off", () => {
  expect(why(null, 1178.6)).toMatch(/first and the last/);
  expect(why(50, null)).toMatch(/first and the last/);
  expect(why(NaN, 1178.6)).toMatch(/first and the last/);
  expect(why(152.6, 1178.6)).toMatch(/0 to 4.04 in/);
  expect(why(50, 50)).toMatch(/right of the first/);
  // Read at the last track's edge, not its middle, on a bed two spaces wide; and inches typed as mm.
  expect(why(50, 50 + 2 * 102.6 + 13.8)).toMatch(/whole number/);
  expect(why(1.97, 46.4)).not.toBeNull();
});

it("is off until it is measured, and junk or a pair that does not agree turns it off", () => {
  expect(loadBed()).toEqual(NO_BED);
  expect(saveBed({ on: true, first: 50, last: 1178.6 })).toBe(true);
  expect(loadBed()).toEqual({ on: true, first: 50, last: 1178.6 });
  expect(readBed({ on: true, first: 50, last: 900 })).toEqual({ on: false, first: 50, last: 900 });
  expect(readBed({ on: "yes", first: "50", last: -1 })).toEqual(NO_BED);
  localStorage.setItem("sawhorse.cam.bed", "{broken");
  expect(loadBed()).toEqual(NO_BED);
});
