import { readPilot } from "../../plugins/cabinet-generator/edgepilot.js";
import { readStyle, styleOf, type PullStyle } from "../../plugins/cabinet-generator/pullstyle.js";
import { GAP_MAX, readShared, withMarks, type Shared } from "../../plugins/cabinet-generator/shared.js";
// Project setup: the questions asked once at the start of a project (which machines, router or
// spindle, the sheet and its caliper thickness, the bits in hand), and what each answer
// changes. One answer sets every place that used to be set by hand: the stock library and the
// nesting (the model), CNC setup (this device) and the cabinet panel's thicknesses and bit (the
// cabinet plugin's store). Pure, so it is tested on its own; the last answers are kept on this
// device so the next project starts from them.
import type { BlankPreference, KernelOp, Nesting, StockDef, StockGrain, StockLibrary } from "../kernel/types";
import { BASE_LUMBER_MATERIAL, thicknessMatches, lumberOps, lumberStock } from "../nesting/cnc";
import type { LaminateStock } from "../cutlist/laminate";
import { SAME_THICKNESS, feet, millimetres, same, sawDefaults, sawSheet } from "../nesting/sheetset";
import { patchSettings, type NestSettingsPatch } from "../nesting/settingsQueue";
import { renestPatch, trimMin } from "../nesting/spacingFix";
import type { BitType } from "./chipload";
import { CHART_DEPTH, COMPACT_ROUTER, SHAPEOKO_5_PRO_4X4, VFD_RPM } from "./data";
import { CUSTOM_ROUTER, type Shop } from "./store";
import { CHANGE_MAX, changeMinutesOf } from "./jobs";
import { pastUpcut, type Tool } from "./tools";

const IN = 0.0254;
const MM = 0.001;
/** The ladder base's lumber material, for the stock plan and the tests. */
export { BASE_LUMBER_MATERIAL };
export const PROJECT_KEY = "sawhorse.project-setup";
export const CABINET_PLUGIN = "com.sawhorse3d.cabinet-generator";
export const ROOM_PLUGIN = "com.sawhorse3d.room-layout";

/** Carcass sheets besides the main one. */
export const MORE_CARCASS = 3;
/** The longest sheet or facing name: the library takes 64 characters, and the footprint,
 * nominal size and a "(2)" go round it. */
export const NAME_MAX = 30;
/** A facing's measured thickness: the cabinet plugin's limits for a measured band (`BAND`). */
export const FACING_MIN = 0.1 * MM;
export const FACING_MAX = IN / 4;
export const FACING_NAME = "Laminate";

/** What turns the bit: the Carbide Compact Router, or a VFD spindle (programmed RPM). */
export type Head = "router" | "spindle";
/** The sheets a cabinet is cut from. */
export type SheetRole = "carcass" | "box" | "back";

export const ROLES: { id: SheetRole; label: string; uses: string; nominal: [string, string] }[] = [
  { id: "carcass", label: "Carcass and doors", uses: "sides, top, bottom, shelves, doors, drawer faces", nominal: ["3/4", "18 mm"] },
  { id: "box", label: "Drawer boxes", uses: "drawer sides, fronts and backs", nominal: ["1/2", "12 mm"] },
  { id: "back", label: "Backs and drawer bottoms", uses: "the back, drawer bottoms", nominal: ["1/4", "6 mm"] },
];

/** What a sheet nobody has measured starts at: what the cabinet panel draws with (cabinet.js `defaults`) and the stock library
 * has. Starting values: a file still asks "Measured with calipers?" before it is cut from one. */
export const startingSheets = (metric: boolean): Record<SheetRole, number> =>
  metric ? { carcass: 18 * MM, box: 12 * MM, back: 6 * MM } : { carcass: (23 / 32) * IN, box: (15 / 32) * IN, back: (7 / 32) * IN };

/** The room's vertical numbers (metres), all from the floor unless said: where the uppers start,
 * and where every upper and tall cabinet stops. The ladder is the default for every row. */
export interface ProjectHeights {
  /** Floor to ceiling. */
  ceiling: number;
  /** Upper cabinets and tall cabinets stop this far below the ceiling. */
  ceilingGap: number;
  /** The finished counter's top. */
  counter: number;
  /** The countertop slab. */
  counterThickness: number;
  /** The ladder base's height. */
  ladder: number;
  ladderStock: "plywood" | "lumber";
  /** The upper cabinets' bottoms. */
  upperBottom: number;
}

/** Starting values when heights are turned on (inch documents, metric ones): an 8 ft ceiling, a
 * 3 in gap, a 36 in counter, a 3 cm slab (1 3/16 in) and a ladder of 2x4s on edge (3 1/2 in),
 * uppers 18 in above the counter. The slab and the 18 in are starting values, to be confirmed
 * against the slab bought. */
export function startHeights(metric: boolean): ProjectHeights {
  return metric
    ? { ceiling: 2440 * MM, ceilingGap: 75 * MM, counter: 915 * MM, counterThickness: 30 * MM, ladder: 89 * MM, ladderStock: "lumber", upperBottom: 1370 * MM }
    : { ceiling: 96 * IN, ceilingGap: 3 * IN, counter: 36 * IN, counterThickness: 30 * MM, ladder: 3.5 * IN, ladderStock: "lumber", upperBottom: 54 * IN };
}

/** The step a project's heights are rounded down to: 1/16 in, or 1 mm in a metric document. A
 * starting value: no standard gives one (docs/research/shop-tolerance-sources.md). The plugins
 * round the same way (cabinet-generator/project.js, room-layout/room.js). */
export const heightGrid = (metric: boolean) => (metric ? MM : IN / 16);

/** What follows from the heights (metres): the one place the arithmetic lives on the app side.
 * With a toe kick the base cabinet's height includes its kick; on a ladder it stands on it.
 * With a `grid` each box is rounded down to it: a height a person can measure, shimmed up to the
 * counter or the ceiling line, never over it (a 3 cm slab under a 36 in counter leaves a 31.3189 in
 * box; on the 1/16 in grid it is 31 5/16). */
export function heightsOf(h: ProjectHeights, base: "toekick" | "frame", grid = 0) {
  const upperTop = h.ceiling - h.ceilingGap;
  const lift = base === "frame" ? h.ladder : 0;
  const down = (m: number) => (grid > 0 ? Math.floor(m / grid + 1e-6) * grid : m);
  const baseBox = down(h.counter - h.counterThickness - lift);
  return { cabinetTop: lift + baseBox, baseBox, upperTop, upperHeight: down(upperTop - h.upperBottom), tallBox: down(upperTop - lift) };
}

/** A door's pull, for one kind of cabinet (base, wall or tall). `end` is from the door's top on a
 * base cabinet and from its bottom on a wall or tall one: the nearer hole. `edge` is from the
 * opening edge, away from the hinges. Spacing is centre to centre. */
export interface DoorPull {
  type: "vertical" | "horizontal" | "none";
  spacing: number;
  end: number;
  edge: number;
}

/** A drawer's pull. `fromTop` is the holes' height down from the front's top (centred: unused).
 * `twoAt` is the front width at or above which a drawer takes two pulls, one centred over each
 * half of the front; 0 means never. */
export interface DrawerPull {
  type: "center" | "top" | "none";
  spacing: number;
  fromTop: number;
  twoAt: number;
}

/** A pull kept under a name, so the next door or drawer takes its spacing without retyping. */
export interface SavedPull {
  name: string;
  spacing: number;
}

/** The project's pulls (metres): the hole for every pull, one rule for each kind of door and for
 * drawers, and the saved pulls. `null` in the setup: the project does not set pulls. */
export interface ProjectPulls {
  goldenwarm?: import("../../plugins/cabinet-generator/edgepilot.js").EdgePilot;
  hole: number;
  base: DoorPull;
  wall: DoorPull;
  tall: DoorPull;
  drawer: DrawerPull;
  /** A wall cabinet's drawers (absent: as `drawer`). */
  upperDrawer?: DrawerPull;
  /** What each place takes, upper and lower doors and drawers, and the finish (absent: a project saved before there were styles). */
  style?: PullStyle;
  saved: SavedPull[];
}

/** Most saved pulls a project keeps. */
export const SAVED_PULLS_MAX = 12;

/** Starting values when pulls are turned on (inch documents, metric ones). Not from a maker: the
 * spacing is the 3 in (96 mm) the cabinet panel has always started at, the rest its starting
 * positions, and a tall door's 30 in (760 mm) from its bottom is the tall pantry preset's. Nothing here is a maker's figure; type the pull you bought. Two pulls on a drawer
 * start off (twoAt 0): no source gives a width. */
