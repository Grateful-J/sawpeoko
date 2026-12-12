// What is fixed in a room (its walls, half walls, doors, walkways and windows) and a cabinet: Place, Add to run, a fill and Close
// gaps never put one in it, and the check says one that stands there, round a corner too. Each case is worked out by hand in
// inches from the drawing: a 144 x 120 in room, wall 1 along y = 0, wall 2 up x = 144, wall 3 back along y = 120, wall 4 down x = 0.
// Found on 2026-12-12: a saved kitchen had a drawer base in a half wall, and Place had said it could go there.
import { describe, expect, it } from "vitest";
import { fillPlan } from "../../plugins/room-layout/fillrun.js";
import { spotFor } from "../../plugins/room-layout/placespot.js";
import { addSpot, check, emptyRoom, fixedIn, frameOnRun, membership, packPlan, readRoom, type Cab, type Half, type Opening, type Room, type Run, type RunKind } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
const P = (x: number, y: number): [number, number] => [x * IN, y * IN];
const fmt = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;
const HEIGHT = { base: 34.5, wall: 30, tall: 84 };
const DEPTH = { base: 24, wall: 12, tall: 24 };

function room(more: Partial<Room> = {}): Room {
  const r = emptyRoom(false);
  r.walls.pts = [P(0, 0), P(144, 0), P(144, 120), P(0, 120)];
  r.walls.closed = true;
  return { ...r, ...more };
}
const run = (id: string, wall: number | string, from: number, to: number, kind: RunKind = "base"): Run => ({ id, wall, from: from * IN, to: to * IN, kind, depth: DEPTH[kind] * IN, height: HEIGHT[kind] * IN, bottom: kind === "wall" ? 54 * IN : 0 });
const opening = (wall: number, from: number, to: number, kind: Opening["kind"]): Opening => ({ id: 1, wall, from: from * IN, to: to * IN, kind, sill: kind === "window" ? 42 * IN : 0, head: 80 * IN });
const half = (a: [number, number], b: [number, number], thickness = 4.5): Half => ({ id: 2, a: P(...a), b: P(...b), thickness: thickness * IN, height: 42 * IN });
let next = 1;
/** A cabinet `w` in wide standing on run `r`, its left side `t` in from the run's left end. */
function on(rm: Room, r: Run, t: number, w: number, kind: RunKind = r.kind): Cab {
  const box = { min: [0, 0, 0] as [number, number, number], max: [w * IN, DEPTH[kind] * IN, HEIGHT[kind] * IN] as [number, number, number] };
  const id = next++;
  return { id, name: `Cab ${id}`, kind, ...box, world: frameOnRun(rm, r, box, t * IN, r.bottom) };
}
/** The same cabinet somewhere out of the way, to be placed. */
const away = (c: Cab): Cab => ({ ...c, id: next++, world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [10, 10, c.world.translation[2]] } });
const place = (rm: Room, c: Cab, x: number, y: number, cabs: Cab[] = []) => spotFor({ room: rm, frames: [], reach: 36 * IN, grid: 0, near: 0, hangAt: 54 * IN }, P(x, y), c, cabs);

