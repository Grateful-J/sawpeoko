// The corner upper's block in the Room panel (plugins/room-layout/cornerblock.js), against a stand-in for the Cabinet generator that answers with
// the real one's planning: what is shown for a corner, the door that is made, what a press asks, and what the check says of one that stands.
// Every body is read by the app's own panel reader, which refuses a field it does not know.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planMakeVoid, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { readProject } from "../../plugins/cabinet-generator/project.js";
import { createCorner } from "../../plugins/room-layout/cornerblock.js";
import { cornerFit, roomAfter, type Piece } from "../../plugins/room-layout/cornerfit.js";
import type { Cab, Corner, Room } from "../../plugins/room-layout/room.js";
import { MAKE, OFFERS, type Field } from "../../plugins/room-layout/voidblock.js";
import type { Filler } from "../../plugins/room-layout/voidspace.js";
import { V20 } from "../cam/v20Stock";
import { hung, kitchen, onWindowWall, upper, type Hand } from "./corner.testkit";
import { checkBody } from "./panel";
import { project } from "./void.testkit";

const IN = 0.0254;
const say = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;
const settle = () => new Promise((r) => setTimeout(r, 0)).then(() => new Promise((r) => setTimeout(r, 0)));
const UPPERS = { depth: 12 * IN, height: 39 * IN, bottom: 54 * IN };

function stand(room: Room, cabs: Cab[] = [], on = true, proj = project(), over: object = {}) {
  const box = (c: Cab) => ({ ...c, width: c.max[0] - c.min[0], depth: c.max[1] - c.min[1], height: c.max[2] - c.min[2], world: { linear: c.world.linear, translation: c.min } });
  const here = { room, cabs, hung: [] as Filler[], pieces: [] as Piece[] };
  const asks: [string, Record<string, unknown>][] = [];
  const notes: [string, string | undefined][] = [];
  const planned: Corner[] = [];
  const at = () => ({ draft: { ...defaults(false), ...over }, project: proj, metric: false, say, others: here.cabs.map(box) as never[], fillers: [], taken: new Set<string>() });
  const c = createCorner({
    ask: async (_plugin, request, data) => {
      asks.push([request, data as Record<string, unknown>]);
      if (!on) throw new Error("It is not enabled.");
      if (request === OFFERS) return voidOffers(data, at());
      const p = planMakeVoid(data, at());
      const q = data as Filler & { front: { at: [number, number]; dir: [number, number]; width: number }; hang: { bottom: number; height: number; open?: true; pull?: number } };
      here.cabs = here.cabs.filter((x) => !p.gone.some((g) => g.id === x.id));
      here.hung = [{ id: 70, name: p.name, by: q.by, outline: q.outline, wall: q.wall, width: q.front.width, at: q.front.at, dir: q.front.dir, turn: q.turn, fillers: q.fillers, shelves: q.shelves, hinge: q.hinge,
        height: q.hang.bottom + q.hang.height, proud: 0.02, bottom: q.hang.bottom, tall: q.hang.height, open: !!q.hang.open, leaves: p.leaves, ...(p.ask.inside ? { inside: p.ask.inside } : {}), ...(p.slide ? { slide: p.slide } : {}), ...(p.pulled ? { pull: q.hang.pull, pulled: p.pulled } : {}) }];
      return { id: 70, name: p.name, info: p.info };
    },
    notify: (t, k) => void notes.push([t, k]), fmt: say, redraw: () => {}, refresh: () => {}, metric: () => false, now: () => here, uppers: () => UPPERS,
    after: async (x) => void (here.room = roomAfter(here.room, here.cabs, x, cornerFit(here.room, here.cabs, x, false)).room),
    plan: (x) => void planned.push(x),
  });
  const fields = () => { const f = c.fields(); checkBody(f); return f; };
  return { c, here, asks, notes, planned, fields, of: (id: string) => fields().find((f) => f.id === id) as Field };
}
const inches = (v: unknown) => (v as number) / IN;

