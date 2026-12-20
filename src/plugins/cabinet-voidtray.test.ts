// Slide-out trays on a corner upper's levels (plugins/cabinet-generator/voidtray.js). Where they stand, what they stand on and their way out are
// read off the finished meshes alone. Their size is held to Blum's rule worked out here, and their parts to the pantry cabinet's.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { planVoid, readVoid, stepLines, type Inside } from "../../plugins/cabinet-generator/voidbox.js";
import { packVoid, rebuilt, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { V20 } from "../cam/v20Stock";
import { askOf, bay, bearing, clashes, corner, IN, mirror, moved, pieces, project, random, type Piece, type Space } from "./void.testkit";

/** The half inch sheet's second reading: the first, 11.40, is under what these runners take and is refused. */
const BOX = 0.0116;
const birch = { thickness: V20.carcass, frontThickness: V20.front, drawerThickness: BOX };
const at = (over: object = {}, metric = false) => ({ draft: { ...defaults(metric), ...birch, ...over }, project: project(), metric, tell: true });
const plan = (s: Space, inside?: Inside[], over: object = {}, metric = false) => planVoid(readVoid(askOf(s, inside ? { inside } : {})), at(over, metric));
const ALL: Inside[] = ["tray", "tray", "tray"];
/** The owner's: a 14.91 in door hinged at the window's end, the rest of the front a strip by the microwave. */
const owners: Space = { ...corner, fillers: { right: 2.5817, left: null } };
const HINGE = [21.5 / 25.4, 66.5 / 25.4];
const isTray = (q: Piece) => /^Tray \d+ (left|right|front|back|bottom)$/.test(q.name);
const isStrip = (q: Piece) => / strip$/.test(q.name);
const near = (v: number, w: number, digits = 4) => expect(v).toBeCloseTo(w, digits);

/** Everything a tray must be, read off the meshes. Returns how many there are. */
function check(p: ReturnType<typeof plan>, rnd = random(7), under = 14) {
  // Everything planned is made and measurable: no part of no copies, no size that is no number.
  for (const q of [...p.parts, ...p.shown]) {
    expect(q.copies.length, q.name).toBeGreaterThan(0);
    for (const v of [q.blank, ...q.mesh.positions, ...q.copies.map((c) => c.at)]) expect(v.every(Number.isFinite), q.name).toBe(true);
  }
  const every = pieces(p.parts);
  const decks = every.filter((q) => /^Void (bottom|top|shelf)/.test(q.name)).sort((a, b) => a.lo[2] - b.lo[2]);
  const [L, R] = [/^Void left (post|side)$/, /^Void right (post|side)$/].map((re) => every.find((q) => re.test(q.name))!);
  const still = every.filter((q) => !/door$/i.test(q.name));
  expect(clashes(every, rnd)).toEqual([]);
  const n = new Set(every.filter(isTray).map((q) => q.name.split(" ")[1])).size;
  for (let k = 1; k <= n; k++) {
    const box = every.filter((q) => isTray(q) && q.name.startsWith(`Tray ${k} `));
    expect(box).toHaveLength(5);
    const strips = every.filter((q) => isStrip(q) && q.name.startsWith(`Tray ${k} `)).sort((a, b) => a.lo[0] - b.lo[0]);
    expect(strips).toHaveLength(2);
    const deck = decks.filter((d) => d.hi[2] <= strips[0].lo[2] + 1e-6).at(-1)!;
    const over = decks.find((d) => d.lo[2] > deck.lo[2] + 1e-6)!;
    for (const s of strips) {
      near(s.lo[2], deck.hi[2]);
      near(s.lo[1], 0);
      // All of its bottom edge is on the deck, and its side is on the post for all the post's depth.
      expect(bearing(s, [deck], rnd)).toBeGreaterThan(0.95 * (s.hi[0] - s.lo[0]) * (s.hi[1] - s.lo[1]));
    }
    near(strips[0].lo[0], L.hi[0]);
    near(strips[1].hi[0], R.lo[0]);
    const lo = [0, 1, 2].map((i) => Math.min(...box.map((q) => q.lo[i])));
    const hi = [0, 1, 2].map((i) => Math.max(...box.map((q) => q.hi[i])));
    expect(hi[2]).toBeLessThan(over.lo[2]);
    // Blum, the 563H's sheet: 14 mm under the box (Europe's 560H: 14.5), and its opening less 42 mm is its inside.
    near((lo[2] - deck.hi[2]) * 25.4, under, 2);
    const sides = box.filter((q) => /(left|right)$/.test(q.name)).sort((a, b) => a.lo[0] - b.lo[0]);
    near((sides[1].lo[0] - sides[0].hi[0]) * 25.4, (strips[1].lo[0] - strips[0].hi[0]) * 25.4 - 42, 2);
    // Clear of the open hinge, and straight out past everything that stays: tried every half inch.
    expect(lo[0] - L.hi[0]).toBeGreaterThan(HINGE[0]);
    expect(R.lo[0] - hi[0]).toBeGreaterThan(HINGE[0]);
    const rest = still.filter((q) => !box.includes(q));
    for (let out = 0.5; out <= hi[1] - lo[1]; out += 0.5) {
      const gone = box.map((q) => moved(q, [0, -out, 0]));
      expect(clashes([...gone, ...rest], rnd, 24).filter((c) => /^Tray \d+ (left|right|front|back|bottom) in|in Tray \d+ (left|right|front|back|bottom) at/.test(c) && !new RegExp(`Tray ${k} \\w+ in Tray ${k} `).test(c))).toEqual([]);
    }
  }
  return n;
}
/** The middles of a piece's round holes, with their widths, on the two axes named (inches). */
function rounds(q: Piece, a: number, b: number) {
  const seen = new Map<string, { at: [number, number]; wide: number }>();
  for (const f of q.faces) for (const l of f) {
    if (l.length < 12) continue;
    const [u, v] = [a, b].map((k) => l.map((p) => p[k]));
    const mid: [number, number] = [(Math.min(...u) + Math.max(...u)) / 2, (Math.min(...v) + Math.max(...v)) / 2];
    const wide = Math.max(...u) - Math.min(...u);
    if (l.every((_, i) => Math.abs(Math.hypot(u[i] - mid[0], v[i] - mid[1]) - wide / 2) < 0.01)) seen.set(mid.map((x) => x.toFixed(3)).join(), { at: mid, wide });
  }
  return [...seen.values()].sort((x, y) => x.at[1] - y.at[1] || x.at[0] - y.at[0]);
}
/** Every hinge plate, 32 mm between its two holes, is off the strips: read off the post that has them and the door's cups. Returns how near one comes over a strip. */
function platesMiss(p: ReturnType<typeof plan>) {
  const every = pieces(p.parts);
  const plate = rounds(every.find((q) => q.name === "Void left post")!, 1, 2).map((h) => h.at[1]);
  const cups = rounds(every.find((q) => /door$/i.test(q.name))!, 0, 2).filter((h) => h.wide > 1.2).map((h) => h.at[1]);
  expect(cups.length).toBeGreaterThan(1);
  for (const z of cups) expect(plate.filter((y) => Math.abs(Math.abs(y - z) - 16 / 25.4) < 0.002)).toHaveLength(2);
  // A plate is 26 mm either side of its middle, as everywhere in the planner (cabinet.js PLATE_HALF). The strip's blank is cut up to 1/32 in short.
  for (const s of every.filter(isStrip)) for (const z of cups) expect(z + 26 / 25.4 < s.lo[2] + 1e-4 || z - 26 / 25.4 > s.hi[2] - 1e-4, `${z} by ${s.name}, ${s.lo[2]} to ${s.hi[2]}`).toBe(true);
  return Math.min(...every.filter(isStrip).flatMap((s) => cups.map((z) => z - 26 / 25.4 - s.hi[2]).filter((gap) => gap > -1e-4)));
}

describe("a slide-out tray on a level of a corner upper", () => {
  it("the owner's corner: 10.48 x 14.09 in inside on 15 in runners, on every level", () => {
    const p = plan(owners, ALL);
    expect(check(p)).toBe(3);
    // By hand: 15.0 in between the posts' outer faces, less two posts and two strips of 18.45 mm, less Blum's 42 mm.
    const opening = p.info.opening / IN;
    const wide = opening - (2 * 18.45 + 42) / 25.4;
    for (const t of p.trays!) {
      near(t!.wide / IN, wide, 3);
      near(t!.deep / IN, 15 - (2 * 11.6) / 25.4, 3);
    }
    expect(p.slide!.out / IN).toBeCloseTo(15, 6);
    expect(p.parts.find((q) => q.name === "Tray front")!.bom!.map((b) => b.sku)).toContain("563H3810B");
  });

  it("its parts and holes are the pantry's, for a cabinet with the same opening", () => {
    const p = plan(owners, ["tray", "shelf", "shelf"]);
    const s = p.from;
    const pantry = planCabinet({ ...s, width: p.info.opening + 2 * s.thickness, depth: 17 * IN, height: 40 * IN, base: "none", layout: "sections", sections: 2, stack: "one", sec1In: "trays", sec1Count: 2, sec1High: 20 * IN, sec1Front: "door", sec2In: "shelves", sec2Count: 1, sec2High: 10 * IN, sec2Front: "shared", runner: 0 }, false);
    expect(pantry.error).toBeNull();
    for (const name of ["Tray side", "Tray front", "Tray back", "Tray bottom", "Runner strip"]) {
      const [a, b] = [p.parts, pantry.parts].map((l) => l.filter((q) => q.name === name).map((q) => ({ blank: q.blank, mesh: q.mesh, bom: q.bom, material: q.material })));
      expect(a.length).toBeGreaterThan(0);
      expect(a).toEqual(b);
    }
    // Blum's three for the 381 mm runner, 37, 165 and 357 mm from the tray's front, which starts 7 mm back.
    const strip = pieces(p.parts).find(isStrip)!;
    const deck = pieces(p.parts).find((q) => q.name === "Void bottom")!;
    expect(rounds(strip, 1, 2).map((h) => [h.at[0] * 25.4, (h.at[1] - deck.hi[2]) * 25.4])).toEqual([44, 172, 364].map((y) => [expect.closeTo(y, 1), expect.closeTo(37, 1)]));
  });

  it("the cabinet round it is the one with plain shelves, but for hinges that had to miss a strip", () => {
    const [a, b] = [plan(owners, ["shelf", "turntable", "tray"]), plan(owners, ["shelf", "turntable", "shelf"])];
    const own = (q: { name: string }) => /^Tray|^Runner strip/.test(q.name);
    const hinged = (q: { name: string }) => /door$|post$/i.test(q.name);
    expect(a.parts.filter((q) => !own(q) && !hinged(q))).toEqual(b.parts.filter((q) => !hinged(q)));
    // Every plate stays off the strips.
    for (const inside of [ALL, ["tray", "shelf", "shelf"], ["shelf", "tray", "shelf"], ["shelf", "shelf", "tray"]] as Inside[][]) platesMiss(plan(owners, inside));
  });

  it("with laminate glued under it, everything stands a layer higher and is where it was against the deck", () => {
    const facing = { thickness: 1.016e-3, name: "HDL", sheets: { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: false, under: "same" as const } };
    const of = (inside: Inside[], on = true, height = 39) => planVoid(readVoid(askOf({ ...owners, hang: { ...owners.hang!, height } }, { inside })), { ...at(), project: { ...project(), ...(on ? { facing } : {}) } });
    const [a, b] = [of(ALL), of(ALL, false)].map((p) => pieces(p.parts).find((q) => q.name === "Void bottom")!);
    near((a.lo[2] - b.lo[2]) * 25.4, 1.016);
    for (const inside of [ALL, ["tray", "shelf", "shelf"], ["shelf", "shelf", "tray"]] as Inside[][]) {
      expect(check(of(inside))).toBe(inside.filter((x) => x === "tray").length);
      platesMiss(of(inside));
    }
    // At any height a hinge moves the least it must, a millimetre at a time: so somewhere one stops less than that over its strip.
    const over = Array.from({ length: 46 }, (_, k) => platesMiss(of(ALL, true, 36 + 0.13 * k)));
    expect(Math.min(...over) * 25.4).toBeLessThan(1);
  });

  it("both hands, open shelves, metric, the thick and the thin sheet", () => {
    expect(check(plan(mirror(owners), ALL))).toBe(3);
    expect(check(plan({ ...corner, hang: { ...corner.hang!, open: true } }, ["tray", "shelf", "tray"]))).toBe(2);
    expect(check(plan(owners, ALL, {}, true), random(7), 14.5)).toBe(3);
    for (const thickness of [18.2, 19.05]) expect(check(plan(owners, ALL, { thickness: thickness / 1000 }))).toBe(3);
  });

  it("is refused, with the reason, where it does not fit; and the level says it takes none", () => {
    const none = (s: Space, why: RegExp, over: object = {}) => {
      const n = (s.shelves ?? 1) + 1;
      expect(plan(s, undefined, over).trays).toEqual(Array(n).fill(null));
      expect(() => plan(s, ["tray", ...Array(n - 1).fill("shelf")] as Inside[], over)).toThrow(why);
    };
    // The measured half inch sheet, 11.40 mm: under what the runners take.
    none(owners, /Level 1 from the bottom takes no slide-out tray.*takes drawer sides/, { drawerThickness: V20.box });
    none({ ...owners, shelves: 6, hang: { bottom: 54, height: 30 } }, /do not fit|not fit/);
    none({ ...corner, fillers: { right: 7, left: null } }, /too narrow/);
    expect(() => plan(owners, ["tray", "shelf"] as Inside[])).toThrow("Say what is on each level.");
    expect(() => plan(owners, ["tray", "drawer", "shelf"] as unknown as Inside[])).toThrow("Say what is on each level.");
  });

  it("60 corners of any size: a tray where one is said to fit, and nothing stands in anything", () => {
    const rnd = random(20261219);
    let made = 0;
    for (let k = 0; k < 60; k++) {
      const [r, d] = [22 + 8 * rnd(), 10 + 4 * rnd()];
      const f = (r - d) * Math.SQRT2;
      const q = d / Math.SQRT2;
      const s: Space = { ...corner, outline: [[0, 0], [f, 0], [f + q, q], [f / 2, (r + d) / Math.SQRT2], [-q, q]], width: f, shelves: 1 + Math.floor(3 * rnd()), fillers: rnd() < 0.5 ? { left: null, right: 1 + 2 * rnd() } : { left: 1 + 2 * rnd(), right: null } };
      let takes: ReturnType<typeof plan>["trays"];
      try {
        takes = plan(s).trays;
      } catch {
        continue;
      }
      if (!takes!.some(Boolean)) continue;
      const inside = takes!.map((t): Inside => (t && rnd() < 0.7 ? "tray" : "shelf"));
      if (!inside.includes("tray")) continue;
      made++;
      expect(check(plan(s, inside), rnd)).toBe(inside.filter((x) => x === "tray").length);
    }
    expect(made).toBeGreaterThan(25);
  }, 60_000);

  it("is kept, and planned again the same", () => {
    const ask = readVoid(askOf(owners, { inside: ["tray", "turntable", "shelf"] }));
    const p = planVoid(ask, at());
    const kept = JSON.parse(JSON.stringify({ ...packVoid(ask, p.from, false), frame: p.frame }));
    expect(kept.v.i).toBe("pts");
    // To the micrometre it is kept to.
    const flat = (parts: typeof p.parts) => parts.map((q) => [q.name, q.blank.map((v) => +v.toFixed(5)), q.copies.map((c) => [c.name, c.at.map((v) => +v.toFixed(5))])]);
    expect(flat(rebuilt(kept)!.parts)).toEqual(flat(p.parts));
  });

  it("the room is told each level's tray, and where one goes when it is out", () => {
    const [a] = voidOffers({ spaces: [askOf(owners, { inside: ALL })] }, { ...at(), say: (m) => `${(m / IN).toFixed(2)} in` });
    if ("why" in a) throw new Error(a.why);
    expect(a.trays).toHaveLength(3);
    expect(a.slide!.x1 - a.slide!.x0).toBeCloseTo(a.trays![0]!.wide + 2 * BOX, 6);
    const text = a.steps.join("\n");
    expect(text).toContain("down on the bottom, the shelf 1 and the shelf 2, each against its post");
    expect(text).toContain(`A pair stands ${((a.trays![0]!.wide + 0.042) / IN).toFixed(2)} in apart`);
    expect(text.indexOf("Screw the runners to the strips")).toBeLessThan(text.indexOf("Hang the door"));
  });

  it("a floor filler takes them too, and one with none is what it was", () => {
    const s = { ...bay, shelves: 1 };
    const b = plan(s);
    expect(b.trays).toBeUndefined();
    expect(plan(s, ["shelf", "shelf"]).parts).toEqual(b.parts);
    expect(plan(owners, ["shelf", "shelf", "shelf"]).parts).toEqual(plan(owners).parts);
    expect(stepLines(b.steps, b.info, String).join(" ")).not.toMatch(/tray|runner/i);
  });
});
