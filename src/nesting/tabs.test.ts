// The tab placer on small sheets worked out by hand: where a tab may be, two parts on one slot,
// enough of them all round, the sheet's edge, and every refusal. Real cabinets are in
// tabs.wasm.test.ts, cut out on a grid.
import { describe, expect, it } from "vitest";
import { allEdges, type EdgeUses } from "./tabEdges";
import { placeTabs, type P2, type Tab, type TabPart, type TabSheet } from "./tabs";

const BIT = 8;
/** The gap the nesting leaves for an 8 mm bit: the bit and 1/16 in, up to the next 1/64 in. */
const GAP = 9.922;
const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const part = (tag: string, ring: P2[], uses: EdgeUses = allEdges("unknown")): TabPart => ({ tag, name: "Part", ring, uses });
const sheet = (parts: TabPart[], o: Partial<TabSheet> = {}): TabSheet => ({ width: 1219.2, height: 1219.2, thickness: 18.26, bit: BIT, parts, cuts: [], wood: 3, ...o });
const tabsOf = (s: TabSheet): Tab[] => {
  const r = placeTabs(s);
  if (!r.ok) throw new Error(r.why.join(" | "));
  return r.tabs;
};
const on = (tabs: Tab[], part: number) => tabs.filter((t) => t.part === part).map((t) => t.at);
const whyOf = (s: TabSheet) => {
  const r = placeTabs(s);
  return r.ok ? [] : r.why;
};

describe("one part with waste all round", () => {
  const ring = box(200, 200, 700, 500);
  const tabs = tabsOf(sheet([part("1", ring)]));

  it("gets four, on its outline, 50 mm or more from every corner, apart from each other", () => {
    expect(tabs).toHaveLength(4);
    for (const { at: [x, y], tight, to } of tabs) {
      const side = x === 200 || x === 900;
      expect(side || y === 200 || y === 700).toBe(true);
      const along = side ? [y - 200, 700 - y] : [x - 200, 900 - x];
      expect(Math.min(...along)).toBeGreaterThanOrEqual(50 - 1e-6);
      expect([tight, to]).toEqual([false, null]);
    }
  });

  it("has its middle inside them: tabs on every side of it, left, right, above and below", () => {
    expect(Math.min(...tabs.map((t) => t.at[0]))).toBeLessThan(550 - 140);
    expect(Math.max(...tabs.map((t) => t.at[0]))).toBeGreaterThan(550 + 140);
    expect(Math.min(...tabs.map((t) => t.at[1]))).toBeLessThan(450 - 100);
    expect(Math.max(...tabs.map((t) => t.at[1]))).toBeGreaterThan(450 + 100);
  });

  it("the same sheet gives the same tabs, whichever way round its outline is drawn", () => {
    expect(tabsOf(sheet([part("1", ring)]))).toEqual(tabs);
    const back = tabsOf(sheet([part("1", [...ring].reverse())]));
    expect(back).toHaveLength(4);
  });

  it("a long part has one at least every 2 ft; a thin sheet every 16 in", () => {
    const gaps = (o: Partial<TabSheet>) => {
      const xs = on(tabsOf(sheet([part("1", box(50, 300, 2100, 500))], { width: 2438.4, ...o })), 0).map((p) => p[0]).sort((a, b) => a - b);
      return Math.max(xs[0] - 50, 2150 - xs[xs.length - 1], ...xs.slice(1).map((x, i) => (x - xs[i]) / 2));
    };
    expect(gaps({})).toBeLessThanOrEqual(300 + 1e-6);
    expect(gaps({ thickness: 5.56, wood: 1.5 })).toBeLessThanOrEqual(200 + 1e-6);
  });

  it("a small part has four too, down to a 60 mm square with one in the middle of each side", () => {
    expect(tabsOf(sheet([part("1", box(300, 300, 200, 150))]))).toHaveLength(4);
    const tabs = tabsOf(sheet([part("1", box(300, 300, 60, 60))]));
    expect(new Set(tabs.map((t) => (t.at[0] === 300 ? "left" : t.at[0] === 360 ? "right" : t.at[1] === 300 ? "bottom" : "top"))).size).toBe(4);
    expect(tabs.every((t) => t.tight)).toBe(true);
  });
});

