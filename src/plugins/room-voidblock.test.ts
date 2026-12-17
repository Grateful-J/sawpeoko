// The Void tool's block at the top of the Room panel (plugins/room-layout/voidblock.js), against a stand-in for the Cabinet generator that
// answers with the real one's planning: what is shown for a space, what a press asks, a filler selected, and one whose space has changed.
// Every body is read by the app's own panel reader, which refuses a field it does not know.
import { describe, expect, it, vi } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planMakeVoid, voidOffers } from "../../plugins/cabinet-generator/voidkeep.js";
import { emptyRoom, type Cab, type Room } from "../../plugins/room-layout/room.js";
import { ASK_AGAIN, createVoid, LIST, MAKE, OFFERS, readFillers, type Field } from "../../plugins/room-layout/voidblock.js";
import { refitOf, type Filler } from "../../plugins/room-layout/voidspace.js";
import { checkBody } from "./panel";
import { project } from "./void.testkit";

const IN = 0.0254;
const say = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;
const bay: Room = { ...emptyRoom(), walls: { ...emptyRoom().walls, pts: ([[100, 100], [22, 100], [0, 78], [0, 22], [22, 0], [100, 0]] as [number, number][]).map(([x, y]) => [x * IN, y * IN]), closed: false, flip: false } };
const cab = (id: number, o: [number, number], linear: number[][], w: number, d: number): Cab => ({ id, name: `Base ${id}`, kind: "base", sideDepth: d * IN, min: [0, -0.75 * IN, 0], max: [w * IN, d * IN, 31 * IN], world: { linear, translation: [o[0] * IN, o[1] * IN, 3.5 * IN] } });
/** On the back wall facing +x, and on the top wall facing -y, from `x` on. */
const back = cab(1, [24, 54], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], 24, 24);
const top = (x: number) => cab(2, [x, 88], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 30, 12);
const cabs = [back, top(34)];
const spot: [number, number] = [14 * IN, 84 * IN];
const settle = () => new Promise((r) => setTimeout(r, 0));

function stand(on = true) {
  const at = { draft: defaults(false), project: project(), metric: false, say, others: [], fillers: [], taken: new Set<string>() };
  const asks: [string, unknown][] = [];
  const notes: [string, string | undefined][] = [];
  const redraw = vi.fn();
  const here: Filler[] = [];
  const v = createVoid({
    ask: async (plugin, request, data) => {
      expect(plugin).toBe("com.sawhorse3d.cabinet-generator");
      asks.push([request, data]);
      if (!on) throw new Error("It is not enabled.");
      if (request === OFFERS) return voidOffers(data, at);
      if (request === LIST) return here;
      const p = planMakeVoid(data, at);
      const q = data as Filler & { front: { at: [number, number]; dir: [number, number]; width: number }; replace: number | null };
      const id = 50 + asks.length;
      here.splice(0, here.length, { id, name: "Void filler 1", by: q.by, outline: q.outline, wall: q.wall, width: q.front.width, at: q.front.at, dir: q.front.dir, turn: q.turn, fillers: q.fillers, shelves: q.shelves, hinge: q.hinge, height: p.sizes.height, proud: 0.75 * IN });
      return { id, name: "Void filler 1", info: p.info };
    },
    notify: (t, k) => void notes.push([t, k]),
    fmt: say,
    redraw,
  });
  const fields = () => { const f = v.fields(); checkBody(f); return f; };
  return { v, asks, notes, redraw, here, fields, of: (id: string) => fields().find((f) => f.id === id) as Field };
}