for (const hand of [1, -1] as Hand[]) describe(hand === 1 ? "a corner between a microwave and a window" : "the same corner in a mirror", () => {
  const at = () => { const { wall, other, right } = upper(kitchen(hand)); return { wall, other, right }; };
  // The door hinges at the window's end, away from the microwave: its right as you face the corner, or its left in the mirror.
  const hinge = hand === 1 ? "right" : "left";

  it("one press makes one cabinet with one 15 in door that opens past the microwave", async () => {
    const { c, here, asks, notes, of, fields } = stand(kitchen(hand));
    expect(c.start(at())).toBe("");
    expect(of("cornerHead").text).toBe("Corner upper · 25.25 in along walls 1 and 2");
    expect(of("cornerMake")).toMatchObject({ label: "Make it", primary: true, disabled: true });
    await settle();
    expect(of("cornerSays").text).toBe(`15 in door, hinged on the ${hinge}. It opens past the hood with 0.46 in to spare.`);
    expect(of("cornerSays").more).toContain("The front is 17.36 in. The 2.36 in left is a strip at the free end");
    expect(of("cornerMake").disabled).toBe(false);
    const before = asks.length;
    fields();
    await settle();
    // Drawn again without asking again.
    expect(asks).toHaveLength(before);
    await c.press("cornerMake");
    expect(notes).toEqual([["Made Corner upper 1.", undefined]]);
    const made = asks.filter((a) => a[0] === MAKE);
    expect(made).toHaveLength(1);
    const leaf = here.hung[0].leaves!;
    expect(leaf).toHaveLength(1);
    expect(inches(leaf[0].x1 - leaf[0].x0)).toBeCloseTo(15, 5);
    expect(leaf[0].hinge).toBe(hinge);
    expect(fields()).toEqual([]);
    // It stands, and nothing is wrong with it or the room.
    expect(c.findings(here.hung, true)).toEqual([]);
  });

  it("takes the place of the upper that hangs there, and says so on the button", async () => {
    const { c, here, asks, of } = stand(kitchen(hand), [hung(hand, "Q1", 1.5, 19), hung(hand, "R1", 56, 20)]);
    c.start(at());
    await settle();
    expect(of("cornerMake").label).toBe("Make it in place of Q1");
    await c.press("cornerMake");
    expect(asks.find((a) => a[0] === MAKE)![1].instead).toEqual([hung(hand, "Q1", 1.5, 19).id]);
    expect(here.cabs.map((x) => x.name)).toEqual(["R1"]);
  });

  it("is in line with the upper it comes to, measured from the wall, and else as deep as the project's", () => {
    const base = kitchen(hand);
    // In the corner: Q1, 11.22 in deep, which goes. K1, its sides 11.5 in deep on a back that holds it 1/2 in off the window's wall.
    const q1 = { ...hung(hand, "Q1", 1.5, 19), sideDepth: 11.22 * IN };
    const k1 = (u: number): Cab => { const k = { ...onWindowWall(hand, "K1", u, 20), sideDepth: 11.5 * IN }; const [x, y, z] = k.world.translation; return { ...k, world: { ...k.world, translation: [x + hand * 0.5 * IN, y, z] } }; };
    const run = (id: string, wall: number, from: number, to: number) => ({ id, wall, kind: "wall" as const, from: from * IN, to: to * IN, ...UPPERS, depth: 12.75 * IN });
    const deep = (room: Room, ...cabs: Cab[]) => { const x = stand(room, cabs); x.c.start(at()); return inches(x.of("cornerDepth").value); };
    const room = { ...base, runs: [...base.runs, run("Q", 0, 94.25, 118.5), run("K", 1, 40, 110)] };
    expect(deep(room, q1)).toBeCloseTo(12, 6);
    // Past the window it is not beside it; with no window it is.
    expect(deep(room, q1, k1(85))).toBeCloseTo(12, 6);
    expect(deep({ ...room, openings: [] }, q1, { ...k1(40), sideDepth: 11.75 * IN })).toBeCloseTo(12.25, 6);
  });

  it("the trim of the upper it took the place of is pointed out, with one press to select it when nothing else would be", async () => {
    const { c, here } = stand(kitchen(hand));
    c.start(at());
    await settle();
    await c.press("cornerMake");
    const piece = (id: number, name: string): Piece => ({ kind: "instance", id, name, boxes: [{ min: [hand === 1 ? 2 * IN : -3 * IN, 10 * IN, 54 * IN], max: [hand === 1 ? 3 * IN : -2 * IN, 12 * IN, 93 * IN] }] });
    here.pieces = [piece(1, "Q1 side filler")];
    expect(c.findings(here.hung, true)).toEqual([{ tone: "warning", text: "Q1 side filler stands where Corner upper 1 hangs, and may still be cut. Select it, then delete or move it.", fix: { kind: "picks", what: "it", picks: [{ kind: "instance", id: 1 }] } }]);
    here.pieces = ["A", "B", "C", "D", "E", "A"].map((n, k) => piece(k, n));
    expect(c.findings(here.hung, true)).toMatchObject([{ text: "A, B, C and 2 more stand where Corner upper 1 hangs, and may still be cut. Select them, then delete or move them.", fix: { what: "them", picks: { length: 6 } } }]);
    // In a group: selected from outside it, all of the group would be, and Delete would take the other cabinets' trim too. No button does that.
    here.pieces = [piece(1, "A"), { ...piece(2, "B"), inside: "Trim" }];
    expect(c.findings(here.hung, true)).toEqual([{ tone: "warning", text: 'A and B stand where Corner upper 1 hangs, and may still be cut. Delete or move them in the Outliner, in "Trim".' }]);
    here.pieces = [];
    expect(c.findings(here.hung, true)).toEqual([]);
  });

  it("the microwave deeper or nearer later, the check says so, and one press makes the door fit", async () => {
    const { c, here } = stand(kitchen(hand));
    c.start(at());
    await settle();
    await c.press("cornerMake");
    const a = here.room.appliances![0];
    here.room = { ...here.room, appliances: [{ ...a, hood: { ...a.hood!, depth: 19 * IN } }] };
    const [f] = c.findings(here.hung, true);
    expect(f).toMatchObject({ tone: "error", fix: { kind: "corner", cab: 70 } });
    expect(f.text).toMatch(/^Corner upper 1: its door (meets the hood at \d+ degrees|passes the hood by only [\d.]+ in)\.$/);
    await c.refit(here.hung, 70);
    const leaf = here.hung[0].leaves![0];
    expect(inches(leaf.x1 - leaf.x0)).toBeLessThan(15);
    expect(c.findings(here.hung, true)).toEqual([]);
  });
});

