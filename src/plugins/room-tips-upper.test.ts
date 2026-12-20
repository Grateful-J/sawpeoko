// Design tip 10 (plugins/room-layout/tipsupper.js): uppers that stop short of a corner with room past them for one across it. The owner's corner
// in inches, in both hands: the microwave 25 3/4 in along one wall, the window 43 1/2 in along the other.
import { describe, expect, it } from "vitest";
import { cornerFit, likeBeside } from "../../plugins/room-layout/cornerfit.js";
import { cornerAt, type Cab, type Room } from "../../plugins/room-layout/room.js";
import { tips } from "../../plugins/room-layout/tips.js";
import { hung, kitchen, onWindowWall, upper, type Hand } from "./corner.testkit";

const IN = 0.0254;
const say = (m: number) => `${Math.round((m / IN) * 100) / 100} in`;
const PROJECT = { depth: 12 * IN, height: 39 * IN, bottom: 54 * IN };
const OURS = { ...PROJECT, metric: false };
/** The kitchen with a run of uppers along each wall, as far as the wall goes. */
function withUppers(hand: Hand): Room {
  const r = kitchen(hand);
  const run = { kind: "wall" as const, depth: 12.75 * IN, height: 39 * IN, bottom: 54 * IN, from: 0 };
  r.runs = [...r.runs, { id: "U", wall: 0, to: 120 * IN, ...run }, { id: "V", wall: 1, to: 140 * IN, ...run }];
  return r;
}
/** The corners a list of tips is about, by the numbers of their walls. */
const where = (list: ReturnType<typeof tips>) => list.map((t) => [t.corner!.wall, t.corner!.other].sort().join()).sort();
const said = (room: Room, cabs: Cab[], uppers: typeof OURS | null = OURS) => tips(room, cabs, say, null, uppers).filter((t) => t.corner);

describe.each([["range on the left", 1], ["mirrored", -1]] as const)("uppers that stop short of a corner (%s)", (_n, hand) => {
  const room = withUppers(hand);
  const beside = onWindowWall(hand, "V1", 26, 16);

  it("says so once, how far one reaches along both walls, and which corner the button is for", () => {
    const [t, ...more] = said(room, [beside]);
    expect(more).toEqual([]);
    // The microwave at 25 3/4 less 1/2: nearer than the cabinet at 26.
    expect(t.text).toBe("Corner of walls 1 and 2: the uppers stop short of it. One upper fits there, 25.25 in along both walls.");
    expect([t.corner!.wall, t.corner!.other].sort()).toEqual([0, 1]);
    expect(cornerAt(room.walls, t.corner!.wall, t.corner!.right)?.other).toBe(t.corner!.other);
    expect(t.more).toContain("CORNERS created by tall, wall, or base casework will create non usable space.");
    expect(t.more).toContain("docs/DESIGN-TIPS.md");
    expect(t.more).not.toMatch(/\b(NKBA|AWS|BK|JLC|BLUM)-[A-Z0-9]+\b/);
  });

  it("names the size the corner upper's own block starts from", () => {
    const { corner } = said(room, [beside])[0];
    const like = likeBeside(room, [beside], corner!, PROJECT, false);
    expect(like).toEqual(PROJECT);
    expect(said(room, [beside])[0].text).toContain(say(cornerFit(room, [beside], { ...corner!, ...like }, false)!.reach));
  });

  it("says nothing with a cabinet hung in the corner, or a corner upper in it or planned for it", () => {
    expect(where(said(room, [beside, hung(hand, "U1", 1.5, 19)]))).not.toContain("0,1");
    expect(said({ ...room, corners: [upper(room)] }, [beside])).toEqual([]);
    expect(said({ ...room, corners: [upper(room, { cut: true })] }, [beside])).toEqual([]);
  });

  it("says nothing where one with a door does not fit: 12 in and a 12 in front across it take 20.49 in", () => {
    // The range and its microwave moved toward the corner; 1/2 in is kept beside it.
    const nearer = (by: number) => said({ ...room, runs: room.runs.map((r) => (r.id === "H" ? { ...r, from: r.from + by * IN, to: r.to + by * IN } : r)) }, [beside]);
    expect(nearer(4.75)[0].text).toContain("20.5 in along both walls");
    expect(nearer(5)).toEqual([]);
    expect(said(room, [onWindowWall(hand, "V1", 20.4, 16)])).toEqual([]);
  });

  it("leaves the corner past the window alone, though the uppers are on its wall too", () => {
    expect(where(said({ ...room, openings: [] }, [beside]))).toEqual(["0,1", "1,2"]);
    expect(where(said(room, [beside]))).toEqual(["0,1"]);
  });

  it("a cabinet round the next corner, whose end comes to this wall, is not one along it", () => {
    // Hung on the range wall right in the corner: its end is on the window's wall, whose other corner has nothing to say. The range wall's has.
    const inIt = hung(hand, "U1", 0.5, 20);
    expect(where(said({ ...room, openings: [] }, [inIt]))).toEqual(["0,3"]);
    expect(where(said({ ...room, openings: [] }, [inIt, beside]))).toEqual(["0,3", "1,2"]);
  });

  it("counts the microwave among the uppers when a cabinet hangs on its wall, over it or past it", () => {
    const over: Cab = { ...hung(hand, "O1", 25.75, 30), min: [hand === 1 ? 25.75 * IN : -55.75 * IN, 0, 72 * IN] };
    for (const cab of [over, hung(hand, "U9", 60, 20)]) {
      const list = said(room, [cab]);
      // Both ends of the range wall: past the microwave, and past the cabinet.
      expect(where(list)).toEqual(["0,1", "0,3"]);
      expect(list.map((t) => t.text)).toContain("Corner of walls 1 and 2: the uppers stop short of it. One upper fits there, 25.25 in along both walls.");
    }
    // The same with none drawn over the range: one is supposed there.
    expect(where(said({ ...room, appliances: kitchen(hand, "nothing").appliances }, [over]))).toEqual(["0,1", "0,3"]);
  });

  it("says nothing where no upper hangs on either wall, or when it is not told the project's uppers", () => {
    expect(said(room, [])).toEqual([]);
    expect(said(room, [beside], null)).toEqual([]);
  });
});
