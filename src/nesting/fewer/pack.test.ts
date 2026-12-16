// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fewerThan, fewest, fill, type Item, type Put } from "./pack";

const item = (id: number, w: number, h: number, turn = true): Item => ({ id, w, h, turn });
/** Largest first, each sheet filled in turn: a plain layout to start from. */
function start(items: Item[], W: number, H: number): Put[][] {
  let left = [...items].sort((a, b) => b.w * b.h - a.w * a.h);
  const out: Put[][] = [];
  while (left.length) {
    const f = fill(left, W, H, 0);
    out.push(f.puts);
    left = f.left;
  }
  return out;
}
/** Every part once, at its size, on the sheet, over no other. */
function sound(items: Item[], sheets: Put[][], W: number, H: number) {
  expect(sheets.flat().map((p) => p.id).sort((a, b) => a - b)).toEqual(items.map((i) => i.id).sort((a, b) => a - b));
  for (const s of sheets)
    for (const [k, p] of s.entries()) {
      const i = items.find((x) => x.id === p.id)!;
      expect([p.w, p.h]).toEqual(p.turned ? [i.h, i.w] : [i.w, i.h]);
      if (p.turned) expect(i.turn).toBe(true);
      expect(Math.min(p.x, p.y, W - p.x - p.w, H - p.y - p.h)).toBeGreaterThan(-1e-8);
      for (const q of s.slice(k + 1)) expect(Math.max(q.x - p.x - p.w, p.x - q.x - q.w, q.y - p.y - p.h, p.y - q.y - q.h)).toBeGreaterThan(-1e-8);
    }
}

describe("the fewest sheets the parts could need", () => {
  it("is their area over a sheet's, rounded up, and one for any part at all", () => {
    expect(fewest([], 10, 10)).toBe(0);
    expect(fewest([item(1, 1, 1)], 10, 10)).toBe(1);
    expect(fewest([item(1, 5, 10), item(2, 5, 10)], 10, 10)).toBe(1);
    expect(fewest([item(1, 5, 10), item(2, 5, 10), item(3, 1, 1)], 10, 10)).toBe(2);
  });
  it("sees that parts over half a sheet both ways cannot share one", () => {
    expect(fewest([1, 2, 3].map((i) => item(i, 5.1, 5.1)), 10, 10)).toBe(3);
    // Three a hair over half wide and a third tall go one above the other.
    expect(fewest([1, 2, 3].map((i) => item(i, 5.1, 10 / 3, false)), 10, 10)).toBe(1);
  });
  it("is never more than a layout that exists", () => {
    // Sheets cut up at random: each is a layout on exactly that many sheets.
    let s = 5;
    const R = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let job = 0; job < 200; job++) {
      const items: Item[] = [];
      const sheets = 1 + Math.floor(R() * 4);
      for (let k = 0; k < sheets; k++) {
        const cut = (w: number, h: number, deep: number) => {
          if (!deep || R() < 0.15) return void items.push(R() < 0.5 ? item(items.length, w, h) : item(items.length, h, w));
          const at = 0.1 + 0.8 * R();
          if (R() < 0.5) (cut(w * at, h, deep - 1), cut(w * (1 - at), h, deep - 1));
          else (cut(w, h * at, deep - 1), cut(w, h * (1 - at), deep - 1));
        };
        cut(47, 47, 3);
      }
      expect(fewest(items, 47, 47)).toBeLessThanOrEqual(sheets);
    }
  });
});

describe("the search", () => {
  // Cut from three full sheets, so three is possible; largest first takes four.
  const W = 12;
  const H = 12;
  const items = [
    [7, 12], [5, 7], [5, 5], // one sheet
    [8, 8], [4, 8], [12, 4], // another
    [6, 9], [6, 9], [6, 3], [6, 3], // and the last
  ].map(([w, h], i) => item(i, w, h));

  it("empties a sheet when that can be done, and keeps every part whole and apart", () => {
    const from = start(items, W, H);
    expect(from.length).toBe(4);
    const got = fewerThan(items, from, W, H)!;
    expect(got.length).toBe(3);
    sound(items, got, W, H);
  });
  it("gives the same layout every time", () => {
    expect(fewerThan(items, start(items, W, H), W, H)).toEqual(fewerThan(items, start(items, W, H), W, H));
  });
  it("says nothing when no sheet can be saved", () => {
    const big = [1, 2, 3].map((i) => item(i, 7, 7));
    expect(fewerThan(big, start(big, W, H), W, H)).toBeNull();
  });
  it("turns no part that has its grain to keep", () => {
    const grained = items.map((i) => ({ ...i, turn: false }));
    const got = fewerThan(grained, [...grained.map((i) => [{ id: i.id, x: 0, y: 0, w: i.w, h: i.h, turned: false }])], W, H)!;
    sound(grained, got, W, H);
    expect(got.flat().every((p) => !p.turned)).toBe(true);
  });
  it("stops when its tries run out", () => {
    expect(fewerThan(items, start(items, W, H), W, H, 0)).toBeNull();
  });
});