describe("Place", () => {
  // A half wall out from wall 1 at x = 60 to 64.5, 30 in long.
  const A = run("A", 0, 0, 144);
  const halved = room({ runs: [A], halves: [half([62.25, 0], [62.25, 30])] });
  const c = away(on(halved, A, 0, 24));

  it("does not put a cabinet in a half wall that crosses its run, and says which", () => {
    expect(place(halved, c, 62, 12)).toMatchObject({ ok: false, why: "in half wall H2" });
    expect(place(halved, c, 30, 12)).toMatchObject({ ok: true });
  });

  it("does not put an upper or a tall cabinet over a window, and puts a base cabinet under one", () => {
    const rm = room({ openings: [opening(0, 48, 84, "window")] });
    expect(place(rm, away(on(rm, run("B", 0, 0, 144, "wall"), 0, 30)), 66, 6)).toMatchObject({ ok: false, why: "over the window on wall 1" });
    expect(place(rm, away(on(rm, run("B", 0, 0, 144, "tall"), 0, 24)), 66, 12)).toMatchObject({ ok: false, why: "over the window on wall 1" });
    expect(place(rm, c, 66, 12)).toMatchObject({ ok: true });
  });

  it("does not put an upper in a doorway lower than it, and does over one that stops below it", () => {
    const door = (head: number) => room({ openings: [{ ...opening(0, 48, 84, "door"), head: head * IN }] });
    const up = away(on(door(80), run("B", 0, 0, 144, "wall"), 0, 30));
    expect(place(door(80), up, 66, 6)).toMatchObject({ ok: false, why: "in the door on wall 1" });
    expect(place(door(50), up, 66, 6)).toMatchObject({ ok: true });
  });

  it("does not put a cabinet at a corner in front of the door on the next wall, and does when the door starts past its front", () => {
    // Wall 2's door, from 10 in or from 24 in up it: a 24 in deep cabinet at the end of wall 1 reaches 24 in up wall 2.
    expect(place(room({ openings: [opening(1, 10, 42, "door")] }), c, 132, 12)).toMatchObject({ ok: false, why: "in the door on wall 2" });
    expect(place(room({ openings: [opening(1, 24, 56, "door")] }), c, 132, 12)).toMatchObject({ ok: true });
  });

  it("does not put a cabinet through a wall: a peninsula 20 in from wall 1 has no room for 24 in", () => {
    const rm = room({ halves: [half([40, 20], [100, 20], 0)] });
    // Side b of the line, walking from x = 40 to 100, faces wall 1.
    expect(place(rm, c, 70, 17)).toMatchObject({ ok: false, why: "in wall 1" });
    expect(place(rm, c, 70, 32)).toMatchObject({ ok: true });
  });
});

describe("Add to run", () => {
  it("finds no spot rather than one in a half wall", () => {
    const A = run("A", 0, 50, 80);
    const rm = room({ runs: [A], halves: [half([62.25, 0], [62.25, 30])] });
    expect(addSpot(rm, A, away(on(rm, A, 0, 24)), [])).toBeNull();
    expect(addSpot({ ...rm, halves: [] }, A, away(on(rm, A, 0, 24)), [])).not.toBeNull();
  });
});

describe("a fill", () => {
  const offer = { count: 1, width: 30 * IN, depth: 24 * IN, height: 34.5 * IN };
  it("is refused in front of the door on the next wall and through a wall", () => {
    const A = run("A", 0, 114, 144);
    expect(fillPlan(room({ runs: [A], openings: [opening(1, 10, 42, "door")] }), A, offer, [])).toEqual({ error: "A1 would be in the door on wall 2: pick another fill, or shorten run A." });
    const L = run("L", "h2b", 0, 30);
    expect(fillPlan(room({ runs: [L], halves: [half([40, 20], [100, 20], 0)] }), L, offer, [])).toEqual({ error: "L1 would be in wall 1: pick another fill, or shorten run L." });
  });
});

describe("Close gaps", () => {
  // A tall cabinet 24 in wide at 20 in; the one before it was taken away. Packed left it would stand over the window from 0 to 18 in.
  const A = run("A", 0, 0, 144, "tall");
  const plan = (rm: Room, cabs: Cab[]) => packPlan(rm, A, cabs, membership(rm, cabs).byRun);
  // Wall 1 is faced from inside the room: its left end is x = 144, so t = 20 stands from x = 100 to 124.
  const windowed = room({ runs: [A], openings: [opening(0, 126, 144, "window")] });

  it("does not slide a cabinet over a window, and is not offered", () => {
    const c = on(windowed, A, 20, 24);
    expect(plan(windowed, [c])).toMatchObject({ moves: false, into: `${c.name} over the window on wall 1` });
    expect(check(windowed, [c], fmt).some((f) => f.fix?.kind === "pack")).toBe(false);
  });

  it("does not slide a cabinet into the range at the corner of the next wall", () => {
    // The range stands on wall 2 from its corner, 25 in deep: it reaches x = 119, over the run's first 25 in.
    const B = run("B", 1, 0, 60);
    const range: NonNullable<Room["appliances"]>[number] = { id: 1, kind: "range", name: "Range", run: "B", at: 30 * IN, width: 30 * IN, height: 36 * IN, depth: 25 * IN, bottom: 0, clear: { left: 0, right: 0, above: 0 }, counter: "stop", opens: "front" };
    const rm = room({ runs: [A, B], appliances: [range] });
    const c = on(rm, A, 26, 24);
    expect(plan(rm, [c])).toMatchObject({ moves: false, into: `${c.name} in the space range needs` });
  });

  it("still closes the gap with no window there, and where a cabinet stood in one already it may move", () => {
    const plain = room({ runs: [A] });
    const c = on(plain, A, 20, 24);
    expect(plan(plain, [c])).toMatchObject({ moves: true });
    expect(plan(plain, [c]).into).toBeUndefined();
    // Two cabinets, the first in the window already: closing up to it is as before.
    const [a, b] = [on(windowed, A, 0, 18), on(windowed, A, 30, 24)];
    expect(plan(windowed, [a, b])).toMatchObject({ moves: true });
  });
});

