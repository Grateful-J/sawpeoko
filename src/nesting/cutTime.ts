// About how long a toolpath cuts, from its shapes and the feeds Sawhorse writes into the
// Carbide Create file (c2dJob.ts). Carbide Create shows its own estimate but does not save it
// in the .c2d, so this is Sawhorse's: the length the bit travels at the feed, plus a plunge per
// pass at the plunge rate. Moves between cuts, lifts and the machine speeding up and slowing down
// are not counted, so the real run is longer, most of all in pockets full of short moves.
//
//   contour, cutout: the outline (outside: plus the bit's circumference) once a pass;
//   pocket: the area over the stepover (half the bit, as the file has it), once a pass;
//   drill: a plunge to the depth at each circle.
// A holding tab is a lift over it and a plunge back down, in each pass that goes deeper than its top.
import type { WriteShape, WriteToolpath } from "../c2d/write";

type P2 = readonly [number, number];

function perimeter(points: readonly P2[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[i], points[(i + 1) % points.length]];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
}

function area(points: readonly P2[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[i], points[(i + 1) % points.length]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

const outlineOf = (s: WriteShape): number => (s.kind === "circle" ? 2 * Math.PI * s.radius : perimeter(s.points));
const areaOf = (s: WriteShape): number => (s.kind === "circle" ? Math.PI * s.radius * s.radius : area(s.points));

/** How many passes reach `depth` at `passDepth` a pass. */
export function passesOf(depth: number, passDepth: number): number {
  return passDepth > 0 ? Math.max(1, Math.ceil(depth / passDepth - 1e-9)) : 1;
}

/** The minutes one toolpath cuts its shapes (lengths in mm, feeds in mm/min). */
export function toolpathMinutes(t: Pick<WriteToolpath, "kind" | "side" | "depth" | "feed" | "plunge" | "passDepth" | "tabs"> & { tool: { diameter: number } }, shapes: readonly WriteShape[]): number {
  if (!(t.feed > 0) || !(t.plunge > 0) || !shapes.length) return 0;
  const d = t.tool.diameter;
  const passes = passesOf(t.depth, t.passDepth);
  if (t.kind === "drill") return shapes.length * (t.depth / t.plunge);
  const plunges = passes * shapes.length * (Math.min(t.passDepth, t.depth) / t.plunge);
  if (t.kind === "pocket") {
    const step = d / 2;
    const path = shapes.reduce((sum, s) => sum + Math.max(areaOf(s) / step, outlineOf(s) / 2), 0);
    return passes * (path / t.feed) + plunges;
  }
  const around = t.kind === "cutout" || t.side !== "inside" ? Math.PI * d : 0;
  const path = shapes.reduce((sum, s) => sum + outlineOf(s) + around, 0);
  return passes * (path / t.feed) + plunges + (t.tabs ? tabMinutes(t.depth, t.passDepth, t.plunge, t.tabs.height, shapes) : 0);
}

function tabMinutes(depth: number, passDepth: number, plunge: number, height: number, shapes: readonly WriteShape[]): number {
  const tabs = shapes.reduce((n, s) => n + (s.kind === "poly" ? (s.tabs?.length ?? 0) : 0), 0);
  let up = 0;
  for (let k = 1; k <= passesOf(depth, passDepth); k++) up += Math.max(0, Math.min(k * passDepth, depth) - (depth - height));
  return (tabs * 2 * up) / plunge;
}

/** "about 42 min", "under a minute", "about 1 h 05 min". */
export function minutesText(m: number): string {
  if (m < 1) return "under a minute";
  const r = Math.round(m);
  return r < 60 ? `about ${r} min` : `about ${Math.floor(r / 60)} h ${String(r % 60).padStart(2, "0")} min`;
}
