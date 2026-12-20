// Turntables on a corner upper's levels (plugins/cabinet-generator/turntable.js). Their size is checked from the finished meshes alone: how far
// each is from everything round it, and whether it goes out through the door opening, tried at every tilt. None of the planner's geometry is used.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { bearingFor, passes, turntableItems } from "../../plugins/cabinet-generator/turntable.js";
import { buildVoid, planVoid, readVoid, stepLines, type Inside } from "../../plugins/cabinet-generator/voidbox.js";
import { packVoid, rebuilt, unpackVoid, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { V20 } from "../cam/v20Stock";
import { edgeUse } from "../nesting/tabEdges";
import { askOf, bay, corner, IN, mirror, pieces, project, type Piece, type Space } from "./void.testkit";

const HINGE = [21.5 / 25.4, 66.5 / 25.4];
const birch = { thickness: V20.carcass, frontThickness: V20.front };
const at = (over: object = {}, metric = false) => ({ draft: { ...defaults(metric), ...birch, ...over }, project: project(), metric });
const plan = (s: Space, inside?: Inside[], over: object = {}, metric = false) => planVoid(readVoid(askOf(s, inside ? { inside } : {})), at(over, metric));
const all = (s: Space): Inside[] => Array.from({ length: (s.shelves ?? 1) + 1 }, () => "turntable" as const);
/** The owner's: a 14.91 in door hinged at the window's end, the rest of the front a strip by the microwave. */
const owners: Space = { ...corner, fillers: { right: 2.5817, left: null } };
/** One reaching `r` along both walls, its sides `d` deep. */
const across = (r: number, d: number, more: Partial<Space> = {}): Space => {
  const q = Math.SQRT2;
  const f = (r - d) * q;
  return { ...corner, outline: [[0, 0], [f, 0], [f + d / q, d / q], [f / 2, (r + d) / q], [-d / q, d / q]], width: f, ...more };
};

type P2 = [number, number];
const toLine = (p: P2, a: P2, b: P2) => {
  const d = [b[0] - a[0], b[1] - a[1]];
  const l = d[0] ** 2 + d[1] ** 2;
  const k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)) : 0;
  return Math.hypot(p[0] - a[0] - k * d[0], p[1] - a[1] - k * d[1]);
};
/** How far a place on the floor is from a standing piece, by every edge of its mesh. */
const away = (p: P2, q: Piece) => Math.min(...q.faces.flatMap((f) => f.flatMap((l) => l.map((a, i) => toLine(p, [a[0], a[1]], [l[(i + 1) % l.length][0], l[(i + 1) % l.length][1]])))));
const isDeck = (q: Piece) => /^Void (bottom|top|shelf)/.test(q.name);

/** Everything a turntable must be, read off the meshes. Returns how wide it is, and what would let it be wider. */
function check(parts: ReturnType<typeof plan>["parts"], open = false) {
  const every = pieces(parts);
  const discs = every.filter((q) => /^Void turntable/.test(q.name));
  const decks = every.filter(isDeck).sort((a, b) => a.lo[2] - b.lo[2]);
  const [left, right] = [/^Void left (post|side)$/, /^Void right (post|side)$/].map((re) => every.find((q) => re.test(q.name))!);
  const inner = [left.hi[0], right.lo[0]];
  const out: { wide: number; clear: number; out: number }[] = [];
  for (const d of discs) {
    const mid: P2 = [(d.lo[0] + d.hi[0]) / 2, (d.lo[1] + d.hi[1]) / 2];
    const wide = d.hi[0] - d.lo[0];
    expect(d.hi[1] - d.lo[1]).toBeCloseTo(wide, 6);
    for (const f of d.faces) for (const l of f) for (const p of l) expect(Math.hypot(p[0] - mid[0], p[1] - mid[1])).toBeCloseTo(wide / 2, 6);
    // It stands a bearing's height over a deck that is under all of it.
    const under = decks.filter((q) => q.hi[2] <= d.lo[2] + 1e-6).at(-1)!;
    const over = decks.find((q) => q.lo[2] >= d.hi[2] - 1e-6)!;
    expect(d.lo[2] - under.hi[2], "on its bearing").toBeCloseTo(5 / 16, 6);
    expect(away(mid, under), "over its own deck").toBeGreaterThan(wide / 2);
    // Nothing round it is nearer than 1/2 in, at any height: what stands on it turns too.
    const round = every.filter((q) => q.hi[2] > under.hi[2] + 1e-6 && !isDeck(q) && !/^Void turntable/.test(q.name) && !/door$/i.test(q.name));
    expect(round.length).toBeGreaterThan(3);
    const clear = Math.min(mid[1] - under.lo[1], ...round.map((q) => away(mid, q)),
      ...(open ? [] : [Math.hypot(Math.max(0, mid[0] - inner[0] - HINGE[0]), Math.max(0, mid[1] - HINGE[1])), Math.hypot(Math.max(0, inner[1] - HINGE[0] - mid[0]), Math.max(0, mid[1] - HINGE[1]))])) - wide / 2;
    expect(clear, "turns clear").toBeGreaterThan(0.5 - 1e-6);
    // Out through the opening, edge first, at the best of 9,000 tilts, with the hinge still on its post.
    const [w, h, t] = [inner[1] - inner[0] - (open ? 0 : HINGE[0]), over.lo[2] - under.hi[2], d.hi[2] - d.lo[2]];
    let spare = -Infinity;
    for (let k = 0; k <= 9000; k++) {
      const a = (k * Math.PI) / 18000;
      spare = Math.max(spare, Math.min(w - wide * Math.cos(a) - t * Math.sin(a), h - wide * Math.sin(a) - t * Math.cos(a)));
    }
    expect(spare, "goes out").toBeGreaterThan(0.25 - 1e-3);
    out.push({ wide, clear, out: spare });
  }
  return out;
}