describe("a door the planner cuts to its own steps", () => {
  // Sizes rounded for the shop and laminated edges: doors a little wide or narrow of a whole quarter inch, as in the owner's kitchen.
  for (const laminate of V20.laminate) it(`is found, opens, and is what is made, its laminate ${laminate * 1000} mm`, async () => {
    const shop = readProject({ ...project(), dealerFronts: true, shop: true, stocks: [{ name: "Plain birch", thickness: V20.carcass }, { name: "Double-faced", thickness: V20.front }], facing: { name: "Laminate", thickness: laminate, sheets: { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: false, under: "same" } } }, false)!;
    const { c, here, of } = stand(kitchen(1), [], true, shop);
    const { wall, other, right } = upper(kitchen(1));
    c.start({ wall, other, right });
    await settle();
    expect(of("cornerWhy")).toBeUndefined();
    await c.press("cornerMake");
    const [leaf] = here.hung[0].leaves!;
    const wide = inches(leaf.x1 - leaf.x0);
    // Not a whole quarter: that is what this holds. Its faces are the dealer's sheet, 0.780 in.
    expect(Math.abs(wide * 4 - Math.round(wide * 4))).toBeGreaterThan(0.01);
    // The nearest to 15 in, what a whole-size door is here: within a sixteenth.
    expect(Math.abs(wide - 15)).toBeLessThan(1 / 16);
    expect(leaf.face).toBeCloseTo(V20.front, 6);
    expect(c.findings(here.hung, true)).toEqual([]);
  });
});