export function startPulls(metric: boolean): ProjectPulls {
  const door: DoorPull = metric ? { type: "vertical", spacing: 96 * MM, end: 64 * MM, edge: 38 * MM } : { type: "vertical", spacing: 3 * IN, end: 2.5 * IN, edge: 1.5 * IN };
  // A tall door's nearer hole is 30 in (760 mm) up from its bottom, as the tall pantry preset has it: 2 1/2 in would sit at the floor.
  const tall: DoorPull = { ...door, end: metric ? 760 * MM : 30 * IN };
  return {
    hole: metric ? 5 * MM : (3 / 16) * IN,
    base: door,
    wall: { ...door },
    tall,
    drawer: metric ? { type: "center", spacing: 96 * MM, fromTop: 38 * MM, twoAt: 0 } : { type: "center", spacing: 3 * IN, fromTop: 1.5 * IN, twoAt: 0 },
    style: { finish: "champagne", upperDoor: "bar", upperDrawer: "bar", lowerDoor: "bar", lowerDrawer: "bar" },
    saved: [],
  };
}

/** The sheets a laminate is cut from, and what it goes on besides the edges (metres). Sides are picked on each cabinet. */
export interface LaminateSheets {
  width: number;
  length: number;
  /** Each piece is cut this much larger than what it covers, each way, then trimmed flush. */
  extra: number;
  /** A plain color: a piece may be turned on the sheet. */
  noGrain: boolean;
  /** Both faces of the doors and drawer faces. */
  fronts: boolean;
  /** Under the wall cabinets: nothing, the same laminate, or another one by its name and thickness (null: not typed yet). */
  under: "none" | "same" | "other";
  underName: string;
  underThickness: number | null;
}

/** The laminate's starting sheet: 4 x 10 ft, the owner's. Cut larger by 1/2 in, as Wilsonart says to (docs/research/laminate-sheet-sources.md).
 * The pattern is kept along the sheet until it is said to have none. */
export const startSheets = (): LaminateSheets => ({ width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: false, fronts: true, under: "same", underName: "", underThickness: null });

/** A sheet's sides, and the most a piece is cut larger by: the cabinet plugin's limits (`readSheets` in its project.js). */
const LAM_SHEET_MIN = 12 * IN;
const LAM_SHEET_MAX = 4;
const LAM_EXTRA_MAX = 2 * IN;

const HEIGHT_KEYS = ["ceiling", "ceilingGap", "counter", "counterThickness", "ladder", "upperBottom"] as const;

export type CutOrder = "all" | "lowers" | "uppers";

export interface ProjectSetup {
  /** Initial cut sequence. Absent keeps stock order. Runs and individual cabinets are local to one nest. */
  cutOrder?: CutOrder;
  blank?: Omit<BlankPreference,"bit">;
  version: 1;
  cnc: boolean;
  tableSaw: boolean;
  trackSaw: boolean;
  /** With the table saw: the CNC cuts the holes, dados and notches and scores the outlines;
   * the straight outlines are cut on the saw (`NestSettings.finishSaw`). */
  finishOnSaw: boolean;
  head: Head;
  /** The spindle's RPM (null: not typed; feeds then say they do not know). */
  spindleRpm: number | null;
  /** Minutes one bit change takes by hand: each sheet's bits are then picked to finish the job
   * soonest (src/nesting/bitPlan.ts). Null or absent: the widest safe bit on every sheet. */
  changeMinutes?: number | null;
  /** The CNC's sheet (metres). */
  sheet: { width: number; length: number };
  /** Owner's 48 in stock is ripped to 47 in across the router. The file stores the actual size. */
  rip48X?: boolean;
  /** Each sheet's thickness as the calipers read it (metres); null: none in this project. */
  thickness: Record<SheetRole, number | null>;
  /** A name for the main carcass sheet ("Laminated birch"); "" keeps the sheet's own name. */
  carcassName: string;
  /** One answer for every sheet: "free" (no grain: parts turn to fit, and share sheets whatever
   * their material) or "length" (the grain runs the sheet's length). Absent: each sheet says. */
  grain?: "free" | "length";
  /** A separate factory-faced sheet, measured including both faces. */
  dealer?: { thickness: number | null; noGrain: boolean };
  /** Whether the main carcass sheet has no grain (laminate both sides): its parts may turn 90
   * degrees on it when nested (`StockDef.grain` "none"). Off: the sheet keeps the grain it has. */
  carcassNoGrain: boolean;
  /** Other carcass sheets (at most `MORE_CARCASS`), each named, with its caliper thickness
   * (metres; null: not typed yet, and then nothing is applied). `noGrain` as `carcassNoGrain`. */
  moreCarcass: { name: string; thickness: number | null; noGrain?: boolean }[];
  /** "frame": no toe kicks, every row stands on a ladder base. */
  base: "toekick" | "frame";
  /** The room's heights (null: not used; each cabinet says). */
  heights: ProjectHeights | null;
  /** Absent leaves edge choices to the cabinet. False explicitly starts bare. */
  edgeBand?: false | { thickness: number | null; name: string };
  /** Laminate faced on the plywood edges instead of edge banding: its measured thickness
   * (metres; null: not typed yet) and name. null: each cabinet says how its edges are done.
   * `sheets`: it is bought as sheets and cut into pieces (docs/LAMINATE.md); absent, a roll. */
  facing: { thickness: number | null; name: string; sheets?: LaminateSheets } | null;
  /** The pulls for doors and drawers (null: not used; each cabinet says). */
  pulls: ProjectPulls | null;
  /** Fronts, hinges and shelves said once for every cabinet (a field that is absent, or null: each cabinet says;
   * the hinge screws are marked unless it says not). */
  shared: Shared | null;
  /** New cabinets' parts on a whole 1/32 in (1 mm metric), what a person can measure and set a saw to (the cabinet's Shop
   * sizes). On unless turned off: a setup saved before it reads as on. */
  shopSizes: boolean;
  /** The bits in hand (tool ids), and the bit for each job. */
  owned: string[];
  profile: string | null;
  pocket: string | null;
  narrow: string | null;
  hole: string | null;
}

/** What is known of a bit beyond its name and diameter (metres). A field nobody has measured is
 * left out: CNC setup asks for it, and nothing is cut with a guess. */
type Measured = Partial<Pick<Tool, "flutes" | "shank" | "cuttingLength" | "upcut" | "upcutTol">>;

/**
 * The user's own bits. The Sharpro bits as the user measured and counted them (2026-11-29): the
 * compression bit's up-cut part is 5 mm from the tip (read by eye, so 0.5 mm is allowed either
 * way) and its flutes end 20 mm above that; the down-cut's flutes are 15 mm long; both have two
 * flutes and a 1/4 in shank. The Carbide 3D bits as Carbide Create's own tool library has them
 * (the #201: 3 flutes, 3/4 in of flute, a 1/4 in shank; the 8 mm bits: a 26 mm flute length, an
 * 8 mm shank); the #214's up-cut length is in no source: 3/8 in, as the owner measured it
 * (2026-12-15), unsure of the reading, so 1 mm is allowed. The owner read 6 mm on 2026-12-26: the
 * first pass stays past the longer reading.
 */
export const PROJECT_BITS: { id: string; name: string; type: BitType; diameter: number; head: Head | "both"; note: string; measured: Measured }[] = [
  { id: "sharpro-compression-14", name: "Sharpro 1/4 in compression (SPWS2FLX14141212C)", type: "compression", diameter: IN / 4, head: "both", note: "Outlines, cutouts and the dados deeper than its up-cut part. Measured: up-cut 5 mm, flutes 25 mm.", measured: { flutes: 2, shank: IN / 4, cuttingLength: 25 * MM, upcut: 5 * MM, upcutTol: 0.5 * MM } },
  { id: "sharpro-downcut-18", name: "Sharpro 1/8 in down-cut (SPWS2LXD14116122)", type: "downcut", diameter: IN / 8, head: "both", note: "Holes, narrow grooves and shallow dados: a clean top edge. Measured: flutes 15 mm.", measured: { flutes: 2, shank: IN / 4, cuttingLength: 15 * MM } },
  { id: "c3d-201-endmill-14", name: "Carbide 3D #201 1/4 in end mill", type: "upcut", diameter: IN / 4, head: "both", note: "An up-cut end mill, in hand but on no job to start: fine in plain plywood, lifts a laminate or melamine face. Sizes from Carbide Create's tool library.", measured: { flutes: 3, shank: IN / 4, cuttingLength: 0.75 * IN } },
  { id: "c3d-213-rougher-8", name: "Carbide 3D #213 8 mm rougher (C3D213E)", type: "upcut", diameter: 8 * MM, head: "spindle", note: "For the VFD spindle. A roughing end mill, kept as an up-cut: it lifts a laminate face. Sizes from Carbide Create's tool library.", measured: { flutes: 3, shank: 8 * MM, cuttingLength: 26 * MM } },
  { id: "c3d-214-compression-8", name: "Carbide 3D #214 8 mm compression (C3D214E)", type: "compression", diameter: 8 * MM, head: "spindle", note: "For the VFD spindle: outlines in 1/2 in sheets. Not for 3/4 in sheets: it has bound in them and stopped the machine. Not for dados or 1/4 in sheets: its up-cut part is longer than they are deep. Measured: up-cut 3/8 in, flutes 26 mm.", measured: { flutes: 2, shank: 8 * MM, cuttingLength: 26 * MM, upcut: (3 / 8) * IN, upcutTol: 1 * MM } },
];

