// The owner's corner in inches, for the corner upper's tests: the range wall (0) and the sink wall (1) meet at the origin, the microwave 25.75 to
// 55.75 in along one, the window 43.5 in along the other.
import { cornerAt, emptyRoom, IDENTITY, type Cab, type Corner, type Room, type V2 } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
export type Hand = 1 | -1;
/** `hand` -1 is the same corner seen in a mirror. */
export function kitchen(hand: Hand, over: "hood" | "nothing" = "hood"): Room {
  const r = emptyRoom(false);
  const p = (u: number, v: number): V2 => [hand * u * IN, v * IN];
  // The room is on the inside of the corner whichever way the walls were drawn.
  r.walls.pts = [p(120, 0), p(0, 0), p(0, 140), p(120, 140)];
  r.walls.closed = true;
  r.walls.height = 96 * IN;
  const [range, sink] = [0, 1];
  const alongRange = (a: number, b: number) => ({ from: (120 - b) * IN, to: (120 - a) * IN });
  r.runs = [{ id: "H", wall: range, kind: "base", depth: 30 * IN, height: 34.5 * IN, bottom: 0, ...alongRange(25.75, 55.75) }];
  r.appliances = [{ id: 1, kind: "range", name: "Range", run: "H", at: 0, width: 30 * IN, height: 36 * IN, depth: 28 * IN, bottom: 0, clear: { left: 0, right: 0, above: 0 }, counter: "stop", opens: "front",
    ...(over === "hood" ? { hood: { width: 30 * IN, depth: 16.5 * IN, height: 17.0625 * IN, gap: 19 * IN } } : {}) }];
  r.openings = [{ id: 1, wall: sink, kind: "window", from: 43.5 * IN, to: 79.5 * IN, sill: 42 * IN, head: 90 * IN }];
  return r;
}
export const upper = (r: Room, over: Partial<Corner> = {}): Corner => {
  const right = [false, true].find((x) => cornerAt(r.walls, 0, x)?.other === 1)!;
  return { wall: 0, other: 1, right, reach: 24 * IN, depth: 12 * IN, bottom: 54 * IN, height: 39 * IN, shelves: 2, open: false, ...over };
};
/** A cabinet `w` wide hung on the range wall, its near side `u` from the corner. */
export const hung = (hand: Hand, name: string, u: number, w: number): Cab => {
  const [a, b] = hand === 1 ? [u, u + w] : [-(u + w), -u];
  return { id: Math.round(u * 10), name, min: [a * IN, 0, 54 * IN], max: [b * IN, 12.75 * IN, 93 * IN], world: IDENTITY, kind: "wall" };
};
/** A cabinet `w` wide hung on the window's wall, its back on the wall and its near side `u` from the corner. Its doors stand `reveal` in from its edges. */
export const onWindowWall = (hand: Hand, name: string, u: number, w: number, reveal = 1 / 8): Cab => {
  const deep = 12.75;
  const [a, b] = hand === 1 ? [u, u + w] : [-(u + w), -u];
  const linear = hand === 1 ? [[0, -1, 0], [1, 0, 0], [0, 0, 1]] : [[0, 1, 0], [-1, 0, 0], [0, 0, 1]];
  return {
    id: 1000 + Math.round(u * 10), name, kind: "wall", sideDepth: 12 * IN, min: [a * IN, 0, 54 * IN], max: [b * IN, deep * IN, 93 * IN],
    world: { linear, translation: [hand * deep * IN, 0, 0] },
    fronts: [{ min: [(a + reveal) * IN, 0, 54 * IN], max: [(b - reveal) * IN, 0.75 * IN, 93 * IN] }],
  };
};