describe("what the block lets be chosen", () => {
  const room = kitchen(1);
  const at = { wall: 0, other: 1, right: upper(room).right };

  it("open shelves have no door to check; shelves, sizes and the hinge side are asked as chosen", async () => {
    const { c, asks, of, fields } = stand(room);
    c.start(at);
    c.change("cornerFront", "open", null);
    c.change("cornerShelves", "3", null);
    await settle();
    expect(of("cornerSays").text).toMatch(/^Open shelves across the corner\./);
    expect(fields().some((f) => f.id === "cornerHinge")).toBe(false);
    await c.press("cornerMake");
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ shelves: 3, hang: expect.objectContaining({ open: true }) })]);
  });

  it("the other hinge side meets the microwave, whatever the width, or takes a narrower door: never one that does not open", async () => {
    const { c, of } = stand(room);
    c.start(at);
    c.change("cornerHinge", "left", null);
    await settle();
    const says = of("cornerSays"), why = of("cornerWhy");
    expect(!!says).not.toBe(!!why);
    if (why) expect(of("cornerMake").disabled).toBe(true);
    if (why) expect(of("cornerOpenFix").label).toBe("Open shelves instead");
  });

  it("a reach past the microwave is refused with the one that fits on a button", async () => {
    const { c, asks, of } = stand(room);
    c.start(at);
    c.change("cornerReach", 30 * IN, 30 * IN);
    await settle();
    expect(of("cornerWhy").text).toBe("Leave room for the range hood.");
    expect(of("cornerMake").disabled).toBe(true);
    // A press that gets through anyway is refused too.
    await c.press("cornerMake");
    expect(asks.filter((a) => a[0] === MAKE)).toEqual([]);
    expect(of("cornerReachFix").label).toBe("Reach 25.25 in");
    await c.press("cornerReachFix");
    await settle();
    expect(of("cornerMake").disabled).toBe(false);
    expect(of("cornerReach").value / IN).toBeCloseTo(25.25, 6);
  });

  it("where nothing stops it a typed reach past one door's width is brought back", async () => {
    const { c, of } = stand({ ...room, appliances: [], openings: [] });
    c.start(at);
    c.change("cornerReach", 40 * IN, 40 * IN);
    await settle();
    expect(of("cornerWhy").text).toBe("Its front is wider than one 24 in door.");
    expect(of("cornerReachFix").label).toBe("Reach 24 in");
  });

  it("too little wall for a door says so and offers open shelves", async () => {
    const { c, of } = stand({ ...room, openings: [{ ...room.openings[0], from: 20 * IN }] });
    c.start(at);
    await settle();
    expect(of("cornerWhy").text).toBe("There is 18.5 in to the window: one with a door needs 20.49 in.");
    await c.press("cornerOpenFix");
    await settle();
    expect(of("cornerMake").disabled).toBe(false);
  });

  it("planned only, it goes to the room's own editor; not in a square corner, it says so; with the Cabinet generator off, too", async () => {
    const { c, planned, fields } = stand(room);
    c.start(at);
    c.change("cornerFront", "plan", null);
    expect(planned).toHaveLength(1);
    expect(fields()).toEqual([]);
    expect(c.start({ wall: 0, other: 2, right: at.right })).toBe("Choose a square inside corner with two connected walls.");
    const off = stand(room, [], false);
    off.c.start(at);
    await settle();
    expect(off.of("cornerWhy").text).toBe("Enable Cabinet generator to make it.");
    expect(off.of("cornerMake").disabled).toBe(true);
  });

  it("with no microwave drawn it keeps room for one and says so", async () => {
    const { c, of } = stand(kitchen(1, "nothing"));
    c.start(at);
    await settle();
    expect(of("cornerSupposed").text).toContain("No microwave is drawn over the range");
    expect(of("cornerSays").text).toContain("15 in door");
  });
});

describe("one that stands", () => {
  const room = kitchen(1);
  const at = { wall: 0, other: 1, right: upper(room).right };
  const made = async () => {
    const s = stand(room);
    s.c.start(at);
    await settle();
    await s.c.press("cornerMake");
    return s;
  };

  it("selected, its block changes it in place; anything else selected puts the block away", async () => {
    const { c, here, asks, notes, of, fields } = await made();
    c.selected(here.hung, 70);
    await settle();
    expect(of("cornerHead").text).toMatch(/^Corner upper 1 · 25\.25 in along walls [12] and [12]$/);
    expect(of("cornerMake")).toMatchObject({ label: "Update it", disabled: false });
    expect(of("cornerFront").options).toHaveLength(3);
    c.change("cornerShelves", "4", null);
    await settle();
    await c.press("cornerMake");
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ replace: 70, shelves: 4 })]);
    expect(notes[1][0]).toBe("Updated Corner upper 1.");
    expect(here.room.corners).toHaveLength(1);
    c.selected(here.hung, null);
    c.selected(here.hung, 70);
    expect(fields().length).toBeGreaterThan(0);
    c.selected(here.hung, null);
    expect(fields()).toEqual([]);
  });

  it("deleted, or its room's place lost, one button puts the room right; nothing is said while some are unknown", async () => {
    const { c, here } = await made();
    expect(c.findings([], true)).toEqual([expect.objectContaining({ fix: { kind: "corners", what: "Free the corner" } })]);
    expect(c.findings([], false)).toEqual([]);
    here.room = { ...here.room, corners: undefined };
    expect(c.findings(here.hung, true)).toEqual([expect.objectContaining({ tone: "warning", fix: { kind: "corners", what: "Keep its place" } })]);
    here.hung = [{ ...here.hung[0], outline: here.hung[0].outline.map(([x, y]) => [x + 0.1, y]) }];
    expect(c.findings(here.hung, false)[0].text).toMatch(/^Corner upper 1 is in no corner of the room any more\./);
  });

  it("beside a door whose pull it turns on to, it says where it stops", async () => {
    const { c, here } = await made();
    // The sink wall's cabinet, its pull at its corner end: 26 in from the corner, 12 3/4 to 13 5/8 in out from the wall.
    here.cabs = [{ ...hung(1, "K1", 25.25, 16.75), world: { linear: [[0, 0, 0], [0, 0, 0], [0, 0, 1]], translation: [0, 0, 0] }, min: [0, 0, 0], max: [0, 0, 0], pulls: [{ min: [12.75 * IN, 25.4 * IN, 55 * IN], max: [13.625 * IN, 26.4 * IN, 61 * IN] }] }];
    const [f] = c.findings(here.hung, true);
    // Its hinge is beside that pull: the door hardly opens, so it is an error.
    expect(f.tone).toBe("error");
    expect(f.text).toMatch(/^Corner upper 1: its door stops at \d+ degrees on K1's pull\. Hinge that door on the corner side\.$/);
    expect(f.fix).toEqual({ kind: "hinge", cab: here.cabs[0].id, what: "K1" });
    // Worked by hand: the pull's near corner is 0.60 out and 0.11 along from the hinge at (13.02, 25.29), 10.3 degrees round; the door is shut at -45.
    expect(Math.abs(Number(/at (\d+) degrees/.exec(f.text)![1]) - 55.3)).toBeLessThan(3);
    // Hinged on the corner side its pull is at the window's end, out of the way.
    here.cabs[0].pulls = [{ min: [12.75 * IN, 40.8 * IN, 55 * IN], max: [13.625 * IN, 41.8 * IN, 61 * IN] }];
    expect(c.findings(here.hung, true)).toEqual([]);
  });
});