/** Whether a compression bit's up-cut length is one on record: a maker's drawing, or this list's. Any other was typed, and a
 * slip there makes every pass too deep, so nobody is told to leave a pass that came from it. */
export function tipOnRecord(t: Pick<Tool, "id" | "upcut" | "upcutTol" | "from">): boolean {
  if (t.upcut === null) return false;
  if (t.from?.upcut) return true;
  const own = PROJECT_BITS.find((b) => b.id === t.id)?.measured;
  return typeof own?.upcut === "number" && Math.abs(own.upcut - t.upcut) < 1e-9 && Math.abs((own.upcutTol ?? 0) - (t.upcutTol ?? 0)) < 1e-9;
}

const bitTool = (b: (typeof PROJECT_BITS)[number]): Tool => ({
  confirmedOwned: false,
  id: b.id,
  name: b.name,
  type: b.type,
  maker: null,
  diameter: b.diameter,
  flutes: null,
  shank: null,
  cuttingLength: null,
  upcut: null,
  upcutTol: null,
  ...b.measured,
  from: {},
  note: b.note,
});

/** The collets each head has: the Compact Router's 1/4 and 1/8 in; the VFD spindle's ER-16 kit
 * (1/8, 1/4, 3/8 in) and the 8 mm collet bought for the 8 mm bits. */
export const HEAD_COLLETS: Record<Head, number[]> = { router: [IN / 8, IN / 4], spindle: [IN / 8, IN / 4, (3 * IN) / 8, 8 * MM] };

const EIGHT_MM = "c3d-214-compression-8";

/** The bits for a head: what goes on each job when nothing was chosen. The compression bit cuts
 * the dados it can (wide enough, deep enough past its up-cut part, a square end at the part's
 * edge) and the 1/8 in down-cut the rest (src/nesting/jobsheet.ts `smallPockets`). */
export function defaultBits(head: Head): Pick<ProjectSetup, "owned" | "profile" | "pocket" | "narrow" | "hole"> {
  const profile = head === "spindle" ? EIGHT_MM : "sharpro-compression-14";
  const down = "sharpro-downcut-18";
  // The dados stay with the 1/4 in: they are shallower than the 8 mm bit's up-cut part.
  return { owned: PROJECT_BITS.filter((b) => b.head === "both" || b.head === head).map((b) => b.id), profile, pocket: "sharpro-compression-14", narrow: down, hole: down };
}

export function defaultSetup(): ProjectSetup {
  return {
    version: 1,
    cnc: true,
    rip48X: true,
    tableSaw: false,
    trackSaw: false,
    finishOnSaw: false,
    head: "router",
    spindleRpm: null,
    sheet: { width: 48 * IN, length: 48 * IN },
    // Nothing assumed: the carcass is measured before the setup can be applied.
    thickness: { carcass: null, box: null, back: null },
    carcassName: "",
    carcassNoGrain: false,
    moreCarcass: [],
    base: "toekick",
    heights: null,
    facing: null,
    pulls: null,
    shared: withMarks(null),
    shopSizes: true,
    ...defaultBits("router"),
  };
}

/** What Project setup starts from in this fork when nothing is kept on the device: the shop it
 * is built for, a Shapeoko 5 Pro on 4 x 4 sheets with a track saw for what does not fit the bed.
 * It stands every row on a ladder base (no toe kicks), and its cabinets are grain free. `defaultSetup` stays the plain start
 * everything else is measured against, and a setup kept on the device is read as it was saved. */
export function shopSetup(): ProjectSetup {
  return { ...switchHead(defaultSetup(), "spindle"), trackSaw: true, base: "frame", grain: "free" };
}

const len = (v: unknown, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= hi ? v : null);
/** A name as typed: no control characters, trimmed, at most NAME_MAX; "" when it is not text. */
const label = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "");
const nameOf = (v: unknown): string => {
  const n = label(v);
  return n.length <= NAME_MAX ? n : "";
};
const idOr = (v: unknown, d: string | null) => (v === null ? null : typeof v === "string" && v.length <= 200 ? v : d);

const PULL_HOLE_MAX = 12 * MM;
const DOOR_PULL_TYPES = ["vertical", "horizontal", "none"] as const;
const DRAWER_PULL_TYPES = ["center", "top", "none"] as const;
/** A distance in a pull's setting: 0 or more, under 10 m (the heights' limit). */
const dist = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 10 ? v : null);

/** One door's pull read back, or null when any of it is not a length or a known type. */
function readDoorPull(v: unknown): DoorPull | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const spacing = len(o.spacing, 10), end = dist(o.end), edge = dist(o.edge);
  const type = DOOR_PULL_TYPES.find((t) => t === o.type);
  return spacing !== null && end !== null && edge !== null && type ? { type, spacing, end, edge } : null;
}

/** One drawer's pull read back; `twoAt` 0 is never. Null when any of it is not usable. */
function readDrawerPull(v: unknown): DrawerPull | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const spacing = len(o.spacing, 10), fromTop = dist(o.fromTop), twoAt = dist(o.twoAt);
  const type = DRAWER_PULL_TYPES.find((t) => t === o.type);
  return spacing !== null && fromTop !== null && twoAt !== null && type ? { type, spacing, fromTop, twoAt } : null;
}

/** The project's pulls read back: all of them good, or null (ignored whole). Saved pulls that are
 * not usable are dropped; a name is kept once. */
export function readPulls(v: unknown): ProjectPulls | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const hole = len(o.hole, PULL_HOLE_MAX);
  const base = readDoorPull(o.base), wall = readDoorPull(o.wall), tall = readDoorPull(o.tall), drawer = readDrawerPull(o.drawer);
  if (hole === null || !base || !wall || !tall || !drawer) return null;
  const saved: SavedPull[] = [];
  if (Array.isArray(o.saved)) {
    for (const x of o.saved) {
      if (saved.length >= SAVED_PULLS_MAX) break;
      const r = x && typeof x === "object" ? (x as Record<string, unknown>) : null;
      const name = r ? nameOf(r.name) : "";
      const spacing = r ? len(r.spacing, 10) : null;
      if (name && spacing !== null && !saved.some((s) => s.name === name)) saved.push({ name, spacing });
    }
  }
  const out: ProjectPulls = { hole, base, wall, tall, drawer, saved };
  if ("goldenwarm" in o) {
    const goldenwarm = readPilot(o.goldenwarm);
    if (!goldenwarm) return null;
    out.goldenwarm = goldenwarm;
  }
  if ("upperDrawer" in o) {
    const upperDrawer = readDrawerPull(o.upperDrawer);
    if (!upperDrawer) return null;
    out.upperDrawer = upperDrawer;
  }
  if ("style" in o) {
    const style = readStyle(o.style, !!out.goldenwarm);
    if (!style) return null;
    out.style = style;
  }
  return out;
}

const facingThickness = (v: unknown): number | null => (typeof v === "number" && v >= FACING_MIN - 1e-9 && v <= FACING_MAX + 1e-9 ? v : null);

/** The laminate's sheets read back: undefined when there are none; a field that makes no sense takes its starting value, and the
 * dialog shows it. A thickness not typed stays so, and then nothing is applied (setupProblem). */
function readLaminateSheets(v: unknown): LaminateSheets | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const d = startSheets();
  const side = (x: unknown, start: number) => (typeof x === "number" && x >= LAM_SHEET_MIN - 1e-9 && x <= LAM_SHEET_MAX ? x : start);
  return {
    width: side(o.width, d.width),
    length: side(o.length, d.length),
    extra: typeof o.extra === "number" && o.extra >= 0 && o.extra <= LAM_EXTRA_MAX + 1e-9 ? o.extra : d.extra,
    noGrain: o.noGrain === true,
    fronts: o.fronts === true,
    under: o.under === "same" || o.under === "other" ? o.under : "none",
    underName: nameOf(o.underName),
    underThickness: facingThickness(o.underThickness),
  };
}