describe("the check", () => {
  const texts = (rm: Room, cabs: Cab[]) => check(rm, cabs, fmt).filter((f) => f.tone === "error").map((f) => f.text);

  it("says a cabinet in front of the door or over the window on the next wall, once", () => {
    const A = run("A", 0, 100, 144);
    const door = room({ runs: [A], openings: [opening(1, 10, 42, "door")] });
    const c = on(door, A, 0, 24);
    expect(texts(door, [c])).toEqual([`${c.name} stands in the door on wall 2: move it (Place).`]);
    const T = run("T", 0, 100, 144, "tall");
    const win = room({ runs: [T], openings: [opening(1, 10, 42, "window")] });
    const t = on(win, T, 0, 24);
    expect(texts(win, [t])).toEqual([`${t.name} stands over the window on wall 2: move it (Place).`]);
  });

  it("only warns, with how much, when no more than 1 1/2 in of the next wall's opening is covered, and Place still puts it there", () => {
    // The owner's pantry (2026-12-12): 24 in deep here, the walkway 1/4 in short of its front.
    const A = run("A", 0, 100, 144);
    const near = room({ runs: [A], openings: [opening(1, 23.75, 56, "walkway")] });
    const c = on(near, A, 0, 24);
    expect(check(near, [c], fmt).filter((f) => /walkway/.test(f.text)).map((f) => [f.tone, f.text])).toEqual([["warning", `${c.name} covers 0.25 in of the walkway on wall 2.`]]);
    expect(place(near, away(c), 132, 12)).toMatchObject({ ok: true });
    expect(place(room({ openings: [opening(1, 22, 56, "walkway")] }), away(c), 132, 12)).toMatchObject({ ok: false, why: "in the walkway on wall 2" });
  });

  it("says nothing of a door past the cabinet's front, and keeps its own line for the run's own wall", () => {
    const A = run("A", 0, 100, 144);
    const clear = room({ runs: [A], openings: [opening(1, 24, 56, "door")] });
    expect(texts(clear, [on(clear, A, 0, 24)])).toEqual([]);
    const W = run("W", 0, 0, 144, "wall");
    const own = room({ runs: [W], openings: [opening(0, 48, 84, "window")] });
    expect(texts(own, [on(own, W, 70, 24)])).toEqual(["W1 covers the window on wall 1."]);
  });
});

describe("fixedIn", () => {
  it("is empty for a cabinet with its back on the wall, its side in the corner and its back on a half wall", () => {
    const rm = room({ halves: [half([40, 60], [100, 60])] });
    expect(fixedIn(rm, on(rm, run("A", 0, 0, 144), 0, 24), 0)).toBe("");
    for (const side of ["h2a", "h2b"]) expect(fixedIn(rm, on(rm, run("H", side, 0, 60), 0, 24), side)).toBe("");
  });
});

describe("a damaged document", () => {
  // A half wall of id -1 was read, and the check then stopped with "No wall h-1a": the panel showed nothing of the room.
  it("a half wall whose id cannot name a wall is left out with its runs, and the rest of the room is checked", () => {
    const good = room({ halves: [half([40, 60], [100, 60])], runs: [run("A", 0, 0, 60), run("H", "h2a", 0, 30)] });
    const bad = { ...good, halves: [...good.halves, { ...good.halves[0], id: -1 }], runs: [...good.runs, run("X", "h-1a", 0, 30)] };
    const read = readRoom(JSON.parse(JSON.stringify(bad)))!;
    expect(read.halves.map((h) => h.id)).toEqual([2]);
    expect(read.runs.map((r) => r.id)).toEqual(["A", "H"]);
    expect(() => check(read, [], fmt)).not.toThrow();
  });
});