describe("a space clicked", () => {
  it("is asked about once, then says its doors, how it goes in and its build order, and one press makes it", async () => {
    const { v, asks, notes, fields, of, redraw } = stand();
    expect(fields()).toEqual([]);
    expect(v.click(bay, cabs, spot)).toBe("");
    expect(of("voidMake")).toMatchObject({ label: "Make it", primary: true, disabled: true });
    await settle();
    expect(redraw).toHaveBeenCalled();
    expect(of("voidHead").text).toBe("Void filler · 14.14 in front, 16.97 in deep");
    expect(of("voidSays").text).toMatch(/^1 door, [\d.]+ in clear\. Cut from plywood, 0\.72 in\. Set it in before the cabinets beside it\.$/);
    expect(of("voidMake").disabled).toBe(false);
    expect(of("voidSteps").more.split("\n")[0]).toMatch(/^1\. Lay back \d down/);
    fields();
    expect(asks.map((a) => a[0])).toEqual([OFFERS]);
    await v.press("voidMake");
    expect(asks.map((a) => a[0])).toEqual([OFFERS, MAKE]);
    expect((asks[1][1] as { replace: unknown }).replace).toBeNull();
    expect(notes).toEqual([["Made Void filler 1. Set it in before the cabinets beside it.", undefined]]);
    expect(fields()).toEqual([]);
  });

  it("its shelves, hinge side and filler strips can be changed; each change is asked about, and the press makes what is shown", async () => {
    const { v, asks, of } = stand();
    v.click(bay, cabs, spot);
    await settle();
    v.change("voidShelves", "3", null);
    v.change("voidHinge", "right", null);
    v.change("voidLeft", null, 1 * IN);
    await settle();
    expect(of("voidLeft").value / IN).toBeCloseTo(1, 6);
    expect(of("voidHinge").value).toBe("right");
    v.change("voidShelves", "99", null);
    expect(of("voidShelves").value).toBe("6");
    v.change("voidShelves", "3", null);
    await settle();
    await v.press("voidMake");
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ shelves: 3, hinge: "right", fillers: { left: 1 * IN, right: null } })]);
  });

  it("where nothing can be made it says why and the button is off; with the Cabinet generator off it says so", async () => {
    const { v, of } = stand();
    v.click(bay, cabs, spot);
    v.change("voidLeft", null, 12 * IN);
    await settle();
    expect(of("voidWhy")).toMatchObject({ tone: "warning", text: expect.stringMatching(/narrow/) });
    expect(of("voidMake").disabled).toBe(true);
    const off = stand(false);
    off.v.click(bay, cabs, spot);
    await settle();
    expect(off.of("voidWhy").text).toBe("Enable Cabinet generator to make it.");
    expect(off.of("voidMake").disabled).toBe(true);
  });

  it("no space: the reason, no block; Cancel puts the block away", async () => {
    const { v, fields } = stand();
    expect(v.click(bay, cabs, [70 * IN, 50 * IN])).toMatch(/open on a side/);
    expect(fields()).toEqual([]);
    v.click(bay, cabs, spot);
    await v.press("voidCancel");
    expect(fields()).toEqual([]);
  });

  it("the space under the cursor is worked out once while the cursor stays in it", () => {
    const { v } = stand();
    const a = v.hover(bay, cabs, spot);
    expect(a.space?.by).toBe("corner");
    expect(v.hover(bay, cabs, [spot[0] + IN, spot[1]])).toBe(a);
    expect(v.hover(bay, cabs, [70 * IN, 50 * IN]).space).toBeNull();
    expect(v.hover({ ...bay }, cabs, spot)).not.toBe(a);
  });
});

