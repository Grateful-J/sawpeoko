import { describe, expect, it } from "vitest";
import { BAYS, IN, PRESETS, SLIDES, START, moved, spots, type Design, type Slides } from "./bench";
import type { CutPart, WoodPlan } from "./drawers";
import { cabinetBox, fitted, frac, review, type Cabinet } from "./review";

type V = [number, number, number];
interface Solid { name: string; drawer?: string; at: V; size: V; cuts: { min: V; max: V }[] }
const inch = (v: readonly number[]) => v.map((q) => q / IN) as V;

/** Shared volume, cubic inches, of two blanks with their cuts (every cut here is a box). */
function shared(a: Solid, b: Solid): number {
  const K = [0, 1, 2] as const, lo = K.map((k) => Math.max(a.at[k], b.at[k])), hi = K.map((k) => Math.min(a.at[k] + a.size[k], b.at[k] + b.size[k]));
  if (hi.some((v, k) => v - lo[k] < 1e-5)) return 0;
  const cuts = [a, b].flatMap((s) => s.cuts.map((c) => ({ min: c.min.map((v, k) => v + s.at[k]), max: c.max.map((v, k) => v + s.at[k]) })));
  const g = K.map((k) => [...new Set([lo[k], hi[k], ...cuts.flatMap((c) => [c.min[k], c.max[k]]).filter((v) => v > lo[k] && v < hi[k])].map((x) => Math.round(x * 1e6) / 1e6))].sort((p, q) => p - q));
  let v = 0;
  for (let x = 1; x < g[0].length; x++) for (let y = 1; y < g[1].length; y++) for (let z = 1; z < g[2].length; z++) {
    const i = [x, y, z], c = i.map((n, k) => (g[k][n] + g[k][n - 1]) / 2);
    if (!cuts.some((q) => c.every((m, k) => m > q.min[k] && m < q.max[k]))) v += i.reduce((n, j, k) => n * (g[k][j] - g[k][j - 1]), 1);
  }
  return v;
}
/** A cabinet's parts with its drawers pulled `out`, and its stop pins (square here: a little more than the dowel). */
function solids(c: Cabinet, w: WoodPlan, out: number): Solid[] {
  const all: Solid[] = c.parts.flatMap((p) => p.copies.map((q) => ({ name: q.name ?? p.name, drawer: /^Drawer (\d+)/.exec(q.name ?? "")?.[1], at: inch(q.at), size: inch(p.blank), cuts: ((p as CutPart).cuts ?? []).map((k) => ({ min: inch(k.min), max: inch(k.max) })) })));
  const peg = 3 / 8;
  for (const s of all.filter((q) => q.drawer && / (left|right)$/.test(q.name)))
    all.push({ name: `${s.name} pin`, drawer: s.drawer, at: [s.name.endsWith("left") ? s.at[0] - w.peg.reach : s.at[0] + s.size[0], w.peg.y - peg / 2, w.rooms[Number(s.drawer) - 1].pegZ - peg / 2], size: [w.peg.reach, peg, peg], cuts: [] });
  return all.map((s) => (s.drawer ? { ...s, at: [s.at[0], s.at[1] - out, s.at[2]] } : s));
}
const clashes = (all: Solid[]) => all.flatMap((a, i) => all.slice(i + 1).filter((b) => shared(a, b) > 1e-4).map((b) => `${a.name} and ${b.name}`));

const layouts = Object.entries(PRESETS).flatMap(([name, bays]) => spots(START).flatMap((s) => (Object.keys(SLIDES) as Slides[]).map((slides): [string, Design] => [`${name}, E-stop ${s.id}, ${slides}`, fitted({ ...START, slides, bays: structuredClone(bays), gear: { ...START.gear, estop: s.at } })])));