describe("two parts on one slot", () => {
  it("a tab there is on both, straight across from each other", () => {
    // One over the other, so near the sheet's other edges that only the slot between is left to choose from.
    const tabs = tabsOf(sheet([part("1", box(200, 200, 700, 300)), part("2", box(200, 500 + GAP, 700, 300))]));
    const across = tabs.filter((t) => t.to !== null);
    expect(across.length).toBeGreaterThan(0);
    for (const t of tabs.filter((x) => x.part === 0 && x.at[1] === 500)) expect(tabs.some((u) => u.part === 1 && u.at[1] === 500 + GAP && Math.abs(u.at[0] - t.at[0]) < 1e-6)).toBe(true);
    for (const t of tabs.filter((x) => x.part === 1 && x.at[1] === 500 + GAP)) expect(t.to).toBe(0);
  });

  it("is never where the neighbour's edge ends, or where a third part's cut crosses it", () => {
    // The neighbour above covers only x 200 to 420; a third starts at 420 + the gap.
    const tabs = tabsOf(sheet([part("1", box(200, 200, 700, 300)), part("2", box(200, 500 + GAP, 220, 300)), part("3", box(420 + GAP, 500 + GAP, 470, 300))]));
    for (const [x, y] of on(tabs, 0)) if (y === 500) expect(x <= 420 - 25 || x >= 420 + GAP + 25).toBe(true);
  });

  it("a wide gap holds each on its own", () => {
    const tabs = tabsOf(sheet([part("1", box(200, 100, 700, 300)), part("2", box(200, 500, 700, 300))]));
    expect(tabs.every((t) => t.to === null)).toBe(true);
  });
});

describe("the edges that show", () => {
  const side: EdgeUses = { left: "end", right: "end", top: "seen", bottom: "hidden" };

  it("a part that can be held without its seen edge is", () => {
    const tabs = tabsOf(sheet([part("1", box(200, 200, 876, 590), side)]));
    expect(tabs.map((t) => t.use)).not.toContain("seen");
    // Held on three sides, with the ends' tabs reaching toward the seen edge.
    expect(Math.max(...tabs.map((t) => t.at[1]))).toBeGreaterThan(495 + 100);
  });

  it("a 4 in strip too narrow for two tabs on its ends still keeps off its front when its ends do", () => {
    const tabs = tabsOf(sheet([part("1", box(200, 200, 585, 101.6), side)]));
    expect(tabs.map((t) => t.use)).not.toContain("seen");
    expect(tabs.some((t) => t.tight)).toBe(true);
  });

  it("a seen edge is used only when nothing else holds it, and marked", () => {
    // Its back edge and both ends are cut through beside the edge: only the front is left, and that is
    // not enough on its own, so the part is refused; with one end free it is held, and one is seen.
    const cuts = (right: boolean): TabSheet["cuts"] => [{ box: { x0: 200, y0: 195, x1: 900, y1: 203 }, depth: null }, { box: { x0: 195, y0: 200, x1: 203, y1: 700 }, depth: null }, ...(right ? [{ box: { x0: 897, y0: 200, x1: 905, y1: 700 }, depth: null }] : [])];
    const ring = box(200, 200, 700, 500);
    expect(whyOf(sheet([part("1", ring, side)], { cuts: cuts(true) }))[0]).toMatch(/^1 Part: no room for enough tabs/);
    expect(tabsOf(sheet([part("1", ring, side)], { cuts: cuts(false) })).filter((t) => t.use === "seen").length).toBeGreaterThan(0);
  });
});

describe("cuts beside the edge", () => {
  const ring = box(200, 200, 700, 500);
  const dado = (depth: number | null): TabSheet["cuts"] => [{ box: { x0: 195, y0: 200, x1: 203, y1: 700 }, depth }, { box: { x0: 895, y0: 200, x1: 905, y1: 700 }, depth }];
  const ends = (s: TabSheet) => tabsOf(s).filter((t) => t.at[0] === 200 || t.at[0] === 900).length;
  // The long edges seen, so that the ends are wanted.
  const uses: EdgeUses = { left: "hidden", right: "hidden", top: "seen", bottom: "seen" };

  it("a dado at the edge is tabbed under when the bearing still has 6 mm of edge, and not when it has less", () => {
    // 18.26 thick, a 3 mm tab: 15.26 mm from the top to the tab.
    expect(ends(sheet([part("1", ring, uses)], { cuts: dado(9.2) }))).toBe(4);
    expect(ends(sheet([part("1", ring, uses)], { cuts: dado(9.3) }))).toBe(0);
    expect(ends(sheet([part("1", ring, uses)], { cuts: dado(null) }))).toBe(0);
  });
});

