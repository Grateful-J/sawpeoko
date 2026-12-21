// Where each piece of bought hardware goes on each cut piece, read off the piece's own drilled holes: for the phone card's
// "Goes on it" picture and the step that screws the hardware on. A hole is named by its size and depth, the planner's own
// constants (cabinet.js: a hinge plate's is 5 x 11.5 mm, a runner's 5 x 13, a shelf pin's 5 x 10), and by the piece it is in.
// A hole none of them fits is left unnamed: nobody is told a guess. Nothing drilled, nothing shown. Pure and read only.
import { BLUM, CUP, CUP_SCREW, PIN, pinDiameter, PLATE_HOLE, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { readPilot } from "../../plugins/cabinet-generator/edgepilot.js";
import { pieceBounds, type Piece } from "../fit/pieces";
import type { GuideId } from "./hardwareGuide";

type V3 = [number, number, number];
type P2 = [number, number];
const MM = 1e-3;
/** Two sizes or places this near are the same, in metres: the holes are drawn from the same numbers they are read by. */
const SAME = 0.05 * MM;

/** A round hole as it stands in the cabinet: the face it is drilled in (its axis, and which way that face looks), its
 * middle on that face, and its size. `depth` is null where it goes through. */
export interface Drilled {
  axis: 0 | 1 | 2;
  toward: 1 | -1;
  at: number;
  mid: P2;
  dia: number;
  depth: number | null;
}

export type SpotKind = "plate" | "runner" | "cup" | "pins" | "hook" | "edgepull" | "pull" | "face" | "kit";
/** One thing that goes on a piece: its holes, and its outline on that face (a display shape, not its maker's drawing). */
export interface Spot {
  kind: SpotKind;
  guide: GuideId;
  /** What it is, in a word or two, one and several. */
  name: [string, string];
  axis: 0 | 1 | 2;
  toward: 1 | -1;
  at: number;
  holes: Drilled[];
  outline: P2[];
}

const NAMES: Record<SpotKind, [string, string]> = {
  plate: ["hinge plate", "hinge plates"],
  runner: ["runner", "runners"],
  cup: ["hinge", "hinges"],
  pins: ["shelf pins", "shelf pins"],
  hook: ["runner hook", "runner hooks"],
  edgepull: ["edge pull", "edge pulls"],
  pull: ["pull", "pulls"],
  face: ["face screws", "face screws"],
  kit: ["pull-out kit", "pull-out kit"],
};
const GUIDES: Record<SpotKind, GuideId> = { plate: "plates", runner: "runners", cup: "cups", pins: "pins", hook: "drawers", edgepull: "edgepull", pull: "pulls", face: "faces", kit: "trash" };

/** The two axes of a face, as `mid` has them: the others in their order. */
export const across = (axis: 0 | 1 | 2): [0 | 1 | 2, 0 | 1 | 2] => (axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1]);

/** Every round hole of a piece's wood, where it stands in the cabinet. One that goes through has a mouth on two faces and is
 * given once, on the high side: the back of a front, which looks into the cabinet and is the side it is worked from. */
export function holesOf(p: Piece): Drilled[] {
  const { mesh, at } = p.solids[0];
  const points = mesh.positions.map((q): V3 => [q[0] + at[0], q[1] + at[1], q[2] + at[2]]);
  /** A ring that is a circle square to an axis: its middle and size. */
  const round = (ring: readonly number[]): { axis: 0 | 1 | 2; plane: number; mid: P2; dia: number } | null => {
    if (ring.length < 8) return null;
    const r = ring.map((i) => points[i]);
    const axis = ([0, 1, 2] as const).find((k) => r.every((q) => Math.abs(q[k] - r[0][k]) < 1e-7));
    if (axis === undefined) return null;
    const [u, v] = across(axis);
    const mid: P2 = [r.reduce((n, q) => n + q[u], 0) / r.length, r.reduce((n, q) => n + q[v], 0) / r.length];
    const far = r.map((q) => Math.hypot(q[u] - mid[0], q[v] - mid[1]));
    return Math.max(...far) - Math.min(...far) < SAME ? { axis, plane: r[0][axis], mid, dia: 2 * Math.max(...far) } : null;
  };
  const floors = mesh.faces.flatMap((f) => round(f[0]) ?? []);
  const mouths = mesh.faces.flatMap((f) => f.slice(1).flatMap((ring) => round(ring) ?? []));
  const b = [0, 1, 2].map((k) => [Math.min(...points.map((q) => q[k])), Math.max(...points.map((q) => q[k]))]);
  return mouths.flatMap((m): Drilled[] => {
    const same = (o: typeof m) => o.axis === m.axis && Math.abs(o.dia - m.dia) < SAME && Math.hypot(o.mid[0] - m.mid[0], o.mid[1] - m.mid[1]) < SAME;
    const floor = floors.find(same);
    const toward = floor ? (m.plane > floor.plane ? 1 : -1) : Math.abs(m.plane - b[m.axis][1]) < SAME ? 1 : -1;
    return !floor && toward < 0 ? [] : [{ axis: m.axis, toward, at: m.plane, mid: m.mid, dia: m.dia, depth: floor ? Math.abs(m.plane - floor.plane) : null }];
  });
}