describe("what is on each level", () => {
  const at = () => { const { wall, other, right } = upper(kitchen(1)); return { wall, other, right }; };
  const inside = (asks: [string, Record<string, unknown>][]) => asks.filter((a) => a[0] === MAKE).at(-1)![1].inside;
  const T = "turntable", S = "shelf";
  const levels = (x: ReturnType<typeof stand>) => x.fields().filter((f) => f.id?.startsWith("cornerLevel_")).map((f) => f.value);

  it("behind a door each starts with a turntable, as wide as fits; one press makes them", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    expect(levels(x)).toEqual([]);
    await settle();
    expect(x.of("cornerLevel_0")).toMatchObject({ label: "Bottom level", value: T, options: [{ value: T, label: "Turntable, 16.5 in" }, { value: "tray", label: "Slide-out tray, 10.5 in x 14 in" }, { value: S, label: "Plain shelf" }] });
    expect(x.of("cornerLevel_2").label).toBe("Level 3");
    expect(x.of("cornerSays").more).toContain("still lifts out through the door.");
    expect(x.of("cornerSteps").more).toContain("Tilt turntable 1, turntable 2 and turntable 3 in through the door opening");
    await x.c.press("cornerMake");
    expect(inside(x.asks)).toEqual([T, T, T]);
    expect(x.here.hung[0].inside).toEqual([T, T, T]);
    expect(x.c.findings(x.here.hung, true)).toEqual([]);
  });

  it("the door is the one it has on plain shelves", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    const says = x.of("cornerSays").text;
    for (const i of [0, 1, 2]) x.c.change(`cornerLevel_${i}`, S, null);
    // The choice stays put while the answer comes.
    expect(levels(x)).toEqual([S, S, S]);
    await settle();
    expect(x.of("cornerSays").text).toBe(says);
    expect(x.of("cornerSays").more).not.toContain("turntable");
    await x.c.press("cornerMake");
    // Plain shelves are asked for as they were before there were turntables.
    expect("inside" in x.asks.at(-1)![1]).toBe(false);
  });

  it("open shelves start plain, and take one when it is picked", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    x.c.change("cornerFront", "open", null);
    await settle();
    expect(levels(x)).toEqual([S, S, S]);
    x.c.change("cornerLevel_1", T, null);
    await settle();
    await x.c.press("cornerMake");
    expect(inside(x.asks)).toEqual([S, T, S]);
  });

  it("a level too tight for one says so, and is a plain shelf even if one was picked while it had room", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    x.c.change("cornerLevel_0", T, null);
    // Open, 20 in out and six shelves: 9.9 in between its posts, and 4.8 in from shelf to shelf.
    x.c.change("cornerFront", "open", null);
    x.c.change("cornerReach", null, 20 * IN);
    x.c.change("cornerShelves", "6", null);
    await settle();
    const tight = x.of("cornerLevel_0");
    expect([tight.value, tight.options]).toEqual([S, [{ value: S, label: "Plain shelf, too tight for more" }]]);
    expect(x.of("cornerMake").disabled).toBe(false);
    await x.c.press("cornerMake");
    expect("inside" in x.asks.at(-1)![1]).toBe(false);
  });

  it("a slide-out tray where it is picked, beside a turntable and a plain shelf, kept with the cabinet", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    expect(x.of("cornerSays").more).not.toContain("tray");
    x.c.change("cornerLevel_0", "tray", null);
    x.c.change("cornerLevel_2", S, null);
    expect(levels(x)).toEqual(["tray", T, S]);
    await settle();
    expect(x.of("cornerSays").more).toContain("A tray is a low drawer box.");
    expect(x.of("cornerSteps").more).toContain("Screw the runners to the strips");
    await x.c.press("cornerMake");
    expect(inside(x.asks)).toEqual(["tray", T, S]);
    expect(x.here.hung[0].slide!.out / IN).toBeCloseTo(15, 6);
    expect(x.c.findings(x.here.hung, true)).toEqual([]);
    // Open shelves have no strip by the microwave: a tray straight out would meet it, so there is none to pick, and why is said.
    x.c.selected(x.here.hung, 70);
    x.c.change("cornerFront", "open", null);
    await settle();
    expect(levels(x)).toEqual([S, T, S]);
    expect(x.of("cornerLevel_0").options!.map((o: { value: string }) => o.value)).not.toContain("tray");
    expect(x.of("cornerSays").more).toBe("No level takes a slide-out tray: One would meet the hood on its way out.");
    // With no range by the corner they do.
    x.here.room = { ...x.here.room, appliances: [] };
    x.fields();
    await settle();
    expect(levels(x)).toEqual(["tray", T, S]);
  });

  it("the check finds a tray that can no longer slide out, as a microwave is hung deeper than it was", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    x.c.change("cornerLevel_0", "tray", null);
    await settle();
    await x.c.press("cornerMake");
    expect(x.c.findings(x.here.hung, true)).toEqual([]);
    x.here.room = { ...x.here.room, appliances: x.here.room.appliances!.map((a) => ({ ...a, hood: a.hood && { ...a.hood, depth: 27 * IN } })) };
    expect(x.c.findings(x.here.hung, true).map((f) => f.text)).toContain("Corner upper 1: its trays cannot slide out past the hood. Select it and choose a turntable or a plain shelf there.");
  });

  it("one that stands keeps what is on its levels, and gets nothing it was not asked for", async () => {
    const x = stand(kitchen(1));
    x.c.start(at());
    await settle();
    x.c.change("cornerLevel_2", S, null);
    await settle();
    await x.c.press("cornerMake");
    x.c.selected(x.here.hung, 70);
    await settle();
    expect(levels(x)).toEqual([T, T, S]);
    // One more shelf: the new level is plain.
    x.c.change("cornerShelves", "3", null);
    await settle();
    expect(levels(x)).toEqual([T, T, S, S]);
    x.c.change("cornerShelves", "2", null);
    await settle();
    await x.c.press("cornerMake");
    expect(inside(x.asks)).toEqual([T, T, S]);
    // Its door made to fit again: the same levels.
    await x.c.refit(x.here.hung, 70);
    expect(inside(x.asks)).toEqual([T, T, S]);
    // One from before there were turntables.
    x.here.hung = x.here.hung.map(({ inside: _, ...f }) => f);
    x.c.selected(x.here.hung, null);
    x.c.selected(x.here.hung, 70);
    await settle();
    expect(levels(x)).toEqual([S, S, S]);
  });
});