describe("the sheet's edge", () => {
  it("a tab needs 4 mm of sheet beyond the bit: a part 12 mm in has it, one 11 mm in does not", () => {
    const at = (m: number) => tabsOf(sheet([part("1", box(m, 300, 600, 400), { left: "hidden", right: "seen", top: "seen", bottom: "seen" })])).filter((t) => t.at[0] === m).length;
    expect(at(12)).toBeGreaterThan(0);
    expect(at(11)).toBe(0);
  });

  it("parts filling a sheet, held only to each other, are refused: nothing joins them to its edge", () => {
    const w = (1219.2 - 2 * 10 - GAP) / 2;
    const why = whyOf(sheet([part("1", box(10, 10, w, 1199.2)), part("2", box(10 + w + GAP, 10, w, 1199.2))]));
    expect(why.length).toBeGreaterThan(0);
  });
});

describe("a part that cannot be held", () => {
  it("is refused by its tag when it is too small for any tab, and nothing else is said to be held", () => {
    expect(whyOf(sheet([part("7c", box(300, 300, 40, 40)), part("1", box(500, 500, 400, 400))]))).toEqual(["7c Part: no room for enough tabs clear of its corners, its cuts and the next part."]);
  });
});

describe("a round part", () => {
  const round = (cx: number, cy: number, r: number, n = 120): P2[] => Array.from({ length: n }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / n), cy + r * Math.sin((2 * Math.PI * k) / n)]);
  const [R, C] = [206, [400, 500]] as const;

  it("gets four or more on its rim, every way round its middle, none marked as near a corner", () => {
    for (const ring of [round(C[0], C[1], R), [...round(C[0], C[1], R)].reverse(), round(C[0], C[1], 12 * 12.7)]) {
      const r = Math.hypot(ring[0][0] - C[0], ring[0][1] - C[1]);
      const tabs = tabsOf(sheet([part("1", ring, allEdges("shows"))]));
      expect(tabs.length).toBeGreaterThanOrEqual(4);
      for (const t of tabs) expect([Math.hypot(t.at[0] - C[0], t.at[1] - C[1]), t.tight, t.to]).toEqual([expect.closeTo(r, 6), false, null]);
      // No gap round its middle of half a turn: it can neither turn nor tip.
      const a = tabs.map((t) => Math.atan2(t.at[1] - C[1], t.at[0] - C[0])).sort((x, y) => x - y);
      expect(Math.max(...a.map((x, i) => (i ? x - a[i - 1] : x + 2 * Math.PI - a[a.length - 1])))).toBeLessThan((150 * Math.PI) / 180);
    }
  });

  it("beside a straight part a bit's width away: no tab of one is in the other's way", () => {
    const ring = round(200 + R, 500, R);
    const tabs = tabsOf(sheet([part("1", ring, allEdges("shows")), part("2", box(200 + 2 * R + GAP, 300, 400, 400))]));
    for (const t of tabs) {
      const other = t.part ? Math.hypot(t.at[0] - 200 - R, t.at[1] - 500) - R : 200 + 2 * R + GAP - t.at[0];
      // Across the slot from each other, or clear of it.
      if (t.to !== null) expect(tabs.some((u) => u.part === t.to && Math.hypot(u.at[0] - t.at[0], u.at[1] - t.at[1]) < GAP + 0.1)).toBe(true);
      else expect(other).toBeGreaterThan(BIT + 4 - 0.5);
    }
    expect(on(tabs, 0).length).toBeGreaterThanOrEqual(4);
  });

  it("with a cut too deep all round its rim, or a neighbour on every side, it is refused by its tag", () => {
    const deep = { box: { x0: 0, y0: 0, x1: 1219, y1: 1219 }, depth: 12 };
    expect(whyOf(sheet([part("7", round(C[0], C[1], R), allEdges("shows"))], { cuts: [deep] }))).toEqual([expect.stringMatching(/^7 Part: no room for enough tabs/)]);
    expect(tabsOf(sheet([part("7", round(C[0], C[1], R), allEdges("shows"))], { cuts: [{ ...deep, depth: 9 }] })).length).toBeGreaterThanOrEqual(4);
  });

  it("a shape with corners is not round, however many it has", () => {
    // 24 sides of 54 mm: each is an edge of its own, its tab at the middle of it.
    const ring = round(C[0], C[1], R, 24);
    for (const t of tabsOf(sheet([part("1", ring)]))) expect(Math.hypot(t.at[0] - C[0], t.at[1] - C[1])).toBeLessThan(R - 0.5);
  });
});