describe("a turntable on a level of a corner upper", () => {
  it("the owner's corner: 16 1/4 in, as worked out by hand; a quarter inch more would not go out of the door", () => {
    const p = plan(owners, all(owners));
    expect((p.leaves![0].x1 - p.leaves![0].x0) / IN).toBeCloseTo(14.91, 3);
    const got = check(p.parts);
    expect(got.map((x) => x.wide)).toEqual([16.25, 16.25, 16.25].map((v) => expect.closeTo(v, 6)));
    expect(p.rounds!.map((x) => x / IN)).toEqual([16.25, 16.25, 16.25].map((v) => expect.closeTo(v, 6)));
    expect(passes(...([13.5, 11.8, 0.7264].map((v) => v * IN) as [number, number, number])) / IN).toBeGreaterThan(16);
    for (const x of got) expect(x.out).toBeLessThan(0.25 + 0.25);
  });

  it("turns clear and goes out in either hand, with open shelves, in metric, in the thinnest and thickest sheet", () => {
    for (const s of [owners, mirror(owners), corner, mirror(corner)]) expect(check(plan(s, all(s)).parts).length).toBe(3);
    const open: Space = { ...corner, hang: { ...corner.hang!, open: true } };
    expect(check(plan(open, all(open)).parts, true).length).toBe(3);
    for (const t of [0.018, V20.carcass, 0.0198]) check(plan(owners, all(owners), { thickness: t }).parts);
    const mm = check(plan(owners, all(owners), {}, true).parts);
    for (const x of mm) expect((x.wide * 25.4) / 5).toBeCloseTo(Math.round((x.wide * 25.4) / 5), 6);
  });

  it("in 60 corners of any size: every level it offers one for takes it, and no other is refused a smaller one by mistake", () => {
    let [made, none] = [0, 0];
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const d = 10 + 5 * rnd();
      const s = across(d + 10 + 8 * rnd(), d, { shelves: Math.floor(rnd() * 5), fillers: { left: null, right: 6 * rnd() }, hang: { bottom: 54, height: 24 + 20 * rnd() } });
      // No pulls: one that would land on a shelf's edge is refused, whatever is on the shelf.
      const bare = { doorPull: "none" };
      const plain = plan(s, undefined, bare);
      const inside = plain.rounds!.map((w): Inside => (w ? "turntable" : "shelf"));
      if (inside.includes("turntable")) check(plan(s, inside, bare).parts);
      inside.forEach((x, i) => {
        if (x === "turntable") return void made++;
        none++;
        expect(() => plan(s, inside.map((_, j): Inside => (i === j ? "turntable" : "shelf")), bare)).toThrow(`Level ${i + 1} from the bottom is too tight for a 12 in turntable: choose a plain shelf there.`);
      });
    }
    expect(made).toBeGreaterThan(50);
    expect(none).toBeGreaterThan(3);
  });

  it("one size for the levels that have one, and only those levels", () => {
    const p = plan(owners, ["turntable", "shelf", "turntable"]);
    const part = p.parts.filter((x) => x.name === "Void turntable");
    expect(part).toHaveLength(1);
    expect(part[0].copies.map((c) => c.name)).toEqual(["Void turntable 1", "Void turntable 2"]);
    const decks = pieces(p.parts).filter(isDeck).sort((a, b) => a.lo[2] - b.lo[2]);
    expect(part[0].copies.map((c) => c.at[2] / IN)).toEqual([decks[0], decks[2]].map((q) => expect.closeTo(q.hi[2] + 5 / 16, 6)));
    expect(part[0].blank[2]).toBe(V20.carcass);
    expect(part[0].material).toBe(p.parts.find((x) => x.name === "Void bottom")!.material);
  });

  it("changes nothing else of the cabinet, and nothing at all on plain shelves", () => {
    const plain = plan(owners);
    expect(JSON.stringify(plan(owners, ["shelf", "shelf", "shelf"]))).toBe(JSON.stringify(plain));
    const spun = plan(owners, all(owners));
    expect(JSON.stringify(spun.parts.filter((p) => p.name !== "Void turntable"))).toBe(JSON.stringify(plain.parts));
    expect(JSON.stringify([spun.info, spun.sizes, spun.leaves, spun.rounds, spun.shown])).toBe(JSON.stringify([plain.info, plain.sizes, plain.leaves, plain.rounds, plain.shown]));
    expect(JSON.stringify(spun.steps.filter((x) => x.kind !== "turntable"))).toBe(JSON.stringify(plain.steps));
  });

  it("a cabinet on the floor takes one when asked, and says nothing of them when not", () => {
    expect("rounds" in plan(bay)).toBe(false);
    const wide: Space = { ...bay, outline: [[0, 0], [20, 0], [42, 22], [-1, 22], [-11.5, 11.5]], width: 20 };
    check(plan(wide, ["turntable", "turntable"]).parts);
  });

  it("refuses what is not one for each level", () => {
    for (const inside of [["turntable"], ["turntable", "shelf", "drawer"], "turntable", null, [1, 2, 3]]) expect(() => readVoid(askOf(corner, { inside }))).toThrow("Say what is on each level.");
  });
});