const FRONT = /(^| )(door|front)( \d+)?$/i;
const SUB = /sub-front$/i;
const is = (h: Drilled, dia: number, depth: number | null) =>
  Math.abs(h.dia - dia * MM) < SAME && (depth === null ? h.depth === null : h.depth !== null && Math.abs(h.depth - depth * MM) < SAME);

/** A runner's screw hole: Blum's 5 mm system screw, 13 deep (cabinet.js, SYS, which it keeps to itself). */
const RUNNER_HOLE = { dia: 5, depth: 13 };
/** Matched drawer faces (cabinet.js, faceMount): the box front's clearance hole, and the face's pilot. */
const FACE = { clear: 6.35, pilot: 3.175 };
/** A Goldenwarm pull's two pilots (goldenwarm.js, PITCH). */
const EDGE_PITCH = 128;

/** Which hardware a hole is for; null for a joint's hole and for one that cannot be told. */
function kindOf(h: Drilled, p: Piece, all: Drilled[], s: Sizes): SpotKind | null {
  const side = /side$/i.test(p.name) && p.group === "box";
  if (side || / strip$/i.test(p.name)) {
    if (is(h, PLATE_HOLE.dia, PLATE_HOLE.depth)) return "plate";
    if (is(h, RUNNER_HOLE.dia, RUNNER_HOLE.depth)) return "runner";
    return is(h, pinDiameter(s), PIN.depth) ? "pins" : null;
  }
  if (/ back$/i.test(p.name) && p.group !== "box") return is(h, BLUM.hookDia, BLUM.hookDepth) ? "hook" : null;
  // A cup is less deep in the wood when laminate goes on after it.
  if (p.group === "doors" && h.depth !== null && Math.abs(h.dia - CUP.dia * MM) < SAME) return "cup";
  if (is(h, CUP_SCREW.dia, CUP_SCREW.depth)) {
    const near = all.some((o) => Math.abs(o.dia - CUP.dia * MM) < SAME && Math.hypot(o.mid[0] - h.mid[0], o.mid[1] - h.mid[1]) < CUP_SCREW.spacing * MM);
    return near ? "cup" : s.layout === "trash" ? "kit" : null;
  }
  if (SUB.test(p.name)) return is(h, FACE.clear, null) ? "face" : h.depth === null ? "pull" : null;
  if (!FRONT.test(p.name)) return null;
  if (h.depth === null) return "pull";
  const pilot = readPilot(s);
  const paired = pilot && Math.abs(h.dia - pilot.edgeDiameter) < SAME && Math.abs(h.depth - pilot.edgeDepth) < SAME &&
    all.some((o) => o !== h && Math.abs(o.dia - h.dia) < SAME && Math.abs(Math.hypot(o.mid[0] - h.mid[0], o.mid[1] - h.mid[1]) - EDGE_PITCH * MM) < SAME && (Math.abs(o.mid[0] - h.mid[0]) < SAME || Math.abs(o.mid[1] - h.mid[1]) < SAME));
  return paired ? "edgepull" : Math.abs(h.dia - FACE.pilot * MM) < SAME ? "face" : null;
}

