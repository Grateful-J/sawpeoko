// A void filler (plugins/cabinet-generator/voidplan.js, voidbox.js): a base cabinet cut to the shape of a space. Its parts are read
// back as solids from their meshes (void.testkit.ts) and held to what a person would check with a tape: no part in another, none at
// a wall, every deck in its dados, the doors clear of the doors beside them. The sizes of two spaces are worked by hand below.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { readPiece } from "../../plugins/cabinet-generator/laminate.js";
import { startPulls } from "../cam/project";
import { V20 } from "../cam/v20Stock";
import { besideGap, buildVoid, hungGap, MAX_SHELVES, planVoid, readVoid, VOID_BOTTOM, wallGap } from "../../plugins/cabinet-generator/voidbox.js";
import { packVoid, planMakeVoid, unpackVoid } from "../../plugins/cabinet-generator/voidkeep.js";
import { solidProblem, volumeOf } from "./solids.testkit";
import { alcove, askOf, bay, bearing, besideCorner, blind, clashes, corner, DEG, holds, IN, mirror, moved, pieces, planned, project, random, type P2, type Space } from "./void.testkit";

const T = 23 / 32;
const names = (s: Space) => planned(s).parts.flatMap((p) => p.copies.map((c) => c.name));
const thrown = (f: () => unknown) => { try { f(); } catch (e) { return (e as Error).message; } return null; };
/** How far a point is from edge `i` of an outline, from one end of it to the other (inches, less than 0 outside). */
const inBy = (o: P2[], i: number, x: number, y: number) => {
  const [a, b] = [o[i], o[(i + 1) % o.length]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [off, on] = [((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l, ((b[0] - a[0]) * (x - a[0]) + (b[1] - a[1]) * (y - a[1])) / l];
  return Math.sign(off) * Math.hypot(off, Math.max(0, -on, on - l));
};

/** Everything that must be so of any filler in any space. */
function sound(s: Space, seed: number, over: object = {}, metric = false) {
  const p = planned(s, over, metric);
  for (const part of p.parts) expect(solidProblem(part.mesh), part.name).toBeNull();
  const list = pieces(p.parts);
  expect(clashes(list, random(seed)), "one part stands in another").toEqual([]);
  // Nothing at a wall, or at what stands beside the space, but its gap.
  const gap = (i: number) => (i && s.wall[i] ? (s.hang ? hungGap : wallGap)(metric) : besideGap(metric)) / IN;
  for (const q of list) for (const f of q.faces) for (const l of f) for (const [x, y] of l) {
    for (let i = 1; i < s.outline.length; i++) if (y >= 0) expect(inBy(s.outline, i, x, y), `${q.name} at edge ${i}`).toBeGreaterThan(gap(i) - 5e-4);
    if (y < -1e-6) expect(/door|filler/i.test(q.name), `${q.name} is in front`).toBe(true);
  }
  // The fronts beside a front that turns in: their doors, as thick as ours, do not touch ours.
  const door = metric ? 18 / 25.4 : T;
  for (const side of ["left", "right"] as const) {
    const turn = (s.turn?.[side] ?? 0) * DEG;
    if (!turn) continue;
    const sign = side === "left" ? -1 : 1;
    const from = side === "left" ? 0 : s.width;
    for (const q of list.filter((x) => x.hi[1] <= 1e-6 && x.lo[1] < -1e-6)) for (const f of q.faces) for (const l of f) for (const [x, y] of l) {
      // In the neighbour's axes: along its front from the corner, and out from it.
      const [dx, dy] = [(x - from) * sign, y];
      const out = Math.sin(turn) * -dx + Math.cos(turn) * -dy;
      const on = Math.cos(turn) * dx - Math.sin(turn) * dy;
      expect(out < -1e-6 || out > door - 1e-6 || on < -1e-6 || out > door + 1e-9 || on <= 1e-6 + Math.tan(turn / 2) * door - 1e-9, `${q.name} in the door beside it (${on.toFixed(3)}, ${out.toFixed(3)})`).toBe(true);
    }
  }
  // Every deck reaches into the dado of every upright it meets, and no deeper than the dado is.
  const decks = list.filter((q) => /^Void (bottom|top|shelf)/.test(q.name));
  const z = (q: (typeof list)[number]) => (q.lo[2] + q.hi[2]) / 2;
  const backs = p.parts.filter((x) => x.name.startsWith("Void back"));
  for (const b of backs) {
    const c = b.copies[0];
    const d = c.turn!.map((r) => r[0]);
    const n = c.turn!.map((r) => r[1]);
    const [len, t] = [b.blank[0] / IN, b.blank[1] / IN];
    const at = (u: number, v: number, h: number): [number, number, number] => [c.at[0] / IN + d[0] * u + n[0] * v, c.at[1] / IN + d[1] * u + n[1] * v, h];
    // Along it in 24 steps: the part of a side in front of a post's back has no deck beside it, the rest has.
    const steps = Array.from({ length: 24 }, (_, i) => (len * (i + 0.5)) / 24);
    for (const q of decks) {
      expect(steps.filter((u) => holds(q, at(u, t - 0.1, z(q)))).length, `${q.name} in ${b.name}`).toBeGreaterThan(0);
      expect(steps.filter((u) => holds(q, at(u, t - 0.26, z(q)))).length, `${q.name} through ${b.name}'s dado`).toBe(0);
    }
  }
  goesTogether(p, random(seed + 1));
  return { ...p, list, decks, backs };
}

/** Put it together by its own steps: each piece moved in along its way from 60 in off, and nothing already there is ever in its path. */
function goesTogether({ parts, steps }: ReturnType<typeof planned>, rnd: () => number) {
  const list = pieces(parts);
  const there: typeof list = [];
  for (const st of steps) {
    const on = st.pieces.map((n) => { const q = list.find((x) => x.name === n); if (!q) throw new Error(`no piece ${n}`); return q; });
    expect(st.from === null, "only the first is laid down").toBe(there.length === 0);
    if (st.from) for (const q of on) for (const off of [0.02, 0.1, 0.2, 0.24, 0.4, 0.7, 1, 2, 4, 7, 12, 24, 60]) {
      const far = moved(q, st.from.map((v) => v * off) as [number, number, number]);
      for (const x of there) expect(clashes([far, x], rnd, 60), `${q.name}, ${off} in from its place`).toEqual([]);
    }
    // And it is held: over enough of its faces, what is already there is within 0.08 in, to take glue or a screw. A piece that bears on
    // nothing is a loose stick, however well it fits. A door's are the posts' front edges its hinges stand on.
    if (there.length) {
      for (const q of on) expect(bearing(q, [...there, ...on.filter((x) => x !== q)], rnd), `${q.name} is held by nothing (square inches)`).toBeGreaterThan(1);
      expect(Math.max(...on.map((q) => bearing(q, there, rnd))), `${st.pieces.join(" and ")} on nothing already there`).toBeGreaterThan(1);
    }
    there.push(...on);
  }
  for (const q of there) expect(bearing(q, there.filter((x) => x !== q), rnd), `${q.name}, all together (square inches)`).toBeGreaterThan(q.name === "Toe kick" ? 2 : 3);
  expect(there.map((q) => q.name).sort(), "every piece goes on, once").toEqual(list.map((q) => q.name).sort());
}

describe("a void filler's parts", () => {
  for (const [what, s] of Object.entries(besideCorner)) it(`${what}: closed, clear of each other, of the walls and of the doors beside it`, () => void sound(s, 7));

  it("a filler strip is held where the side is square, where it is angled, and where it is asked for by hand", () => {
    const square: Space = { ...alcove, turn: { left: 90, right: 90 } };
    for (const [k, s] of [square, { ...alcove, turn: { right: 90 } }, { ...bay, width: 14, fillers: { left: 1, right: 0.75 } }, { ...alcove, fillers: { left: 1.5 } }, blind].entries()) {
      const { list } = sound(s, 40 + k);
      expect(list.some((q) => / filler$/.test(q.name)), `space ${k}`).toBe(true);
    }
  }, 60_000);

  it("holds in any space it does not refuse: 40 random ones, each with an angled wall or two", () => {
    const rnd = random(20261212);
    const said = new Map<string, number>();
    let made = 0;
    for (let n = 0; n < 40; n++) {
      const w = 12 + rnd() * 40;
      const deep = 10 + rnd() * 26;
      const [cl, cr] = [rnd() < 0.6 ? 4 + rnd() * 12 : 0, rnd() < 0.6 ? 4 + rnd() * 12 : 0];
      const [ol, or] = [(rnd() - 0.4) * 14, (rnd() - 0.4) * 14];
      const back: P2[] = [...(cr ? [[w + or, deep - cr], [w + or - cr * (0.4 + rnd()), deep]] : [[w + or, deep]]), ...(cl ? [[-ol + cl * (0.4 + rnd()), deep], [-ol, deep - cl]] : [[-ol, deep]])] as P2[];
      const outline: P2[] = [[0, 0], [w, 0], ...back];
      const s: Space = { outline, wall: outline.map((_, i) => i > 0 && rnd() < 0.6), width: w, turn: { left: [0, 0, 22, 45, 90][Math.floor(rnd() * 5)], right: [0, 0, 22, 45, 90][Math.floor(rnd() * 5)] }, shelves: Math.floor(rnd() * 3) };
      const line = thrown(() => planned(s));
      if (line) { said.set(line.replace(/[\d./ ]+(in|mm)/g, "#"), (said.get(line) ?? 0) + 1); continue; }
      try { sound(s, n); } catch (e) { throw new Error(`space ${n} ${JSON.stringify(s)}: ${(e as Error).message}`); }
      made++;
    }
    expect(made).toBeGreaterThan(20);
    // What it refuses, it refuses in words a person can act on.
    for (const line of said.keys()) expect(line).toMatch(/^[A-Z].*\.$/);
  }, 60_000);

  it("is cut in a metric document, with bands on, and with thicker stock", () => {
    for (const s of Object.values(besideCorner)) {
      sound(s, 3, {}, true);
      sound(s, 4, { band: true });
      sound(s, 5, { thickness: 0.752 * IN, frontThickness: 0.752 * IN });
    }
  }, 60_000);
});

describe("worked by hand", () => {
  it("an alcove 30 x 24: 1/16 in at each cabinet, 1/2 in at the wall, and its sides carry the doors", () => {
    const { parts, info } = planned(alcove);
    const size = (n: string) => parts.find((p) => p.name === n)!.blank.map((v) => v / IN);
    // 24 less 1/2 at the wall: the sides run the whole depth and cover the back's ends.
    expect(size("Void left side")[1]).toBeCloseTo(23.5, 6);
    expect(size("Void right side")[1]).toBeCloseTo(23.5, 6);
    // 30 less two 1/16 gaps less two sides.
    expect(size("Void back 1")[0]).toBeCloseTo(30 - 0.125 - 2 * T, 6);
    expect(info.opening / IN).toBeCloseTo(30 - 0.125 - 2 * T, 6);
    expect(info).toMatchObject({ doors: 2, goes: "any", strips: { left: 0, right: 0 } });
    // Counter at 36 1/2 less a 30 mm slab (35.319), down to the sixteenth: from the floor, the ladder's 3 1/2 in its own toe kick.
    expect(size("Void left side")[2]).toBeCloseTo(35.3125, 6);
    expect(size("Toe kick")[2]).toBeCloseTo(3.5, 6);
    expect(names(alcove)).not.toContain("Void left filler");
  });

  it("a bay's corner: its back as long as the wall's inside line, its door between two posts", () => {
    const { parts, info } = planned(bay);
    const back = parts.find((p) => p.name === "Void back 2")!;
    // Opposite the front (depth 16, less 1/2 in and the sheet): it meets the uprights at either end at their inside corners. On the right
    // the wine row's side runs up at 45 degrees, x = y + 14 less (1/16 + t) square off it, and the two meet at 45: the acute corner.
    const y = 16 - 0.5 - T;
    const xr = 14 + y - (1 / 16 + T) * Math.SQRT2;
    // On the left the wall from (-1, 16) to (-8 1/2, 8 1/2) runs at 45 degrees too: x = y - 17, plus its 1/2 in and the sheet.
    const xl = y - 17 + (0.5 + T) * Math.SQRT2;
    expect(back.blank[0] / IN).toBeCloseTo(xr - xl, 6);
    // The posts: an upright leaning out at 45 reaches t / sqrt 2 into the opening at the front (and the gap's), and a post stands 1/32 clear.
    const post = (T + 1 / 16) * Math.SQRT2 - T / Math.SQRT2 + 1 / 32;
    expect(info.opening / IN).toBeCloseTo(14 - 2 * post - 2 * T, 6);
    expect(info).toMatchObject({ doors: 1, goes: "first" });
    const door = parts.find((p) => p.name === "Door")!;
    expect(door.blank[0] / IN).toBeCloseTo(14 - 2 * post - 0.125, 6);
  });

  it("a blind end: a 3 in filler where the fronts meet square, and a finished panel behind the neighbour", () => {
    const { parts, info } = planned(blind);
    expect(info.strips.right / IN).toBeCloseTo(3, 6);
    const strip = parts.find((p) => p.name === "Void right filler")!;
    // From the neighbour's front: its door's thickness, then the gap (1/8).
    expect(strip.copies[0].at[0] / IN + 3).toBeCloseTo(36 - T - 0.125, 6);
    // The shut part of the front has an upright 1/16 in behind the neighbour.
    const shut = parts.find((p) => p.name === "Void back 1")!;
    expect(shut.copies[0].at[1] / IN).toBeCloseTo(1 / 16, 6);
    expect(info.goes).toBe("first");
  });

  it("says how it goes in: any time, before its neighbours, or put together where it stands", () => {
    const of = (s: Space) => planned(s).info.goes;
    expect(of(alcove)).toBe("any");
    expect(of(bay)).toBe("first");
    expect(of(blind)).toBe("first");
    // Walls that close in on the front from both sides: wider behind than its way in.
    const flask: Space = { outline: [[0, 0], [24, 0], [32, 16], [-8, 16]], wall: [false, true, true, true], width: 24 };
    expect(of(flask)).toBe("built");
    expect(of({ ...flask, wall: [false, false, true, true] })).toBe("first");
  });

  it("the order: the longest upright down, the decks in it, then round both ways, the posts from the front, the doors last", () => {
    const { steps } = planned(bay);
    expect(steps.map((s) => [s.kind, s.pieces.join(", "), s.to ?? ""])).toEqual([
      ["lay", "Void back 2", ""], ["decks", "Void top, Void bottom, Void shelf 1", ""],
      ["upright", "Void back 1", "Void back 2"], ["upright", "Void back 3", "Void back 2"], ["upright", "Void back 4", "Void back 3"],
      ["post", "Void right post", ""], ["post", "Void left post", ""], ["kick", "Toe kick", ""], ["door", "Door", ""],
    ]);
    // The decks' tongues, 1/4 less 0.5 mm, go past the first upright's ends: at 45 degrees on the right, 135 on the left.
    const tongue = 0.25 - 0.5 / 25.4;
    expect(steps[1].pass!.right / IN).toBeCloseTo(tongue / Math.tan(22.5 * DEG), 5);
    expect(steps[1].pass!.left / IN).toBeCloseTo(tongue / Math.tan(67.5 * DEG), 5);
    expect(planned(alcove).steps.map((s) => s.pieces[0])).toEqual(["Void back 1", expect.any(String), "Void right side", "Void left side", "Toe kick", "Left door", "Right door"]);
  });

  it("its bottom's floor is the space's, less the gaps, the uprights and the posts' corners", () => {
    const { parts } = planned(alcove, { dadoStop: 0.5 * IN });
    const bottom = parts.find((p) => p.name === VOID_BOTTOM)!;
    const tongue = 0.25 - 0.5 / 25.4;
    const [w, d] = [30 - 0.125 - 2 * T, 23.5 - T];
    // Tongues on three sides; notched at the front corners for the dado's stop, the 1/4 in bit and 1/32.
    const floor = (w + 2 * tongue) * (d + tongue) - 2 * tongue * (0.5 + 0.25 + 1 / 32);
    expect(volumeOf(bottom.mesh) / IN ** 3).toBeCloseTo(floor * T, 5);
  });
});

describe("one that hangs: an upper across the corner", () => {
  const strip: Space = { ...corner, fillers: { right: 2.25 } };
  it("closed, clear of itself, of the walls and of the doors beside it, in either hand and with a strip", () => {
    for (const [k, s] of [corner, strip, mirror(strip), { ...corner, shelves: 0 }].entries()) sound(s, 60 + k);
    sound(strip, 70, {}, true);
    sound(strip, 71, { band: true });
  }, 60_000);

  it("in the thinnest and the thickest sheet on hand", () => {
    for (const t of [V20.carcass, V20.front]) sound(strip, 72, { thickness: t, frontThickness: t });
  }, 60_000);

  it("lists the laminate under it as big as the floor between its backs, and one that stands lists none", () => {
    const L = 0.9;
    const lam = { lamName: "Test blue", lamThick: L / 1000, lamUnder: "same" };
    /** What is left to see from below, found on the meshes: the bottom's and the posts' undersides where no back is. */
    const seen = (s: Space) => {
      const every = pieces(planned(s, lam).parts);
      const backs = every.filter((p) => /^Void back/.test(p.name));
      const up = every.filter((p) => /^Void (bottom|left|right)/.test(p.name) && Math.abs(p.lo[2] - L / 25.4) < 1e-6);
      expect(up.length).toBe(3);
      const at: [number, number][] = [];
      for (let x = -12; x < 40; x += 0.103) for (let y = 0.011; y < 34; y += 0.103)
        if (up.some((p) => holds(p, [x, y, p.lo[2] + 0.01])) && !backs.some((p) => holds(p, [x, y, 0.02]))) at.push([x, y]);
      const sizes = Array.from({ length: 90 }, (_, k) => {
        const [c, n] = [Math.cos(k * DEG), Math.sin(k * DEG)];
        const span = (f: (p: [number, number]) => number) => at.reduce(([a, b], p) => [Math.min(a, f(p)), Math.max(b, f(p))], [1e9, -1e9]);
        const [u, v] = [span(([x, y]) => x * c + y * n), span(([x, y]) => y * c - x * n)].map(([a, b]) => b - a);
        return [Math.max(u, v), Math.min(u, v)];
      });
      return sizes.reduce((a, b) => (b[0] * b[1] < a[0] * a[1] ? b : a));
    };
    const listed = (s: Space, over: object = lam) => planned(s, over).parts.flatMap((p) => (p.bom ?? []).flatMap((b) => readPiece(b.item) ?? [])).filter((p) => p.what === "underside");
    for (const s of [corner, strip, mirror(strip), { ...corner, hang: { ...corner.hang!, open: true as const } }, { ...alcove, hang: corner.hang }]) {
      const got = listed(s);
      expect(got.length).toBe(1);
      const [long, short] = [got[0].along / IN, got[0].across / IN].sort((a, b) => b - a);
      const need = seen(s);
      for (const [a, b] of [[long, need[0]], [short, need[1]]]) {
        expect(a).toBeGreaterThan(b - 0.01);
        expect(a).toBeLessThan(b + 0.3);
      }
    }
    expect(listed(corner, {})).toEqual([]);
    expect(listed(alcove)).toEqual([]);
  }, 60_000);

  it("has no toe kick, and hangs where it is asked: its sides and backs from its bottom to its top", () => {
    const p = planned(strip);
    const list = pieces(p.parts);
    expect(list.some((q) => /kick/i.test(q.name))).toBe(false);
    expect(p.steps.some((s) => s.kind === "kick")).toBe(false);
    expect(p.frame.translation[2] / IN).toBeCloseTo(54, 9);
    expect(p.name).toBe("Corner upper 1");
    for (const q of list.filter((x) => /^Void (back|left post|right post)/.test(x.name))) expect([q.lo[2], q.hi[2]], q.name).toEqual([expect.closeTo(0, 6), expect.closeTo(39, 6)]);
  });

  it("worked by hand: two whole backs to screw to the walls, 1/8 in off them", () => {
    const p = planned(strip);
    const len = (n: string) => p.parts.find((x) => x.name === n)!.blank.map((v) => v / IN);
    const at = (n: string) => pieces(p.parts).find((x) => x.name === n)!;
    // A wall's back: 25 1/4 less 1/8 at the other wall and 1/16 and a sheet at its open end. One of the two gives up a sheet more to the other.
    const whole = 25.25 - 0.125 - 1 / 16;
    const backs = p.parts.filter((x) => x.name.startsWith("Void back")).map((x) => x.blank[0] / IN).sort((a, b) => b - a);
    expect(backs).toHaveLength(4);
    for (const b of backs.slice(0, 2)) { expect(b).toBeLessThanOrEqual(whole + 1e-6); expect(b).toBeGreaterThan(whole - 2 * T - 1e-6); }
    for (const n of ["Void back 2", "Void back 3"]) expect(len(n)[2]).toBeCloseTo(39, 6);
    // The corner of the space is 37 1/4 / sqrt 2 behind the front; 1/8 off each of two walls at 45 degrees is 1/8 sqrt 2 nearer.
    expect(Math.max(at("Void back 2").hi[1], at("Void back 3").hi[1])).toBeCloseTo(37.25 / Math.SQRT2 - 0.125 * Math.SQRT2, 5);
  });

  it("says where its door is: its hinge side, its faces and its pull, as the meshes have them", () => {
    for (const s of [strip, mirror(strip)]) for (const hinge of ["left", "right"] as const) {
      const p = planVoid(readVoid(askOf(s, { hinge })), { draft: defaults(false), project: project(), metric: false });
      const door = pieces(p.parts).find((q) => q.name === "Door")!;
      expect(p.leaves).toHaveLength(1);
      const l = p.leaves![0];
      expect([l.x0, l.x1, -l.face, -l.back].map((v) => v / IN)).toEqual([door.lo[0], door.hi[0], door.lo[1], door.hi[1]].map((v) => expect.closeTo(v, 4)));
      expect(l.hinge).toBe(hinge);
      // The strip is at the other end's side of the door or its own, never over it.
      const filler = pieces(p.parts).find((q) => /filler$/.test(q.name))!;
      expect(Math.min(Math.abs(filler.lo[0] - door.hi[0]), Math.abs(door.lo[0] - filler.hi[0]))).toBeCloseTo(0.125, 4);
    }
    expect(planned(alcove)).not.toHaveProperty("leaves");
  });

  it("with no doors: open shelves between its posts, no strip, nothing in front", () => {
    const { list, ...p } = sound({ ...corner, hang: { ...corner.hang!, open: true } }, 80);
    expect(list.some((q) => /door|filler|cleat/i.test(q.name))).toBe(false);
    expect(p.leaves).toEqual([]);
    expect(p.steps.some((s) => s.kind === "door" || s.kind === "filler")).toBe(false);
    expect(p.info.opening).toBeGreaterThan(planned(corner).info.opening - 1e-9);
    const ask = readVoid(askOf({ ...corner, hang: { ...corner.hang!, open: true } }));
    expect(unpackVoid({ ...packVoid(ask, p.from, false), frame: p.frame })!.ask.hang).toMatchObject({ open: true });
    expect(thrown(() => readVoid({ ...askOf(corner), hang: { bottom: 1.4, height: 1, open: "yes" } }))).toMatch(/doors/);
  });

  it("stands clear of the floor: a base cabinet below it is no clash, one at its height is", () => {
    const at = { draft: defaults(false), project: project(), metric: false, taken: new Set<string>(), fillers: [] };
    const cab = (z: number, height: number) => ({ id: 1, name: "B1", width: 1, depth: 1, height: height * IN, world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [-0.3, 0, z * IN] } }) as never;
    expect(planMakeVoid(askOf(strip), { ...at, others: [cab(0, 36)] }).name).toBe("Corner upper 1");
    expect(thrown(() => planMakeVoid(askOf(strip), { ...at, others: [cab(54, 30)] }))).toMatch(/^B1 stands in this space/);
    const foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[];
    expect(planMakeVoid(askOf(strip), { ...at, others: [], fillers: [{ name: "Void filler 1", foot, lo: 0, hi: 36 * IN }] }).name).toBe("Corner upper 1");
    expect(thrown(() => planMakeVoid(askOf(strip), { ...at, others: [], fillers: [{ name: "Corner upper 1", foot, lo: 54 * IN, hi: 93 * IN }] }))).toMatch(/already in this space/);
    expect(thrown(() => planMakeVoid(askOf(alcove), { ...at, others: [], fillers: [{ name: "Corner upper 1", foot, lo: 54 * IN, hi: 93 * IN }] }))).toBeNull();
  });

  it("is kept with where it hangs, and planned again the same", () => {
    const ask = readVoid(askOf(strip));
    const p = planVoid(ask, { draft: defaults(false), project: project(), metric: false });
    const kept = packVoid(ask, p.from, false);
    const back = unpackVoid({ ...kept, frame: p.frame })!;
    expect(back.ask.hang).toEqual({ bottom: expect.closeTo(54 * IN, 6), height: expect.closeTo(39 * IN, 6) });
    const again = buildVoid(back.ask, back.sizes, back.metric);
    expect(pieces(again.parts).map((q) => [q.name, ...q.lo, ...q.hi].map((v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 + 0 : v)))).toEqual(pieces(p.parts).map((q) => [q.name, ...q.lo, ...q.hi].map((v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 + 0 : v))));
    expect(unpackVoid({ ...kept, frame: p.frame, v: { ...kept.v, u: "54" } })).toBeNull();
    expect(kept.v.u).toEqual([expect.closeTo(54 * IN, 6), expect.closeTo(39 * IN, 6)]);
    expect(packVoid(readVoid(askOf(alcove)), planned(alcove).from, false).v).not.toHaveProperty("u");
  });

  it("refuses a height nobody could hang it at, and one that both hangs and stands", () => {
    const ask = askOf(corner);
    for (const hang of [null, {}, { bottom: 0, height: 1 }, { bottom: 54, height: 39 }, { bottom: 1.4, height: NaN }, { bottom: 1.4, height: 0 }, { bottom: "54", height: 1 }])
      expect(thrown(() => readVoid({ ...ask, hang })), JSON.stringify(hang)).toBe("Say how high it hangs and how tall it is.");
    expect(thrown(() => readVoid({ ...ask, top: 0.9 }))).toMatch(/not both/);
    expect(thrown(() => planned({ ...corner, hang: { bottom: 54, height: 2 } }))).toMatch(/\.$/);
  });
});

describe("what it is asked", () => {
  const ok = askOf(alcove);
  it("takes a good question, and turns it to where the space is", () => {
    const at = { ...ok, outline: ok.outline.map(([x, y]) => [2 - y, 3 + x]), front: { at: [2, 3], dir: [0, 1], width: 30 * IN } };
    const ask = readVoid(at);
    expect(ask.frame.linear).toEqual([[0, -1, 0], [1, 0, 0], [0, 0, 1]]);
    expect(ask.frame.translation).toEqual([2, 3, 0]);
    expect(ask.outline[2][0] / IN).toBeCloseTo(30, 6);
    expect(ask.outline[2][1] / IN).toBeCloseTo(24, 6);
  });
  it("refuses anything else in one line", () => {
    const bad: [string, object | null][] = [
      ["nothing", null], ["no outline", { ...ok, outline: undefined }], ["two corners", { ...ok, outline: ok.outline.slice(0, 2) }],
      ["a corner that is not a number", { ...ok, outline: [[0, NaN], ...ok.outline.slice(1)] }], ["walls for another shape", { ...ok, wall: [true] }],
      ["no front", { ...ok, front: undefined }], ["a front that is no direction", { ...ok, front: { ...ok.front, dir: [2, 0] } }],
      ["clockwise", { ...ok, outline: [...ok.outline].reverse() }], ["a corner that turns back", { ...ok, outline: [[0, 0], [1, 0], [1, 1], [0.5, 0.2], [0, 1]], wall: Array(5).fill(false), front: { ...ok.front, width: 1 } }],
      ["shelves past the most", { ...ok, shelves: MAX_SHELVES + 1 }], ["half a shelf", { ...ok, shelves: 0.5 }], ["a filler less than nothing", { ...ok, fillers: { left: -1 } }],
      ["neighbours on the floor", { ...ok, top: 0 }], ["neighbours of no height", { ...ok, top: NaN }], ["neighbours in inches", { ...ok, top: 34.5 }], ["a height in words", { ...ok, top: "36" }],
      ["a hinge on top", { ...ok, hinge: "top" }], ["something else to replace", { ...ok, replace: "n1" }],
    ];
    for (const [what, data] of bad) expect(thrown(() => readVoid(data)), what).toMatch(/^[A-Z].*\.$/);
  });
  it("is as high as the cabinets beside it, by the meshes; at the project's own height nothing changes", () => {
    for (const s of Object.values(besideCorner)) {
      const own = planned(s);
      const at = (top: number) => planVoid(readVoid(askOf(s, { top })), { draft: defaults(false), project: project(), metric: false });
      // To a tenth of a millimetre it is the project's height: every number is the one it was.
      for (const same of [own.sizes.height, own.sizes.height + 0.00005]) expect({ ...at(same), frame: null }).toEqual({ ...own, frame: null });
      const low = at(33.375 * IN);
      const [was, now] = [pieces(own.parts), pieces(low.parts)];
      expect(now.map((p) => p.name)).toEqual(was.map((p) => p.name));
      const top = (ps: typeof now) => Math.max(...ps.map((p) => p.hi[2]));
      expect(top(now)).toBeCloseTo(33.375, 6);
      const down = top(was) - top(now);
      expect(down).toBeGreaterThan(1);
      now.forEach((p, i) => {
        const full = /^Void (back|left|right)/.test(p.name) || /door$/i.test(p.name);
        // What reaches the top comes down by the difference; the floor, the kick and every plan size stay.
        if (full) expect(was[i].hi[2] - p.hi[2], p.name).toBeCloseTo(down, 6);
        if (full || p.name === VOID_BOTTOM || p.name === "Toe kick") expect(p.lo[2], p.name).toBeCloseTo(was[i].lo[2], 6);
        for (const k of [0, 1]) expect([p.lo[k], p.hi[k]], p.name).toEqual([was[i].lo[k], was[i].hi[k]].map((v) => expect.closeTo(v, 6)));
      });
    }
    expect(thrown(() => planVoid(readVoid(askOf(alcove, { top: 5 * IN })), { draft: defaults(false), project: project(), metric: false }))).toMatch(/\.$/);
  });
  it("says why a space is no cabinet", () => {
    expect(thrown(() => planned({ ...alcove, outline: [[0, 0], [30, 0], [30, 3], [0, 3]] }))).toMatch(/shallow|tight/);
    expect(thrown(() => planned({ ...alcove, outline: [[0, 0], [3, 0], [3, 24], [0, 24]], width: 3 }))).toMatch(/narrow|tight/);
    expect(thrown(() => planned({ ...alcove, turn: { left: 120 } }))).toMatch(/closes over/);
  });
  it("is cut from the panel's sheet when it is one of the project's, else from the project's first", () => {
    const sheets = [{ name: "Laminated", thickness: 0.752 * IN }, { name: "Birch", thickness: 0.7 * IN }];
    const of = (over: object) => planVoid(readVoid(ok), { draft: { ...defaults(false), ...over }, project: { ...project(), stocks: sheets }, metric: false }).parts.find((p) => p.name === VOID_BOTTOM)!;
    const inches = (p: ReturnType<typeof of>) => [p.material, Math.round((p.blank[2] / IN) * 1e4) / 1e4];
    expect(inches(of({}))).toEqual([expect.stringContaining("Laminated"), 0.752]);
    expect(inches(of({ stock: "Birch", thickness: 0.7 * IN, frontThickness: 0.7 * IN }))).toEqual([expect.stringContaining("Birch"), 0.7]);
    expect(inches(of({ stock: "Birch", thickness: 0.6 * IN }))[1]).toBe(0.752);
  });
  it("its doors take the project's edge pulls as any cabinet's do: the pilots cut in the door, the pull drawn on it and never cut", () => {
    const { style: _style, ...before } = startPulls(false);
    const pulls = { ...before, goldenwarm: { edgeSetback: 0.009, edgeDepth: 0.011, edgeDiameter: 0.0025 } };
    for (const s of [bay, blind]) {
      const p = planVoid(readVoid(askOf(s)), { draft: defaults(false), project: { ...project(), pulls }, metric: false });
      const doors = pieces(p.parts).filter((q) => /door$/i.test(q.name));
      expect(p.shown).toHaveLength(doors.length);
      expect(p.parts.some((x) => x.bought)).toBe(false);
      pieces(p.shown).forEach((pull, i) => {
        expect(p.shown[i].bought).toBe(true);
        const at = (pull.lo[0] + pull.hi[0]) / 2;
        expect(doors.some((d) => at > d.lo[0] && at < d.hi[0]), `pull ${i} on a door`).toBe(true);
      });
      // Two pilots more in each door than the same door with none.
      const plainDoor = planned(s).parts.find((x) => /door$/i.test(x.name))!;
      const door = p.parts.find((x) => /door$/i.test(x.name))!;
      expect(JSON.stringify(door.mesh)).not.toBe(JSON.stringify(plainDoor.mesh));
      expect(door.blank).toEqual(plainDoor.blank);
    }
  });
  it("one that hangs is opened from below, as any upper is, made, kept and planned again; one that stands from above", () => {
    const { style: _style, ...before } = startPulls(false);
    const pulls = { ...before, goldenwarm: { edgeSetback: 0.009, edgeDepth: 0.011, edgeDiameter: 0.0025 } };
    const at = { draft: defaults(false), project: { ...project(), pulls }, metric: false };
    // 5 ft tall too: that is a tall cabinet's height, and a tall one is pulled at its side.
    for (const height of [39, 61]) {
      const ask = readVoid(askOf({ ...corner, hang: { bottom: 30, height } }));
      const p = planVoid(ask, at);
      const kept = unpackVoid({ ...packVoid(ask, p.from, false), frame: p.frame })!;
      for (const made of [p, buildVoid(kept.ask, kept.sizes, kept.metric)]) {
        const door = made.parts.find((x) => /door$/i.test(x.name))!;
        // The pilots, 9 mm up from the door's lower edge, 128 mm apart.
        const rings = door.mesh.faces.flatMap((f) => f.slice(1)).map((ring) => [0, 2].map((k) => ring.map((i) => door.mesh.positions[i][k] * 1000)).map((v) => [(Math.min(...v) + Math.max(...v)) / 2, Math.max(...v) - Math.min(...v)]));
        const pilots = rings.filter(([x]) => Math.abs(x[1] - 2.5) < 0.1).map(([x, z]) => [x[0], z[0]]).sort((a, b) => a[0] - b[0]);
        expect(pilots.map((c) => c[1])).toEqual([expect.closeTo(9, 1), expect.closeTo(9, 1)]);
        expect(pilots[1][0] - pilots[0][0]).toBeCloseTo(128, 1);
        const [pull] = pieces(made.shown);
        expect(pull.hi[2]).toBeLessThan(1);
        expect(pull.hi[0] - pull.lo[0]).toBeCloseTo(150 / 25.4, 4);
      }
    }
    const [low] = pieces(planVoid(readVoid(askOf(bay)), at).shown);
    expect(low.lo[2]).toBeGreaterThan(20);
  });
  it("its doors show the project's lower pulls, each on a door", () => {
    const pulls = { ...startPulls(false), style: { finish: "black" as const, upperDoor: "knob" as const, upperDrawer: "knob" as const, lowerDoor: "arch" as const, lowerDrawer: "cup" as const } };
    for (const s of [bay, blind]) {
      const p = planVoid(readVoid(askOf(s)), { draft: defaults(false), project: { ...project(), pulls }, metric: false });
      expect(p.sizes).toMatchObject({ doorLook: "arch", pullFinish: "black" });
      const doors = pieces(p.parts).filter((q) => /door$/i.test(q.name));
      const shown = pieces(p.shown);
      expect(shown).toHaveLength(doors.length);
      for (const g of shown) expect(doors.some((d) => g.lo[0] > d.lo[0] && g.hi[0] < d.hi[0] && g.lo[2] > d.lo[2] && g.hi[2] < d.hi[2] && Math.abs(g.hi[1] - d.lo[1]) < 1e-6)).toBe(true);
    }
  });
  it("is named after the last one, and takes nothing from the panel's own cabinet but its stock", () => {
    const over = { ...defaults(false), layout: "drawers" as const, blind: "left" as const, endLeft: "panel" as const, dados: false };
    const p = planVoid(readVoid(ok), { draft: over, project: project(), metric: false, taken: new Set(["Void filler 1"]) });
    expect(p.name).toBe("Void filler 2");
    expect(p.parts.map((x) => x.name).sort()).toEqual(planned(alcove).parts.map((x) => x.name).sort());
  });
});

describe("one that stands on the floor", () => {
  // Taken from the code before a filler could hang (dev at fcf26353), by this test run there: its parts, frames, steps and settings. A change
  // here changes what the machine cuts for fillers already in people's kitchens: pin it again only when that is what was meant.
  const PINNED: Record<string, string> = {
    "alcove/frame/in": "8250d13c33dc140f",
    "alcove/frame/mm": "9f7b310abc7b0aa1",
    "alcove/toekick/in": "f4cd0ab1b72e647d",
    "alcove/toekick/mm": "72e5342fc6af69d7",
    "bay/frame/in": "81a12e7ba9fa7360",
    "bay/frame/mm": "ecaa5992ff8f479d",
    "bay/toekick/in": "78d45e5927c192fd",
    "bay/toekick/mm": "7b0c7c4107013a84",
    "blind end/frame/in": "5145ed0611622e5d",
    "blind end/frame/mm": "0c5d7991100f0360",
    "blind end/toekick/in": "054f66a765996e41",
    "blind end/toekick/mm": "431f2a2a79b0ecd0",
    "blind end, mirrored/frame/in": "b5da61e18c43f222",
    "blind end, mirrored/frame/mm": "06fece58369495d8",
    "blind end, mirrored/toekick/in": "bed7a48770012ca3",
    "blind end, mirrored/toekick/mm": "ace947249e031ffb",
    "bay, mirrored/frame/in": "0aeba4ca83788444",
    "bay, mirrored/frame/mm": "625e4c531b985e98",
    "bay, mirrored/toekick/in": "e23aa0e7a0d3e747",
    "bay, mirrored/toekick/mm": "e730b8726cf00d07",
  };
  /** To a billionth of a metre: the last bit of a sine differs between processors. */
  const steady = (_k: string, v: unknown) => (typeof v === "number" ? Math.round(v * 1e9 + 1 / 3) : v);
  it("is byte for byte what it was before a filler could hang", () => {
    const got: Record<string, string> = {};
    for (const [k, s] of Object.entries(besideCorner)) for (const base of ["frame", "toekick"] as const) for (const metric of [false, true])
      for (const [v, over] of Object.entries({ plain: {}, v20: { thickness: V20.carcass, frontThickness: V20.front }, band: { band: true } })) {
        const p = planVoid(readVoid(askOf(s)), { draft: { ...defaults(metric), ...over }, project: project(base), metric });
        const all = got[`${k}/${base}/${metric ? "mm" : "in"}`];
        got[`${k}/${base}/${metric ? "mm" : "in"}`] = createHash("sha256").update((all ?? "") + v + JSON.stringify(p, steady)).digest("hex").slice(0, 16);
      }
    expect(got).toEqual(PINNED);
  });
});