describe("what goes with it", () => {
  it("its bearing is the one made for its size, with its screws", () => {
    expect([12, 14.75, 15, 16.25, 30].map((w) => bearingFor(w * IN).size)).toEqual([4, 4, 6, 6, 6]);
    expect(turntableItems(16.25 * IN)).toEqual([{ item: "Lazy Susan bearing, 6 in square, 5/16 in thick, 500 lb", qty: 1, unit: "each" }, { item: "Wood screw, #6 x 1/2 in, turntable bearing", qty: 8, unit: "each" }]);
    expect(plan(owners, all(owners)).parts.find((p) => p.name === "Void turntable")!.bom).toEqual(turntableItems(16.25 * IN));
  });

  it("the steps put it in before the door, and say where its middle goes", () => {
    const p = plan(owners, ["turntable", "turntable", "shelf"]);
    const kinds = p.steps.map((x) => x.kind);
    expect(kinds.slice(-2)).toEqual(["turntable", "door"]);
    const step = p.steps.at(-2)!;
    const [disc, post, deck] = ["Void turntable 1", "Void left post", "Void bottom"].map((n) => pieces(p.parts).find((q) => q.name === n)!);
    expect(step.mid!.over / IN).toBeCloseTo((disc.lo[0] + disc.hi[0]) / 2 - post.hi[0], 6);
    expect(step.mid!.back / IN).toBeCloseTo((disc.lo[1] + disc.hi[1]) / 2 - deck.lo[1], 6);
    const say = (m: number) => `${(m / IN).toFixed(2)} in`;
    const lines = stepLines(p.steps, p.info, say);
    expect(lines.slice(-3)).toEqual([
      "Screw a bearing to the middle of each turntable's underside. Over one corner hole of its other plate, drill a hole through the turntable your screwdriver fits in.",
      expect.stringMatching(/^Tilt turntable 1 and turntable 2 in through the door opening, onto the bottom and shelf 1\. The bearing's middle goes [\d.]+ in back from the shelf's front edge and [\d.]+ in over from the left post\. Turn the hole to each corner and screw down through it\.$/),
      "Hang the door.",
    ]);
    expect(stepLines(plan(owners).steps, p.info, say).join(" ")).not.toContain("turntable");
  });

  it("is kept with the cabinet and planned again the same; one kept without reads as it did", () => {
    const ask = readVoid(askOf(owners, { inside: ["turntable", "shelf", "turntable"] }));
    const p = planVoid(ask, at());
    const kept = { ...packVoid(ask, p.from, false), frame: p.frame, ids: [], sig: "" } as unknown as { v: { i?: unknown } };
    expect(kept.v.i).toBe("tst");
    expect(unpackVoid(kept)!.ask.inside).toEqual(ask.inside);
    const again = rebuilt(kept)!;
    expect(again.parts.map((x) => [x.name, x.copies.length])).toEqual(p.parts.map((x) => [x.name, x.copies.length]));
    again.parts.forEach((x, k) => x.blank.forEach((v, i) => expect(v).toBeCloseTo(p.parts[k].blank[i], 5)));
    const plain = readVoid(askOf(owners));
    expect(packVoid(plain, planVoid(plain, at()).from, false).v).not.toHaveProperty("i");
    for (const i of ["tx", "tsq", 5, null, "ts"]) expect(unpackVoid({ ...kept, v: { ...kept.v, i } }), `${i}`).toBeNull();
  });

  it("an offer says how wide one each level takes, with nothing asked of it", () => {
    const [a, b] = voidOffers({ spaces: [askOf(owners), askOf(bay)] }, { ...at(), say: (m) => `${m}` }) as { rounds?: number[] }[];
    expect(a.rounds!.map((x) => x / IN)).toEqual([16.25, 16.25, 16.25].map((v) => expect.closeTo(v, 6)));
    expect(b).not.toHaveProperty("rounds");
  });

  it("every way round its rim is as good for a holding tab: it is seen all round", () => {
    for (const out of [[1, 0, 0], [0, -1, 0], [0, 1, 0], [0.7, 0.7, 0]] as [number, number, number][]) expect(edgeUse("Void turntable", out)).toBe("shows");
    expect(edgeUse("Void shelf", [0, -1, 0])).toBe("seen");
    expect(buildVoid).toBeTypeOf("function");
  });
});