const sheetsOf = (v: unknown): { sheets?: LaminateSheets } => {
  const sheets = readLaminateSheets(v);
  return sheets ? { sheets } : {};
};

/** Why the laminate cannot be used, in one short line, or null. */
function facingProblem(f: NonNullable<ProjectSetup["facing"]>): string | null {
  if (!(f.thickness !== null && f.thickness >= FACING_MIN - 1e-9 && f.thickness <= FACING_MAX + 1e-9)) return f.sheets ? "Laminate: measure it, from 0.1 mm to 1/4 in." : "Facing: measure it, from 0.1 mm to 1/4 in.";
  const h = f.sheets;
  if (!h) return null;
  if (![h.width, h.length].every((v) => v >= LAM_SHEET_MIN - 1e-9 && v <= LAM_SHEET_MAX)) return "Laminate sheet: each side from 12 in to 4 m.";
  if (!(h.extra >= 0 && h.extra <= LAM_EXTRA_MAX + 1e-9)) return "Laminate cut larger by: 0 to 2 in.";
  if (h.under === "other" && !h.underName.trim()) return "Name the laminate under the uppers.";
  if (h.under === "other" && facingThickness(h.underThickness) === null) return "Laminate under the uppers: measure it, from 0.1 mm to 1/4 in.";
  return null;
}

/** Heights read back: all six lengths positive and under 10 m, a known ladder stock; else null. */
function readHeights(v: unknown): ProjectHeights | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const n = Object.fromEntries(HEIGHT_KEYS.map((k) => [k, len(o[k], 10)]));
  if (HEIGHT_KEYS.some((k) => n[k] === null) || (o.ladderStock !== "plywood" && o.ladderStock !== "lumber")) return null;
  return { ...(n as Record<(typeof HEIGHT_KEYS)[number], number>), ladderStock: o.ladderStock };
}

/** The setup with the other head in. A bit the new head does not have, or the one the old head
 * starts with, moves to the new head's own; one picked by hand stays. */
export function switchHead(s: ProjectSetup, head: Head): ProjectSetup {
  const d = defaultBits(head);
  const was = defaultBits(s.head);
  const other = new Set(PROJECT_BITS.filter((b) => b.head !== "both" && b.head !== head).map((b) => b.id));
  const pick = (k: "profile" | "pocket" | "narrow" | "hole") => (s[k] === null || other.has(s[k]) || s[k] === was[k] ? d[k] : s[k]);
  const changeMinutes = head === "spindle" && s.changeMinutes === undefined ? { changeMinutes: CHANGE_MINUTES_START } : {};
  return { ...s, ...changeMinutes, head, spindleRpm: head === "spindle" ? (s.spindleRpm ?? SPINDLE_RPM_START) : s.spindleRpm, owned: [...new Set([...s.owned.filter((id) => !other.has(id)), ...d.owned])], profile: pick("profile"), pocket: pick("pocket"), narrow: pick("narrow"), hole: pick("hole") };
}

/** Answers read back from storage: anything that does not make sense is the default's. */
export function readSetup(x: unknown): ProjectSetup {
  const d = defaultSetup();
  if (!x || typeof x !== "object") return d;
  const o = x as Record<string, unknown>;
  if (o.version !== 1) return d;
  const s = (o.sheet && typeof o.sheet === "object" ? o.sheet : {}) as Record<string, unknown>;
  const t = (o.thickness && typeof o.thickness === "object" ? o.thickness : {}) as Record<string, unknown>;
  const b = o.blank as Partial<BlankPreference> | undefined;
  const w = len(s.width, 4);
  const l = len(s.length, 4);
  const bool = (v: unknown, b: boolean) => (typeof v === "boolean" ? v : b);
  return {
    version: 1,
    ...(b && typeof b.x==="boolean" && len(b.size,4) && len(b.band,4*IN) && len(b.error,4*IN)
      ? {blank:{x:b.x,size:b.size!,band:b.band!,error:b.error!}} : {}),
    ...(o.cutOrder === "all" || o.cutOrder === "lowers" || o.cutOrder === "uppers" ? { cutOrder: o.cutOrder } : {}),
    cnc: bool(o.cnc, d.cnc),
    rip48X: bool(o.rip48X, true),
    tableSaw: bool(o.tableSaw, d.tableSaw),
    trackSaw: bool(o.trackSaw, d.trackSaw),
    finishOnSaw: bool(o.finishOnSaw, d.finishOnSaw),
    head: o.head === "spindle" ? "spindle" : "router",
    spindleRpm: len(o.spindleRpm, 100000),
    // Blank is kept as null: a spindle setup from before this was asked starts at the starting value.
    ...(o.changeMinutes === null ? { changeMinutes: null } : changeMinutesOf(o.changeMinutes) !== null ? { changeMinutes: changeMinutesOf(o.changeMinutes) } : o.head === "spindle" ? { changeMinutes: CHANGE_MINUTES_START } : {}),
    sheet: w && l ? { width: w, length: l } : d.sheet,
    thickness: { carcass: len(t.carcass, 2 * IN), box: len(t.box, 2 * IN), back: len(t.back, 2 * IN) },
    carcassName: nameOf(o.carcassName),
    ...(o.grain === "free" || o.grain === "length" ? { grain: o.grain } : {}),
    ...(o.dealer && typeof o.dealer === "object" ? {dealer:{thickness:len((o.dealer as Record<string,unknown>).thickness,2*IN),noGrain:(o.dealer as Record<string,unknown>).noGrain===true}} : {}),
    carcassNoGrain: bool(o.carcassNoGrain, d.carcassNoGrain),
    moreCarcass: Array.isArray(o.moreCarcass)
      ? o.moreCarcass
          .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
          .slice(0, MORE_CARCASS)
          .map((x) => ({ name: nameOf(x.name), thickness: len(x.thickness, 2 * IN), ...(x.noGrain === true ? { noGrain: true } : {}) }))
      : [],
    base: o.base === "frame" ? "frame" : "toekick",
    heights: readHeights(o.heights),
    facing: o.facing && typeof o.facing === "object" ? { thickness: facingThickness((o.facing as Record<string, unknown>).thickness), name: nameOf((o.facing as Record<string, unknown>).name) || FACING_NAME, ...sheetsOf((o.facing as Record<string, unknown>).sheets) } : null,
    ...(!o.facing && o.edgeBand === false ? { edgeBand: false as const }
      : !o.facing && o.edgeBand && typeof o.edgeBand === "object" && !Array.isArray(o.edgeBand)
        ? { edgeBand: { thickness: facingThickness((o.edgeBand as Record<string, unknown>).thickness), name: nameOf((o.edgeBand as Record<string, unknown>).name) || "Edge banding" } } : {}),
    pulls: readPulls(o.pulls),
    shared: withMarks(readShared(o.shared)),
    shopSizes: bool(o.shopSizes, d.shopSizes),
    owned: Array.isArray(o.owned) ? o.owned.filter((v): v is string => typeof v === "string").slice(0, 100) : d.owned,
    profile: idOr(o.profile, d.profile),
    // A spindle setup kept before the #214 was measured has it on the dados and the 1/8 in on what it
    // cannot cut, which is every dado. No file could be written with it, so nothing cut changes.
    pocket: o.head === "spindle" && o.profile === EIGHT_MM && o.pocket === EIGHT_MM && o.narrow === "sharpro-downcut-18" ? "sharpro-compression-14" : idOr(o.pocket, d.pocket),
    narrow: idOr(o.narrow, d.narrow),
    hole: idOr(o.hole, d.hole),
  };
}