describe("every layout that passes", () => {
  const good = layouts.filter(([, d]) => review(d).ok);
  it("is most of them", () => expect(good.length).toBeGreaterThan(layouts.length / 2));

  it.each(good)("%s: its drawers slide shut to open with nothing in the way, and the pins stop them", (_, d) => {
    const r = review(d);
    for (const id of BAYS) {
      const c = r.cabs[id];
      if (!c) continue;
      expect(c.error).toBeNull();
      if (!c.wood) continue;
      for (const out of [0, c.wood.travel / 2, c.wood.travel]) expect(clashes(solids(c, c.wood, out)), `${id}, ${out} out`).toEqual([]);
      expect(clashes(solids(c, c.wood, c.wood.travel + 1)).some((t) => t.includes("pin"))).toBe(true);
    }
  });

  it.each(good)("%s: no cabinet is where the E-stop, the hand or the light switch is", (_, d) => {
    const r = review(d), L = r.L, s = L.stop, [a, b] = [s.dir > 0 ? s.box.x0 : s.tip - d.hand, s.dir > 0 ? s.tip + d.hand : s.box.x1];
    for (const id of BAYS) {
      const c = r.cabs[id];
      if (!c) continue;
      const q = cabinetBox(d, L, id), h = c.sizes.height / IN;
      if (Math.min(q.x1, b) - Math.max(q.x0, a) > 0.11 && s.box.y0 < q.y1) expect(h, id).toBeLessThan(s.up - d.facts.stopHigh / 2);
      if (id === "left" && q.x1 > L.studs[0] - d.facts.switchOver) expect(h).toBeLessThanOrEqual(L.opening - d.facts.switchDown);
    }
  });
});

describe("the checks", () => {
  const stops = (d: Design) => review(d).checks.filter((c) => c.level === "stop").map((c) => c.text).join(" ");
  it("pass the starting table", () => {
    const r = review(START);
    expect(stops(START)).toBe("");
    expect(r.drawers).toHaveLength(3);
    expect(r.weight.total).toBeGreaterThan(600);
  });
  it("never let the E-stop out front, past the rails, or out of reach", () => {
    expect(stops(moved(START, "estop", { x: 45, y: 2 }))).toContain("out front");
    expect(stops(moved(START, "estop", { x: 64, y: 20 }))).toContain("past the rails");
    expect(stops(moved(START, "estop", { x: 40, y: 34 }))).toContain("too far");
  });
  it("stop when a cable of the machine's own is too short, wherever its box was dragged", () => {
    const open: Design = { ...START, bays: { ...START.bays, left: { kind: "open", count: 0, topFront: 0 } } };
    expect(review(moved(START, "estop", { x: 5, y: 6 })).checks[0]).toMatchObject({ level: "stop", text: expect.stringContaining("E-stop cable will not reach. Pulled straight, with 4 in of slack at each plug") });
    expect(stops(moved(open, "vfd", { x: 8, y: 6 }))).toContain("spindle cable will not reach");
    expect(stops(moved(START, "controller", { x: 54, y: 30 }))).toMatch(/limit switch wires will not reach/i);
  });
  it("only warn of a short one that can be bought longer, and ask for a length nobody published", () => {
    const r = review(START);
    expect(r.reach.find((q) => q.id === "usb")!.state).toBe("short");
    expect(r.ok).toBe(true);
    expect(r.checks.some((c) => c.level === "todo" && c.text.includes("nobody has published"))).toBe(true);
  });
  it("stop a box standing in a cabinet or on the other box", () => {
    expect(stops(moved(START, "controller", { x: 32, y: 12 }))).toContain("where the middle cabinet goes");
    expect(stops(moved(START, "vfd", { x: 57, y: 57 }))).toContain("same place");
  });
  it("say what to do in order, the tape first", () => {
    const steps = review(START).checks.filter((c) => c.level === "todo");
    expect(steps[0].text).toContain("I measured these");
    expect(steps.map((c) => c.step)).toEqual([...steps.map((c) => c.step!)].sort((a, b) => a - b));
    expect(review({ ...START, taped: true }).checks.some((c) => c.text.includes("I measured these"))).toBe(false);
  });
  it("keep the drawers that fit when the E-stop comes over them, and all of them when it goes", () => {
    const low = fitted({ ...START, gear: { ...START.gear, estop: spots(START).find((s) => s.id === "middle")!.at } });
    expect(review(low).cabs.middle!.error).toBeNull();
    expect(low.bays.middle.count * 10 + low.bays.middle.topFront).toBeLessThan(34);
    expect(fitted(START)).toEqual(START);
  });
  it("read as a tape does", () => {
    expect([0.5, 4.75, 10.3125, 12, 0.03].map(frac)).toEqual(["1/2 in", "4 3/4 in", "10 5/16 in", "12 in", "0 in"]);
  });
});

it("refuses an opening that leaves no material for the legs", () => {
  for (const outer of [63, 64]) {
    const result = review({ ...START, facts: { ...START.facts, outer, clear: 64 } });
    expect(result.ok).toBe(false);
    expect(result.checks.some(c => c.level === "stop" && /between the legs/.test(c.text))).toBe(true);
  }
});
