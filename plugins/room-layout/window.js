// @ts-check
// The tape starts at an inside corner, facing the wall. Saved openings still
// measure from the first point drawn, even on a reversed or flipped wall.
import { axis, inOpening } from "./besidegeo.js";
import { apply, at, upperSpans, footprint, halfPieces, invert, isPlain, kindOf, overlaps, wallCount, wallName, wallPieces, TOL } from "./room.js";
import { spotFor } from "./placespot.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Opening} Opening */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {{ wall: number, right: boolean, offset: number, width: number, height: number, sill: number }} Measurement */

/** @param {Room} room @param {Opening} o @param {boolean} right @returns {Measurement} */
export function measureWindow(room, o, right) {
  const ax = axis(room, o.wall);
  const [left, end] = ax.span(o);
  const gap = right ? ax.len - end : left;
  return { wall: o.wall, right, offset: Math.abs(gap) < 1e-9 ? 0 : gap, width: o.to - o.from, height: o.head - o.sill, sill: o.sill };
}

/** @param {Room} room @param {Measurement} m @param {Opening} [edit]
 * @returns {{ opening: Opening } | { error: string }} */
export function windowOnWall(room, m, edit) {
  const { wall, right, offset, width, height, sill } = m;
  if (!Number.isInteger(wall) || wall < 0 || wall >= wallCount(room.walls)) return { error: "Choose an existing room wall." };
  if (![offset, width, height, sill].every(Number.isFinite) || offset < 0 || sill < 0 || width <= TOL || height <= TOL)
    return { error: "Enter a positive window size and nonnegative distances." };
  const ax = axis(room, wall);
  // Allow floating point roundoff only. A measured opening must never be trimmed to fit.
  if (offset + width > ax.len + 1e-9) return { error: `Reduce the distance or width to fit wall ${wallName(wall)}.` };
  if (sill + height > room.walls.height + 1e-9) return { error: "Lower the sill or reduce the height to fit the wall." };
  const left = right ? ax.len - offset - width : offset;
  const { from, to } = ax.ends(left, left + width);
  if (upperSpans(room, wall, sill, sill + height).some(([a, b]) => a < to - TOL && b > from + TOL)) return { error: "Move the window clear of the hood, diagonal or L-shaped upper." };
  const hit = room.openings.find((o) => o !== edit && o.wall === wall && o.from < to - 1e-9 && o.to > from + 1e-9);
  if (hit) return { error: `Move the window clear of ${hit.kind} ${hit.id}.` };
  const id = edit?.id ?? room.openings.reduce((n, o) => Math.max(n, o.id), 0) + 1;
  return { opening: { id, wall, kind: "window", from, to, sill, head: sill + height } };
}

/** Place with the grid and neighbour catches off. A drawn sink's centre can
 * differ from the centre of the finished box, e.g. with a finished end.
 * @param {Room} room @param {Opening} o @param {Cab} cab @param {Cab[]} cabs @param {import("./room.js").FrameBox[]} frames
 * @returns {{ spot: import("./placespot.js").Spot } | { error: string }} */
export function underWindow(room, o, cab, cabs, frames) {
  if (o.kind !== "window" || !room.openings.includes(o) || kindOf(cab) !== "base" || !isPlain(cab.world))
    return { error: "Choose a window and an upright base cabinet." };
  const ax = axis(room, o.wall);
  const valid = windowOnWall(room, measureWindow(room, o, false), o);
  if ("error" in valid) return valid;
  const mid = (cab.min[0] + cab.max[0]) / 2;
  const bowl = cab.sink;
  const local = bowl ? apply(invert(cab.world), [
    (bowl.min[0] + bowl.max[0]) / 2, (bowl.min[1] + bowl.max[1]) / 2, (bowl.min[2] + bowl.max[2]) / 2,
  ])[0] : mid;
  const [left, right] = ax.span(o);
  const x = (left + right) / 2 + mid - local;
  const half = (cab.max[0] - cab.min[0]) / 2;
  if (!Number.isFinite(x) || x - half < -1e-9 || x + half > ax.len + 1e-9) return { error: "Choose a narrower base to fit under this window." };
  const p = at(ax.g, ax.ends(x, x).from);
  const spot = spotFor({ room, frames, reach: TOL, near: 0, grid: 0 }, p, cab, cabs, o.wall);
  if (!spot || spot.run.kind !== "base") return { error: "Make space for a base run under this window." };
  if (!spot.ok) return { error: `Clear space under the window. The base would be ${spot.why}.` };
  const fp = footprint({ ...cab, world: spot.frame });
  const xs = fp.corners.map(ax.x);
  if (Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - x) > 1e-9)
    return { error: "The base cannot be centered here. Check the run ends." };
  const hit = inOpening(room, ax, o.wall, x - half, x + half, fp.z0, fp.z1);
  if (hit) return { error: `Choose a base that clears ${hit.kind} ${hit.id}.` };
  if (room.top.on && fp.z1 + room.top.thickness > o.sill + TOL)
    return { error: "Check the sill height. The countertop would cover the window." };
  if ([...wallPieces(room), ...halfPieces(room)].some((w) => w.z1 > fp.z0 + TOL && w.z0 < fp.z1 - TOL && overlaps(w.poly, fp.corners)))
    return { error: "Choose a smaller base to clear the adjoining wall." };
  return { spot };
}
