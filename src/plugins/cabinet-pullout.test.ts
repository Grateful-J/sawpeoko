// A corner upper with a tall pull-out under its door (plugins/cabinet-generator/pullout.js, voidbox.js). Where everything stands, what it stands on
// and its way out are read off the finished meshes alone; its box is held to Blum's rule worked out here.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { pullOutBox } from "../../plugins/cabinet-generator/pullout.js";
import { planVoid, readVoid, stepLines, type Inside } from "../../plugins/cabinet-generator/voidbox.js";
import { packVoid, rebuilt, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { startPulls } from "../cam/project";
import { V20 } from "../cam/v20Stock";
import { askOf, bay, bearing, clashes, corner, IN, mirror, moved, pieces, project, random, type P3, type Piece, type Space } from "./void.testkit";

/** The half inch sheet's second reading: the first, 11.40, is under what these runners take and is refused. */
const BOX = 0.0116;
const birch = { thickness: V20.carcass, frontThickness: V20.front, drawerThickness: BOX };
const facing = { thickness: 1.016e-3, name: "HDL", sheets: { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: false, under: "same" as const } };
const at = (over: object = {}, metric = false, under = false) => ({ draft: { ...defaults(metric), ...birch, ...over }, project: { ...project(), ...(under ? { facing } : {}) }, metric });
const pulling = (s: Space, pull = 18): Space => ({ ...s, hang: { ...s.hang!, pull } });
const ask = (s: Space, over?: Inside[]) => readVoid(askOf(s, { inside: ["pullout", ...(over ?? Array(s.shelves ?? 1).fill("shelf"))] }));
const plan = (s: Space, over?: Inside[], ...a: Parameters<typeof at>) => planVoid(ask(s, over), at(...a));
/** The owner's: a 14.91 in door hinged at the window's end, the rest of the front a strip by the microwave. */
const owners = pulling({ ...corner, fillers: { right: 2.5817, left: null } });
const near = (v: number, w: number, digits = 4) => expect(v).toBeCloseTo(w, digits);
const isBox = (q: Piece) => /^Pull-out /.test(q.name) && !/ (strip|front)$/.test(q.name.replace("sub-front", "sub"));

/** Everything the pull-out must be. `line` how high over the cabinet's bottom its front ends. */
function check(p: ReturnType<typeof plan>, line: number, rnd = random(11), { under = 14, gap = 0.125 } = {}) {
  for (const q of [...p.parts, ...p.shown]) {
    expect(q.copies.length, q.name).toBeGreaterThan(0);
    for (const v of [q.blank, ...q.mesh.positions, ...q.copies.map((c) => c.at)]) expect(v.every(Number.isFinite), q.name).toBe(true);
  }
  const every = pieces(p.parts);
  const get = (n: string | RegExp) => every.find((q) => (typeof n === "string" ? q.name === n : n.test(q.name)))!;
  expect(clashes(every, rnd)).toEqual([]);
  /** A front as it is finished, with the strips on its edges. */
  const whole = (q: Piece) => { const lo = q.lo.map((v, k) => v - (q.part.offset?.[k] ?? 0) / IN); return { lo, hi: lo.map((v, k) => v + (q.part.finished ?? q.part.blank)[k] / IN) }; };
  const [front, door] = [get("Pull-out front"), get(/door$/i)].map(whole);
  const [bottom, over, L, R] = [get("Void bottom"), get(/^Void shelf( 1)?$/), get(/^Void left (post|side)$/), get(/^Void right (post|side)$/)];
  // The two fronts: one sheet, one width, in line, a gap apart whose middle is the line and the middle of the shelf behind it.
  for (const k of [0, 1]) { near(front.lo[k], door.lo[k]); near(front.hi[k], door.hi[k]); }
  near(door.lo[2] - front.hi[2], gap);
  near((door.lo[2] + front.hi[2]) / 2, line);
  near((over.lo[2] + over.hi[2]) / 2, line);
  // The strips stand on the bottom against the posts, and Blum's rule is kept: 42 mm between them and the box's inside, 14 mm under it.
  const strips = every.filter((q) => /^Pull-out .* strip$/.test(q.name)).sort((a, b) => a.lo[0] - b.lo[0]);
  expect(strips).toHaveLength(2);
  for (const s of strips) {
    near(s.lo[2], bottom.hi[2]);
    near(s.lo[1], 0);
    expect(bearing(s, [bottom], rnd)).toBeGreaterThan(0.95 * (s.hi[0] - s.lo[0]) * (s.hi[1] - s.lo[1]));
  }
  near(strips[0].lo[0], L.hi[0]);
  near(strips[1].hi[0], R.lo[0]);
  const box = every.filter(isBox);
  const [left, right, sub, back, floor] = ["left", "right", "sub-front", "back", "bottom"].map((n) => get(`Pull-out ${n}`));
  near((strips[1].lo[0] - strips[0].hi[0] - (right.lo[0] - left.hi[0])) * 25.4, 42, 2);
  near((left.lo[2] - bottom.hi[2]) * 25.4, under, 2);
  // Its front is on its sub-front, which reaches high enough to hold it: to within 1 1/2 in of the shelf over it.
  near(sub.lo[1], front.hi[1]);
  expect(over.lo[2] - sub.hi[2]).toBeGreaterThan(0.1);
  expect(over.lo[2] - sub.hi[2]).toBeLessThan(1.5);
  // The back stands on the bottom, and the shelf is held by the sub-front, the back and both rails.
  expect(bearing(back, [floor], rnd)).toBeGreaterThan(0.8 * (back.hi[0] - back.lo[0]) * (back.hi[1] - back.lo[1]));
  const shelf = get("Pull-out shelf");
  if (shelf) {
    const rails = ["left", "right"].map((n) => get(`Pull-out ${n} rail`));
    const t = shelf.hi[2] - shelf.lo[2];
    for (const r of rails) {
      near(r.lo[2], shelf.lo[2]);
      expect(bearing(r, [shelf], rnd)).toBeGreaterThan(0.8 * t * (shelf.hi[1] - shelf.lo[1] - 1));
      expect(bearing(r, [sub, back], rnd)).toBeGreaterThan(1.2 * t);
    }
    near(shelf.hi[1], back.hi[1]);
    expect(shelf.lo[1]).toBeLessThan(sub.hi[1] - 0.15);
    // Two levels, as high as it says, each worth having.
    expect(p.pulled!.levels).toBe(2);
    near(p.pulled!.clear / IN, shelf.lo[2] - floor.hi[2]);
    for (const h of [shelf.lo[2] - floor.hi[2], sub.hi[2] - shelf.hi[2]]) expect(h).toBeGreaterThan(4.9);
  } else {
    expect(p.pulled!.levels).toBe(1);
    near(p.pulled!.clear / IN, over.lo[2] - floor.hi[2]);
  }
  // Nothing has to be turned over: what is cut in the back's front face goes right through.
  const loops = (q: Piece, y: number) => q.faces.filter((f) => f[0].every((v) => Math.abs(v[1] - y) < 1e-6)).flatMap((f) => f.slice(1).map((l) => [0, 2].map((k) => (Math.min(...l.map((v) => v[k])) + Math.max(...l.map((v) => v[k]))) / 2)));
  for (const [x, z] of loops(back, back.lo[1])) expect(loops(back, back.hi[1]).some(([u, v]) => Math.hypot(u - x, v - z) < 1e-6)).toBe(true);
  // Straight out, its front with it, past everything that stays: tried every half inch, as far as it says.
  const out = [...box, get("Pull-out front"), ...pieces(p.shown).filter((q) => q.hi[2] < line)];
  const rest = every.filter((q) => !out.includes(q));
  for (let d = 0.5; d <= box[0].hi[1] - box[0].lo[1]; d += 0.5) expect(clashes([...out.map((q) => moved(q, [0, -d, 0])), ...rest], rnd, 16).filter((c) => c.split(" in ").some((n) => /^Pull-out/.test(n) && !/ strip/.test(n)) && !/^Pull-out [a-z -]+ in Pull-out (?!left strip|right strip)/.test(c))).toEqual([]);
  near(p.pulled!.x0 / IN, front.lo[0]);
  near(p.pulled!.x1 / IN, front.hi[0]);
  expect(p.pulled!.out / IN).toBeGreaterThanOrEqual(left.hi[1] - left.lo[1] + front.hi[1] - front.lo[1] - 1e-6);
  near(p.pulled!.wide / IN, right.lo[0] - left.hi[0]);
  near(p.pulled!.deep / IN, back.lo[1] - sub.hi[1]);
  return every;
}

describe("a pull-out under the door of a corner upper", () => {
  it("the owner's corner: the line level with the microwave's top, two levels, a turntable over it", () => {
    const p = plan(pulling(owners, 18 + 1 / 16), ["turntable", "shelf"]);
    const every = check(p, 18 + 1 / 16);
    expect(every.filter((q) => /^Void turntable/.test(q.name))).toHaveLength(1);
    expect(p.parts.find((q) => q.name === "Drawer front")!.bom!.map((b) => b.sku)).toContain("563H3810B");
    // By hand: 15.0 in between the posts' outer faces less two posts, two strips and Blum's 42 mm; 15 in long less the two ends.
    near(p.pulled!.wide / IN, p.info.opening / IN - (2 * 18.45 + 42) / 25.4, 3);
    near(p.pulled!.deep / IN, 15 - (2 * 11.6) / 25.4, 3);
    // Blum's three screws for the 381 mm runner: 37, 165 and 357 mm from the box's front, 37 mm up.
    const strip = every.find((q) => q.name === "Pull-out left strip")!;
    const holes = new Set(strip.faces.flatMap((f) => f.slice(1)).filter((l) => l.length > 11).map((l) => [1, 2].map((k) => Math.round(((Math.min(...l.map((v) => v[k])) + Math.max(...l.map((v) => v[k]))) / 2 - strip.lo[k]) * 254) / 10).join()));
    expect([...holes].sort((a, b) => parseFloat(a) - parseFloat(b))).toEqual(["37,37", "165,37", "357,37"]);
  });

  it("both hands, metric, laminate under it, any line, and both fronts of the doors' own sheet", () => {
    check(plan(mirror(owners)), 18);
    check(plan(owners, undefined, {}, true), 18, random(11), { under: 14.5, gap: 3 / 25.4 });
    check(plan(owners, undefined, {}, false, true), 18);
    for (const line of [9, 11.3, 15, 22, 25.5]) check(plan(pulling(owners, line)), line);
    const p = plan(owners, undefined, { doorThickness: V20.front, doorStock: "Double-faced" });
    check(p, 18);
    for (const n of ["Drawer front", "Door"]) expect(p.parts.find((q) => q.name === n)!.blank[1]).toBeCloseTo(V20.front, 9);
  });

  it("its laminate underneath is the size of the same cabinet's with no pull-out", () => {
    const under = (p: ReturnType<typeof plan>) => p.parts.flatMap((q) => (q.bom ?? []).map((b) => b.item)).filter((i) => /underside/.test(i));
    const plain = planVoid(readVoid(askOf({ ...owners, hang: corner.hang })), at({}, false, true));
    expect(under(plain)).toHaveLength(1);
    expect(under(plan(owners, undefined, {}, false, true))).toEqual(under(plain));
  });

  it("its front has the project's drawer pull, the door its own: edge pulls at the gap between them, or holes near its top; kept the same", () => {
    /** The holes through or into a front, from its left and its bottom edge (mm), of one width. */
    const holes = (q: Piece, wide: number) => q.faces.flatMap((f) => f.slice(1)).map((l) => [0, 2].map((k) => { const v = l.map((x) => x[k]); return { at: ((Math.min(...v) + Math.max(...v)) / 2 - q.lo[k]) * 25.4, wide: (Math.max(...v) - Math.min(...v)) * 25.4 }; })).filter((h) => Math.abs(h[0].wide - wide) < 0.2 && Math.abs(h[1].wide - wide) < 0.2);
    const { style, ...rest } = startPulls(false);
    const edge = { ...rest, goldenwarm: { edgeSetback: 0.009, edgeDepth: 0.011, edgeDiameter: 0.0025 } };
    const made = (pulls: typeof rest | undefined) => {
      const a = ask(owners);
      const p = planVoid(a, { ...at(), project: { ...project(), pulls } });
      const again = rebuilt(JSON.parse(JSON.stringify({ ...packVoid(a, p.from, false), frame: p.frame })))!;
      for (const q of [p, again]) check(q, 18);
      const flat = (q: Piece) => q.faces.flat(3);
      const front = (q: typeof p | typeof again) => pieces(q.parts).find((x) => x.name === "Pull-out front")!;
      expect(flat(front(again))).toHaveLength(flat(front(p)).length);
      flat(front(again)).forEach((v, i) => expect(Math.abs(v - flat(front(p))[i])).toBeLessThan(1e-4));
      return { p, front: front(p), tall: (front(p).hi[2] - front(p).lo[2]) * 25.4 };
    };
    // Goldenwarm: two pilots 128 mm apart, 9 mm down from its top, centred; a pull drawn on it and one on the door.
    const g = made(edge);
    const pilots = holes(g.front, 2.5).sort((a, b) => a[0].at - b[0].at);
    expect(pilots).toHaveLength(2);
    for (const h of pilots) expect(g.tall - h[1].at).toBeCloseTo(9, 1);
    expect(pilots[1][0].at - pilots[0][0].at).toBeCloseTo(128, 1);
    expect(pieces(g.p.shown)).toHaveLength(2);
    // Its rear flange is 20 mm: the box behind the front stops 25 mm or a little more under the front's top.
    const sub = pieces(g.p.parts).find((x) => x.name === "Pull-out sub-front")!;
    expect((g.front.hi[2] - sub.hi[2]) * 25.4).toBeGreaterThan(24.9);
    expect((g.front.hi[2] - sub.hi[2]) * 25.4).toBeLessThan(26.5);
    // With a look: two holes, as far down as the project's drawers have them, though those are centred.
    const b = made({ ...rest, style } as typeof rest);
    const two = holes(b.front, rest.hole * 1000);
    // Right through: each is in its face and its back.
    expect(two).toHaveLength(4);
    for (const h of two) expect(b.tall - h[1].at).toBeCloseTo(rest.drawer.fromTop * 1000, 1);
    // A project that says nothing of pulls: the panel's own, near the top too.
    const n = made(undefined);
    expect(holes(n.front, n.p.sizes.pullHole * 1000).map((h) => Math.round(n.tall - h[1].at))).toEqual([38, 38, 38, 38]);
    // And none where the project's drawers have none.
    const none = made({ ...rest, drawer: { ...rest.drawer, type: "none" }, upperDrawer: { ...rest.drawer, type: "none" } } as typeof rest);
    expect(none.p.pulled!.out).toBeLessThan(n.p.pulled!.out);
  });

  it("trays and turntables go on the levels over it, never on its own", () => {
    const p = planVoid(ask(owners, ["tray", "turntable"]), { ...at(), tell: true });
    check(p, 18);
    expect(p.rounds![0]).toBe(0);
    expect(p.trays![0]).toBeNull();
    expect(p.trays![1]).not.toBeNull();
    expect(p.parts.flatMap((q) => q.copies.map((c) => c.name)).filter((n) => n === "Tray 1 left")).toHaveLength(1);
  });

  it("is refused, with the reason, where it does not fit", () => {
    const no = (s: Space, why: RegExp | string, over: object = {}) => expect(() => plan(s, undefined, over)).toThrow(why);
    // The measured half inch sheet, 11.40 mm: under what the runners take.
    no(owners, /takes drawer sides/, { drawerThickness: V20.box });
    no(pulling(owners, 4), /^The pull-out is too short/);
    no(pulling(owners, 37.5), /^No room is left for a door over the pull-out/);
    // The shelf over it would stand behind the door's pull, and then too little door is left for two hinges.
    no(pulling(owners, 27), /pull hole .* fixed shelf/);
    no(pulling(owners, 31), /no room for two hinge cups/);
    no(pulling({ ...corner, fillers: { right: 7, left: null } }), /too narrow/);
    for (const bad of [0, -3, 39, NaN, Infinity]) no(pulling(owners, bad), "Say how tall the pull-out's front is");
    const raw = (x: object) => () => readVoid({ ...(askOf(owners, { inside: ["pullout", "shelf", "shelf"] }) as object), ...x });
    const hang = { bottom: 54 * IN, height: 39 * IN };
    expect(raw({ hang: { ...hang, pull: 18 * IN, open: true } })).toThrow("Say how tall the pull-out's front is");
    expect(raw({ hang })).toThrow("A pull-out goes on the bottom level");
    expect(raw({ hang: undefined })).toThrow("A pull-out goes on the bottom level");
    expect(raw({ inside: ["shelf", "shelf", "shelf"] })).toThrow("A pull-out goes on the bottom level");
    expect(raw({ inside: ["pullout"], shelves: 0 })).toThrow("A pull-out goes on the bottom level");
    expect(raw({ inside: ["shelf", "pullout", "shelf"] })).toThrow("Say what is on each level.");
  });

  it("50 corners of any size, with any line: refused in words, or everything where it should be", () => {
    const rnd = random(20261220);
    let made = 0;
    for (let k = 0; k < 50; k++) {
      const [r, d] = [22 + 8 * rnd(), 10 + 4 * rnd()];
      const [f, q] = [(r - d) * Math.SQRT2, d / Math.SQRT2];
      const line = 8 + 20 * rnd();
      const s = pulling({ ...corner, outline: [[0, 0], [f, 0], [f + q, q], [f / 2, (r + d) / Math.SQRT2], [-q, q]], width: f, shelves: 1 + Math.floor(3 * rnd()), fillers: rnd() < 0.5 ? { left: null, right: 1 + 2 * rnd() } : { left: 1 + 2 * rnd(), right: null } }, line);
      let p: ReturnType<typeof plan>;
      try { p = plan(s); } catch (e) { expect((e as Error).message).toMatch(/^[A-Z].{15,}\.$/); continue; }
      made++;
      check(p, line, rnd);
    }
    expect(made).toBeGreaterThan(20);
  }, 60_000);

  it("is kept, planned again the same, and refused by a version that does not know it", () => {
    const a = ask(owners, ["turntable", "tray"]);
    const p = planVoid(a, at());
    const kept = JSON.parse(JSON.stringify({ ...packVoid(a, p.from, false), frame: p.frame }));
    expect([kept.v.i, kept.v.q]).toEqual(["dtp", 0.4572]);
    const flat = (parts: typeof p.parts) => parts.map((q) => [q.name, q.blank.map((v) => +v.toFixed(5)), q.copies.map((c) => [c.name, c.at.map((v) => +v.toFixed(5))])]);
    expect(flat(rebuilt(kept)!.parts)).toEqual(flat(p.parts));
    // Either half of it alone is no cabinet.
    expect(rebuilt({ ...kept, v: { ...kept.v, q: undefined } })).toBeNull();
    expect(rebuilt({ ...kept, v: { ...kept.v, i: "stp" } })).toBeNull();
  });

  it("goes together in order, one straight way each, and says so; the room is told where it goes", () => {
    const p = plan(owners, ["turntable", "shelf"]);
    const rnd = random(5);
    const every = pieces(p.parts);
    const there: Piece[] = [];
    for (const st of p.steps) {
      const these = st.pieces.map((n) => every.find((q) => q.name === n)!);
      expect(these.every(Boolean), st.kind).toBe(true);
      if (["strips", "pullout", "door", "front"].includes(st.kind)) for (let d = 0.5; d < 30; d += 1.5) {
        const by = st.from!.map((v) => v * d) as P3;
        expect(clashes([...these.map((q) => moved(q, by)), ...there], rnd, 12).filter((c) => these.some((q) => c.includes(q.name)) && !these.some((q) => these.some((x) => c.startsWith(`${q.name} in ${x.name} at`)))), `${st.kind} ${d}`).toEqual([]);
      }
      there.push(...these);
    }
    expect(there.map((q) => q.name).sort()).toEqual(every.map((q) => q.name).sort());
    const lines = stepLines(p.steps, p.info, (m) => `${(m / IN).toFixed(2)} in`);
    expect(lines.at(-1)).toBe("Screw the pull-out front on from inside it, its edges in line with the door's and the gap between them even.");
    expect(lines.join("\n")).toContain("the pull-out shelf in the sub-front's dado, then the back onto the bottom with the shelf's tongue through its slot.");
    expect(lines.join("\n")).not.toMatch(/drawer 1|undefined/i);
    const [a] = voidOffers({ spaces: [askOf(owners, { inside: ["pullout", "shelf", "shelf"] })] }, { ...at(), say: String });
    if ("why" in a) throw new Error(a.why);
    expect(a.pulled).toEqual(p.pulled);
    expect(a.leaves).toHaveLength(1);
    expect(voidOffers({ spaces: [askOf(bay, {})] }, { ...at(), say: String })[0]).not.toHaveProperty("pulled");
  });

  it("the box by hand: 16 in tall in 1/2 in stock", () => {
    const o = { high: 16 * IN, floor: 0.75 * IN, ds: 0.5 * IN, gd: 0.25 * IN, nl: 15 * IN, inside: 10 * IN, bit: 0.25 * IN, fit: 0, panelGap: 0, metric: false, down: (m: number) => m };
    const b = pullOutBox(o);
    // (16 - 0.75 - 0.5) / 2 = 7.375 in a level; the shelf 0.75 + 7.375 up; a rail with the sides' 1.75 in lip over it.
    near(b.clear / IN, 7.375);
    near(b.shelf!.z0 / IN, 8.125);
    near(b.sideH / IN, 2.5);
    near(b.shelf!.rail[2] / IN, 2.25);
    near(b.backTop / IN, 10.375);
    // From the dado's floor, 1/4 in into the sub-front, to the back's rear face: 15 - 0.5 + 0.25.
    near(b.shelf!.size[1] / IN, 14.75);
    expect(pullOutBox({ ...o, high: 11 * IN }).shelf).toBeNull();
    expect(() => pullOutBox({ ...o, high: 3 * IN })).toThrow("too short");
    expect(() => pullOutBox({ ...o, inside: 4 * IN })).toThrow("too narrow");
  });
});