/** Holes of one kind that take one thing together: a plate's two, a runner's row, a cup and its marks, a pull's two. */
function together(kind: SpotKind, holes: Drilled[]): Drilled[][] {
  const near = (a: Drilled, b: Drilled) => {
    const [du, dv] = [Math.abs(a.mid[0] - b.mid[0]), Math.abs(a.mid[1] - b.mid[1])];
    if (kind === "plate") return du < SAME && Math.abs(dv - CUP.plateSpacing * MM) < SAME;
    if (kind === "runner") return dv < SAME;
    if (kind === "cup") return Math.hypot(du, dv) < CUP_SCREW.spacing * MM + SAME;
    if (kind === "edgepull") return Math.abs(du + dv - EDGE_PITCH * MM) < SAME;
    return kind !== "hook";
  };
  const out: Drilled[][] = [];
  for (const h of holes) {
    const mine = out.filter((g) => g[0].toward === h.toward && g.some((o) => near(o, h)));
    const rest = out.filter((g) => !mine.includes(g));
    out.splice(0, out.length, ...rest, [...mine.flat(), h]);
  }
  return out;
}

/** Display sizes, in mm: how far an outline stands past its holes, and how round a single one is. */
const ROOM: Record<SpotKind, P2> = { plate: [16, 10], runner: [20, 9], cup: [0, 0], pins: [6, 6], hook: [7, 7], edgepull: [11, 8], pull: [7, 7], face: [6, 6], kit: [6, 6] };
/** A runner's front stands this far back from the cabinet's front edge (Blum, as the hardware guide says). */
const RUNNER_BACK = 3;

const circle = ([u, v]: P2, r: number): P2[] => Array.from({ length: 24 }, (_, i): P2 => [u + r * Math.cos((i * Math.PI) / 12), v + r * Math.sin((i * Math.PI) / 12)]);

function outlineOf(kind: SpotKind, holes: Drilled[], p: Piece, runner: number | null): P2[] {
  const cup = holes.find((h) => Math.abs(h.dia - CUP.dia * MM) < SAME);
  if (kind === "cup" && cup) return circle(cup.mid, cup.dia / 2);
  if (holes.length === 1) return circle(holes[0].mid, Math.max(...ROOM[kind]) * MM);
  const [ru, rv] = ROOM[kind].map((x) => x * MM);
  let [u0, u1] = [Math.min(...holes.map((h) => h.mid[0])) - ru, Math.max(...holes.map((h) => h.mid[0])) + ru];
  const [v0, v1] = [Math.min(...holes.map((h) => h.mid[1])) - rv, Math.max(...holes.map((h) => h.mid[1])) + rv];
  if (kind === "runner" && runner && p.group === "box") {
    const b = pieceBounds(p);
    u0 = b.lo[1] + RUNNER_BACK * MM;
    u1 = Math.min(u0 + runner, b.hi[1]);
  }
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

/** What goes on a piece, from the floor up. `runner`: how long the cabinet's runners are, in metres, when it has some. */
export function spotsOf(p: Piece, s: Sizes, runner: number | null = null): Spot[] {
  const all = holesOf(p);
  const by = new Map<SpotKind, Drilled[]>();
  for (const h of all) {
    const kind = kindOf(h, p, all, s);
    if (kind) by.set(kind, [...(by.get(kind) ?? []), h]);
  }
  return [...by].flatMap(([kind, holes]) =>
    // Pins, pulls and screws are each shown as holes of their own, not as one shape round them all.
    together(kind, holes).map((g): Spot => ({ kind, guide: GUIDES[kind], name: NAMES[kind], axis: g[0].axis, toward: g[0].toward, at: g[0].at, holes: g, outline: kind === "pins" || kind === "face" || kind === "kit" ? [] : outlineOf(kind, g, p, runner) })),
  ).sort((a, b) => Math.min(...a.holes.map((h) => h.mid[1])) - Math.min(...b.holes.map((h) => h.mid[1])));
}

/** "2 hinge plates, 3 runners, shelf pins": what goes on a piece, in words. */
export function spotWords(spots: readonly Spot[]): string {
  const count = new Map<SpotKind, number>();
  for (const s of spots) count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
  const said = [...count].map(([kind, n]) => (kind === "pins" || kind === "face" || kind === "kit" ? NAMES[kind][0] : `${n} ${NAMES[kind][n > 1 ? 1 : 0]}`)).join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