// Each plans whole cabinets over and over: under a second here, and over three on a busy GitHub runner.
describe("a pull-out under the door", { timeout: 20_000 }, () => {
  const at = (room: Room) => { const { wall, other, right } = upper(room); return { wall, other, right }; };
  const started = async (room: Room, cabs: Cab[] = [], line?: number) => {
    const x = stand(room, cabs);
    x.c.start(at(room));
    x.c.change("cornerFront", "pull", null);
    if (line !== undefined) x.c.change("cornerPull", null, line * IN);
    for (let i = 0; i < 6; i++) await settle();
    return x;
  };
  const made = (x: ReturnType<typeof stand>) => x.asks.filter((a) => a[0] === MAKE).at(-1)![1] as unknown as { hang: { pull?: number }; inside?: string[]; shelves: number };
  const buttons = (x: ReturnType<typeof stand>) => x.fields().filter((f) => f.type === "button").map((f) => f.label);

  for (const hand of [1, -1] as Hand[]) it(`${hand === 1 ? "" : "in a mirror, "}its front runs on from the microwave's top, and both it and the door clear the microwave`, async () => {
    const x = await started(kitchen(hand));
    expect(x.of("cornerFront").value).toBe("pull");
    // The hood of this kitchen: 36 in range, 19 in gap, 17 1/16 in tall; the cabinet hangs at 54 in.
    expect(inches(x.of("cornerPull").value)).toBeCloseTo(36 + 19 + 17.0625 - 54, 6);
    expect(x.of("cornerSays").text).toBe(`14.75 in door, hinged on the ${hand === 1 ? "right" : "left"}, over a pull-out 10.25 in x 14 in inside. It opens past the hood with 0.71 in to spare.`);
    expect(x.of("cornerSays").more).toContain("The pull-out has two open levels, each 7.38 in high");
    // The shelf between them is the floor behind the door, so it is not counted; and the pull-out has the bottom level.
    expect(x.of("cornerShelves")).toMatchObject({ label: "Shelves behind the door", value: "2" });
    expect(x.of("cornerShelves").options!.map((o: { label: string }) => o.label)).toEqual(["0", "1", "2", "3", "4", "5"]);
    expect(x.fields().filter((f) => f.id?.startsWith("cornerLevel_")).map((f) => [f.label, f.value])).toEqual([["Over the pull-out", "turntable"], ["Level 3", "turntable"]]);
    await x.c.press("cornerMake");
    expect(x.notes).toEqual([["Made Corner upper 1.", undefined]]);
    expect([made(x).inside, inches(made(x).hang.pull)]).toEqual([["pullout", "turntable", "turntable"], expect.closeTo(18.0625, 6)]);
    expect(x.c.findings(x.here.hung, true)).toEqual([]);
    // By hand: the front comes straight out at 45 degrees, its microwave end at least 1/4 in from the microwave's near front corner.
    const f = x.here.hung[0];
    const corner = [hand * 25.75, 16.5].map((v, k) => v * IN - f.at[k]);
    const along = corner[0] * f.dir[0] + corner[1] * f.dir[1];
    const end = hand === 1 ? f.pulled!.x0 - along : along - f.pulled!.x1;
    expect(inches(end)).toBeGreaterThanOrEqual(0.25 - 1e-6);
    expect(inches(end)).toBeLessThan(0.6);
  });

  it("with nothing beside it to run on from, it starts at 18 in and no more than half the cabinet", async () => {
    const free = { ...kitchen(1), appliances: [] };
    // Nor does one that hangs level with it, or one higher but away from the corner.
    const x = await started(free, [hung(1, "A", 26, 20), { ...hung(1, "B", 60, 20), min: [60 * IN, 0, 70 * IN] }]);
    expect(inches(x.of("cornerPull").value)).toBeCloseTo(18, 6);
    x.c.change("cornerHeight", null, 30 * IN);
    expect(inches(x.of("cornerPull").value)).toBeCloseTo(15, 6);
    // Typed, it stays.
    x.c.change("cornerPull", null, 17 * IN);
    x.c.change("cornerHeight", null, 36 * IN);
    expect(inches(x.of("cornerPull").value)).toBeCloseTo(17, 6);
    await settle();
    await x.c.press("cornerMake");
    expect(inches(made(x).hang.pull)).toBeCloseTo(17, 6);
  });

  it("with no microwave drawn it runs on from the bottom of the cabinet over the microwave's place", async () => {
    const x = await started({ ...kitchen(1, "nothing") }, [{ ...hung(1, "O1", 25.75, 30), min: [25.75 * IN, 0, 72.0625 * IN] }]);
    expect(inches(x.of("cornerPull").value)).toBeCloseTo(18.0625, 6);
    expect(x.of("cornerMake").disabled).toBe(false);
  });

  for (const [line, why, fix] of [[4, /^The pull-out is too short/, 5.5], [27, /pull hole .* fixed shelf/, 26], [38, /^No room is left for a door/, 30], [60, /^Say how tall/, 30]] as [number, RegExp, number][])
    it(`${line} in high cannot be made: it says why, with the nearest that can on a button`, async () => {
      const x = await started(kitchen(1), [], line);
      expect(x.of("cornerWhy").text).toMatch(why);
      expect(x.of("cornerMake").disabled).toBe(true);
      expect(buttons(x)).toContain(`Make the pull-out ${fix} in high`);
      await x.c.press("cornerLineFix");
      await settle();
      expect(x.of("cornerWhy")).toBeUndefined();
      expect(x.of("cornerMake").disabled).toBe(false);
    });

  it("where no height can be made, one press makes it one wide door", async () => {
    // Its half inch sheet is thinner than the runners take.
    const x = stand(kitchen(1), [], true, project(), { drawerThickness: V20.box });
    x.c.start(at(kitchen(1)));
    await settle();
    const before = x.asks.length;
    x.c.change("cornerFront", "pull", null);
    for (let i = 0; i < 6; i++) await settle();
    expect(x.of("cornerWhy").text).toMatch(/takes drawer sides/);
    expect(buttons(x)).toEqual(["One wide door instead", "Make it", "Cancel"]);
    // Once, once more for the height as it is, and once for six others: the same answer to all is not about the height.
    expect(x.asks.length - before).toBe(3);
    await x.c.press("cornerDoorFix");
    await settle();
    expect(x.of("cornerFront").value).toBe("door");
    expect(x.of("cornerMake").disabled).toBe(false);
    await x.c.press("cornerMake");
    expect([made(x).inside, "pull" in made(x).hang]).toEqual([["turntable", "turntable", "turntable"], false]);
  });

  it("kept when the cabinet is changed, and taken out again by choosing one wide door", async () => {
    const x = await started(kitchen(1), [], 17);
    await x.c.press("cornerMake");
    x.c.selected(x.here.hung, 70);
    await settle();
    expect([x.of("cornerFront").value, inches(x.of("cornerPull").value)]).toEqual(["pull", expect.closeTo(17, 6)]);
    // Its first shelf is the pull-out's lid: it cannot be taken away.
    x.c.change("cornerShelves", "0", null);
    x.c.change("cornerLevel_1", "shelf", null);
    await settle();
    expect(x.of("cornerShelves").value).toBe("1");
    await x.c.press("cornerMake");
    expect([made(x).inside, made(x).shelves]).toEqual([["pullout", "shelf"], 1]);
    x.c.selected(x.here.hung, null);
    x.c.selected(x.here.hung, 70);
    await settle();
    x.c.change("cornerFront", "door", null);
    await settle();
    await x.c.press("cornerMake");
    expect(["inside" in made(x), "pull" in made(x).hang]).toEqual([false, false]);
  });

  it("the check finds one that no longer comes out, and one press makes it fit; a neighbour's pull in its way is named", async () => {
    const x = await started(kitchen(1));
    await x.c.press("cornerMake");
    const was = x.here.hung[0].pulled!;
    // The microwave's front an inch and a half further out: the door still swings past it, the pull-out does not.
    x.here.room = { ...x.here.room, appliances: x.here.room.appliances!.map((a) => ({ ...a, hood: a.hood && { ...a.hood, depth: 17.25 * IN } })) };
    const found = x.c.findings(x.here.hung, true);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ tone: "error", text: "Corner upper 1: its pull-out meets the hood on its way out.", fix: { kind: "corner", cab: 70 } });
    await x.c.refit(x.here.hung, 70);
    expect(x.c.findings(x.here.hung, true)).toEqual([]);
    expect(inches(x.here.hung[0].pulled!.x0 - was.x0)).toBeGreaterThan(0.2);
    expect(made(x).inside).toEqual(["pullout", "turntable", "turntable"]);
    // A pull on the window's side, in the front's way.
    const mid = x.here.hung[0];
    const spot = [0, 1].map((k) => mid.at[k] + mid.dir[k] * mid.width / 2 + (k ? -mid.dir[0] : mid.dir[1]) * 4 * IN);
    x.here.cabs = [{ ...onWindowWall(1, "P1", 24, 20), min: [200, 200, 54 * IN], max: [201, 201, 93 * IN], fronts: undefined, pulls: [{ min: [spot[0] - 0.01, spot[1] - 0.01, 60 * IN], max: [spot[0] + 0.01, spot[1] + 0.01, 66 * IN] }] }];
    expect(x.c.findings(x.here.hung, true)[0]).toMatchObject({ tone: "error", text: "Corner upper 1: its pull-out meets P1's pull on its way out. Hinge that door on the corner side.", fix: { kind: "hinge", what: "P1" } });
  });
});