describe("a filler in the model", () => {
  const made = async () => {
    const s = stand();
    s.v.click(bay, cabs, spot);
    await settle();
    s.v.change("voidShelves", "2", null);
    await settle();
    await s.v.press("voidMake");
    const id = s.here[0].id;
    await s.v.read([id]);
    return { ...s, id };
  };

  it("a model without one is never asked about", async () => {
    const { v, asks } = stand();
    await v.read([]);
    expect(asks).toEqual([]);
  });

  it("selected, it shows what it was made with and is made again in place; another selection puts it away", async () => {
    const { v, id, of, asks, fields, notes } = await made();
    v.selected(bay, cabs, id);
    await settle();
    expect(of("voidHead").text).toMatch(/^Void filler 1 · /);
    expect(of("voidShelves").value).toBe("2");
    expect(fields().some((f) => f.id === "voidCancel")).toBe(false);
    v.change("voidShelves", "0", null);
    await settle();
    await v.press("voidMake");
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ shelves: 0, replace: id })]);
    expect(notes[notes.length - 1][0]).toMatch(/^Updated Void filler 1\./);
    v.selected(bay, cabs, null);
    expect(fields()).toEqual([]);
  });

  it("another space clicked while one is still selected keeps the panel, however often it is redrawn", async () => {
    const { v, id, of } = await made();
    v.selected(bay, cabs, id);
    v.reset();
    await v.read([id]);
    v.selected(bay, cabs, id);
    const low = cab(3, [46, 12], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], 24, 12);
    expect(v.click(bay, [...cabs, low], [12 * IN, 30 * IN])).toBe("");
    for (let i = 0; i < 3; i++) v.selected(bay, [...cabs, low], id);
    await settle();
    expect(of("voidHead").text).toMatch(/^Void filler · /);
    expect(of("voidMake").label).toBe("Make it");
  });

  it("fits while nothing moves; a neighbour moved makes one line with one button, and that makes it again with what was chosen", async () => {
    const { v, id, asks, here } = await made();
    expect(v.findings(bay, cabs)).toEqual([]);
    const now = [back, top(38)];
    expect(v.findings(bay, now)).toEqual([{ tone: "error", text: "Void filler 1 does not fit its space any more.", fix: { kind: "void", cab: id, what: "Void filler 1" } }]);
    await v.refit(bay, now, id);
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ replace: id, shelves: 2 })]);
    await v.read([here[0].id]);
    expect(v.findings(bay, now)).toEqual([]);
    expect(refitOf(bay, now, here, here[0])).toEqual({ fits: true, top: 34.5 * IN });
    // With its neighbour gone there may be no space: said, with nothing to press.
    const [gone] = v.findings(bay, []);
    expect(gone).toEqual({ tone: "error", text: expect.stringMatching(/^Void filler 1: nothing stands beside/) });
  });

  it("one taller than the cabinets beside it is said, and one press makes it as tall as they are; an update keeps it so", async () => {
    const { v, id, asks, here } = await made();
    expect(here[0].height / IN).toBeCloseTo(34.5, 9);
    here[0] = { ...here[0], height: 36 * IN };
    await v.read([id]);
    expect(v.findings(bay, cabs)).toEqual([{ tone: "error", text: "Void filler 1 is 1.5 in taller than the cabinets beside it.", fix: { kind: "void", cab: id, what: "Void filler 1" } }]);
    await v.refit(bay, cabs, id);
    expect(here[0].height / IN).toBeCloseTo(34.5, 9);
    await v.read([here[0].id]);
    expect(v.findings(bay, cabs)).toEqual([]);
    v.selected(bay, cabs, here[0].id);
    await settle();
    v.change("voidShelves", "0", null);
    await settle();
    await v.press("voidMake");
    expect(asks[asks.length - 1]).toEqual([MAKE, expect.objectContaining({ shelves: 0, top: 34.5 * IN })]);
    expect(here[0].height / IN).toBeCloseTo(34.5, 9);
  });

  it("one that was copied or changed by hand is said, never passed over; so is the Cabinet generator being off", async () => {
    const { v, id } = await made();
    await v.read([id, 999]);
    expect(v.findings(bay, cabs)).toEqual([{ tone: "warning", text: "A void filler was copied or changed by hand, so nothing checks its space. Delete it, then make it again with Void." }]);
    await v.read([id]);
    expect(v.findings(bay, cabs)).toEqual([]);
    const off = stand(false);
    await off.v.read([3, 4]);
    expect(off.v.findings(bay, cabs)).toEqual([{ tone: "warning", text: "Enable Cabinet generator to check the void fillers against their spaces." }]);
  });

  it("a Cabinet generator still starting is asked again a few times, then taken to be off; a file with no filler never waits", async () => {
    vi.useFakeTimers();
    try {
      const { v, asks, redraw } = stand(false);
      await v.read([]);
      await vi.runAllTimersAsync();
      expect(asks).toEqual([]);
      expect(redraw).not.toHaveBeenCalled();
      // Each redraw reads the model again, as the room's refresh does.
      redraw.mockImplementation(() => v.read([7]));
      await v.read([7]);
      await v.read([7]);
      await vi.runAllTimersAsync();
      expect(redraw).toHaveBeenCalledTimes(ASK_AGAIN.length);
      await v.read([7]);
      await vi.runAllTimersAsync();
      expect(redraw).toHaveBeenCalledTimes(ASK_AGAIN.length);
    } finally {
      vi.useRealTimers();
    }
  });

  it("selected before the Cabinet generator could answer, its block comes when it does", async () => {
    const { v, id, fields, here } = await made();
    const kept = here.splice(0, here.length);
    v.reset();
    await v.read([id]);
    v.selected(bay, cabs, id);
    expect(fields()).toEqual([]);
    here.push(...kept);
    await v.read([id]);
    v.selected(bay, cabs, id);
    await settle();
    expect(fields()[0].text).toMatch(/^Void filler 1 · /);
  });

  it("what the Cabinet generator answers is read as data", () => {
    const s = { id: 3, name: "V", by: 7, outline: [[0, 0], [1, 0], [1, 1]], wall: [true, false, true], width: 1, at: [0, 0], dir: [1, 0], turn: { left: 0, right: 0 }, shelves: 1, height: 0.9, proud: 0.02 };
    expect(readFillers([s])).toEqual([{ ...s, by: "", hinge: null, fillers: { left: null, right: null } }]);
    for (const bad of [null, {}, [null], [{ ...s, id: "3" }], [{ ...s, outline: [[0, 0]] }], [{ ...s, outline: [[0, NaN], [1, 0], [1, 1]] }], [{ ...s, wall: [] }], [{ ...s, turn: null }], [{ ...s, height: null }]]) expect(readFillers(bad)).toEqual([]);
  });
});