export function loadSetup(): ProjectSetup | null {
  try {
    const raw = localStorage.getItem(PROJECT_KEY);
    return raw ? readSetup(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveSetup(s: ProjectSetup): void {
  try {
    // Workholding belongs to this model and its stock.
    localStorage.setItem(PROJECT_KEY, JSON.stringify({ ...s, blank: undefined }));
  } catch {
    /* storage blocked: asked again next time */
  }
}

/** The shop's bits with the project bits added (those missing). One already there keeps what was
 * typed for it and gains what is measured for a field still empty. */
export function withProjectBits(tools: Tool[]): Tool[] {
  const known = (t: Tool): Tool => {
    const b = PROJECT_BITS.find((x) => x.id === t.id);
    if (!b) return t;
    const fill = Object.fromEntries(Object.entries(b.measured).filter(([k]) => t[k as keyof Measured] == null));
    return Object.keys(fill).length ? { ...t, ...fill, note: b.note } : t;
  };
  return [...tools.map(known), ...PROJECT_BITS.filter((b) => !tools.some((t) => t.id === b.id)).map(bitTool)];
}

/** What the spindle starts at when nobody has typed an RPM: the speed the bit makers' charts are for. A starting value. */
/** A starting value, not a measurement: the owner's guess before timing one was 3 to 5 minutes (2026-12-15). */
export const CHANGE_MINUTES_START = 4;

export const SPINDLE_RPM_START = CHART_DEPTH.rpm.value;
/** The spindle's speeds, in one short line. */
export const RPM_RANGE = `The spindle runs ${VFD_RPM.low.value.toLocaleString("en-US")} to ${VFD_RPM.high.value.toLocaleString("en-US")} RPM.`;

/** Why the heights cannot be used, in one short line, or null. */
function heightsProblem(h: ProjectHeights, base: "toekick" | "frame"): string | null {
  if (!HEIGHT_KEYS.every((k) => h[k] > 0)) return "Heights: each more than 0.";
  if (h.ceilingGap >= h.ceiling) return "Below the ceiling: less than the ceiling.";
  if (h.upperBottom <= h.counter) return "Uppers start above the counter.";
  const r = heightsOf(h, base);
  if (r.upperHeight <= 0) return "Uppers start below the cabinet tops.";
  if (r.baseBox < 12 * IN) return "Base boxes: at least 12 in (305 mm).";
  if (h.counterThickness > 4 * IN) return "Countertop: at most 4 in.";
  return null;
}

/** The largest assigned cutter, including pocket, narrow and hole operations. */
export function blankBit(s: ProjectSetup, tools: Tool[], minimum = 0) {
  const sizes=[s.profile,s.pocket,s.narrow,s.hole].filter(Boolean).map(id=>tools.find(t=>t.id===id)?.diameter ?? NaN);
  return Math.max(minimum, ...sizes);
}

/** The owner rips 48 inch stock on X (kernel length) before loading. Keep Y and the normal edge trim. */
export function cncSheet(s: Pick<ProjectSetup, "sheet" | "cnc" | "rip48X">) {
  return s.cnc && s.rip48X !== false && same(s.sheet.length, 48 * IN)
    ? { ...s.sheet, length: 47 * IN }
    : s.sheet;
}

/** Why the answers cannot be applied yet, or null. A stock repair also keeps the existing cutter reserve. */
export function setupProblem(s: ProjectSetup, tools: Tool[], minimumBlankBit = 0): string | null {
  if (s.cnc && s.blank) {
    const sheet = cncSheet(s);
    const {x,size,band,error}=s.blank, bit=blankBit(s, tools, minimumBlankBit);
    if (!s.profile || !len(bit,IN)) return "Choose bits with known diameters for the edge reserve.";
    if (!len(size,4) || size>(x?sheet.length:sheet.width)) return "Set the preferred size at or below the maximum for that axis.";
    const edge = Math.max(trimMin(false), band + error + bit);
    if (!len(s.sheet.length,SHAPEOKO_5_PRO_4X4.travelX.value*MM) || !len(s.sheet.width,SHAPEOKO_5_PRO_4X4.travelY.value*MM))
      return "Enter maximum X and Y within the Shapeoko travel. Check your stops and dust boot.";
    if (!len(band,4*IN) || !len(error,4*IN)) return "Under Stock, type the hold-down band and the placement error you measured, up to 4 in each.";
    if (edge>4*IN || 2*edge>=Math.min(size,sheet.width,sheet.length))
      return "Allow room for the bit, hold-down band and placement error within 4 in per edge.";
  }
  if (!(s.sheet.width > 0 && s.sheet.length > 0)) return "Type the sheet's width and length.";
  if (s.cnc && s.changeMinutes != null && changeMinutesOf(s.changeMinutes) === null) return `Under Bits, type up to ${CHANGE_MAX} minutes for a bit change, or leave it blank.`;
  if (s.thickness.carcass === null) return "Measure the carcass sheet with calipers and type it.";
  if ([...Object.values(s.thickness), ...s.moreCarcass.map(m => m.thickness)].some(t => t !== null && len(t, 2 * IN) === null)) return "Under Stock, enter measured thicknesses above zero and up to 2 in (50.8 mm).";
  if (s.thickness.back !== null && s.thickness.back >= s.thickness.carcass) return "The back must be thinner than the carcass.";
  if (s.thickness.box !== null && s.thickness.box > s.thickness.carcass) return "The drawer-box sheet cannot be thicker than the carcass.";
  const names = new Set<string>(s.carcassName.trim() ? [s.carcassName.trim().toLowerCase()] : []);
  if (s.dealer) {
    if (!(s.dealer.thickness && s.dealer.thickness > 0 && s.dealer.thickness <= 2*IN)) return "Measure the front sheet including both faces.";
    if (!s.carcassName.trim() || names.has("double-faced")) return "Give the plain sheet a different name from Double-faced.";
    if (s.moreCarcass.length >= MORE_CARCASS) return "Remove one extra sheet to make room for the fronts.";
    if (s.facing?.sheets?.fronts) return "Set loose laminate on fronts to edges only.";
    names.add("double-faced");
  }
  for (const m of s.moreCarcass) {
    if (!m.name.trim()) return "Name each extra carcass sheet.";
    if (m.thickness === null) return `Measure the ${m.name.trim()} sheet and type it.`;
    if (names.has(m.name.trim().toLowerCase())) return "Two carcass sheets have the same name.";
    names.add(m.name.trim().toLowerCase());
  }
  if (s.edgeBand && facingThickness(s.edgeBand.thickness) === null) return "Under Cabinets, measure the edge banding from 0.1 mm to 1/4 in.";
  const fp = s.facing ? facingProblem(s.facing) : null;
  if (fp) return fp;
  const hp = s.heights ? heightsProblem(s.heights, s.base) : null;
  if (hp) return hp;
  if (s.pulls?.goldenwarm && !readPilot(s.pulls.goldenwarm)) return "Goldenwarm needs the measured setback, pilot diameter and depth. Keep the hole inside the 20 mm rear flange.";
  if (s.shared?.gap !== undefined && s.shared.gap > GAP_MAX) return "The gap between fronts is at most 1/2 in (12.7 mm).";
  if (s.pulls && !readPulls(s.pulls)) return "Pulls: each hole spacing more than 0, the hole at most 12 mm (1/2 in), each distance 0 or more.";
  if (!s.cnc) return null;
  if (s.head === "spindle") {
    const rpm = s.spindleRpm;
    if (rpm === null) return "Review the spindle speed under Router.";
    if (rpm < VFD_RPM.low.value || rpm > VFD_RPM.high.value) return RPM_RANGE;
  }
  const owned = (id: string | null) => id !== null && s.owned.includes(id) && tools.some((t) => t.id === id && t.diameter !== null);
  if (!owned(s.profile)) return "Pick a bit you have for the outlines.";
  for (const [id, what] of [
    [s.pocket, "dados and grooves"],
    [s.narrow, "narrow grooves"],
    [s.hole, "holes"],
  ] as const)
    if (id !== null && !owned(id)) return `The bit for ${what} is not one you have: check it under Bits, or pick another.`;
  // A bit nobody measured is refused at every cut file: say it here, where another can be picked.
  for (const id of [s.profile, s.pocket, s.narrow, s.hole]) {
    const t = tools.find((x) => x.id === id);
    const lacks = t ? [t.cuttingLength === null ? "flute length" : "", t.shank === null ? "shank" : "", t.type === "compression" && t.upcut === null ? "up-cut length" : ""].filter(Boolean) : [];
    if (t && lacks.length) return `Under Bits, pick another bit than the ${t.name}, or measure its ${lacks.join(" and ")} and type ${lacks.length > 1 ? "them" : "it"} in CNC setup > Bits.`;
  }
  return null;
}

/** CNC setup with the answers in: the Shapeoko 5 Pro, the router or spindle, the bits in hand,
 * and the bit for each job. Bits not in hand stay in the library, unchecked. */
export function applyToShop(shop: Shop, s: ProjectSetup): Shop {
  const tools = withProjectBits(shop.tools).map((t) => ({ ...t, confirmedOwned: s.owned.includes(t.id) }));
  const router = s.head === "spindle" ? CUSTOM_ROUTER : COMPACT_ROUTER.id;
  const table = s.head === "spindle" ? shop.table : COMPACT_ROUTER.tables.some((t) => t.id === shop.table) ? shop.table : COMPACT_ROUTER.tables[0].id;
  const has = (id: string | null) => (id !== null && tools.some((t) => t.id === id) ? id : null);
  const outline = tools.find((t) => t.id === s.profile) ?? null;
  // The head's collets, with any others already typed.
  const { changeMinutes: _was, ...jobs } = shop.jobs;
  const collets = [...(shop.collets ?? []), ...HEAD_COLLETS[s.head]].filter((c, i, all) => all.findIndex((x) => Math.abs(x - c) <= 1e-6) === i);
  return {
    ...shop,
    collets,
    machine: s.cnc ? SHAPEOKO_5_PRO_4X4.id : shop.machine,
    router,
    table,
    rpm: s.head === "spindle" ? (s.spindleRpm ?? shop.rpm) : shop.rpm,
    tools,
    profileTool: has(s.profile),
    feeds: { ...shop.feeds, tool: has(s.profile) ?? shop.feeds.tool },
    // A compression outline bit whose up-cut length is known scores with its own first pass.
    jobs: { ...jobs, ...(changeMinutesOf(s.changeMinutes) !== null ? { changeMinutes: s.changeMinutes! } : {}), tools: { cutout: null, pocket: has(s.pocket), narrow: has(s.narrow), hole: has(s.hole) }, scoreWithProfile: !!outline && pastUpcut(outline) !== null },
  };
}

/** CNC setup as a device that has none kept starts: the shop's own bits on the VFD spindle,
 * each on its job, with nothing to type (`applyToShop` of the starting answers). The sheets and
 * their caliper thickness are still Project setup's to ask: they are the model's. */
export function starterShop(shop: Shop): Shop {
  return applyToShop(shop, shopSetup());
}

const fits = (s: StockDef, size: { width: number; length: number }) => s.kind === "sheet" && ((same(s.width, size.width) && same(s.length, size.length)) || (same(s.width, size.length) && same(s.length, size.width)));

export interface StockPlan {
  op: KernelOp;
  /** One line per sheet: "4 x 4 sheet, 3/4: 23/32 in → 0.752 in". `was` is there when the sheet
   * was also renamed (a carcass sheet given a name); `grain` when it was changed: "none" is no grain. */
  lines: { name: string; from: number | null; to: number; was?: string; grain?: StockGrain; note?: string }[];
  /** One grain for every sheet: how many sheets not measured here change to it, and whether
   * materials start to share sheets. */
  grain?: { to: StockGrain; others: number; share: boolean };
  /** Current sheet name to its proposed measurement, including unchanged saw sheets and renames. */
  byStock: ReadonlyMap<string, { stock: string; thickness: number }>;
  /** The router's sheets as measured (stock name and thickness), for the caliper check. */
  measured: { stock: string; thickness: number }[];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The carcass sheets, the main one first, as typed: a name ("" for none), the thickness and
 * whether it has no grain. */
export function carcassSheets(s: ProjectSetup): { name: string; thickness: number; noGrain: boolean }[] {
  const out: { name: string; thickness: number; noGrain: boolean }[] = [];
  if (s.thickness.carcass === null) return out;
  out.push({ name: s.carcassName.trim(), thickness: s.thickness.carcass, noGrain: s.carcassNoGrain });
  if (s.dealer?.thickness) out.push({name:"Double-faced",thickness:s.dealer.thickness,noGrain:s.dealer.noGrain});
  for (const m of s.moreCarcass) if (m.thickness !== null && m.name.trim()) out.push({ name: m.name.trim(), thickness: m.thickness, noGrain: m.noGrain === true });
  return out;
}

/**
 * The model's side, as one batch (one undo step): each sheet measured, at the CNC's footprint
 * (and 4 x 8 for the track saw), set to its caliper thickness. A sheet of the footprint within
 * 1.5 mm of it is that sheet (23/32 in becomes 0.752 in, its name kept); else one is added.
 * A named carcass sheet is called "4 x 4 sheet, 3/4 (Baltic birch)": a sheet already of that name
 * is it, else the nearest unclaimed one within 1.5 mm is renamed; two carcass sheets never claim
 * the same sheet, the nearest pairs first. Then the nesting: sheet goods on the CNC's sheet,
 * spaced for the profile bit, finished on the table saw or not, the track saw on or off.
 */
export function stockPlan(lib: StockLibrary, s: ProjectSetup, metric: boolean, profileDiameter: number | null, tools: Tool[] = [], minimumBlankBit = 0): StockPlan {
  const ops: KernelOp[] = [];
  const lines: StockPlan["lines"] = [];
  const measured: StockPlan["measured"] = [];
  const byStock = new Map<string, { stock: string; thickness: number }>();
  const stocks = [...lib.stocks];
  const router = cncSheet(s);
  const footprints = [{ size: router, router: true }, ...(s.trackSaw ? [{ size: sawSheet(metric), router: false }] : [])];
  const carcass = ROLES[0];
  /** The grain of every sheet, or null: each says. */
  const all: StockGrain | null = s.grain === "free" ? "none" : s.grain === "length" ? "length" : null;
  const touched = new Set<string>();
  let others = 0;
  for (const fp of footprints) {
    const match = (x: StockDef) => s.cnc && s.blank && fp.router
      ? x.kind === "sheet" && same(x.length, fp.size.length) && same(x.width, fp.size.width)
      : fits(x, fp.size);
    const used = new Set<string>();
    const label = fp.router && s.cnc && same(fp.size.length, 47 * IN) && same(fp.size.width, 48 * IN)
      ? "47 X by 48 Y in"
      : metric ? millimetres(fp.size.width, fp.size.length) : feet(fp.size.width, fp.size.length);
    const baseOf = (nominal: string) => `${label} sheet, ${nominal}`;
    // The built-in MDF is often closer to 3/4 in than plywood. A caliper reading alone
    // must never claim it for a plywood role, or claim plywood for a named MDF sheet.
    const mdf = (name: string) => /\bmdf\b/i.test(name);
    const candidate = (x: StockDef, t: number, tag = "") =>
      match(x) && mdf(x.name) === mdf(tag) && Math.abs(x.thickness - t) <= SAME_THICKNESS;
    const nearest = (t: number) =>
      stocks
        .filter((x) => candidate(x, t) && !used.has(x.name))
        .sort((a, b) => Math.abs(a.thickness - t) - Math.abs(b.thickness - t))[0];
    // A new file's own sheet, still at its starting thickness: nobody measured it, so the one measured now is it, however far
    // off (0.780 in is 1.55 mm from 23/32). Left beside it, parts drawn for the wrong sheet would still have one to be cut from.
    const starting = (role: (typeof ROLES)[number]) =>
      stocks.find((x) => match(x) && !used.has(x.name) && sameName(x.name, baseOf(role.nominal[metric ? 1 : 0])) && same(x.thickness, startingSheets(metric)[role.id]));
    /** One sheet wanted: `near` is the existing sheet that becomes it (or none: one is added). */
    // A sheet with no grain is set so; one without it keeps the grain it has (a sheet set by hand stays).
    const make = (t: number, nominal: string, tag: string, near: StockDef | undefined, ticked: boolean) => {
      const noGrain = all ? all === "none" : ticked;
      const base = baseOf(nominal);
      const want = tag ? `${base} (${tag})` : base;
      let name: string;
      if (near) {
        name = tag ? want : near.name;
        const renamed = name !== near.name;
        const grain = all ? all : noGrain ? "none" : s.dealer && (tag === s.carcassName.trim() || tag === "Double-faced") ? "length" : near.grain;
        const regrained = grain !== near.grain;
        if (renamed || regrained || Math.abs(near.thickness - t) > 1e-9) {
          ops.push({ op: "define_stock", stock: { ...near, name, thickness: t, grain }, replace: near.name });
          lines.push({ name, from: near.thickness, to: t, ...(renamed ? { was: near.name } : {}), ...(regrained && (all || noGrain) ? { grain } : {}) });
        }
      } else {
        name = want;
        for (let k = 2; stocks.some((x) => sameName(x.name, name)); k++) name = `${want} (${k})`;
        const stock: StockDef = { name, kind: "sheet", width: fp.size.width, length: fp.size.length, thickness: t, nominal: metric ? null : nominal, grain: noGrain ? "none" : "length" };
        stocks.push(stock);
        ops.push({ op: "define_stock", stock, replace: null });
        lines.push({ name, from: null, to: t, ...(noGrain ? { grain: "none" as const } : {}) });
      }
      used.add(near ? near.name : name);
      touched.add(near ? near.name : name);
      byStock.set(near?.name ?? name, { stock: name, thickness: t });
      if (fp.router) measured.push({ stock: name, thickness: t });
    };
    // The carcass sheets claim theirs together: a sheet of the name first, then the nearest pairs.
    const group = carcassSheets(s);
    const nominal = carcass.nominal[metric ? 1 : 0];
    const claimed = new Map<number, StockDef>();
    group.forEach((w, i) => {
      const e = w.name ? stocks.find((x) => match(x) && !used.has(x.name) && sameName(x.name, `${baseOf(nominal)} (${w.name})`)) : undefined;
      if (e) {
        claimed.set(i, e);
        used.add(e.name);
      }
    });
    const pairs = group.flatMap((w, i) => (claimed.has(i) ? [] : stocks.filter((x) => candidate(x, w.thickness, w.name)).map((x) => ({ i, x, d: Math.abs(x.thickness - w.thickness) }))));
    for (const p of pairs.sort((a, b) => a.d - b.d || a.i - b.i)) {
      if (claimed.has(p.i) || used.has(p.x.name)) continue;
      claimed.set(p.i, p.x);
      used.add(p.x.name);
    }
    const start = starting(carcass);
    if (group.length && start && !claimed.has(0)) {
      claimed.set(0, start);
      used.add(start.name);
    }
    group.forEach((w, i) => make(w.thickness, nominal, w.name, claimed.get(i), w.noGrain));
    for (const role of ROLES.slice(1)) {
      const t = s.thickness[role.id];
      if (t !== null) make(t, role.nominal[metric ? 1 : 0], "", nearest(t) ?? starting(role), false);
    }
  }
  // One answer for every sheet: those not measured here too, so no part is left on one that says otherwise.
  if (all) {
    for (const x of lib.stocks) {
      if (x.kind !== "sheet" || x.grain === all || touched.has(x.name)) continue;
      ops.push({ op: "define_stock", stock: { ...x, grain: all }, replace: x.name });
      others++;
    }
  }
  // Same thickness does not make the two surface finishes interchangeable.
  if (s.dealer?.thickness && measured.length >= 2) {
    ops.push({op:"set_material_stock",material:"Cabinet plywood · "+s.carcassName.trim(),stock:measured[0].stock});
    for(const kind of ["Door","Drawer front"]) ops.push({op:"set_material_stock",material:kind+" plywood · Double-faced",stock:measured[1].stock});
  }
  // At equal or nearly equal caliper sizes automatic selection can tie on nominal
  // thickness. Keep each named cabinet material on its own measured router sheet.
  if (s.moreCarcass.length) {
    const group = carcassSheets(s);
    group.forEach(({ name, thickness }, i) => {
      if (!name || !measured[i] || (s.dealer && i <= 1)) return;
      if (!group.some((other, j) => i !== j && Math.abs(other.thickness - thickness) <= SAME_THICKNESS)) return;
      for (const kind of s.dealer ? ["Cabinet"] : ["Cabinet", "Door", "Drawer front"]) {
        ops.push({ op: "set_material_stock", material: `${kind} plywood · ${name}`, stock: measured[i].stock });
      }
    });
  }
  // A ladder of lumber: its 2x4 stick is in the library and the ladder parts come from it.
  if (s.heights?.ladderStock === "lumber") {
    const { stock, add } = lumberStock(lib, metric);
    ops.push(...lumberOps(lib, metric));
    lines.push({ name: stock.name, from: add ? null : stock.thickness, to: stock.thickness, note: add ? "added for Base lumber" : "Base lumber comes from it" });
  }
  const patch: NestSettingsPatch = { sheetSize: { ...router }, blank: undefined };
  if (s.cnc && s.blank) patch.blank = { ...s.blank, bit: blankBit(s, tools, minimumBlankBit) };
  if (s.cnc) {
    const trim = Math.max(lib.settings.trim, trimMin(metric));
    patch.algorithm = "maxrects";
    if (profileDiameter !== null) Object.assign(patch, renestPatch(profileDiameter, metric, trim));
    else Object.assign(patch, metric ? { kerf: 0.01, trim } : { kerf: 0.375 * IN, trim });
    // Ripping a sheet must not tighten an existing job's cutter spacing.
    if (router !== s.sheet) patch.kerf = Math.max(lib.settings.kerf, patch.kerf ?? 0);
    patch.finishSaw = s.tableSaw && s.finishOnSaw ? true : undefined;
  }
  if (s.grain === "free") patch.share = true;
  patch.overflow = s.trackSaw ? (lib.settings.overflow ? {} : { sheetSize: sawSheet(metric), ...sawDefaults(metric) }) : null;
  ops.push({ op: "set_nest_settings", settings: patchSettings(lib.settings, patch) });
  return { op: { op: "batch", ops }, lines, measured, byStock, ...(all ? { grain: { to: all, others, share: s.grain === "free" && !lib.settings.share } } : {}) };
}

/** The facing as the project holds it when it can be used (a measured thickness), else null. */
function usableFacing(s: ProjectSetup): CabinetProject["facing"] {
  const f = s.facing;
  if (!f || f.thickness === null || f.thickness < FACING_MIN - 1e-9 || f.thickness > FACING_MAX + 1e-9) return null;
  const roll = { thickness: f.thickness, name: nameOf(f.name) || FACING_NAME };
  if (!f.sheets) return roll;
  if (facingProblem(f)) return null;
  const { width, length, extra, noGrain, fronts, under, underName, underThickness } = f.sheets;
  return { ...roll, sheets: { width, length, extra, noGrain, fronts, under, ...(under === "other" ? { underName: nameOf(underName), underThickness: underThickness! } : {}) } };
}

/** The laminate's sheets as the cabinet plugin reads them (its `readSheets`). */
export type ProjectSheets = Omit<LaminateSheets, "underName" | "underThickness"> & { underName?: string; underThickness?: number };

/** What the project says to the cabinet plugin (docs/PROJECT-DEFAULTS.md). Plain JSON. */
export interface CabinetProject {
  v: 1;
  /** The carcass sheets, the project's main one first. `name` is "" for an unnamed main sheet. */
  stocks: { name: string; thickness: number }[];
  dealerFronts?: true;
  base: "toekick" | "frame";
  facing: { thickness: number; name: string; sheets?: ProjectSheets } | null;
  edgeBand?: false | { thickness: number; name: string };
  /** Drawer box and back thicknesses, null when the project has none. */
  box: number | null;
  back: number | null;
  /** The room's heights, null when the project does not use them. */
  heights: ProjectHeights | null;
  /** The pulls, null when the project does not set them. */
  pulls: ProjectPulls | null;
  /** Fronts, hinges and shelves for every cabinet; absent: each says. */
  shared?: Shared;
  /** New cabinets take Shop sizes (the plugin picks the step by the document's units); absent: they do not. */
  shop?: true;
}

function edgeDefaults(s: ProjectSetup): Pick<CabinetProject, "edgeBand"> {
  if (s.facing || s.edgeBand === undefined) return {};
  if (s.edgeBand === false) return { edgeBand: false };
  const thickness = facingThickness(s.edgeBand.thickness);
  return thickness === null ? {} : { edgeBand: { thickness, name: nameOf(s.edgeBand.name) || "Edge banding" } };
}

/** The project as the cabinet plugin reads it: stored under the key `project` in the plugin's app
 * store (new documents start from it) and its document store (saved in the .shz). Empty `stocks`
 * when the main carcass thickness is not typed; a facing not yet measured is null. */
export function cabinetProject(s: ProjectSetup): CabinetProject {
  return { v: 1, ...(s.dealer?.thickness ? {dealerFronts:true as const}:{}), stocks: carcassSheets(s).map(({ name, thickness }) => ({ name, thickness })), base: s.base, facing: usableFacing(s), ...edgeDefaults(s), box: s.thickness.box, back: s.thickness.back, heights: s.heights ? { ...s.heights } : null, pulls: s.pulls ? structuredClone(s.pulls) : null, ...(s.shared ? { shared: { ...s.shared } } : {}), ...(s.shopSizes ? { shop: true as const } : {}) };
}

/**
 * The answers Project setup shows for an open document: its own project (what `cabinetProject` stored in it) over this
 * computer's answers. The sheets, box and back thicknesses, base, heights, edges, pulls and shared fronts are the document's;
 * the machine, head, bits, grain and cut order are this computer's. Without it the dialog showed the last project's sheets
 * over another file, and Apply wrote them into it. Anything that is no project gives the answers back unchanged. A key an
 * older file never had (heights, pulls) keeps this computer's answer.
 */
export function withFileProject(s: ProjectSetup, raw: unknown): ProjectSetup {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || (raw as { v?: unknown }).v !== 1) return s;
  const o = raw as Record<string, unknown>;
  const stocks = (Array.isArray(o.stocks) ? o.stocks : []).filter((x): x is { name?: unknown; thickness?: unknown } => !!x && typeof x === "object");
  const dealt = o.dealerFronts === true && stocks.length > 1;
  const [main, ...rest] = stocks;
  const face = dealt ? rest.shift() : undefined;
  // A document does not say which sheets have no grain: a sheet of the same name here does.
  const plain = new Map<string, boolean>([[s.carcassName.trim(), s.carcassNoGrain], ...s.moreCarcass.map((m): [string, boolean] => [m.name.trim(), m.noGrain === true])]);
  const noGrain = (x: { name?: unknown } | undefined) => plain.get(nameOf(x?.name)) === true;
  const { dealer, edgeBand: _edge, ...base } = s;
  return readSetup({
    ...base,
    thickness: { carcass: main?.thickness, box: o.box, back: o.back },
    carcassName: main?.name,
    carcassNoGrain: noGrain(main),
    moreCarcass: rest.map((x) => ({ name: x.name, thickness: x.thickness, noGrain: noGrain(x) })),
    ...(face ? { dealer: { thickness: face.thickness, noGrain: dealer?.noGrain === true } } : {}),
    base: o.base,
    heights: "heights" in o ? o.heights : s.heights,
    facing: o.facing,
    ...("edgeBand" in o ? { edgeBand: o.edgeBand } : {}),
    pulls: "pulls" in o ? o.pulls : s.pulls,
    shared: "pulls" in o ? o.shared : s.shared,
    shopSizes: o.shop === true,
  });
}

/** The laminate's sheets of a stored project (`cabinetProject`, from the document), for the shopping list: null when it has none, or
 * when they make no sense. `kerf` is the track saw's. */
export function laminateStock(raw: unknown, kerf: number): LaminateStock | null {
  const f = raw && typeof raw === "object" ? (raw as { facing?: unknown }).facing : null;
  if (!f || typeof f !== "object") return null;
  const o = f as Record<string, unknown>;
  const facing = { thickness: facingThickness(o.thickness), name: nameOf(o.name), ...sheetsOf(o.sheets) };
  if (!facing.name || !facing.sheets || facingProblem(facing)) return null;
  // Each side as it is stored, not a starting value in its place (readLaminateSheets): else these are not its sheets.
  const s = o.sheets as Record<string, unknown>;
  const { width, length, extra, noGrain } = facing.sheets;
  return s.width === width && s.length === length && s.extra === extra ? { name: facing.name, width, length, extra, noGrain, kerf } : null;
}

/** A setting of the cabinet panel for new cabinets (`sizes` in its app store). */
export type DraftValue = number | string | boolean;

/** The cabinet panel's settings for new cabinets: the measured thicknesses (and the main sheet's name), the bit that
 * cuts the dados (its notches and "Change bit" notes read it), and, with a laminate facing, edge
 * banding on with one measured band of that thickness and name on the edges the panel bands by
 * default (band 1 on the doors and fronts, the carcass's front edges and the shelves). With pulls,
 * the base door and drawer rules and the hole. */
export function cabinetDraft(s: ProjectSetup, tools: Tool[]): Record<string, DraftValue> {
  const out: Record<string, DraftValue> = {};
  const t = s.thickness;
  if (t.carcass !== null) {
    out.thickness = t.carcass;
    out.frontThickness = t.carcass;
    // The main sheet's name, when it has one: the default sheet is named on the materials.
    if (s.carcassName.trim()) out.stock = s.carcassName.trim();
  }
  if (s.dealer?.thickness) Object.assign(out,{dealerFronts:true,doorStock:"Double-faced",doorThickness:s.dealer.thickness,frontThickness:s.dealer.thickness});
  if (t.box !== null) out.drawerThickness = t.box;
  if (t.back !== null) out.backThickness = t.back;
  const bit = tools.find((x) => x.id === s.pocket)?.diameter ?? null;
  // The panel takes 3 mm to 1/2 in.
  if (s.cnc && bit !== null && bit >= 3 * MM - 1e-9 && bit <= IN / 2) out.bit = bit;
  const { edgeBand } = edgeDefaults(s);
  if (edgeBand === false) out.band = false;
  const facing = edgeBand || usableFacing(s);
  if (facing) Object.assign(out, { band: true, bandCount: 1, band1Size: "custom", band1Thick: facing.thickness, band1Name: facing.name, bandFronts: "1", bandCarcass: "1", bandShelves: "1" });
  if (s.shared) Object.assign(out, s.shared, { ownShared: false });
  // The pulls for a base cabinet (the panel's starting kind) and for drawers; a wall or tall one takes its rule when the plugin makes it (pulls.js).
  if (s.pulls) {
    const p = s.pulls;
    const style = styleOf(p);
    const doorEdge = !!p.goldenwarm && style.lowerDoor === "edge", drawerEdge = !!p.goldenwarm && style.lowerDrawer === "edge";
    if (doorEdge || drawerEdge) Object.assign(out, p.goldenwarm);
    if (!doorEdge || !drawerEdge) out.pullHole = p.hole;
    // A new cabinet has the project's pulls, drawn as the project says.
    if (p.style) Object.assign(out, { pullFinish: style.finish, ownPulls: false });
    const look = (pick: string) => (p.style ? (pick === "holes" || pick === "edge" ? "" : pick) : null);
    const [doorLook, drawerLook] = [look(style.lowerDoor), look(style.lowerDrawer)];
    Object.assign(out, doorEdge ? { doorPull: "goldenwarm" } : { doorPull: p.base.type, doorPullFrom: "top", doorPullEnd: p.base.end, doorPullEdge: p.base.edge, doorPullSpacing: p.base.spacing }, doorLook === null ? {} : { doorLook });
    Object.assign(out, drawerEdge ? { drawerPull: "goldenwarm", drawerTwoAt: p.drawer.twoAt } : { drawerPull: p.drawer.type, drawerPullFromTop: p.drawer.fromTop, pullSpacing: p.drawer.spacing, drawerTwoAt: p.drawer.twoAt }, drawerLook === null ? {} : { drawerLook });
  }
  return out;
}

/**
 * The runner that was ordered (Blum 563H5330B, 21 in), for new cabinets: a cabinet too shallow for
 * it is refused, where Automatic would take a shorter runner nobody bought. Only in an inch
 * document, and only when the panel's draft has no other runner chosen.
 * A saved zero explicitly selects Automatic, just as in migrateDraft.
 * @param kept the panel's settings as stored
 */
export function orderedRunner(kept: unknown, metric: boolean): Record<string, DraftValue> {
  const k = (kept && typeof kept === "object" ? kept : {}) as Record<string, unknown>;
  if (metric || k.catalog === "eu" || k.slides === "movento" || k.runner || k.runner === 0) return {};
  return { catalog: "us", slides: "tandem", runner: 533 };
}

export interface DrawnCheck {
  drawn: number;
  stock: string | null;
  sheet: number | null;
  count: number;
  /** Distinct names for the preview, independent of how many copies were drawn. */
  parts: string[];
  status: "ok" | "off" | "none" | "unplaced";
}

/** Compare the current nest with the proposed caliper readings. A different sheet of the
 * right thickness cannot clear a mismatch on the sheet these parts are assigned to. */
export function drawnCheck(n: Nesting | null, s: ProjectSetup, plan?: StockPlan | null): DrawnCheck[] {
  if (!n) return [];
  const sheets = [...carcassSheets(s).map(c => c.thickness), s.thickness.box, s.thickness.back].filter((t): t is number => t !== null);
  const groups = new Map<string, Map<number, DrawnCheck>>();
  const out: DrawnCheck[] = [];
  const add = (drawn: number, name: string, stock: string | null, unplaced: boolean) => {
    const key = (unplaced ? "unplaced:" : "placed:") + (stock ?? "");
    let group = groups.get(key);
    if (!group) groups.set(key, group = new Map());
    // Keep sub-nanometre representation differences out of the displayed groups.
    const nm = Math.round(drawn * 1e9);
    let row = group.get(nm);
    if (!row) {
      const proposed = stock ? plan?.byStock.get(stock) : undefined;
      let sheet = proposed?.thickness ?? null;
      // Only an unnamed part with no assignment can use the old thickness-only estimate.
      if (!stock && !unplaced) {
        for (const t of sheets) {
          const gap = Math.abs(t - drawn);
          if (gap <= IN / 16 + 1e-9 && (sheet === null || gap < Math.abs(sheet - drawn))) sheet = t;
        }
      }
      const status = unplaced ? "unplaced" : sheet === null ? "none" : thicknessMatches(drawn, sheet) ? "ok" : "off";
      row = { drawn, stock: proposed?.stock ?? stock, sheet, status, count: 0, parts: [] };
      group.set(nm, row);
      out.push(row);
    }
    row.count++;
    if (!row.parts.includes(name)) row.parts.push(name);
  };
  for (const p of n.pieces) if (p.kind === "sheet") for (const q of p.placements) add(q.size[0], q.name, p.stock || null, false);
  for (const u of n.unplaced) if (u.sheet) add(u.size[0], u.name, u.stock || null, true);
  return out.sort((a, b) => b.drawn - a.drawn);
}
