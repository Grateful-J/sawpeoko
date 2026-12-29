// @ts-check
// Room layout: draw a kitchen's walls on the floor, mark its cabinet runs, doors, windows and
// walkways, then place the cabinet generator's cabinets on the runs, snapped and labelled.
//
// 0. Sketch (optional, first): the same drawing with the walls not raised: flat marks on the floor,
//    a wall solid, a half wall dotted, an invisible wall dashed, the lengths in the panel's plan.
//    Runs go on the sketch's lines too; "Raise the walls" makes them solid, "Back to the sketch" undoes that.
// 1. Walls: click the room's inside corners on the floor (type a length for an exact wall);
//    click the first corner to close the room, or double-click to stop at an open end. Half
//    walls stand anywhere on the floor (a peninsula's spine), with runs on either face.
// 2. Run: click along a wall where a run of cabinets starts and where it ends (base, wall or tall).
// 3. Opening: click a door's, window's or walkway's two edges on a wall.
// 4. Place: click a cabinet, then a run: its back goes on the wall, against its neighbour or on
//    the grid, and it is named by its place ("A2 · Drawer base 2"), so the cut list, the nesting
//    and the part labels say where each part goes.
//
// The room is one locked group, "Room", on the tag Room, left out of the cut list and the
// nesting: Nesting cuts every cabinet in the model and never a wall. Its sizes are kept in the
// document by the group's id, so an undo brings back the room it undid with its sizes.
import { createCorner } from "./cornerblock.js";
import { backsOn, cornerFit, cornerNear, cornerOf, keepCorners, roomAfter, sameCorner, piecesOf } from "./cornerfit.js";
import { createVoid } from "./voidblock.js";
import { VOID_BOTTOM } from "./voidspace.js";
import { events, model, plugin, storage, ui, units } from "sawhorse";
import { overlaps, addSpot, alongRun, at, bareName, cabinetFrame, chainAt, chainsOf, check, clearOfDoors, defaults, emptyRoom, face, faces, floorFor, floorMoves, footprint, frameOnRun, frameUnder, hangBlocked, halfOf, halvesAcross, IDENTITY, isLine, kindByPlace, kindFromParts, lineOf, kindOf, KIND_WORD, labelled, LABEL, MARK, membership, MIN_RUN, moveTo, movedBox, nearestWall, nextRunId, packPlan, readHeights, runLeft, readRoom, runEnds, runFor, runRect, seg, segs, snapOnWall, snapRuns, spansLeft, tops, TOL, uppersOver, wallCount, wallLabel, wallName, withProject, isPlain, looseRuns, withRun, applianceBox, withGrid } from "./room.js";
import { checkSlide, fitRuns, followUpper } from "./fit.js";
import { baseSpaces, spaceRows } from "./support.js";
import { MOST, tips } from "./tips.js";
import { deletedFromRun, REFIT_TITLE, refitLine } from "./refit.js";
import { aimHeight, faceLines, wallUnderRay } from "./aim.js";
import { LOW_TAG, lowItems, lowWall } from "./lowwall.js";
import { KIT, turnClearance } from "./turnbase.js";
import { newReview, setReview, upperReview } from "./upperreview.js";
import { copyWrap, skin, sweep, setStorage, trimStorage } from "./cornerstorage.js";
import { cornerAt, cornerGaps, cornerIssue, cornerProblem, hoodSwing, isLevel, LEVELS } from "./room.js";
import { roomItems } from "./items.js";
import { reserveTrim, returnGap } from "./spacing.js";
import { ahead, barMeasure, sideDepth } from "./bar.js";
import { surveyFindings } from "./survey.js";
import { gapsFor, runFor as applianceRun, applianceForPart, applianceAction, applianceChange, applianceFindings, applianceSection, applianceState, placeAppliance, standIn, withoutCarried } from "./appliances.js";
import { beside, besideKinds, besideOffers, besideSection } from "./beside.js";
import { besidePick, besidePress, besideSelect } from "./besidepanel.js";
import { flipWalls, goesLine, removeRoomLine, removeWall } from "./walledit.js";
import { CATCH_END_IN, penPoint, ring } from "./pen.js";
import { isOpeningKind, isPaintKind, PAINT_KINDS, paintRoom } from "./paint.js";
/** @typedef {import("./paint.js").PaintKind} PaintKind */
import { closeGap, insideFindings, lengthChange, sketchFindings } from "./closure.js";
import { facesOf, lengthOf, pickFrom, pickOf, pickStatus, wallUnder } from "./pick.js";
import { measureWindow, underWindow, windowOnWall } from "./window.js";
import { runsAlong } from "./runalong.js";
import { planPicture } from "./plan.js";
import { locate, overlapSize, problemAt, shown } from "./inspect.js";
import { drawPlan } from "./planimage.js";
import { readEstimate, sayArea, topAreas, topCost, topFinish, topsStale, withWaste } from "./countertops.js";
import { FILL_NAME, wallFills } from "./topfill.js";
import { readLaminated, withLaminateOn } from "./laminated.js";
import { planLights, STRIPS, TIED_WHY } from "./lights.js";
import { afterRun, NO_WALL, NO_WALL_TO_PLACE, noRoomLine, onlyLeftLine, overlapLine, placeLabel, placeMore, placeNo, roomStatus, spanStatus, topSetLine, uppersMadeLine } from "./words.js";
import { createFill } from "./fillblock.js";
import { keepRoom } from "./roomstore.js";
import { speakLengths } from "./lengths.js";
import { emptyLine, emptySpans, filledRuns, runNeeds, spanFree, withUnit } from "./fillrun.js";
import { against } from "./against.js";
import { tallButton, toTallRun } from "./tallrun.js";
import { spotFor as placeSpotFor } from "./placespot.js";
import { caughtLine, gridOf, nearOf, penTail, readSnap, sayAfter, snapDefaults } from "./snap.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Run} Run */
/** @typedef {import("./room.js").Opening} Opening */
/** @typedef {import("./room.js").Cab & { node: import("sawhorse").Node }} Cab */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./room.js").V3} V3 */
/** @typedef {import("./room.js").WallKey} WallKey */

const IN = 0.0254;
const ROOM = "Room";
/** The walls and the runs each on a tag of their own: hide the walls to see the cabinets inside. */
const WALLS_TAG = "Room walls";
const RUNS_TAG = "Room runs";
/** The countertops: hide them to see into the cabinets from above. */
const TOPS_TAG = "Room tops";
/** The appliances: placeholder boxes, never cut (the room's group is left out of the cut list). */
const APPLIANCES_TAG = "Room appliances";
/** The refusal when a wall button is clicked with no wall picked (Change wall). */
const PICK_WALL = "Pick the wall first (Change wall).";
/** The rooms kept in the document, by group id ("g12"): the newest last. */
const ROOMS = "rooms";
const MATERIALS = {
  wall: { name: "Room wall", color: /** @type {[number, number, number, number]} */ ([226, 222, 214, 255]) },
  base: { name: "Run, base", color: /** @type {[number, number, number, number]} */ ([214, 176, 120, 255]) },
  wall_run: { name: "Run, wall", color: /** @type {[number, number, number, number]} */ ([126, 160, 204, 255]) },
  tall: { name: "Run, tall", color: /** @type {[number, number, number, number]} */ ([164, 132, 190, 255]) },
  top: { name: "Countertop", color: /** @type {[number, number, number, number]} */ ([92, 92, 96, 255]) },
  appliance: { name: "Room appliance", color: /** @type {[number, number, number, number]} */ ([196, 186, 170, 255]) },
  appliance_door: { name: "Room appliance door", color: /** @type {[number, number, number, number]} */ ([208, 210, 214, 255]) },
  appliance_trim: { name: "Room appliance trim", color: /** @type {[number, number, number, number]} */ ([64, 66, 70, 255]) },
  appliance_white: { name: "Room appliance white", color: /** @type {[number, number, number, number]} */ ([236, 237, 232, 255]) },
  appliance_steel: { name: "Room appliance steel", color: /** @type {[number, number, number, number]} */ ([176, 179, 183, 255]) },
  appliance_black: { name: "Room appliance black", color: /** @type {[number, number, number, number]} */ ([27, 28, 30, 255]) },
  appliance_rack: { name: "Room rack wood", color: /** @type {[number, number, number, number]} */ ([158, 112, 70, 255]) },
};
/** The materials only some appliances are drawn in: added to a model when something uses them. @type {(keyof typeof MATERIALS)[]} */
const WHEN_USED = ["appliance_white", "appliance_steel", "appliance_black", "appliance_rack"];
const KIND_LABEL = { base: "Base", wall: "Uppers", tall: "Tall", door: "Door", window: "Window", walkway: "Walkway" };

const metric = () => ["mm", "cm", "m"].includes(units.system());
/** A length as the document writes it, without the "~" of a rounded one. @param {number} m */
const fmt = (m) => units.format(m).replace(/^~\s*/, "");
/** A length as a person reads it, with the document's unit ("37 in", "940 mm"; feet and inches already say theirs). @param {number} m */
const fmtU = (m) => withUnit(fmt(m), units.system(), units.short());
speakLengths(fmtU, metric);
/** Whether anything is drawn to put runs on: walls, or half and invisible walls (a sketch may start with those). @param {Room} [r] */
const hasPlan = (r = room) => wallCount(r.walls) > 0 || r.halves.length > 0;

// --- Settings: what a new run or opening gets --------------------------------------------

const d0 = defaults(metric());
const SETTINGS_KEY = "settings";
let settings = {
  runKind: /** @type {import("./room.js").RunKind} */ ("base"),
  base: { ...d0.base },
  wall: { ...d0.wall },
  tall: { ...d0.tall },
  openKind: /** @type {import("./room.js").OpeningKind} */ ("door"),
  door: { ...d0.door },
  window: { ...d0.window },
  walkway: { ...d0.walkway },
  wallHeight: d0.wallHeight,
  thickness: d0.thickness,
  half: { ...d0.half },
  grid: d0.grid,
  /** The Tips switch: design tips from standards and trade articles in the check list (tips.js). Off to start. */
  tipsOn: false,
  /** Snap: whether the tools catch on walls, ends and neighbours, and how near (a length). */
  ...snapDefaults(metric()),
  /** @type {string | null} The project's heights these sizes were last set from. */
  heightsSig: /** @type {string | null} */ (null),
};
{
  const saved = await storage.app.get(SETTINGS_KEY);
  if (saved && typeof saved === "object") settings = { ...settings, ...saved, ...readSnap(saved, settings) };
}
const saveSettings = () => storage.app.set(SETTINGS_KEY, settings).catch(() => {});

/** What the app keeps for the project (its heights, when it has them): the document's, else the app's. */
const projectNow = async () => withGrid((await storage.document.get("project").catch(() => null)) ?? (await storage.app.get("project").catch(() => null)), metric());
/** @type {unknown} */
let proj = null;
/** The panel's starting sizes follow the project's heights: when they are new (or changed) the sizes
 * of new runs and walls are the project's (withProject); with none they stay as they were. */
async function syncProject() {
  proj = await projectNow();
  const h = readHeights(proj);
  const sig = h ? JSON.stringify([h.ceiling, h.cabinetTop, h.upperBottom, h.upperHeight, h.upperTop]) : null;
  if (sig === (settings.heightsSig ?? null)) return;
  if (h) {
    const d = withProject(defaults(metric()), proj);
    settings = { ...settings, wallHeight: d.wallHeight, base: { ...settings.base, height: d.base.height }, wall: { ...settings.wall, bottom: d.wall.bottom, height: d.wall.height }, tall: { ...settings.tall, height: d.tall.height } };
  }
  settings.heightsSig = sig;
  saveSettings();
}
await syncProject();

// --- Under-cabinet lights, kept in the document --------------------------------------------

const LIGHTS = "lights";
/** @typedef {import("./lights.js").Strip} Strip */
/** The strip (a STRIPS key, or "other" with its numbers typed), the cabinet the driver goes in
 * (its label), and the cabinets left unlit (labels, "B5, C2"). */
const lightsStart = () => ({
  strip: "btf-ws2814",
  /** @type {Strip} */
  other: { label: "Other strip", volts: 24, wPerM: 0, cutMm: 0, widthMm: 10, feedM: 0, reelM: 5, data: false, source: "" },
  driverAt: "",
  skip: "",
});
let lights = lightsStart();
/** @type {unknown} */
let survey = null;
/** The lights as kept, each value checked (a document can come from anyone). @param {unknown} raw */
function readLights(raw) {
  const d = lightsStart();
  if (!raw || typeof raw !== "object") return d;
  const r = /** @type {Record<string, any>} */ (raw);
  const o = r.other && typeof r.other === "object" ? r.other : {};
  const pos = (/** @type {unknown} */ v, /** @type {number} */ dv) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : dv);
  return {
    strip: typeof r.strip === "string" && (r.strip === "other" || r.strip in STRIPS) ? r.strip : d.strip,
    other: { ...d.other, volts: [5, 12, 24].includes(o.volts) ? o.volts : d.other.volts, wPerM: pos(o.wPerM, 0), cutMm: pos(o.cutMm, 0), widthMm: pos(o.widthMm, d.other.widthMm), feedM: pos(o.feedM, 0), reelM: pos(o.reelM, 5) || 5, data: o.data === true },
    driverAt: typeof r.driverAt === "string" ? r.driverAt : "",
    skip: typeof r.skip === "string" ? r.skip : "",
  };
}
const saveLights = () => storage.document.set(LIGHTS, lights).catch((e) => ui.notify(`The lights could not be kept in the document (${e instanceof Error ? e.message : String(e)}).`, { kind: "warning" }));
/** @returns {Strip} */
const stripOf = () => (lights.strip === "other" ? lights.other : STRIPS[lights.strip]);

// --- The countertop estimate, kept in the document -----------------------------------------

const ESTIMATE = "countertop";
/** The waste and the price a square foot the estimate is worked out with. */
let estimate = readEstimate(null);
const saveEstimate = () => storage.document.set(ESTIMATE, estimate).catch((e) => ui.notify(`The estimate could not be kept in the document (${e instanceof Error ? e.message : String(e)}).`, { kind: "warning" }));

// --- The room, kept by its group ---------------------------------------------------------

/** A room not drawn yet: its countertops as thick as the project's slab, when it has heights. @returns {Room} */
const noRoom = () => ({ ...emptyRoom(metric()), top: { ...withProject(defaults(metric()), proj).top, fill: true } });

/** @type {Room} */
let room = noRoom();
/** @type {number | null} */
let groupId = null;

/** @returns {Promise<Record<string, unknown>>} */
async function kept() {
  const v = await storage.document.get(ROOMS);
  return v && typeof v === "object" && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : {};
}

/** Read the room that stands in the model: the kept room whose group is there. */
async function load() {
  const [all, nodes, lit, measured, stone] = await Promise.all([kept(), model.nodes(), storage.document.get(LIGHTS), storage.document.get("wallSurvey"), storage.document.get(ESTIMATE)]);
  survey = measured;
  lights = readLights(lit);
  estimate = readEstimate(stone);
  const g = nodes.find((n) => n.kind === "group" && n.parent == null && all[`g${n.id}`] != null);
  const r = g ? readRoom(all[`g${g.id}`]) : null;
  if (g && r) {
    room = r;
    groupId = g.id;
  } else {
    room = noRoom();
    room.walls.thickness = settings.thickness;
    room.walls.height = settings.wallHeight;
    groupId = null;
  }
}

/** The countertop picked in Shop > Finishes. @type {ReturnType<typeof topFinish>} */
let finish = null;
const syncFinish = async () => {
  finish = topFinish(await storage.app.get("finishes").catch(() => null));
};
await syncFinish();

/** The materials the room uses that the model does not have yet. @param {Set<string>} used the names its solids are in */
async function missingMaterials(used) {
  const have = new Set((await model.materials()).map((m) => m.name.toLowerCase()));
  const rare = new Set(WHEN_USED.map((k) => MATERIALS[k].name));
  return Object.values(MATERIALS).filter((m) => !have.has(m.name.toLowerCase()) && (!rare.has(m.name) || used.has(m.name)));
}

/** Replace the room in the model with `next`, one undo step named `title`. The old group goes
 * last (its ids are not free for the new one's), unlocked first: a locked group is not deleted. While the Walls control says
 * Low (`mode`, the control's own state unless the caller changes it) the group also holds the walls' low stand-ins (lowwall.js),
 * made here and nowhere else, so every rebuild of the room keeps them in step; with any other mode there are none, and the
 * tag they were on is deleted with them.
 * @param {Room} next @param {string} title @param {(b: import("sawhorse").Batch) => void} [more] more ops in the same step
 * @param {Cab[]} [cabsNow] the cabinets as they will stand after `more` (their countertops follow them)
 * @param {WallsMode} [mode] the Walls mode the room is built in */
async function build(next, title, more, cabsNow, mode = wallsMode) {
  const doc = await model.document();
  if (doc.context != null) {
    await ui.notify("Leave the cabinet you are inside first: click empty space with Select.", { kind: "warning" });
    return false;
  }
  for (const c of next.corners ?? []) {
    const issue = cornerIssue(next.walls, c);
    if (issue) {
      await ui.notify(issue + " Edit or remove the corner cabinet first.", { kind: "warning" });
      return false;
    }
  }
  const b = model.batch(title);
  const save = await stageRoom(b, next, mode, cabsNow, () => more?.(b));
  try {
    await save(await b.commit());
    return true;
  } catch (e) {
    await ui.notify(`${title}: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    return false;
  }
}

/** Stage the same room replacement for a standalone build or an editor deletion.
 * @param {import("sawhorse").FollowBatch} b @param {Room} next @param {WallsMode} mode
 * @param {Cab[]} [cabsNow] @param {() => void} [more] */
async function stageRoom(b, next, mode, cabsNow, more) {
  await syncFinish();
  const tagOf = { walls: WALLS_TAG, runs: RUNS_TAG, tops: TOPS_TAG, appliances: APPLIANCES_TAG, low: LOW_TAG };
  const standIns = mode === "low" ? lowItems(next, lowWall(metric())) : [];
  const staleLow = !standIns.length && groupId != null && (await model.solids()).some((x) => x.tag === LOW_TAG);
  const cabsFor = cabsNow ?? (await cabinets());
  const items = [...roomItems(next, cabsFor, slabsOf(next, cabsFor).slice(tops(next, cabsFor).length)), ...standIns].map(({ tag, mat, ...solid }) => ({ ...solid, group: ROOM, tag: tagOf[tag], material: MATERIALS[mat].name }));
  /** @type {import("sawhorse").Ref | null} */
  let made = null;
  if (items.length) {
    const mats = await missingMaterials(new Set(items.map((x) => x.material)));
    made = b.op({ op: "import", items, ...(mats.length ? { materials: mats.map((m) => ({ name: m.name, color: m.color })) } : {}) });
    const g = made.get("groups.0");
    b.op({ op: "set_include", part: { node: g }, include: false });
    b.op({ op: "set_locked", items: [{ node: g }], locked: true });
    // A countertop new to the model is the one picked in Finishes; one already there keeps its look.
    if (finish && mats.includes(MATERIALS.top)) {
      const { path, mime, data, size } = finish.texture;
      b.op({ op: "add_texture", path, mime, data });
      b.op({ op: "define_material", name: MATERIALS.top.name, color: finish.color, texture: path, size, rotation: 0, offset: [0, 0], stock: null });
    }
  }
  more?.();
  if (groupId != null) {
    b.op({ op: "set_locked", items: [{ node: groupId }], locked: false });
    b.op({ op: "delete_node", node: groupId });
    // The stand-ins' tag goes with them: a room that is not in Low leaves no trace of it.
    if (staleLow) b.op({ op: "delete_tag", tag: LOW_TAG });
  }
  return async (/** @type {import("sawhorse").BatchResult} */ result) => {
    const id = made ? /** @type {number} */ (result.value(made.get("groups.0"))) : null;
    const was = groupId != null ? `g${groupId}` : null;
    room = next;
    groupId = id;
    wallsMode = mode;
    if (id != null) {
      await storage.document.set(ROOMS, keepRoom(await kept(), `g${id}`, next, was)).catch((e) => ui.notify(`The room is drawn, but its sizes could not be kept in the document (${e instanceof Error ? e.message : String(e)}).`, { kind: "warning" }));
    }
  };
}

// --- Cabinets ----------------------------------------------------------------------------

/** Every cabinet standing at the top of the model: component copies, shown, not the room, not a
 * base frame and not a test cut. @returns {Promise<Cab[]>} */
const cabinets = async () => (await scan()).cabs;

/** How far each cabinet's laminate stands out past its wood, as the Cabinet generator last said. An ask that fails (it is off, or busy) keeps
 * what was last known: the cabinets are then as they were a moment ago, never bare by accident. @type {Map<number, import("./laminated.js").StandOut>} */
let laminateKnown = new Map();
async function laminated() {
  try {
    laminateKnown = readLaminated(await plugin.ask("com.sawhorse3d.cabinet-generator", "laminated"));
  } catch {
    // As last known.
  }
  return laminateKnown;
}

/** The cabinets, and the base frames (ladders) standing at the top of the model, in one read: a
 * cabinet's floor is its frame's top (room.js floorFor). `ids`: every node in the model, shown or not. `solids`: every solid as read.
 * @returns {Promise<{ cabs: Cab[], frames: import("./room.js").FrameBox[], ids: Set<number>, solids: import("sawhorse").Solid[], odd: number[], pieces: import("./cornerfit.js").Piece[] }>} `odd`: the void fillers, `pieces`: what else there is, read only with one */
async function scan() {
  const [nodes, defs, solids, laminate] = await Promise.all([model.nodes(), model.definitions(), model.solids(), laminated()]);
  const byDef = new Map(defs.map((d) => [d.id, d]));
  const byNode = new Map(nodes.map((n) => [n.id, n]));
  // Every solid by the top-level node it is in (bounds are the model's, as the solids list gives them).
  /** @type {Map<number, import("sawhorse").Solid[]>} */
  const parts = new Map();
  for (const s of solids) {
    let top = s.parent;
    for (let hops = 0; top != null && hops < 64; hops++) {
      const up = byNode.get(top)?.parent;
      if (up == null) break;
      top = up;
    }
    if (top == null) continue;
    const mine = parts.get(top);
    if (mine) mine.push(s);
    else parts.set(top, [s]);
  }
  /** @type {Cab[]} */
  const out = [];
  /** @type {import("./room.js").FrameBox[]} */
  const frames = [];
  /** The void fillers: cut to their space, they are on no run and are held to it by themselves (voidblock.js). @type {number[]} */
  const odd = [];
  for (const n of nodes) {
    if (n.kind !== "instance" || n.parent != null || !n.visible || n.id === groupId || n.tag === "Test cuts" || n.tag === WALLS_TAG || n.tag === RUNS_TAG || n.tag === TOPS_TAG) continue;
    const d = n.definition == null ? undefined : byDef.get(n.definition);
    if (!d || !(d.max[0] > d.min[0] && d.max[1] > d.min[1] && d.max[2] > d.min[2])) continue;
    if (/^Base frame\b/.test(n.label)) {
      frames.push({ id: n.id, name: n.name ?? n.label, min: d.min, max: d.max, world: n.transform });
      continue;
    }
    // Where it really stands: its parts say, since the generator builds a cabinet beside a neighbour already turned.
    // Bought hardware and sinks must never extend the cabinet footprint.
    const every = parts.get(n.id) ?? [];
    if (every.some((x) => x.name === VOID_BOTTOM)) {
      odd.push(n.id);
      continue;
    }
    const mine = every.filter((x) => !/^(Goldenwarm edge pull|Cabinet pull|(Farmhouse|Undermount) sink( drain| rim)?|Microwave( case| glass| window| strip)?)$/.test(x.name ?? ""));
    // A stacked cabinet has a side a box ("Box 2 left side"): all of them are its side.
    const named = (/** @type {string} */ nm) => mine.filter((x) => x.name === nm || (x.name ?? "").replace(/^Box \d+ (.)/, (_m, /** @type {string} */ c) => c.toUpperCase()) === nm);
    const hull = (/** @type {import("sawhorse").Solid[]} */ list) => (list.length ? { min: /** @type {V3} */ ([0, 1, 2].map((k) => Math.min(...list.map((x) => x.min[k])))), max: /** @type {V3} */ ([0, 1, 2].map((k) => Math.max(...list.map((x) => x.max[k])))) } : undefined);
    const under = every.filter((x) => x.name === "Undermount sink");
    const sink = hull(under.length ? under : every.filter((x) => x.name === "Farmhouse sink"));
    const left = hull(named("Left side"));
    const f = cabinetFrame(n.transform, d, { left, right: hull(named("Right side")), all: mine, shown: mine.length < every.length });
    // Its kind is said by its parts (kindFromParts): a 12 in deep base is a base, not an upper that its depth would make it. A cabinet
    // the parts call a base that hangs above 12 in is an upper by its place (kindByPlace).
    const kind = kindByPlace({ id: n.id, name: "", min: f.min, max: f.max, world: f.world }, kindFromParts(mine.map((x) => x.name ?? ""), f.max[2] - f.min[2]));
    // The model holds its wood: the room measures it with its laminate on.
    const by = laminate.get(n.id);
    const { min, max } = withLaminateOn(f, by);
    const pulls = kind === "wall" ? every.filter((x) => /^(Goldenwarm edge pull|Cabinet pull)$/.test(x.name ?? "")).map((x) => ({ min: x.min, max: x.max })) : [];
    const deep = sideDepth(f.world.linear, left);
    const fronts = kind === "wall" ? ahead(f, deep, mine, by) : [];
    out.push({ id: n.id, name: n.name ?? n.label, min, max, world: f.world, ...(pulls.length ? { pulls } : {}), ...(fronts.length ? { fronts } : {}), ...(by ? { wood: { min: f.min, max: f.max }, under: by[2] } : {}), sideDepth: deep, node: n, ...(sink ? { sink } : {}), ...(under.length ? { sinkUnder: true } : {}), ...(kind ? { kind } : {}) });
  }
  const pieces = odd.length ? piecesOf(nodes, solids, new Set([groupId, ...odd, ...out.map((c) => c.id), ...frames.map((f) => f.id)]), ["Test cuts", WALLS_TAG, RUNS_TAG, TOPS_TAG]) : [];
  return { cabs: out, frames, ids: new Set(nodes.map((n) => n.id)), solids, odd, pieces };
}

/** Name each run's cabinets by their place, and take the place off loose ones. @param {import("sawhorse").FollowBatch} b @param {Cab[]} cabs @param {Room} r */
function relabel(b, cabs, r) {
  const { byRun, loose } = membership(r, cabs);
  let n = 0;
  for (const list of byRun.values())
    for (const m of list) {
      const want = labelled(m.label, m.cab.name);
      if (want !== m.cab.name) {
        b.rename({ node: m.cab.id }, want);
        n++;
      }
    }
  for (const c of loose)
    if (LABEL.test(c.name)) {
      b.rename({ node: c.id }, bareName(c.name));
      n++;
    }
  return n;
}

/** The cabinets moved as `moves` says, standing there, for labelling in the same step. @param {Cab[]} cabs @param {Map<number, import("./room.js").Frame>} moves */
const movedCabs = (cabs, moves) =>
  cabs.map((c) => {
    const to = moves.get(c.id);
    // Its farmhouse sink goes with it: the countertop is opened over the bowl where it will be.
    return to ? { ...c, world: to, ...(c.sink ? { sink: movedBox(c.sink, c.world, to) } : {}) } : c;
  });

/** Move cabinets on the room's runs (the Place tool's click, Add to run, Close gaps): one undo step, with their labels. When the
 * countertops in the model would not match the cabinets where they will stand, the room is built again in the same step (as
 * a run started by Place is), so the tops follow and no "Fit the countertops to the cabinets" is left to press. A room whose
 * tops stay as they are is not built again: the step is the moves and the labels alone, as it was. Inside an open group or
 * component the room cannot be built: the moves are made, and the room says the tops do not match.
 * @param {string} title @param {Cab[]} cabs @param {Map<number, import("./room.js").Frame>} moves where each moved cabinet will stand
 * @returns {Promise<boolean>} whether it was done (a refusal is said) */
async function moveOnRuns(title, cabs, moves) {
  const after = movedCabs(cabs, moves);
  const next = fitRuns(room, after, cabs);
  /** @param {import("sawhorse").Batch} b */
  const ops = (b) => {
    for (const c of cabs) {
      const to = moves.get(c.id);
      if (to) b.transform([{ node: c.id }], /** @type {import("sawhorse").Transform} */ (moveTo(IDENTITY, c.world, to)));
    }
    relabel(b, after, next);
  };
  if (groupId != null && (await model.document()).context == null && (next !== room || topsStale(slabsOf(room, after), (await model.solids()).filter((x) => x.tag === TOPS_TAG)))) return build(next, title, ops, after);
  const b = model.batch(title);
  ops(b);
  try {
    await b.commit();
    return true;
  } catch (e) {
    await ui.notify(`${title}: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    return false;
  }
}

/** Pack a run: its cabinets side by side from its left end (against a corner cabinet that is in
 * another run's way, which never moves), in the order they stand, each on its own height, and
 * labelled again. @param {string} id */
async function packRun(id) {
  const r = room.runs.find((x) => x.id === id);
  if (!r) return;
  const cabs = await cabinets();
  const plan = packPlan(room, r, cabs, membership(room, cabs).byRun);
  const { list } = plan;
  if (!list.length) return;
  // Around what stands in the run's way, and never moving a cabinet that is in another run's way (a corner cabinet).
  const p = plan;
  if (!p.fits) return void (await ui.notify(`Run ${id}: its cabinets do not fit around the others, ${fmtU(p.short)} short: make one narrower.`, { kind: "error" }));
  if (p.into) return void (await ui.notify(`Run ${id}: closing its gaps would put ${p.into}. Place the cabinets one by one.`, { kind: "warning" }));
  if (!p.moves) return void (await ui.notify(`Run ${id}: nothing to pack.`));
  /** @type {Map<number, import("./room.js").Frame>} */
  const moves = new Map();
  list.forEach((m, k) => {
    if (plan.held.has(m.cab.id)) return;
    const back = alongRun(room, r, m.cab).back;
    // On the floor or its base frame (a wall run's cabinets keep their height).
    const off = back < -TOL && lineOf(room, r.wall) ? back : 0;
    const z0 = r.kind === "wall" ? footprint(m.cab).z0 : floorFor(m.cab, lastFrames, frameOnRun(room, r, m.cab, p.t[k], 0, off));
    moves.set(m.cab.id, frameOnRun(room, r, m.cab, p.t[k], z0, off));
  });
  if (await moveOnRuns(`Pack run ${id}`, cabs, moves)) await ui.notify(p.anyHeld ? `Run ${id} packed against its corner cabinet.` : `Run ${id} packed: ${fmtU(p.left)} left at its right end.`);
}

/** Put a cabinet on a run at the first space that fits it, labelled with the run in the same undo step (as the Place tool's click). @param {number} id @param {string} runId */
async function addToRun(id, runId) {
  const cabs = await cabinets();
  const c = cabs.find((x) => x.id === id);
  const r = room.runs.find((x) => x.id === runId);
  if (!c || !r || !isPlain(c.node.transform)) return;
  const spot = addSpot(room, r, c, cabs, lastFrames);
  if (!spot) return void (await ui.notify(`No room for ${bareName(c.name)} on run ${runId} now.`, { kind: "warning" }));
  await moveOnRuns(`Add ${bareName(c.name)} to run ${runId}`, cabs, new Map([[c.id, spot.frame]]));
}

/** Hang an upper at the uppers' height (`to`, the project's upper bottom): moved straight up so its bottom is there, one undo step. @param {number} id @param {number} to */
async function hangUpper(id, to) {
  const { cabs } = await scan();
  const c = cabs.find((x) => x.id === id);
  if (!c) return;
  const dz = to - footprint(c).z0;
  if (Math.abs(dz) <= TOL) return void (await ui.notify(`${bareName(c.name)} hangs at ${fmtU(to)} already.`));
  const why = hangBlocked(room, c, cabs, to);
  if (why) return void (await ui.notify(`${bareName(c.name)} would hang ${why}: place it somewhere else.`, { kind: "warning" }));
  const b = model.batch("Hang the upper");
  b.transform([{ node: c.id }], /** @type {import("sawhorse").Transform} */ ({ ...IDENTITY, translation: [0, 0, dz] }));
  try {
    await b.commit();
  } catch (e) {
    return void (await ui.notify(`Hang it: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" }));
  }
  await ui.notify(`${bareName(c.name)} hangs at ${fmtU(to)} now.`);
}

/** Put a cabinet on the floor, or on its base frame (room.js floorMoves): it and the frame it stands on
 * move straight down (or up) together, one undo step. A plugin's batch is not followed by the cabinet
 * generator (model.followTransforms hears the person's tools only), so the frame is moved here, once.
 * @param {number} id */
async function putOnFloor(id) {
  const { cabs, frames } = await scan();
  const c = cabs.find((x) => x.id === id);
  if (!c) return;
  const moves = floorMoves(c, frames);
  if (!moves.length) return void (await ui.notify(`${bareName(c.name)} is where it belongs already.`));
  const b = model.batch(`Put ${bareName(c.name)} on the floor`);
  for (const m of moves) b.transform([{ node: m.id }], /** @type {import("sawhorse").Transform} */ ({ ...IDENTITY, translation: [0, 0, m.dz] }));
  try {
    await b.commit();
  } catch (e) {
    return void (await ui.notify(`Put on the floor: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" }));
  }
  // Where it stands now, read from the model: in a document with ladder bases the Cabinet generator gives a cabinet moved onto
  // the bare floor a ladder of its own, in the same step.
  const after = await scan();
  const now = after.cabs.find((x) => x.id === id);
  const on = now ? frameUnder(now, after.frames) : null;
  await ui.notify(on ? `${bareName(c.name)} stands on ${on.name} now.` : `${bareName(c.name)} is on the floor now.`);
}

/**
 * After a fill, what the room puts right itself, as one step of its own, so it does not warn about what it asked for: a run
 * shallower than the cabinets just made on it (a wall cabinet is its box and its door, and a laminated door is thicker than a bare
 * one) is made as deep as they are; the countertops are fitted to the cabinets as they stand now; and the run's cabinets are
 * labelled by their place again (cabinets made in free space stand before others). Nothing is done when all three are right.
 * @param {string} id the run @param {Room} [paired] the layout for both rows or uppers alone
 * @returns {Promise<string>} the sentence about the depth, or ""
 */
async function settleRun(id, paired) {
  if (paired) {
    const cabs = await cabinets();
    const next = { ...paired, runs: filledRuns(paired, room, id, cabs) };
    if (!await build(next, "Fit the room to the new rows", (b) => void relabel(b, cabs, next), cabs))
      throw new Error("The cabinets were built. Undo the cabinets before trying this run again.");
    return "";
  }
  const r = room.runs.find((x) => x.id === id);
  if (!r) return "";
  const cabs = await cabinets();
  const to = runNeeds(room, r, cabs);
  const next = to == null ? room : { ...room, runs: room.runs.map((x) => (x.id === id ? { ...x, depth: to } : x)) };
  const stale = groupId != null && topsStale(slabsOf(next, cabs), (await model.solids()).filter((x) => x.tag === TOPS_TAG));
  const named = (membership(next, cabs).byRun.get(id) ?? []).every((m) => labelled(m.label, m.cab.name) === m.cab.name);
  if (to == null && !stale && named) return "";
  const ok = await build(next, to != null ? `Run ${id} depth` : `Fit the room to run ${id}'s new cabinets`, (b) => void relabel(b, cabs, next), cabs);
  return ok && to != null ? `Run ${id} is ${fmtU(to)} deep now, as they are.` : "";
}

/** Uppers runs over these base runs, as one step: from **2 · Runs**, and from the question after a base run is filled. @param {import("./room.js").Run[]} under */
async function addUppers(under) {
  const ups = uppersOver(room, under, settings.wall);
  if (!ups.length) return ui.notify(`No uppers fit: each base run's free span is under ${fmtU(MIN_RUN)}, or a window or tall run is there.`);
  // One new run asks what to fill it with at the top of the panel, as a drawn one does; and what was made is said, with the sizes it was given.
  editRun = "";
  if (ups.length === 1) fill.drawn(ups[0].id);
  const sz = settings.wall;
  if (await rebuild({ ...room, runs: [...room.runs, ...ups] }, `Uppers ${ups.map((r) => r.id).join(", ")}`))
    await ui.notify(uppersMadeLine(ups.map((r) => ({ id: r.id, length: fmtU(r.to - r.from) })), { depth: fmtU(sz.depth), height: fmtU(sz.height), bottom: fmtU(sz.bottom) }));
}

async function relabelAll() {
  const b = model.batch("Label cabinets");
  const n = relabel(b, await cabinets(), room);
  if (!n) return ui.notify("Every cabinet's label is up to date.");
  try {
    await b.commit();
    await ui.notify(`Labelled ${n} cabinet${n === 1 ? "" : "s"} by run.`);
  } catch (e) {
    await ui.notify(`Label cabinets: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
  }
}

/** Make one run that spans exactly these cabinets, standing against a wall with no run, and label them by it in the same undo
 * step (as the Place tool's drop does for a run it starts). Refused, in one line, as `runFor` says. @param {WallKey} wall @param {number[]} ids */
async function makeRunFor(wall, ids) {
  const cabs = await cabinets();
  const mine = cabs.filter((c) => ids.includes(c.id));
  if (!mine.length) return void (await ui.notify("Those cabinets are gone: the check is out of date.", { kind: "warning" }));
  const made = runFor(room, wall, mine);
  if ("error" in made) return void (await ui.notify(made.error, { kind: "warning" }));
  const next = { ...room, runs: [...room.runs, made.run] };
  const ok = await build(next, `Make run ${made.run.id} for ${mine.length} ${mine.length === 1 ? "cabinet" : "cabinets"}`, (b) => void relabel(b, cabs, next), cabs);
  if (ok) await ui.notify(`Run ${made.run.id}: ${fmtU(made.run.to - made.run.from)} on wall ${wallName(wall)}, with ${mine.length} ${mine.length === 1 ? "cabinet" : "cabinets"}.`);
}

/** Put the cabinets that stand against a wall with no run on runs (room.js looseRuns), labelled by them, as one undo step; what was
 * made is said when the button asked for it. `only`: do it only when one of these cabinets is among them (the ones just made or
 * moved), and say nothing: the tool that made or moved them writes the status line, and its line stays (the cabinet's new name,
 * the Runs table and the undo step's title say the run). Nothing is done, and nothing said, when no run can be made.
 * @param {Set<number>} [only] @returns {Promise<boolean>} whether the model was changed */
async function adoptLoose(only) {
  const cabs = await cabinets();
  const loose = membership(room, cabs).loose.filter((c) => isPlain(c.node.transform));
  const x = looseRuns(room, loose, fmtU);
  if (!x.made.length || (only && !x.on.some((id) => only.has(id)))) return false;
  const ids = [...new Set(x.made.map((r) => r.id))];
  const fitted = fitRuns(x.room, cabs, cabs.filter((c) => !x.on.includes(c.id)));
  const ok = await build(fitted, `Put ${x.on.length} ${x.on.length === 1 ? "cabinet" : "cabinets"} on ${ids.length === 1 ? `run ${ids[0]}` : "runs"}`, (b) => void relabel(b, cabs, fitted), cabs);
  if (ok && !only) await ui.notify(`${x.on.length} ${x.on.length === 1 ? "cabinet is" : "cabinets are"} on ${ids.length === 1 ? `run ${ids[0]}` : `runs ${ids.join(", ")}`} now.`);
  return ok;
}

/** Where each cabinet stood at the room's last look (its place, rounded), by its id: a cabinet new since then, or moved, that stands
 * against a wall with no run is put on one at once. Null until the first look at a document. @type {Map<number, string> | null} */
let stood = null;
// Fill already settles depth, labels and tops after the generator adds its ladder.
// Ignore intermediate document events until that command has finished.
let filling = false;
/** A cabinet's place as `stood` keeps it: its wood's, since laminate that is only now known has not moved it. @param {Cab} c */
const placeKey = (c) => [...c.world.translation, ...c.world.linear.flat(), ...(c.wood ?? c).min, ...(c.wood ?? c).max].map((v) => Math.round(v * 1e4)).join(",");

/** After a cabinet is made or moved against a wall with no run: its run is made, or the one it touches lengthened, as a step of
 * the room's own. Never on the first look at a document (the check offers a button), never after an undo (the person could not
 * get back past it), never inside an open group.
 * @param {Cab[]} previous @param {import("sawhorse").Solid[]} solids @returns {Promise<boolean>} whether the model was changed */
async function adoptNew(previous, solids) {
  const before = stood;
  stood = new Map(lastCabs.map((c) => [c.id, placeKey(c)]));
  if (!before || filling || groupId == null) return false;
  const fresh = new Set(lastCabs.filter((c) => before.get(c.id) !== placeKey(c)).map((c) => c.id));
  if (!fresh.size) return false;
  const doc = await model.document();
  if (doc.canRedo || doc.context != null) return false;
  const members = membership(room, lastCabs);
  const changed = [...members.byRun.values()].some((list) => list.some((m) => fresh.has(m.cab.id)));
  if (changed && !lastCabs.some((c) => fresh.has(c.id) && kindOf(c) !== "wall" && floorMoves(c, lastFrames).length)) {
    const next = fitRuns(room, lastCabs, previous);
    if (next !== room || topsStale(slabsOf(room, lastCabs), solids.filter((x) => x.tag === TOPS_TAG))) {
      if (await build(next, "Fit runs and tops to the cabinets", (b) => void relabel(b, lastCabs, next), lastCabs)) return true;
    }
  }
  if (room.sketch) {
    // Sketch walls can collect a cabinet made beside an existing row or over an appliance.
    // A cabinet made apart at the edge of the drawing must stay loose.
    const adjacent = members.loose.filter((c) => fresh.has(c.id) && isPlain(c.world));
    const x = looseRuns(room, adjacent, fmtU);
    const next = fitRuns(x.room, lastCabs, previous);
    if (!x.made.length || !x.made.every((r) => room.runs.some((q) => q.id === r.id) || next.runs.some((q) => q.id === r.id && q.over != null))) return false;
    return build(next, "Extend the row", (b) => void relabel(b, lastCabs, next), lastCabs);
  }
  const done = await adoptLoose(fresh);
  if (done) stood = new Map((await cabinets()).map((c) => [c.id, placeKey(c)]));
  return done;
}

/** A tall cabinet on a base run goes on a tall run (tallrun.js): the base run stops at it, a tall run is lengthened or made under
 * it, and the labels follow, in one undo step. @param {number} id */
async function putOnTallRun(id) {
  const cabs = await cabinets();
  const x = toTallRun(room, cabs, id, fmtU, settings);
  if ("error" in x) return void (await ui.notify(x.error, { kind: "warning" }));
  const ok = await build(x.room, x.title, (b) => void relabel(b, cabs, x.room), cabs);
  if (ok) await ui.notify(x.said);
}

/** Split a base or tall run around the doors and walkways it crosses: the first piece keeps its letter. @param {string} id */
async function shortenRun(id) {
  const r = room.runs.find((x) => x.id === id);
  if (!r) return;
  // Everything the run may not pass: a door or walkway under a base or tall run, and a half wall standing in its strip.
  const doors = r.kind === "wall" ? [] : room.openings.filter((o) => o.wall === r.wall && o.kind !== "window").map((o) => /** @type {[number, number]} */ ([o.from - r.from, o.to - r.from]));
  const halves = halvesAcross(room, r).map((h) => /** @type {[number, number]} */ ([h.from - r.from, h.to - r.from]));
  // A piece under the shortest run is dropped, unless a cabinet stands on it (t is from the run's left end, a piece from the wall's).
  const { forward, length } = runEnds(room, r);
  const on = (membership(room, lastCabs).byRun.get(id) ?? []).map((m) => (forward ? [m.t0, m.t1] : [length - m.t1, length - m.t0]));
  const pieces = spansLeft(length, [...doors, ...halves]).filter(([a, b]) => b - a >= MIN_RUN - TOL || on.some(([t0, t1]) => t1 > a + TOL && t0 < b - TOL));
  /** @type {Run[]} */
  const runs = room.runs.filter((x) => x.id !== id);
  pieces.forEach(([a, b], k) => runs.push({ ...r, id: k === 0 ? r.id : nextRunId(runs), from: r.from + a, to: r.from + b }));
  const what = halves.length && doors.some(([a, b]) => b > TOL && a < r.to - r.from - TOL) ? "the door and the half wall" : halves.length ? "the half wall" : "the door";
  if (await build({ ...room, runs }, pieces.length > 1 ? `Split run ${id} at ${what}` : pieces.length ? `Shorten run ${id} to ${what}` : `Remove run ${id}: ${what} takes all of it`))
    await ui.notify(pieces.length > 1 ? `Run ${id} is split at ${what}: ${runs.slice(-pieces.length).map((x) => `run ${x.id} ${fmtU(x.to - x.from)}`).join(", ")}.` : pieces.length ? `Run ${id} stops at ${what}: ${fmtU(pieces[0][1] - pieces[0][0])} now.` : `Run ${id} is removed: ${what} took all of it.`);
}

// --- The panel ---------------------------------------------------------------------------

/** Which group of the panel is open. */
/** What the next stretch is: picked in the panel, kept while the line goes on. @type {PaintKind} */
let paintKind = "wall";
/** The kind the panel asked for when it started the tool (the rail's tools start with their own). @type {PaintKind | null} */
let askedKind = null;
/** The painter while it is the active tool, to redraw when the panel changes the kind. @type {import("sawhorse").Tool | null} */
let painter = null;
/** Whether the Pick tool is the active tool (its button is lit). */
let picking = false;
let showSpaces = false;
let open = /** @type {"room" | "runs" | "appliances" | "openings" | "cabinets" | "tops" | "lights" | null} */ ("room");
/** @type {{id:number,left:number,right:number} | null} */
let trimDraft = null;
/** @param {any[]} out */
function trimControls(out) {
  const a = room.appliances?.find((x) => x.id === applianceState.edit);
  if (a?.kind !== "dishwasher") return;
  const t = trimDraft?.id === a.id ? trimDraft : a.trim ?? {left:0,right:0};
  const plan = reserveTrim(room, lastCabs, a.id, t.left, t.right, fmtU, lastFrames);
  const size = a.width + a.clear.left + a.clear.right - (a.trim?.left ?? 0) - (a.trim?.right ?? 0);
  const gap = "room" in plan ? returnGap(plan.room, plan.after, a.id) : Infinity;
  out.splice(out.findIndex((x) => x.id === "appAbove") + 1, 0,
    length("trimLeft","Extra trim left",t.left),length("trimRight","Extra trim right",t.right),
    {type:"button",id:"trimPair",label:"Preview 1″ each side"},
    help(`${fmtU(size)} opening · ${fmtU(size + t.left + t.right)} with trim`, "Space on each side stays clear inside the trim. Check the model’s installation instructions and door swing. NKBA recommends 21″ standing room at a right-angle return. Trim is planning space only.", "trimNote"),
    ...(gap < 21 * IN - TOL ? [{ type: "note", id: "trimGap", tone: "warning", text: `${fmtU(gap)} to the peninsula top. NKBA recommends 21″ of standing room. Check the open door against drawer pulls.` }] : []),
    ...("error" in plan ? [{ type: "note", id: "trimError", text: plan.error, tone: "warning" },
      ...("target" in plan && plan.target != null ? [{ type: "button", id: "trimSelect", label: "Select cabinet to resize" }] : [])] :
      trimDraft?.id === a.id ? [{type:"button",id:"trimApply",label:plan.ids.length ? `Apply and shift ${plan.ids.length} by ${fmtU(Math.abs(plan.delta))} ${plan.delta > 0 ? "right" : "left"}` : "Apply dishwasher trim",primary:true}] : []));
}
let edgeRun = "";
/** @param {any[]} out */
function edgeControls(out) {
  for (const h of room.halves) {
    const options = ["a","b"].flatMap((side) => {
      const rows = room.runs.filter((r) => r.kind === "base" && r.wall === `h${h.id}${side}`);
      return rows.length ? [{ value: side, label: `Run ${rows.map((r) => r.id).join(", ")} side` }] : [];
    });
    if (!options.length) continue;
    const b = h.bar;
    out.push({ type: "select", id: "barSide_" + h.id, label: `Bar on H${h.id}`, value: b?.side ?? "", options: [{value:"",label:"No bar"}, ...options] });
    if (!b) continue;
    let mode = "";
    if (b.raised) {
      if (b.raised === 42 * IN && b.past === 12 * IN) mode = "raised";
    } else if (room.top.thickness === .03) {
      if (b.past === 15 * IN) mode = "15";
      if (b.past === 12 * IN) mode = "12";
    } else if (b.past === 12 * IN && Math.abs(room.top.thickness - 1.5 * IN) < 1e-8) mode = "keep";
    out.push({ type: "select", id: "barPreset_" + h.id, label: "Bar layout", value: mode, options: [
      {value:"", label:"Custom"},
      {value:"15", label:"Level · 15″ · all tops 30 mm"},
      {value:"12", label:"Level · 12″ · all tops 30 mm"},
      {value:"keep", label:"Level · 12″ · all tops 1½″"},
      {value:"raised",label:"Raised · 42″ high · 12″ lip"},
    ] });
    out.push(length("barPast_" + h.id, "Past closed fronts", b.past));
    if (b.raised) out.push(length("barHeight_" + h.id, "Bar height", b.raised));
    const m = barMeasure(room, lastCabs, `h${h.id}${b.side}`);
    if (m) out.push(help(`${fmtU(m.width)} × ${fmtU(m.depth)} at ${fmtU(m.height)} high`, "NKBA knee space per person is 24″ wide by 15″ deep at 36″ high, or 12″ deep at 42″. Check traffic and shelf door access.", "barSize_"+h.id));
    const c = m?.limiting;
    let text = "Support unverified. Check the full row and slab with the fabricator.";
    let more = "Cambria limits projection to one third of base depth, even with corbels. Other products differ. No supports are generated.";
    if (b.raised) {
      text = m ? "Plan a separate riser and supports with the fabricator." : "Check for a continuous row and raise the bar clear of the lower top.";
    } else if (m?.complete && c && m.lip != null) {
      const support = c.partner ? `${c.label} + ${c.partner} if joined as one base` : `${c.label} alone`;
      text = `${support} · ${fmtU(c.depth)} deep. Cambria example limit ${fmtU(c.limit)} from the panel. Current projection ${fmtU(c.over)}.`;
      if (m.lip >= 0) text += ` About ${fmtU(m.lip)} available past closed fronts.`;
      text += c.margin < 0 ? " Shorten the lip or review supports." : " Confirm support with the fabricator.";
      if (m.paired) {
        if (!c.partner) text = `Paired rows · ${fmtU(m.paired.depth)} if joined as one base. ` + text;
        more = `Confirm the rows act as a single supported base. The seating row alone gives ${fmtU(m.paired.single)} at the paired section. ` + more;
      }
    }
    out.push({ type: "note", id: "barCheck_" + h.id, text, tone: "warning", more });
  }
  const rows = room.runs.filter((r) => r.kind === "base" && typeof r.wall === "number");
  if (!rows.length) return;
  const row = rows.find((r) => r.id === edgeRun);
  out.push({type:"select",id:"edgeRun",label:"Adjust wall top",value:row?.id ?? "",options:[{value:"",label:"Choose a run"}, ...rows.map((r) => ({value:r.id,label:"Top "+r.id}))]});
  if (row) {
    out.push(length("edgeFront","Past fronts",row.edge?.front ?? room.top.overhang),length("edgeLeft","Extend left",row.edge?.left ?? 0),length("edgeRight","Extend right",row.edge?.right ?? 0));
    out.push(help("Face the cabinets to read left and right.", "Allow the appliance opening and check end support with the fabricator. Extensions stop at the wall ends.", "edgeHelp"));
    if (row.edge) out.push({type:"button",id:"edgeReset",label:"Use standard edges"});
  }
}

/** The Void tool's block at the top of the panel, and the fillers in the model (voidblock.js). */
const voids = createVoid({ ask: (id, request, data) => plugin.ask(id, request, data), notify: (text, kind) => ui.notify(text, kind ? { kind } : undefined), fmt: fmtU, redraw: () => refresh(), after: topFillers });
/** The corner upper's block (cornerblock.js): opened by the Void tool or a wall's own button, and by selecting one. */
const corner = createCorner({
  ask: (id, request, data) => plugin.ask(id, request, data), notify: (text, kind) => ui.notify(text, kind ? { kind } : undefined), fmt: fmtU, redraw: () => panel?.setBody(body()), refresh: () => refresh(),
  metric, now: () => ({ room, cabs: lastCabs, pieces: lastPieces }), uppers: () => settings.wall, after: fitCorner, plan: planCorner,
});
/** The corner over the space the Void tool clicked last. @type {ReturnType<typeof cornerNear>} */
let overhead = null;
let editRun = "";
/** The block at the top of the panel that asks what to fill an empty run with (fillblock.js). */
const fill = createFill({ ask: (id, request, data) => plugin.ask(id, request, data), notify: (text, kind) => ui.notify(text, kind ? { kind } : undefined), fmt: fmtU, redraw: () => refresh(), metric, wall: () => settings.wall, after: settleRun, uppers: { can: (rm, run) => uppersOver(rm, rm.runs.filter((r) => r.id === run), settings.wall).length > 0, add: (run) => addUppers(room.runs.filter((r) => r.id === run)) } });
/** What the Walls control says, as the model has it (refresh reads it back): Full is the walls' tag shown, Low the tag hidden
 * with short stand-ins (lowwall.js) shown in their place, Hidden neither. @typedef {"full" | "low" | "hidden"} WallsMode
 * @type {WallsMode} */
let wallsMode = "full";
const WALLS_WORD = { full: "Full", low: "Low", hidden: "Hidden" };
let editOpening = "";
/** @type {import("./window.js").Measurement | null} */
let windowDraft = null;
let fromRight = false;
let sinkBase = "";

/** @param {import("./window.js").Measurement} m @param {Opening} [o] */
function windowFields(m, o) {
  const walls = segs(room.walls);
  const g = walls.find((x) => x.i === m.wall);
  /** @param {boolean} right */
  function corner(right) {
    const side = right ? "Right" : "Left";
    if (!g) return side;
    const forward = g.u[0] * g.dir[0] + g.u[1] * g.dir[1] > 0;
    const p = right === forward ? g.b : g.a;
    const next = walls.find((w) => w !== g && [w.a, w.b].some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < TOL));
    return next ? `${side} · wall ${wallName(next.i)}` : side;
  }
  const center = m.offset + m.width / 2;
  /** @type {import("sawhorse").Field[]} */
  const fields = [];
  if (!o) fields.push({ type: "select", id: "windowWall", label: "Wall", value: g ? String(m.wall) : "", options: [
      ...(!g ? [{ value: "", label: "Choose a wall" }] : []),
      ...walls.map((w) => ({ value: String(w.i), label: faceLabel(w) })),
    ] });
  fields.push(
    { type: "select", id: "windowCorner", label: "Facing wall", value: m.right ? "right" : "left", options: [
      { value: "left", label: corner(false) }, { value: "right", label: corner(true) },
    ] },
    length("windowOffset", "Corner to near edge", m.offset),
    length("windowWidth", "Width", m.width),
    length("windowHeight", "Height", m.height),
    length("windowSill", "Sill above floor", m.sill),
    help(`Center ${fmtU(center)} from ${m.right ? "right" : "left"} · top ${fmtU(m.sill + m.height)}`,
      "Face the wall from inside the room. Measure from the chosen corner to the closer edge. Check the center against the plumbing.", "windowCenter"),
  );
  if (!o) {
    const plan = windowOnWall(room, m);
    fields.push(help("Starting values only. Check the sill and measurements.", undefined, "windowStart"));
    if ("error" in plan) fields.push({ type: "note", id: "windowError", text: plan.error, tone: "error" });
    fields.push({ type: "button", id: "addWindow", label: "Place window", primary: true, disabled: "error" in plan },
      { type: "button", id: "cancelWindow", label: "Cancel" });
    return fields;
  }

  const bases = lastCabs.filter((c) => kindOf(c) === "base" && isPlain(c.node.transform));
  if (!bases.length) {
    fields.push(help("Make a sink base, then return here to center it.", undefined, "windowBaseHint"));
    return fields;
  }
  const chosen = bases.find((c) => String(c.id) === sinkBase);
  fields.push({ type: "select", id: "sinkBase", label: "Sink base", value: chosen ? sinkBase : "", options: [
    { value: "", label: "Choose a base" }, ...bases.map((c) => ({ value: String(c.id), label: c.name })),
  ] });
  if (!chosen) return fields;
  const target = underWindow(room, o, chosen, lastCabs, lastFrames);
  if ("error" in target) {
    fields.push({ type: "note", id: "sinkError", text: target.error, tone: "error" });
    return fields;
  }
  const frame = target.spot.frame;
  const aligned = frame.translation.every((x, i) => Math.abs(x - chosen.world.translation[i]) < 1e-7)
    && frame.linear.every((row, i) => row.every((x, j) => Math.abs(x - chosen.world.linear[i][j]) < 1e-7));
  const what = chosen.sink ? "sink" : "base";
  if (aligned) fields.push(help(`The ${what} is centered under window ${o.id}.`, undefined, "sinkCentered"));
  else fields.push({ type: "button", id: "centerSink", label: `Center ${what} under window`, primary: true });
  return fields;
}

let editHalf = "";
let editWall = "";
/** @typedef {import("./room.js").Corner} Corner */
/** @type {Corner | null} */
let diagonal = null;
let review = newReview();
/** @type {import("sawhorse").Field[]} */
let reviewed=[];
let revision=0;
async function reviewUpper() {
  const key=++revision;
  reviewed=[];
  if (!review.active || !diagonal?.wrap || diagonal.turn) return;
  const next=cornerRoom(diagonal,false);
  if (cornerProblem(next,diagonal,lastCabs)) return;
  const fields=await upperReview(next,diagonal,lastCabs,{...review},
    n=>metric() ? Math.round(n*1e5)/100+" mm" : Math.round(n/IN*1000)/1000+" in");
  if (key===revision) reviewed=fields;
}
/** @param {number} wall @param {number} other */
function existingCorner(wall, other, base = false) {
  return room.corners?.find(c => !!c.turn === base && ((c.wall === wall && c.other === other) || (c.wall === other && c.other === wall)));
}

/** A corner upper was just made: the room keeps its place, cuts the runs beside it back, and asks what goes between it and the window. @param {Corner} c */
async function fitCorner(c) {
  const look = await scan();
  await voids.read(look.odd);
  const next = roomAfter(room, look.cabs, c, cornerFit(room, look.cabs, c, metric()));
  if (await build(next.room, "Fit the room to the corner upper", (b) => void relabel(b, look.cabs, next.room), look.cabs) && next.fill) fill.drawn(next.fill);
}
/** Plan a corner without cutting it: its Diagonal and L-shaped editor, on its wall. @param {Corner} c */
function planCorner(c) {
  open = "room";
  editWall = String(c.wall);
  review = newReview();
  reviewed = [];
  revision++;
  diagonal = { ...c, open: false };
}

/** @param {Corner} c @param {boolean} remove @returns {Room} */
function cornerRoom(c, remove) {
  const old = existingCorner(c.wall, c.other, !!c.turn);
  const { corners = [], ...rest } = room;
  const kept = corners.filter(x => x !== old);
  if (!remove) kept.push(c);
  return kept.length ? { ...rest, corners: kept } : rest;
}

/** @param {number} wall @returns {import("sawhorse").Field[]} */
function diagonalFields(wall) {
  /** @type {import("sawhorse").Field[]} */
  const fields = [];
  for (const right of [false, true]) {
    const at = cornerAt(room.walls, wall, right);
    if (!at) continue;
    const edit = existingCorner(wall, at.other);
    fields.push({ type: "button", id: right ? "diagonalRight" : "diagonalLeft",
      label: `${edit ? "Edit" : "Add"} corner upper · ${right ? "right" : "left"} · wall ${wallName(at.other)}` });
    const base = existingCorner(wall,at.other,true);
    fields.push({type:"button",id:right ? "turnRight" : "turnLeft",
      label:`${base ? "Edit" : "Add"} Lazy Susan base · ${right ? "right" : "left"} · wall ${wallName(at.other)}`});
  }
  if (corner.about()?.from === wall) fields.push(.../** @type {import("sawhorse").Field[]} */ (corner.fields()));
  const c = diagonal;
  if (!c || c.wall !== wall) return fields;
  const old = existingCorner(wall, c.other, !!c.turn);
  const problem = cornerProblem(cornerRoom(c, false), c, lastCabs);
  if (c.turn && c.wrap) {
    const turn = c.turn, stock = c.wrap.stock ?? 0;
    fields.push(help("Lazy Susan base · planning only",
        "This reserves both walls, independently of the upper. The case, shelf contours, post position and tray heights are starting values. No cut parts, mounting holes, counter or toe frame are generated."),
      {type:"select",id:"diagonalKit",label:"Two-tier insert",value:turn.model,options:[
        {value:"6472",label:"Rev-A-Shelf 6472-28-11-52"},{value:"custom",label:"Custom diameter"}]},
      length("diagonalReach",`Along wall ${wallName(wall)}`,c.reach),
      length("diagonalReturn",`Along wall ${wallName(c.other)}`,c.wrap.reach),
      length("diagonalDepth","Depth including fronts",c.depth),
      length("diagonalStock","Case and front stock",stock),
      length("diagonalHeight","Case height",c.height),
      length("diagonalBottom","Bottom above floor",c.bottom));
    if (turn.model === "custom") fields.push(length("diagonalTraySize","Tray diameter",turn.diameter));
    fields.push(length("diagonalPivot","Post from both walls",turn.pivot),
      length("diagonalRise","Upper tray above floor panel",turn.rise),
      {type:"checkbox",id:"diagonalOpen",label:"Open front",value:c.open});
    if (problem) fields.push({type:"note",id:"diagonalProblem",tone:"error",text:problem});
    else fields.push(help(`Tray Ø ${fmtU(turn.diameter)} · radial room ${fmtU(turnClearance(c,turn))} · inside height ${fmtU(c.height-2*stock)}`,
      "Clearance is to fixed ends and backs. Verify the full template, tray rims, actual hinge sweep and load. The 28 in kit description gives 26–31 in inside. The table goes to 32 in. Confirm with Rev-A-Shelf before buying.","turnRoom"));
    fields.push(help("Fold the doors clear, then rotate the trays.",
        "The 6472 uses a telescoping post with independent shelves. Assemble it inside the case before installation. The doors hinge separately. Check bi-fold plate, thickness and handles with Blum."),
      {type:"button",id:"diagonalApply",label:old ? "Update Lazy Susan base" : "Place Lazy Susan base",primary:true,disabled:!!problem});
    if (old) fields.push({type:"button",id:"diagonalRemove",label:"Remove Lazy Susan base"});
    fields.push({type:"button",id:"diagonalCancel",label:"Cancel"});
    return fields;
  }
  if (!c.wrap) fields.push({ type: "button", id: "diagonalCut", label: "Make it a cabinet to cut", primary: true });
  fields.push(help(`Walls ${wallName(wall)} and ${wallName(c.other)} · planning only`,
    "The preview reserves both walls. Confirm door swing, hardware, loads and appliance clearances before building. No corner parts enter the cut list."),
    { type: "select", id: "diagonalShape", label: "Corner", value: c.wrap ? "wrap" : "diagonal",
      options: [{ value: "diagonal", label: "Diagonal" }, { value: "wrap", label: "L-shaped" }] },
    length("diagonalReach", c.wrap ? `Along wall ${wallName(wall)}` : "Reach on each wall", c.reach));
  if (c.wrap) fields.push(length("diagonalReturn", `Along wall ${wallName(c.other)}`, c.wrap.reach));
  fields.push(length("diagonalDepth", c.wrap ? "Depth including fronts" : "Side depth", c.depth),
    length("diagonalHeight", "Height", c.height), length("diagonalBottom", "Bottom above floor", c.bottom),
    { type: "number", unit: "count", id: "diagonalShelves", label: "Shelves", min: 0, max: 12, value: c.shelves },
    { type: "checkbox", id: "diagonalOpen", label: "Open front", value: c.open });
  if (c.wrap) {
    const options = Object.entries(LEVELS).map(([value, label]) => ({ value, label }));
    const w = c.wrap, t = skin(c,w);
    fields.push(length("diagonalStock", "Case and front stock", t),
      help(w.stock === undefined ? "Scaled starting stock · enter measured thickness" : "Box depth " + fmtU(c.depth-t),
        "For this preview the ends, shelves, backs and fronts use one thickness. Depth includes the closed doors."));
    if (w.divider || Math.abs(c.reach-w.reach)>4*t) {
      fields.push({type:"checkbox",id:"diagonalDivider",label:"Hinge divider on long return",value:!!w.divider});
      if (w.divider) fields.push(help("Divider ends "+fmtU(Math.min(c.reach,w.reach))+" from corner",
        "The divider splits each shelf at the long return seam. Check mounting plate position, fastening and hinge clearance. This preview adds no cut parts."));
    }
    if (!c.open && !review.active) {
      const mm = Math.round(t*1e6)/1000;
      const verdict = t < .015 || t > .023 ? "outside Blum 79T8500 range" :
        t > .019 ? "confirm plate and gap with Blum above 19 mm" : "check plate, gap and load with Blum";
      fields.push(help(`Bi-fold · ${mm} mm · ${verdict}`,
        "A 155° or 170° hinge carries the first leaf on the cabinet. A 60° Blum 79T8500 joins the second leaf. Put both cups on the carrying leaf. The longer return may need separate doors and support. Check the folded pair against pulls, hood and trim. No hinge bores are generated."));
    }
    w.levels.forEach((value, i) => {
      fields.push({ type: "select", id: "diagonalLevel" + i, label: i ? `Level ${i+1}` : "Bottom level", value, options });
      if (value !== "glasses") return;
      const r = w.rails?.[i];
      fields.push({type:"checkbox", id:"diagonalRails"+i, label:"Set glass rows", value:!!r});
      if (!r) return fields.push(help("Full width · illustrative rails", "Set glass rows to check a STEM1-R layout on either wall."));
      r.arms.forEach((a,j) => {
        const wall = wallName(j ? c.other : c.wall);
        fields.push({ type:"number", unit:"count", min:0, max:32, id:`diagonalRows${i}_${j}`, label:`Wall ${wall} · rows`, value:a.rows });
        if (a.rows) fields.push(length(`diagonalStart${i}_${j}`, "Start from elbow", a.start));
      });
      fields.push(length("diagonalPitch"+i, "Row spacing", r.pitch), length("diagonalDrop"+i, "Glass below rail", r.drop),
        help("STEM1-R · check your glasses", "Start measures to the first row’s near edge along each face. Use zero rows to leave a wall free. Allow at least 4 1/16 in per row and room for the widest bowl or foot. Enter the hanging drop below the 1 in rail. Check slot, screws, load and door access."));
    });
    if (w.levels.includes("susan")) {
      fields.push({type:"checkbox", id:"diagonalSizeTray", label:"Set Lazy Susan diameter", value:w.diameter !== undefined});
      if (w.diameter !== undefined) {
        fields.push(length("diagonalDiameter","Tray diameter",w.diameter));
        const spare = sweep(c,w)-w.diameter/2;
        if (spare > 0) fields.push(help("Radial room · " + fmtU(spare), "Nearest fixed end or back at the assumed pivot. The tray swings beyond the open face. Verify the real pivot, post height, door swing and shelf load with the template."));
      }
      fields.push(help(c.open ? "Independent tray · open front" : "Fold doors open, turn tray, park notch before closing",
        "18 in starting option · Rev-A-Shelf 6471-18 with BM1-04-52 bottom mount. The doors hinge independently of the tray. Open front hides the doors for inspection. This is a parked view, with no travel or installation approval."));
    }
  }
  if (problem) fields.push({ type: "note", id: "diagonalProblem", tone: "error", text: problem });
  else {
    const face = c.wrap ? `Fronts ${fmtU(c.reach-c.depth)} and ${fmtU(c.wrap.reach-c.depth)}` : `Diagonal face ${fmtU((c.reach-c.depth)*Math.SQRT2)}`;
    fields.push(help(face, "Overall face spans before door reveals and edge details."));
    if (c.wrap) fields.push({type:"checkbox",id:"diagonalReview",label:"Check swing and assembly",value:review.active},...reviewed);
    const swing = review.active ? null : hoodSwing(room,c);
    if (swing) fields.push({ type:"note", id:"cornerSwing", tone:"warning",
      text:`Wall ${wallName(swing.wall)} first leaf only · possible ${swing.microwave ? "microwave" : "hood"} contact near ${Math.round(swing.degrees)}°`,
      more:"Use Check swing and assembly for both leaves. This assumes a straight first leaf pivoting at the outside seam. Verify the actual hinge path, second leaf, handles, door support and appliance shape before building." });
    const gaps = cornerGaps(room, c).map(g => `To ${g.name} · ${fmtU(g.gap)}`);
    if (gaps.length) fields.push(help(gaps.join(" · "), "Measured along each wall at cabinet height. Allow for trim and required clearances.", "cornerGaps"));
  }
  fields.push({ type: "button", id: "diagonalApply", label: old ? "Update corner upper" : "Place corner upper", primary: true, disabled: !!problem });
  if (old) fields.push({ type: "button", id: "diagonalRemove", label: "Remove corner upper" });
  fields.push({ type: "button", id: "diagonalCancel", label: "Cancel" });
  return fields;
}


/** The face "Fill wall 2 with a run" goes on: a room wall's number or a half wall's face ("h1a"), as the select holds it. */
let alongKey = "";
/** A face as the panel names it. @param {import("./room.js").Seg} g */
function faceLabel(g) {
  const h = halfOf(room, g.i);
  return `${h ? `${isLine(h.half) ? "Invisible wall" : "Half wall"} H${h.half.id}, side ${h.side}` : `Wall ${wallName(g.i)}`} · ${fmtU(g.len)}`;
}
/** The check's findings, as last shown (the fix buttons act on them). @type {import("./room.js").Finding[]} */
let findings = [];
/** Whether the lines past the first ones are shown too (the "Show more" button). */
let allLines = false;
/** The design tips for the room as last checked, when the Tips switch is on (else none): worked out with the check, never on a pointer move. @type {ReturnType<typeof tips>} */
let tipList = [];
/** @type {Cab[]} */
let lastCabs = [];
/** What else stands in the model, read while there is a void filler or a corner upper (cornerfit.js). @type {import("./cornerfit.js").Piece[]} */
let lastPieces = [];
/** The base frames standing in the model, read with the cabinets: a cabinet's floor is one's top (room.js floorFor). @type {import("./room.js").FrameBox[]} */
let lastFrames = [];
/** What "Add to run" offers for the cabinets on no run: a button each, or a line saying why not. @type {{ offers: { cab: Cab, run: Run }[], none: Cab[] }} */
let adds = { offers: [], none: [] };
/** The loose cabinets "Add to run" is for: the selected ones, else the first five. @param {Cab[]} loose */
async function addCandidates(loose) {
  const sel = await model.selection();
  /** @type {Cab[]} */
  const picked = [];
  for (const it of sel) {
    const c = await cabinetOf(it, loose);
    if (c && !picked.includes(c)) picked.push(c);
  }
  return (picked.length ? picked : loose).slice(0, 5);
}

/** @param {string} id @param {string} label @param {string} summary @param {boolean} on */
const section = (id, label, summary, on) => ({ type: /** @type {const} */ ("section"), id, label, summary, value: on });
/** One short line of help; `why` (the reasons) is folded under "Why?". @param {string} text @param {string} [why] @param {string} [id] */
const help = (text, why, id) => ({ type: /** @type {const} */ ("note"), ...(id ? { id } : {}), text, ...(why ? { more: why } : {}), tone: /** @type {const} */ ("info") });
/** @param {string} id @param {string} label @param {number} value */
const length = (id, label, value) => ({ type: /** @type {const} */ ("number"), id, label, unit: /** @type {const} */ ("length"), value, min: 0 });

function roomSummary() {
  const n = wallCount(room.walls);
  const tag = room.sketch ? "Sketch · " : "";
  if (!n) return room.halves.length ? `${tag}${room.halves.length} half or invisible wall${room.halves.length === 1 ? "" : "s"}` : "Nothing drawn yet";
  const all = chainsOf(room.walls);
  const pts = all.flatMap((c) => c.pts);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return `${tag}${n} wall${n === 1 ? "" : "s"}${all.length > 1 ? `, ${all.length} pieces` : room.walls.closed ? "" : ", open"} · ${fmtU(Math.max(...xs) - Math.min(...xs))} × ${fmtU(Math.max(...ys) - Math.min(...ys))} · ${fmtU(room.walls.height)} high`;
}

/** The plan's picture, as last drawn, by what it shows (not drawn again when nothing changed). */
let planDrawn = { key: "", src: /** @type {string | null} */ (null) };
/** The panel's plan: the room from above, drawn as a picture; null with nothing drawn or no canvas. */
async function planSrc() {
  const plan = planPicture(room, 276, inspecting ? 272 : 360, fmt, inspecting?.marks);
  if (!plan) return null;
  const key = JSON.stringify(plan);
  if (key !== planDrawn.key) planDrawn = { key, src: await drawPlan(plan) };
  return planDrawn.src;
}
/** @type {string | null} */
let planNow = null;

/** The one cabinet selected and what can go beside it, worked out once per redraw: null with none, two or a thing that is no cabinet
 * selected, or a room with no wall. @type {import("./besidepanel.js").Beside | null} */
let besideNow = null;
async function readBeside() {
  if (!faces(room).length) return null;
  const sel = await model.selection();
  if (!sel.length || sel.length > 8) return null;
  const ids = new Set();
  for (const it of sel) ids.add((await cabinetOf(it, lastCabs))?.id);
  const c = ids.size === 1 ? lastCabs.find((x) => ids.has(x.id)) : null;
  if (!c) return null;
  besideSelect(c.id);
  const kinds = besideKinds(room, lastCabs, c.id);
  return { id: c.id, name: c.name, tall: kindOf(c) === "tall", kinds, offers: besideOffers(room, lastCabs, c.id, kinds, fmtU, settings) };
}

/** The void filler the selection is in, when it is in one and nothing else. @param {number[]} odd */
async function oddSelected(odd) {
  const sel = await model.selection();
  if (!sel.length || sel.length > 8) return null;
  const at = new Map((await model.nodes()).map((n) => [n.id, n]));
  const ids = new Set();
  for (const it of sel) {
    const start = it.kind === "instance" || it.kind === "group" ? it.id : it.kind === "solid" ? (await model.solid(it.id))?.parent : it.kind === "face" ? (await model.solid(it.solid))?.parent : null;
    let n = start == null ? undefined : at.get(start);
    while (n && !odd.includes(n.id)) n = n.parent == null ? undefined : at.get(n.parent);
    ids.add(n?.id ?? null);
  }
  const [id] = ids;
  return ids.size === 1 ? id ?? null : null;
}

/** Choose a whole row or both faces without picking through the slab or selecting the locked room.
 * @param {Run} run @param {boolean} both @param {ReturnType<typeof membership>["byRun"]} byRun */
function rowMembers(run, both, byRun) {
  const half = halfOf(room, run.wall);
  const rows = both ? room.runs.filter((x) => half && halfOf(room, x.wall)?.half.id === half.half.id) : [run];
  return rows.flatMap((x) => byRun.get(x.id) ?? []);
}

/** @param {any[]} out @param {import("./room.js").Finding} f @param {number} k */
function findingFields(out,f,k) {
  out.push({ type: "note", id: `f${k}`, text: f.text, tone: f.tone });
  if (f.fill) out.push({ type: "button", id: `gap${k}`, label: `Fill the ${fmtU(f.fill.b - f.fill.a)}` });
  if (f.fix) out.push({ type: "button", id: `fix${k}`, label: f.fix.kind === "void" ? `Refit ${f.fix.what}` : f.fix.kind === "corner" ? "Make its door fit" : f.fix.kind === "corners" ? f.fix.what ?? "Fit the room to it" : f.fix.kind === "hinge" || f.fix.kind === "picks" ? `Select ${f.fix.what}` : f.fix.kind === "pack" ? `Close gaps in run ${f.fix.run}` : f.fix.kind === "shorten" ? (f.fix.half != null ? `Stop run ${f.fix.run} at half wall H${f.fix.half}` : `Stop run ${f.fix.run} at the ${f.fix.what ?? "door"}`) : f.fix.kind === "place" ? "Place it" : f.fix.kind === "change" ? `Change run ${f.fix.run}` : f.fix.kind === "lower" ? `Make H${f.fix.half} ${fmtU(f.fix.to ?? 0)} high` : f.fix.kind === "heights" ? "Set runs and top to the project's heights" : f.fix.kind === "close" ? "Close the room" : f.fix.kind === "turn" ? "Put the room inside" : f.fix.kind === "tops" ? "Fit the countertops to the cabinets" : f.fix.kind === "run" ? `Make run ${f.fix.run} for them` : f.fix.kind === "runs" ? "Put them on runs" : f.fix.kind === "floor" ? (f.fix.what === "frame" ? "Put it on its base frame" : "Put it on the floor") : f.fix.kind === "depth" ? `Make run ${f.fix.run} ${fmtU(f.fix.to ?? 0)} deep` : f.fix.kind === "tall" ? tallButton(f.fix.what ?? "it") : f.fix.kind === "hang" ? `Hang it at ${fmtU(f.fix.to ?? 0)}` : "Label cabinets", primary: f.tone === "error" });
}

/** @param {number} index */
function inspectionAt(index) {
  const page = problemAt(findings,index);
  if (!page) return null;
  const {issue}=page;
  const focus=locate(room,lastCabs,issue);
  const marks = focus.shapes.length ? {...focus,elevation:issue.spot?.elevation} : undefined;
  return {...page,focus,marks};
}

/** @type {ReturnType<typeof inspectionAt>} */
let inspecting=null;
let followIssue=false;

/** Redraw only the read-only panel on navigation. A selection or document refresh
 * already queued must finish first so a button never uses an earlier room's plan.
 * @param {number|null} index */
function showInspection(index) {
  refreshing = refreshing.then(async()=>{
    inspecting=index===null ? null : inspectionAt(index);
    if (!inspecting) followIssue=false;
    else if (followIssue) await model.select(inspecting.focus.ids.map(id=>({kind:"instance",id})));
    planNow=await planSrc();
    await panel?.setBody(body());
  }).catch(()=>ui.notify("Reopen Room layout to refresh the inspection.",{kind:"warning"}));
  return refreshing;
}

/** @param {NonNullable<typeof inspecting>} page */
function inspectionFields(page) {
  const {issue,errors,n,focus,marks,original}=page;
  const start=Math.floor(n/200)*200;
  /** @type {any[]} */
  const out=[
    {type:"button",id:"inspectBack",label:"Back to room"},
    {type:"select",id:"inspectIssue",label:"Problem "+(n+1)+" of "+errors.length,value:String(n),
      options:errors.slice(start,start+200).map((item,i)=>({value:String(start+i),label:(start+i+1)+" · "+item.text.slice(0,76)}))}
  ];
  if (errors.length>1) out.push({type:"button",id:"inspectNext",label:n===errors.length-1 ? "First problem" : "Next problem"});
  out.push({type:"note",id:"inspectMessage",tone:"error",text:issue.text});
  if (marks?.elevation) {
    const {width,height}=overlapSize(marks.elevation);
    out.push(help("Overlap · "+fmtU(width)+" wide × "+fmtU(height)+" high",
      "The hatched area is the intersection seen from the front. It excludes trim, handles and required clearance. Check the cabinet height and opening position on site.","inspectOverlap"));
  }
  if (focus.ids.length || followIssue) out.push({type:"checkbox",id:"inspectFollow",value:followIssue,
    label:"Follow in model"+(focus.ids.length>1 ? " · "+focus.ids.length+" cabinets" : "")});
  if (planNow && marks) {
    const legend=marks.against.length ? "Solid · affected area. Dashed · obstruction." : "Solid outline · affected area.";
    out.push({type:"image",id:"inspectPlan",src:planNow,alt:("Room plan. "+legend+" "+issue.text).slice(0,176),width:276});
    out.push(help(legend,"From above. Follow in model selects affected cabinets as you browse. Check the exact obstruction in the room before making changes.","inspectLegend"));
  } else out.push(help("No plan location available for this problem."));
  const openings = issue.spot?.openings;
  const opening = openings?.length === 1 && room.openings.find(o => o.id === openings[0]);
  if (opening) {
    const count = errors.filter(f => f.spot?.openings?.includes(opening.id)).length;
    const name = KIND_LABEL[opening.kind] + " " + opening.id;
    const bounds = opening.kind === "window" ? fmtU(opening.sill) + " to " + fmtU(opening.head) + " above floor" : fmtU(opening.head) + " high";
    out.push(help(name + " · " + count + (count === 1 ? " problem" : " problems"),
      fmtU(opening.to - opening.from) + " wide, " + bounds + ". Verify the opening before adjusting any cabinets.", "inspectShared"));
    if (!windowDraft) out.push({type:"button",id:"inspectOpening",label:"Review opening measurements"});
  }
  if (issue.spot?.runs?.length===1 && !issue.fix) out.push({type:"button",id:"inspectRun",label:"Review run "+issue.spot.runs[0]});
  if (issue.fix) {
    const controls=/** @type {any[]} */ ([]);
    findingFields(controls,issue,original);
    out.push(...controls.filter(c=>c.type==="button"));
  }
  return out;
}

let fitAvailable = false;
function body() {
  if (inspecting) return inspectionFields(inspecting);
  const { byRun, loose } = membership(room, lastCabs);
  /** @type {any[]} */
  const out = [];
  const errors = findings.filter((f) => f.tone === "error").length;
  const warnings = findings.filter((f) => f.tone === "warning").length;
  out.push({ type: "note", id: "status", text: roomStatus({ planned: hasPlan(), errors, warnings, placed: lastCabs.length - loose.length, runs: room.runs.length }), tone: errors ? "error" : "info" });
  if (errors) out.push({type:"button",id:"inspectStart",label:"Inspect before cutting · "+errors,primary:true});
  // Opened from a wall's own controls it is drawn there (diagonalFields), else up here.
  const onWall = open === "room" && `${corner.about()?.from}` === editWall;
  const over = voids.picked() && overhead ? [{ type: "button", id: "cornerOver", label: "Hang an upper in this corner instead" }] : [];
  out.unshift(...voids.fields(), ...over, ...(onWall ? [] : corner.fields()), ...fill.fields(room, lastCabs, editRun));
  if (fitAvailable) out.push({ type: "button", id: "fitRuns", label: "Fit runs and tops to cabinets", primary: true });
  // A cabinet on no run: a button to put it on one, here where the eye lands (the Cabinets group may be shut).
  if (loose.length && !faces(room).length) out.push({ type: "note", id: "placeNoWall", text: NO_WALL_TO_PLACE, tone: "info" });
  else if (loose.length) {
    loose.slice(0, 3).forEach((c, k) => out.push({ type: "button", id: `placeIt_${c.id}`, label: placeLabel(bareName(c.name)), primary: k === 0 }));
    if (loose.length > 3) out.push({ type: "note", id: "placeMore", text: placeMore(loose.length - 3), tone: "info" });
  }
  /** @param {Run} r @param {boolean} near */
  const choices = (r, near) => {
    const count = byRun.get(r.id)?.length ?? 0;
    const half = halfOf(room, r.wall);
    const suffix = near ? "Here" : "";
    if (count > (near ? 1 : 0)) out.push({ type: "button", id: `selectRun${suffix}`, label: `Select ${count} cabinet${count === 1 ? "" : "s"} on run ${r.id}` });
    if (half) {
      const all = rowMembers(r, true, byRun).length;
      if (all > count) out.push({ type: "button", id: `selectHalf${suffix}`, label: `Select all ${all} on H${half.half.id} (both sides)` });
    }
  };
  if (besideNow) {
    const here = room.runs.find((r) => byRun.get(r.id)?.some((m) => m.cab.id === besideNow?.id));
    if (here && !(open === "runs" && here.id === editRun)) choices(here, true);
  }
  out.push(...besideSection(besideNow));
  out.push({ type: "checkbox", id: "tips", label: "Tips", value: settings.tipsOn }, help("Tips from kitchen guidelines, woodwork standards and makers; Why? says who. Off: nothing changes.", undefined, "tipsNote"));
  if (planNow) out.push({ type: "image", id: "plan", src: planNow, alt: "The room from above: walls solid, half walls dotted, invisible walls dashed, runs filled", width: 276 });
  const { lines, more } = shown(findings, allLines);
  for (const { f, k } of lines) findingFields(out, f, k);
  if (more) out.push({ type: "button", id: "moreLines", label: allLines ? "Show fewer" : `Show ${more} more` });
  if (settings.tipsOn && hasPlan()) {
    out.push({ type: "note", id: "tipsHead", text: !tipList.length ? "Tips: none for this room." : tipList.length > MOST ? `Tips (first ${MOST} of ${tipList.length})` : "Tips", tone: "info" });
    tipList.slice(0, MOST).forEach((t, k) => out.push(help(t.text, t.more, `tip${k}`), ...(t.corner ? [{ type: "button", id: `tip${k}Corner`, label: "Hang an upper in this corner" }] : [])));
  }

  out.push({ type: "checkbox", id: "snapOn", label: "Snap", value: settings.snapOn }, length("snapNear", "Catch within", settings.snapNear));
  if (hasPlan()) out.push({ type: "select", id: "walls", label: "Walls", value: wallsMode, options: Object.entries(WALLS_WORD).map(([value, label]) => ({ value, label })) });
  out.push(section("room", "1 · Room", roomSummary(), open === "room"));
  if (open === "room") {
    // The painter: one row of kinds, the one painting highlighted (Wall in a new room), its sizes under it.
    const lit = painter ? paintKind : hasPlan() ? null : "wall";
    out.push(...PAINT_KINDS.map(([k, label]) => ({ type: /** @type {const} */ ("button"), id: `paint_${k}`, label, primary: lit === k })));
    out.push({ type: /** @type {const} */ ("button"), id: "pick", label: "Pick", primary: picking });
    const k = paintKind;
    if (k === "wall") out.push(length("wallHeight", "Wall height", room.walls.height), length("thickness", "Wall thickness", room.walls.thickness));
    else if (k === "half") out.push(length("halfHeight", "Half wall height", settings.half.height), length("halfThickness", "Half wall thickness", settings.half.thickness));
    else if (isOpeningKind(k)) {
      if (k === "window") out.push(length("paintSill", "Sill above floor", settings.window.sill));
      out.push(length("paintHead", "Top above floor", settings[k].head));
    }
    out.push(
      help(
        painter ? "Click corners. Pick another kind as you go: the line carries on." : "Pick a kind, then click corners on the floor.",
        "Straight unless you hold Alt. A ring marks each end: the cursor is caught within 4 in. A door, window or walkway in line with a wall is a hole in it; started on a wall already drawn, click its two edges. A walkway with no wall in line is open floor. Half wall: a peninsula's spine, base runs on both faces under one top. An invisible wall has no thickness: the runs' backs meet on it.",
        "paintNote",
      ),
    );
    const walled = wallCount(room.walls) > 0;
    if (room.sketch) out.push({ type: "button", id: "raise", label: "Raise the walls", primary: hasPlan() && !painter });
    else if (hasPlan()) out.push({ type: "button", id: "unraise", label: "Back to the sketch" });
    if (walled && k === "window" && !editWall) out.push({ type: "button", id: "measureWindow", label: "Measure on an existing wall" });
    if (walled && !room.walls.closed && !room.walls.more) out.push({ type: "button", id: "flip", label: "Room on the other side of the walls" });
    if (hasPlan()) out.push({ type: "button", id: "clearRoom", label: "Remove the room" });
    if (walled) {
      const walls = segs(room.walls);
      out.push({ type: "table", id: "wallTable", columns: ["Wall", "Length"], rows: walls.map((g) => [`${wallName(g.i)}`, fmtU(g.len)]), align: ["left", "right"] });
      out.push({ type: "select", id: "editWall", label: "Change wall", value: editWall, options: [{ value: "", label: "—" }, ...walls.map((g) => ({ value: `${g.i}`, label: `Wall ${wallName(g.i)} · ${fmtU(g.len)}` }))] });
      const g = walls.find((x) => `${x.i}` === editWall);
      if (g) {
        out.push({ type: "button", id: "measureWindow", label: `Add window on wall ${wallName(g.i)}` });
        out.push(...diagonalFields(Number(g.i)));
        out.push(length("wallLength", "Length", g.len), { type: "button", id: "deleteWall", label: `Remove wall ${wallName(g.i)}` });
        if (room.walls.more && typeof g.i === "number" && !chainAt(room.walls, g.i).chain.closed) out.push({ type: "button", id: "flip", label: `Room on the other side of wall ${wallName(g.i)}` });
      }
    }
    if (room.halves.length) {
      out.push({ type: "select", id: "editHalf", label: "Change half wall", value: editHalf, options: [{ value: "", label: "—" }, ...room.halves.map((h) => ({ value: `${h.id}`, label: `H${h.id} · ${fmtU(Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]))}${isLine(h) ? " · invisible" : ""}` }))] });
      const h = room.halves.find((x) => `${x.id}` === editHalf);
      if (h) {
        const n = room.runs.filter((r) => halfOf(room, r.wall)?.half.id === h.id).length;
        out.push(length("halfEditLength", "Length", Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1])), length("halfEditHeight", "Height", h.height), length("halfEditThickness", "Thickness", h.thickness), { type: "button", id: "deleteHalf", label: n ? `Remove H${h.id} and its ${n} run${n === 1 ? "" : "s"}` : `Remove H${h.id}` });
      }
    }
  }

  const runRows = room.runs.map((r) => {
    const list = byRun.get(r.id) ?? [];
    return [r.id, KIND_LABEL[r.kind], wallName(r.wall), fmtU(r.to - r.from), `${list.length}`, fmtU(runLeft(room, r, list))];
  });
  out.push(section("runs", "2 · Runs", room.runs.length ? room.runs.map((r) => `${r.id} ${fmtU(r.to - r.from)}`).join(" · ") : "None yet", open === "runs"));
  if (open === "runs") {
    if (room.runs.some(r=>r.kind==="base")) {
      out.push({type:"checkbox",id:"showSpaces",label:"Check gaps and corner support",value:showSpaces});
      if (showSpaces) {
        const rows = spaceRows(baseSpaces(room,byRun),fmtU);
        if (rows.length) out.push({type:"table",id:"spaceRows",columns:["Where","Space","Review"],rows});
        out.push(help(rows.length ? "Check fillers, toe frames and countertop support before cutting." : "No gaps found on occupied base runs.",
          "Wall pairs show distances from the corner to the first base or appliance allowance on each wall. Run gaps are measured from the left as you face the cabinets. These may overlap. Check the neighboring return, access, scribes and slab support on site. No filler size or supported span is assumed.","spaceHelp"));
      }
    }
    const k = settings.runKind;
    out.push({ type: "select", id: "runKind", label: "New run", value: k, options: [{ value: "base", label: "Base" }, { value: "wall", label: "Uppers" }, { value: "tall", label: "Tall" }] });
    out.push(length("runDepth", "Depth of new runs", settings[k].depth), length("runHeight", "Cabinet height", settings[k].height));
    if (k === "wall") out.push(length("runBottom", "Bottom above floor", settings[k].bottom));
    const sides = faces(room);
    const along = sides.find((g) => `${g.i}` === alongKey) ?? sides[0];
    if (along) out.push({ type: "select", id: "alongKey", label: "Wall to fill", value: `${along.i}`, options: sides.map((g) => ({ value: `${g.i}`, label: faceLabel(g) })) }, { type: "button", id: "runAlong", label: `Fill ${faceLabel(along).split(" · ")[0].toLowerCase()} with a run` });
    out.push({ type: "button", id: "drawRun", label: "Draw a run", primary: hasPlan() && !room.runs.length, disabled: !hasPlan() });
    const free = uppersOver(room, room.runs, settings.wall);
    if (free.length) out.push({ type: "button", id: "addUppers", label: `Add uppers over the base runs (${free.map((r) => fmtU(r.to - r.from)).join(", ")})` });
    if (room.runs.length) {
      out.push({ type: "table", id: "runTable", columns: ["Run", "Kind", "Wall", "Length", "Cabs", "Left"], rows: runRows, align: ["left", "left", "right", "right", "right", "right"] });
      out.push({ type: "select", id: "editRun", label: "Change run", value: editRun, options: [{ value: "", label: "—" }, ...room.runs.map((r) => ({ value: r.id, label: `Run ${r.id}` }))] });
      const r = room.runs.find((x) => x.id === editRun);
      if (r) {
        out.push(length("runFrom", "Starts along the wall", r.from), length("runLength", "Length", r.to - r.from), length("runEditDepth", `Depth of run ${r.id}`, r.depth));
        if (uppersOver(room, [r], settings.wall).length) out.push({ type: "button", id: "addUppersOne", label: `Add uppers over run ${r.id}` });
        const count = byRun.get(r.id)?.length ?? 0;
        const preview = r.kind === "base" && !count && room.top.on ? "guide and empty top" : "guide";
        out.push({ type: "button", id: "toggleGuide", label: `${r.cleared ? "Show" : "Hide"} run ${r.id} ${preview}` });
        choices(r, false);
        out.push({ type: "button", id: "deleteRun", label: `Remove run ${r.id} (its cabinets stay, off any run)` });
      }
    }
  }

  out.push(...applianceSection(room, open === "appliances", lastCabs, readHeights(proj)));
  if (open === "appliances") trimControls(out);

  out.push(section("openings", "3 · Doors and windows", room.openings.length ? room.openings.map((o) => `${KIND_LABEL[o.kind]} ${fmtU(o.to - o.from)}`).join(" · ") : "None yet", open === "openings"));
  if (open === "openings" && windowDraft) out.push(...windowFields(windowDraft));
  else if (open === "openings") {
    if (wallCount(room.walls)) out.push({ type: "button", id: "measureWindow", label: "Add window by measurement" });
    const k = settings.openKind;
    out.push({ type: "select", id: "openKind", label: "Kind", value: k, options: [{ value: "door", label: "Door" }, { value: "window", label: "Window" }, { value: "walkway", label: "Walkway" }] });
    if (k === "window") out.push(length("openSill", "Sill above floor", settings.window.sill));
    out.push(length("openHead", "Top above floor", settings[k].head));
    out.push({ type: "button", id: "drawOpening", label: `Mark a ${k}`, disabled: !wallCount(room.walls) });
    if (room.openings.length) {
      out.push({ type: "table", id: "openingTable", columns: ["#", "Kind", "Wall", "Width", "Height"], rows: room.openings.map((o) => [`${o.id}`, KIND_LABEL[o.kind], `${o.wall + 1}`, fmtU(o.to - o.from), o.kind === "window" ? `${fmtU(o.sill)} to ${fmtU(o.head)}` : fmtU(o.head)]), align: ["right", "left", "right", "right", "right"] });
      out.push({ type: "select", id: "editOpening", label: "Change", value: editOpening, options: [{ value: "", label: "—" }, ...room.openings.map((o) => ({ value: `${o.id}`, label: `${KIND_LABEL[o.kind]} ${o.id}` }))] });
      const o = room.openings.find((x) => `${x.id}` === editOpening);
      if (o) {
        if (o.kind === "window") out.push(...windowFields(measureWindow(room, o, fromRight), o));
        else out.push(length("openFrom", "Starts along the wall", o.from), length("openWidth", "Width", o.to - o.from), length("openEditHead", "Top", o.head));
        out.push({ type: "button", id: "deleteOpening", label: `Remove ${KIND_LABEL[o.kind].toLowerCase()} ${o.id}` });
      }
    }
  }

  const placed = [...byRun.values()].flat();
  out.push(section("cabinets", "4 · Cabinets", `${placed.length} placed${loose.length ? `, ${loose.length} not on a run` : ""}`, open === "cabinets"));
  if (open === "cabinets") {
    out.push({ type: "button", id: "place", label: "Place a cabinet", primary: room.runs.length > 0 && loose.length > 0, disabled: !faces(room).length });
    if (placed.length || loose.length)
      out.push({
        type: "table",
        id: "cabinetTable",
        columns: ["Label", "Cabinet", "Width", "Depth"],
        rows: [...placed.map((m) => [m.label, bareName(m.cab.name), fmtU(m.cab.max[0] - m.cab.min[0]), fmtU(m.cab.max[1] - m.cab.min[1])]), ...loose.map((c) => ["—", bareName(c.name), fmtU(c.max[0] - c.min[0]), fmtU(c.max[1] - c.min[1])])],
        align: ["left", "left", "right", "right"],
      });
    for (const o of adds.offers) out.push({ type: "button", id: `add_${o.cab.id}_${o.run.id}`, label: `Add ${bareName(o.cab.name)} to run ${o.run.id}` });
    for (const c of adds.none) if (room.runs.length) out.push({ type: "note", id: `addNone${c.id}`, text: noRoomLine(fmtU(c.max[0] - c.min[0]), bareName(c.name)), tone: "info" });
    if (placed.length) out.push({ type: "button", id: "relabel", label: "Label cabinets" });
    out.push({ type: "note", id: "nestNote", text: "The walls are not cut. Every cabinet is.", tone: "info" });
  }

  const slabsNow = slabsOf(room, lastCabs);
  const slabs = topAreas(slabsNow);
  const say = (/** @type {number} */ m2) => sayArea(m2, metric());
  out.push(section("tops", "5 · Countertops", slabs.lines.length ? say(slabs.total) : room.top.on ? "No countertops yet" : "Off", open === "tops"));
  if (open === "tops") {
    out.push({ type: "checkbox", id: "topOn", label: "Countertops on base runs", value: room.top.on });
    if (room.top.on) out.push(length("topThickness", "Top thickness", room.top.thickness), length("topOverhang", "Overhang past the fronts", room.top.overhang));
    if (room.top.on) {
      out.push({ type: "checkbox", id: "topFill", label: "Fill gaps to the walls", value: !!room.top.fill });
      const missed = room.top.fill ? 0 : topAreas(fillsOf(room, lastCabs, slabsNow)).total;
      if (missed) out.push({ type: "note", id: "topGaps", text: `Gaps at the walls are not counted: ${say(missed)}.`, tone: "warning" });
      edgeControls(out);
    }
    if (slabs.lines.length) {
      const filled = slabs.lines.filter((l) => l.name.startsWith(FILL_NAME)).reduce((s, l) => s + l.area, 0);
      const rows = slabs.lines.filter((l) => !l.name.startsWith(FILL_NAME)).map((l) => [l.name.replace(/^Top /, ""), say(l.area)]);
      out.push({ type: "table", id: "topTable", columns: ["Top", "Area"], rows: [...rows, ...(filled ? [["To the walls", say(filled)]] : []), ["Total", say(slabs.total)]], align: ["left", "right"] });
      out.push(help("A rough area for an estimate: cut-outs for a sink or cooktop are not taken off.", slabs.sum - slabs.total > 1e-6 ? `Where two tops overlap at a corner it counts once: the lines add to ${say(slabs.sum)}, the total is ${say(slabs.total)}.` : undefined, "areaNote"));
      if (filled) out.push(help(`No cabinet is under the ${say(filled)} at the walls: plan cleats there.`, "MSI's quartz installation guide: “Provide perimeter support of full deck.” Ask the fabricator what the stone needs before they measure.", "topCleats"));
      out.push({ type: "number", id: "topWaste", label: "Waste to allow (%)", value: Math.round(estimate.waste * 1000) / 10, unit: "none", min: 0 });
      const price = estimate.price ?? finish?.perSqFt ?? null;
      out.push({ type: "number", id: "topPrice", label: "Installed, $ a sq ft", value: price ?? 0, unit: "none", min: 0 });
      out.push(help(`Stone to allow for: ${say(withWaste(slabs.total, estimate.waste))}.`, "A shop bills the finished area or the stone it uses, and some sell whole slabs only: ask which. The price is final after they measure the cabinets in place.", "topStone"));
      const cost = topCost(slabs.total, estimate.waste, price, estimate.price === null || estimate.price === finish?.perSqFt ? finish?.name : undefined);
      if (cost) out.push(help(cost, `The low figure is the finished area, the high one adds the waste. Sink cut-outs, edges, backsplash and taking out old tops are often extra.${estimate.price === null ? " This price is a listing from a shop near Chicago: type your own shop's." : ""}`, "topCost"));
    }
  }

  lightsBody(out, byRun);
  return out;
}

/** Section 6: the under-cabinet strips, planned (lights.js). @param {any[]} out @param {Map<string, import("./lights.js").Member[]>} byRun */
function lightsBody(out, byRun) {
  const strip = stripOf();
  const skip = lights.skip.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const p = planLights(room, byRun, { strip, driverAt: lights.driverAt, skip });
  const bad = p.lit.filter((l) => l.error).length;
  const summary = !p.lit.length ? "No uppers placed" : `${p.lit.length} length${p.lit.length === 1 ? "" : "s"} · ${p.lit.reduce((w, l) => w + (l.error ? 0 : l.watts), 0).toFixed(0)} W · ${p.drivers.length} driver${p.drivers.length === 1 ? "" : "s"}${bad || p.error ? " · fix" : ""}`;
  out.push(section("lights", "6 · Under-cabinet lights", summary, open === "lights"));
  if (open !== "lights") return;
  out.push({ type: "select", id: "lightStrip", label: "Strip", value: lights.strip, options: [...Object.entries(STRIPS).map(([k, x]) => ({ value: k, label: x.label })), { value: "other", label: "Other: type its numbers" }] });
  if (lights.strip === "other") {
    const o = lights.other;
    out.push(
      { type: "select", id: "lightVolts", label: "Volts", value: `${o.volts}`, options: [5, 12, 24].map((v) => ({ value: `${v}`, label: `${v} V` })) },
      { type: "number", id: "lightW", label: "Watts a metre", value: o.wPerM, unit: "none", min: 0 },
      length("lightCut", "Cut every", o.cutMm / 1000),
      length("lightWidth", "Strip width", o.widthMm / 1000),
      length("lightFeed", "One feed runs", o.feedM),
      length("lightReel", "Reel", o.reelM),
      { type: "checkbox", id: "lightData", label: "Addressable (data wire)", value: o.data },
    );
  }
  const labels = [...byRun.entries()].flatMap(([id, list]) => (typeof room.runs.find((r) => r.id === id)?.wall === "number" ? list.map((m) => m.label) : []));
  out.push({ type: "select", id: "driverAt", label: "Driver in", value: lights.driverAt, options: [{ value: "", label: "— pick a cabinet" }, ...labels.map((l) => ({ value: l, label: l }))] });
  out.push({ type: "text", id: "lightSkip", label: "Leave out", value: lights.skip, placeholder: "B5, C2" });
  if (p.error) out.push({ type: "note", id: "lightErr", text: p.error, tone: "error" });
  if (!p.lit.length) return;
  const wires = (/** @type {import("./lights.js").Lit} */ l) => (l.sections.some((x) => x.gauge) ? l.sections.map((x) => (x.gauge ? `${x.wire.toFixed(1)} m ${x.gauge.awg} AWG` : "—")).join(", ") : "—");
  out.push({
    type: "table",
    id: "lightTable",
    columns: ["Length", "Cabinets", "Strip", "Watts", "Feeds", "Wire"],
    rows: p.lit.map((l) => [l.id, `${l.labels[0]}${l.labels.length > 1 ? `–${l.labels[l.labels.length - 1]}` : ""}`, l.error ? "—" : fmtU(l.strip), l.error ? "—" : `${l.watts.toFixed(1)}`, l.error ? "refused" : `${l.sections.length}${l.parts > 1 ? ` on ${l.parts} drivers` : ""} · ${l.feedEnd === "both" ? "both ends" : `${l.feedEnd} end`}`, l.error ? "—" : wires(l)]),
    align: ["left", "left", "right", "right", "right", "left"],
  });
  p.lit.forEach((l, k) => {
    if (l.error) out.push({ type: "note", id: `lightE${k}`, text: l.error, tone: "error" });
    l.warnings.forEach((w, j) => out.push({ type: "note", id: `lightW${k}_${j}`, text: w, ...(/each on its own driver/.test(w) ? { more: TIED_WHY } : {}), tone: "warning" }));
  });
  if (p.drivers.length) out.push({ type: "note", id: "lightDrivers", text: `${p.drivers.length} × ${strip.volts} V ${p.driverWatts} W Class 2 driver${p.drivers.length > 1 ? "s" : ""}: ${p.drivers.map((d) => `${d.load.toFixed(1)} W (${Math.round((100 * d.load) / d.watts)}%)`).join(", ")}.${p.drivers.length > 1 ? ` Keep them apart: no wire joins two drivers' outputs${strip.data ? ", and each has its own controller" : ""}.` : ""}`, ...(p.drivers.length > 1 ? { more: TIED_WHY } : {}), tone: "info" });
  const gaps = [...new Map(p.lit.map((l) => [l.run, l])).values()].map((l) => `${l.run}: ${l.overCounter == null ? "" : `${fmtU(l.overCounter)} over the counter, `}${fmtU(l.underCeiling)} under the ceiling`);
  out.push({ type: "note", id: "lightGaps", text: gaps.join(" · "), tone: "info" });
  if (p.lit.some((l) => l.laminated)) out.push({ type: "note", id: "lightLam", text: "Glue the laminate under the uppers first. Then fix the channel to it, its screw and wire holes drilled through laminate and bottom.", more: "The heights here are to the face of the laminate.", tone: "info" });
  if (p.buy.length) out.push({ type: "table", id: "lightBuy", columns: ["Buy", "How much"], rows: p.buy.map((b) => [b.item, b.qty]), align: ["left", "right"] });
  out.push({ type: "note", id: "lightHow", text: "Put the power supply in a cabinet you can open, on a lighting circuit.", more: "Not a counter outlet. Use CL2-rated cable in the wall, out just under each cabinet at its feed end.", tone: "info" });
}

// The editor asks before committing. Only touch the room if a cabinet on a run is going.
await model.followDeletes(async (nodes, batch) => {
  if ((await model.document()).context != null) return;
  await load();
  if (groupId == null || nodes.includes(groupId)) return;
  const before = await cabinets();
  const gone = new Set(nodes);
  const { byRun } = membership(room, before);
  const changed = room.runs.filter((r) => byRun.get(r.id)?.some((m) => gone.has(m.cab.id)));
  if (!changed.length) return;
  const left = before.filter((c) => !gone.has(c.id));
  const after = membership(room, left).byRun;
  const sides = new Set(changed.filter((r) => r.kind === "base").map((r) => halfOf(room, r.wall)?.half.id));
  const runs = room.runs.map((r) => {
    const h = halfOf(room, r.wall);
    const emptyOtherSide = h && sides.has(h.half.id) && r.kind === "base" && !after.get(r.id)?.length;
    return !r.cleared && (changed.includes(r) || emptyOtherSide) ? { ...r, cleared: true } : r;
  });
  const next = { ...room, runs };
  const labels = relabel(batch, left, next);
  const stale = topsStale(slabsOf(next, left), (await model.solids()).filter((x) => x.tag === TOPS_TAG));
  const save = stale || runs.some((r, i) => r !== room.runs[i]) ? await stageRoom(batch, next, wallsMode, left) : null;
  return async (/** @type {import("sawhorse").BatchResult} */ result) => {
    await save?.(result);
    const line = refitLine(stale, labels);
    const count = before.length - left.length;
    if (count > 1) await ui.notify(`Removed ${count} cabinets. Run measurements kept for refilling.`);
    else if (line) await ui.notify(line);
  };
});

/** The cabinets as the room last saw them (refit.js): null until the first look at a document. @type {(import("./refit.js").Seen & { name: string | null }) | null} */
let seen = null;

/**
 * After a delete of a cabinet that stood on a run (refit.js says when), fit the room to the cabinets left as one step of its own:
 * the countertops as the cabinets stand now, and the labels by place. Nothing is done when both are right already.
 * @param {{ has(id: number): boolean }} ids every node in the model @returns {Promise<boolean>} whether the model was changed
 */
async function refitAfterDelete(ids) {
  const doc = await model.document();
  const { byRun, loose } = membership(room, lastCabs);
  const on = [...byRun.values()].flat();
  // A document of another name is another document: nothing was deleted from it.
  const before = seen && seen.name === doc.name ? seen : null;
  const now = { name: doc.name, all: lastCabs.map((c) => c.id), onRun: on.map((m) => m.cab.id) };
  seen = now;
  if (groupId == null) return false;
  if (!deletedFromRun(before, now.all, ids, { canRedo: doc.canRedo, inside: doc.context != null })) return false;
  const stale = topsStale(slabsOf(room, lastCabs), (await model.solids()).filter((x) => x.tag === TOPS_TAG));
  // What `relabel` will rename: the step is made only when there is something to put right.
  const labels = on.filter((m) => labelled(m.label, m.cab.name) !== m.cab.name).length + loose.filter((c) => LABEL.test(c.name)).length;
  if (!stale && !labels) return false;
  if (!(await build(room, REFIT_TITLE, (b) => void relabel(b, lastCabs, room), lastCabs))) return false;
  await ui.notify(refitLine(stale, labels));
  return true;
}

/** @type {import("sawhorse").Panel | null} */
let panel = null;
let refreshing = Promise.resolve();
let roomReady = false;
let documentVersion = 0;
/** Every countertop: the runs', the void fillers', and what fills the holes to the walls when the room says so, in that order.
 * @param {Room} r @param {Cab[]} cabs */
const slabsOf = (r, cabs) => {
  const own = tops(r, cabs);
  const all = [...own, ...voids.tops(r, own)];
  return r.top.fill ? [...all, ...fillsOf(r, cabs, all)] : all;
};
/** The last fills worked out, and what for: a redraw asks for the same ones several times. @type {{ r: Room, cabs: Cab[], key: string, fills: ReturnType<typeof wallFills> } | null} */
let lastFills = null;
/** @param {Room} r @param {Cab[]} cabs @param {Parameters<typeof wallFills>[2]} slabs */
function fillsOf(r, cabs, slabs) {
  const key = JSON.stringify([r.walls, r.top, r.openings, slabs]);
  if (lastFills?.r !== r || lastFills.cabs !== cabs || lastFills.key !== key) lastFills = { r, cabs, key, fills: wallFills(r, cabs, slabs, voids.standing()) };
  return lastFills.fills;
}
/** A filler was just made: the countertop goes over it, in a step of its own as after a run is filled. */
async function topFillers() {
  const look = await scan();
  await voids.read(look.odd);
  if (groupId != null && topsStale(slabsOf(room, look.cabs), look.solids.filter((x) => x.tag === TOPS_TAG))) await build(room, "Countertop over the void filler", undefined, look.cabs);
}

/** Read the model again and redraw the panel (one at a time, in order). */
function refresh() {
  refreshing = refreshing
    .then(async () => {
      roomReady = false;
      await syncProject();
      await load();
      const previous = lastCabs;
      const look = await scan();
      let solids;
      ({ cabs: lastCabs, frames: lastFrames, solids } = look);
      // A cabinet deleted from a run: the room fits itself to the ones left, and is read again as it then stands.
      if (await refitAfterDelete(look.ids)) ({ cabs: lastCabs, frames: lastFrames, solids } = await scan());
      // A cabinet made or moved against a wall with no run: the room makes its run, and is read again as it then stands.
      if (await adoptNew(previous, solids)) ({ cabs: lastCabs, frames: lastFrames, solids } = await scan());
      fitAvailable = fitRuns(room, lastCabs) !== room;
      // As the model has it (an undo or the Tags pane may have changed it).
      const walls = solids.filter((x) => x.tag === WALLS_TAG);
      wallsMode = !walls.length || walls.some((x) => x.visible) ? "full" : solids.some((x) => x.tag === LOW_TAG && x.visible) ? "low" : "hidden";
      lastPieces = look.pieces;
      await voids.read(look.odd);
      const odd = look.odd.length ? await oddSelected(look.odd) : null;
      voids.selected(room, lastCabs, odd);
      corner.selected(voids.hung(), odd);
      findings = [...insideFindings(room), ...sketchFindings(room, fmtU), ...voids.findings(room, lastCabs), ...corner.findings(voids.hung(), voids.sure()), ...check(room, lastCabs, fmtU, proj, lastFrames), ...applianceFindings(room, lastCabs, fmtU), ...surveyFindings(room, lastCabs, survey, fmtU, voids.hung().flatMap((f) => { const c = cornerOf(room, f); return c ? [{ name: f.name, spans: backsOn(room, c) }] : []; }))];
      // A run with no cabinet on it says so, with the fill's button (not the run the block at the top is asking about already).
      const asking = fill.shown(room, lastCabs, editRun);
      for (const s of emptySpans(room, lastCabs)) if (s.run !== asking) findings.push({ tone: "info", text: emptyLine(s, fmtU), fill: s });
      // Tips are only a help: one that cannot be worked out must not stop the check from showing.
      tipList = [];
      if (settings.tipsOn)
        try {
          tipList = tips(room, lastCabs, fmtU, proj, { ...settings.wall, metric: metric() });
        } catch (e) {
          console.error("Room layout: the design tips could not be worked out:", e instanceof Error ? e.message : String(e));
        }
      // The tops in the model are as the cabinets stand when the room was last built: say so when they have moved since.
      const slabs = slabsOf(room, lastCabs);
      for (const a of room.appliances ?? []) {
        if (a.counter !== "stop") continue;
        const opening = applianceBox(room, a)?.space;
        if (!opening) continue;
        for (const s of slabs) if (s.z0 < opening.z1 && s.z1 > opening.z0 && overlaps(s.poly, opening.poly, 1e-6)) findings.push({tone:"error", spot:{zone:[s.poly],appliance:a.id}, text:`${s.name} crosses the ${a.name.toLowerCase()} opening. Adjust its edges in Countertops.`});
      }
      if (groupId != null && topsStale(slabs, solids.filter((x) => x.tag === TOPS_TAG))) findings.push({ tone: "info", text: "The countertops do not match the cabinets as they stand now.", fix: { kind: "tops" } });
      const loose = membership(room, lastCabs).loose.filter((c) => isPlain(c.node.transform));
      adds = { offers: [], none: [] };
      for (const c of await addCandidates(loose)) {
        const runs = room.runs.filter((r) => addSpot(room, r, c, lastCabs, lastFrames));
        if (runs.length) adds.offers.push(...runs.map((run) => ({ cab: c, run })));
        else adds.none.push(c);
      }
      fill.sync(room, lastCabs, editRun);
      besideNow = await readBeside();
      if (inspecting) {
        const active=inspecting.issue;
        const index=findings.filter(f=>f.tone==="error").findIndex(f=>f.text===active.text &&
          JSON.stringify([f.spot,f.fix])===JSON.stringify([active.spot,active.fix]));
        inspecting=inspectionAt(index<0 ? inspecting.n : index);
        if (index<0) followIssue=false;
      }
      planNow = await planSrc();
      if (diagonal && review.active) await reviewUpper();
      await panel?.setBody(body());
      roomReady = true;
    })
    .catch((e) => console.error("Room layout: the panel could not be redrawn:", e instanceof Error ? `${e.message}\n${e.stack}` : String(e)));
  return refreshing;
}

/** @param {Room} next @param {string} title */
const rebuild = async (next, title) => {
  const ok = await build(next, title);
  await refresh();
  return ok;
};

/** Turn the open walls wall `i` is in round, so the room is on their other side: asked first when a run goes with it.
 * @param {number} i @param {string} title */
async function turnWalls(i, title) {
  const goes = goesLine(room, i);
  if (goes && !(await ui.confirm({ title: `${title}?`, text: goes, ok: "Turn" }))) return;
  return rebuild(flipWalls(room, i), title);
}

/** Add the appliance beside the selected cabinet as one undo step, then change it in Appliances; a refusal shows under the buttons.
 * @param {"left" | "right"} side @param {boolean} [fit] sized to the gap beside it */
async function pressBeside(side, fit = false) {
  const x = besidePress(room, lastCabs, besideNow, side, (r, c, id, at, kind, width) => beside(r, c, id, at, kind, fmtU, settings, width), fit);
  if ("error" in x) return refresh();
  applianceState.edit = x.edit;
  if (await rebuild(x.room, x.title)) await ui.notify(x.said);
}

/** The Walls control: Full shows the walls' tag, Hidden hides it, Low hides it and builds the stand-ins (in the room's own build, one
 * undo step with the tag change). Full and Hidden of a room with no stand-ins change only the tag. @param {WallsMode} mode */
async function setWalls(mode) {
  if (mode === wallsMode) return;
  const title = `Walls: ${WALLS_WORD[mode]}`;
  const tag = (/** @type {import("sawhorse").Batch} */ b) => b.op({ op: "set_tag_visible", tag: WALLS_TAG, visible: mode === "full" });
  if (groupId != null && (mode === "low" || wallsMode === "low")) await build(room, title, tag, undefined, mode);
  else {
    const b = model.batch(title);
    tag(b);
    try {
      await b.commit();
    } catch (e) {
      await ui.notify(`Walls: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    }
  }
  await refresh();
}

/** A length the panel or the Pick tool asked for: rebuilt, or refused with why (one undo step each). @param {ReturnType<typeof lengthChange>} x */
const applyLength = (x) => ("error" in x ? ui.notify(x.error, { kind: "error" }) : rebuild(x.room, x.title));

/** The depth edit and Add both replace the room group. Flush a pending refit and
 * put the whole add on the same queue, so neither can overwrite the other.
 * @param {string} id */
function addFromPanel(id) {
  const version = documentVersion;
  const { kind, run } = applianceState;
  const picked = applianceRun(room, kind, run);
  const slot = Number(id.slice("appAdd_".length));
  const gap = picked && id !== "appAdd" ? gapsFor(room, lastCabs, kind, picked)[slot] : null;
  if (pending && !filling) {
    clearTimeout(pending);
    pending = null;
    refresh();
  }
  refreshing = refreshing.then(async () => {
    const spaces = picked ? gapsFor(room, lastCabs, kind, picked) : [];
    const changed = id === "appAdd" ? spaces.length > 1 :
      !gap || spaces[slot]?.a !== gap.a || spaces[slot]?.b !== gap.b;
    if (!roomReady || filling || version !== documentVersion || kind !== applianceState.kind ||
        picked !== applianceRun(room, kind, applianceState.run) || changed) {
      await ui.notify("The room changed. Check the run and choose the appliance again.", { kind: "warning" });
      return;
    }
    const x = applianceAction(room, lastCabs, id, readHeights(proj));
    if (x.room) await build(x.room, x.title ?? "Appliance");
    else if (x.error) await ui.notify(x.error, { kind: "error" });
  }).catch(() => ui.notify("Could not add the appliance. Check the room and try again.", { kind: "error" }));
  // Queue the redraw after the write. Awaiting refresh inside the queue would wait on itself.
  return refresh();
}

panel = await ui.registerPanel({
  id: "room",
  body: body(),
  async onChange(id, values) {
    const v = values[id];
    if (id==="inspectFollow" && inspecting) {
      followIssue=v===true;
      return showInspection(inspecting.n);
    }
    if (id==="inspectIssue" && inspecting) {
      const index=Number(v);
      if (Number.isInteger(index) && index>=0 && index<inspecting.errors.length) return showInspection(index);
      return;
    }
    if (id === "room" || id === "runs" || id === "appliances" || id === "openings" || id === "cabinets" || id === "tops" || id === "lights") {
      open = v ? id : null;
      return panel?.setBody(body());
    }
    if (id === "walls") return typeof v === "string" && v in WALLS_WORD ? setWalls(/** @type {WallsMode} */ (v)) : undefined;
    if (id === "showSpaces") {
      showSpaces = v === true;
      return panel?.setBody(body());
    }
    if (id === "tips") {
      settings.tipsOn = v === true;
      await saveSettings();
      return refresh();
    }
    const num = typeof v === "number" && Number.isFinite(v) ? v : null;
    if (id === "editWall") {
      diagonal = null;
      if (corner.about()?.from != null) corner.close();
    }
    if (/^corner[A-Z]/.test(id)) {
      await corner.change(id, v, num);
      return panel?.setBody(body());
    }
    if (diagonal && id.startsWith("diagonal")) {
      const turn = diagonal.turn;
      if (turn && id === "diagonalKit" && (v === "6472" || v === "custom")) {
        turn.model = v;
        if (v === "6472") turn.diameter = KIT;
      } else if (turn && id === "diagonalPivot" && num !== null) turn.pivot = num;
      else if (turn && id === "diagonalRise" && num !== null) turn.rise = num;
      else if (turn?.model === "custom" && id === "diagonalTraySize" && num !== null) turn.diameter = num;
      else if (id === "diagonalOpen") diagonal.open = v === true;
      else if (id === "diagonalShape") {
        if (v === "wrap" && !diagonal.wrap) diagonal.wrap = { reach: diagonal.reach, levels: Array(diagonal.shelves+1).fill("shelf") };
        if (v === "diagonal") delete diagonal.wrap;
      } else if (diagonal.wrap && id.startsWith("diagonalLevel") && isLevel(v)) {
        const i = Number(id.slice("diagonalLevel".length));
        if (Number.isInteger(i) && i >= 0 && i <= diagonal.shelves) diagonal.wrap.levels[i] = v;
        trimStorage(diagonal.wrap);
      } else if (num != null) {
        if (id === "diagonalReturn" && diagonal.wrap) diagonal.wrap.reach = num;
        if (id === "diagonalReach") diagonal.reach = num;
        if (id === "diagonalDepth") diagonal.depth = num;
        if (id === "diagonalHeight") diagonal.height = num;
        if (id === "diagonalBottom") diagonal.bottom = num;
        if (id === "diagonalShelves" && Number.isInteger(num) && num >= 0 && num <= 12) {
          diagonal.shelves = num;
          const w = diagonal.wrap;
          if (w) {
            w.levels = Array.from({ length: num+1 }, (_, i) => w.levels[i] ?? "shelf");
            trimStorage(w);
          }
        }
      }
      if (diagonal.wrap) setStorage(diagonal,diagonal.wrap,id,v);
      setReview(review,id,v);
      await reviewUpper();
      return panel?.setBody(body());
    }
    if (id === "windowWall" && windowDraft && typeof v === "string" && v !== "") {
      windowDraft.wall = Number(v);
      return panel?.setBody(body());
    }
    if (id === "windowCorner") {
      fromRight = v === "right";
      if (windowDraft) windowDraft.right = fromRight;
      return panel?.setBody(body());
    }
    if (id === "sinkBase" && typeof v === "string") {
      sinkBase = v;
      return panel?.setBody(body());
    }
    if (["windowOffset", "windowWidth", "windowHeight", "windowSill"].includes(id) && num != null) {
      const key = id === "windowOffset" ? "offset" : id === "windowWidth" ? "width" : id === "windowHeight" ? "height" : "sill";
      if (windowDraft) {
        windowDraft[key] = num;
        return panel?.setBody(body());
      }
      const o = room.openings.find((x) => String(x.id) === editOpening && x.kind === "window");
      if (!o) return;
      const plan = windowOnWall(room, { ...measureWindow(room, o, fromRight), [key]: num }, o);
      if ("error" in plan) {
        await panel?.setBody(body());
        return ui.notify(plan.error, { kind: "error" });
      }
      return rebuild({ ...room, openings: room.openings.map((x) => x === o ? plan.opening : x) }, `Change window ${o.id}`);
    }
    if (id === "appEdit") trimDraft = null;
    if ((id === "trimLeft" || id === "trimRight") && num != null && num >= 0) {
      const a = room.appliances?.find((x) => x.id === applianceState.edit);
      if (!a) return;
      const t = trimDraft?.id === a.id ? trimDraft : a.trim;
      trimDraft = { id:a.id, left:t?.left ?? 0, right:t?.right ?? 0, [id === "trimLeft" ? "left" : "right"]:num };
      return panel?.setBody(body());
    }
    if (id.startsWith("bar")) {
      const [key, which] = id.split("_");
      const h = room.halves.find((x) => x.id === Number(which));
      if (!h) return;
      let bar = h.bar;
      let top = room.top;
      if (key === "barSide") {
        bar = v === "a" || v === "b" ? { past: 12*IN, ...bar, side: v } : undefined;
      } else if (bar && key === "barPreset") {
        if (v === "12" || v === "15") top = { ...top, thickness: .03 };
        if (v === "keep") top = { ...top, thickness: 1.5*IN };
        if (!v) return panel?.setBody(body());
        bar = { side: bar.side, past: (v === "15" ? 15 : 12)*IN, ...(v === "raised" ? {raised:42*IN} : {}) };
      } else if (bar && num != null && num >= 0) {
        bar = key === "barHeight" ? { ...bar, raised:num } : { ...bar, past:num };
      }
      const next = { ...room, top, halves: room.halves.map((x) => x === h ? { ...x, bar } : x) };
      if (bar?.raised != null && !barMeasure(next, lastCabs, `h${h.id}${bar.side}`)) return ui.notify("Raise the bar above the worktop or choose a continuous row.", {kind:"warning"});
      return rebuild(next, "Change peninsula bar");
    }
    if (id === "edgeRun") {
      edgeRun = String(v);
      return panel?.setBody(body());
    }
    if (id.startsWith("edge") && num != null && num >= 0) {
      const row = room.runs.find((r) => r.id === edgeRun);
      if (!row) return;
      const edge = { front:room.top.overhang, left:0, right:0, ...row.edge, [id === "edgeLeft" ? "left" : id === "edgeRight" ? "right" : "front"]: num };
      return rebuild(withRun(room, { ...row, edge }), "Change countertop edge");
    }
    if (/^void[A-Z]/.test(id)) {
      voids.change(id, v, num);
      return panel?.setBody(body());
    }
    if (id === "besideKind") {
      besidePick(besideNow, v);
      return panel?.setBody(body());
    }
    if (/^app[A-Z]/.test(id)) {
      const x = applianceChange(room, lastCabs, id, v, num);
      if (x.room) return rebuildAppliance(x.room, x.title ?? "Change appliance");
      if (x.error) await ui.notify(x.error, { kind: "error" });
      return panel?.setBody(body());
    }
    if (id.startsWith("light") || id === "driverAt") {
      if (id === "lightStrip" && typeof v === "string") lights.strip = v;
      else if (id === "lightVolts" && typeof v === "string") lights.other.volts = Number(v);
      else if (id === "lightW" && num != null && num >= 0) lights.other.wPerM = num;
      else if (id === "lightCut" && num != null && num >= 0) lights.other.cutMm = Math.round(num * 1e6) / 1e3;
      else if (id === "lightWidth" && num != null && num >= 0) lights.other.widthMm = Math.round(num * 1e6) / 1e3;
      else if (id === "lightFeed" && num != null && num >= 0) lights.other.feedM = num;
      else if (id === "lightReel" && num != null && num > 0) lights.other.reelM = num;
      else if (id === "lightData" && typeof v === "boolean") lights.other.data = v;
      else if (id === "driverAt" && typeof v === "string") lights.driverAt = v;
      else if (id === "lightSkip" && typeof v === "string") lights.skip = v;
      await saveLights();
      return panel?.setBody(body());
    }
    if (id === "wallHeight" && num && num > 0) {
      settings.wallHeight = num;
      await saveSettings();
      if (wallCount(room.walls)) return rebuild({ ...room, walls: { ...room.walls, height: num } }, "Wall height");
      room.walls.height = num;
    } else if (id === "thickness" && num && num > 0) {
      settings.thickness = num;
      await saveSettings();
      if (wallCount(room.walls)) return rebuild({ ...room, walls: { ...room.walls, thickness: num } }, "Wall thickness");
      room.walls.thickness = num;
    } else if ((id === "halfHeight" || id === "halfThickness") && num && num > 0) {
      settings.half[id === "halfHeight" ? "height" : "thickness"] = num;
      await saveSettings();
    } else if (id === "snapOn" && typeof v === "boolean") {
      settings.snapOn = v;
      await saveSettings();
    } else if (id === "snapNear" && num != null && num > 0) {
      settings.snapNear = num;
      await saveSettings();
    } else if (id === "alongKey" && typeof v === "string") alongKey = v;
    else if (id === "editWall" && typeof v === "string") editWall = v;
    else if (id === "wallLength" && num && num > 0) {
      const p = pickFrom(room, editWall, "");
      return p ? applyLength(lengthChange(room, p, num, fmtU)) : undefined;
    } else if (id === "editHalf" && typeof v === "string") editHalf = v;
    else if (id === "halfEditLength" && num != null && num > 0) {
      const p = pickFrom(room, "", editHalf);
      return p ? applyLength(lengthChange(room, p, num, fmtU)) : undefined;
    } else if ((id === "halfEditHeight" || id === "halfEditThickness") && num != null && (id === "halfEditThickness" ? num >= 0 : num > 0)) {
      const h = room.halves.find((x) => `${x.id}` === editHalf);
      if (!h) return;
      const next = { ...h, height: id === "halfEditHeight" ? num : h.height, thickness: id === "halfEditThickness" ? num : h.thickness };
      return rebuild({ ...room, halves: room.halves.map((x) => (x.id === h.id ? next : x)) }, `Change half wall H${h.id}`);
    } else if (id === "topOn" && typeof v === "boolean") return rebuild({ ...room, top: { ...room.top, on: v, ...(v ? { fill: room.top.fill ?? true } : {}) } }, v ? "Countertops on" : "Countertops off");
    else if (id === "topFill" && typeof v === "boolean") return rebuild({ ...room, top: { ...room.top, fill: v } }, v ? "Countertops to the walls" : "Countertops stop at the cabinets");
    else if ((id === "topWaste" || id === "topPrice") && num != null && num >= 0) {
      estimate = readEstimate({ ...estimate, ...(id === "topWaste" ? { waste: Math.min(num, 100) / 100 } : { price: num }) });
      await saveEstimate();
      return panel?.setBody(body());
    }
    else if ((id === "topThickness" || id === "topOverhang") && num != null && (id === "topOverhang" ? num >= 0 : num > 0)) return rebuild({ ...room, top: { ...room.top, [id === "topThickness" ? "thickness" : "overhang"]: num } }, id === "topThickness" ? "Top thickness" : "Top overhang");
    else if (id === "runKind" && typeof v === "string" && (v === "base" || v === "wall" || v === "tall")) {
      settings.runKind = v;
      await saveSettings();
    } else if ((id === "runDepth" || id === "runHeight" || id === "runBottom") && num != null && (id === "runBottom" ? num >= 0 : num > 0)) {
      const key = id === "runDepth" ? "depth" : id === "runHeight" ? "height" : "bottom";
      settings[settings.runKind][key] = num;
      await saveSettings();
    } else if (id === "openKind" && (v === "door" || v === "window" || v === "walkway")) {
      settings.openKind = v;
      await saveSettings();
    } else if ((id === "paintSill" || id === "paintHead") && num != null && isOpeningKind(paintKind)) {
      if (id === "paintSill") settings.window.sill = num;
      else settings[paintKind].head = num;
      await saveSettings();
    } else if ((id === "openSill" || id === "openHead") && num != null) {
      if (id === "openSill") settings.window.sill = num;
      else settings[settings.openKind].head = num;
      await saveSettings();
    } else if (id === "editRun" && typeof v === "string") editRun = v;
    else if (id === "editOpening" && typeof v === "string") {
      editOpening = v;
      sinkBase = "";
    } else if ((id === "runFrom" || id === "runLength" || id === "runEditDepth") && num != null) {
      const r = room.runs.find((x) => x.id === editRun);
      if (!r) return;
      const len = face(room, r.wall).len;
      let next = { ...r };
      if (id === "runFrom") next = { ...r, from: num, to: num + (r.to - r.from) };
      else if (id === "runLength") next = { ...r, to: r.from + num };
      else next = { ...r, depth: num };
      if (!(next.depth > 0)) return ui.notify(`Run ${r.id}'s depth must be more than 0.`, { kind: "error" });
      if (next.from < -TOL || next.to > len + TOL || next.to - next.from <= TOL) return ui.notify(`Run ${r.id} must stay on wall ${wallName(r.wall)} (${fmtU(len)} long).`, { kind: "error" });
      return rebuild({ ...room, runs: room.runs.map((x) => (x.id === r.id ? next : x)) }, `Change run ${r.id}`);
    } else if ((id === "openFrom" || id === "openWidth" || id === "openEditHead") && num != null) {
      const o = room.openings.find((x) => `${x.id}` === editOpening);
      if (!o) return;
      const len = seg(room.walls, o.wall).len;
      let next = { ...o };
      if (id === "openFrom") next = { ...o, from: num, to: num + (o.to - o.from) };
      else if (id === "openWidth") next = { ...o, to: o.from + num };
      else next = { ...o, head: num };
      if (next.from < -TOL || next.to > len + TOL || next.to - next.from <= TOL || next.head <= next.sill || next.head > room.walls.height + TOL) return ui.notify(`That ${o.kind} would not fit on wall ${o.wall + 1}.`, { kind: "error" });
      return rebuild({ ...room, openings: room.openings.map((x) => (x.id === o.id ? next : x)) }, `Change ${o.kind} ${o.id}`);
    }
    return panel?.setBody(body());
  },
  async onAction(id) {
    if (id==="inspectStart") return showInspection(0);
    if (id==="inspectBack") return showInspection(null);
    if (id==="inspectNext" && inspecting) return showInspection((inspecting.n+1)%inspecting.errors.length);
    if (inspecting && (id==="inspectOpening" || id==="inspectRun")) {
      const spot=inspecting.issue.spot;
      if (id==="inspectOpening" && spot?.openings?.length===1 && !windowDraft) {
        open="openings";
        editOpening=String(spot.openings[0]);
        sinkBase="";
      } else if (id==="inspectRun" && spot?.runs?.length===1) {
        open="runs";
        editRun=spot.runs[0];
      }
      return showInspection(null);
    }
    if (id === "diagonalLeft" || id === "diagonalRight" || id === "turnLeft" || id === "turnRight") {
      const wall = Number(editWall), right = id.endsWith("Right");
      const at = cornerAt(room.walls, wall, right);
      if (!at || !editWall) return;
      const other = at.other;
      const base = id.startsWith("turn");
      const current = existingCorner(wall, other,base);
      if (!base && (!current || current.cut)) {
        diagonal = null;
        voids.close();
        const cut = voids.hung().find((f) => { const c = cornerOf(room, f); return c && sameCorner(c, { wall, other }); });
        if (cut) return model.select([{ kind: "instance", id: cut.id }]);
        const no = corner.start({ wall, other, right }, { wall });
        if (no) await ui.notify(no, { kind: "warning" });
        return panel?.setBody(body());
      }
      corner.close();
      review=newReview();
      reviewed=[];
      revision++;
      diagonal = { reach: metric() ? 0.6 : 24 * IN, shelves: 2, open: false,
        ...settings.wall, ...current, wall, other, right };
      if (base && !current) {
        const bottom = metric() ? .09 : 3.5*IN;
        const reach = metric() ? .90 : 36*IN;
        diagonal = { wall,other,right,bottom,reach,shelves:1,open:true,depth:settings.base.depth,
          height:settings.base.height-bottom,wrap:{reach,levels:["susan","susan"],stock:metric() ? .018 : .75*IN},
          turn:{model:"6472",diameter:KIT,pivot:reach/2,rise:metric() ? .36 : 14*IN} };
      }
      if (current?.turn) diagonal.turn = {...current.turn};
      if (current?.wrap) {
        const swap = wall !== current.wall;
        diagonal.reach = swap ? current.wrap.reach : current.reach;
        diagonal.wrap = { ...copyWrap(current.wrap,swap), reach: swap ? current.reach : current.wrap.reach };
      }
      return panel?.setBody(body());
    }
    if (id === "diagonalCut" && diagonal) {
      const like = diagonal;
      diagonal = null;
      corner.start(like, { wall: like.wall, like });
      return panel?.setBody(body());
    }
    if (id === "diagonalCancel") {
      diagonal = null;
      return panel?.setBody(body());
    }
    if ((id === "diagonalApply" || id === "diagonalRemove") && diagonal && String(diagonal.wall) === editWall) {
      const c = diagonal;
      const remove = id === "diagonalRemove";
      const next = cornerRoom(c, remove);
      const problem = !remove && cornerProblem(next, c, await cabinets());
      if (problem) return ui.notify(problem, { kind: "warning" });
      if (await build(next, (remove ? "Remove " : "Place ") + (c.turn ? "Lazy Susan base" : "corner upper"))) diagonal = null;
      return refresh();
    }
    if (id === "moreLines") {
      allLines = !allLines;
      return panel?.setBody(body());
    }
    if (id === "fitRuns") {
      const cabs = await cabinets();
      const next = fitRuns(room, cabs);
      if (next !== room) await build(next, "Fit runs and tops to cabinets", (b) => void relabel(b, cabs, next), cabs);
      return refresh();
    }
    if (/^void[A-Z]/.test(id)) return voids.press(id);
    const told = /^tip(\d+)Corner$/.exec(id);
    const there = told ? tipList[Number(told[1])]?.corner : id === "cornerOver" ? overhead : null;
    if (there) {
      voids.close();
      const no = corner.start(there);
      if (no) await ui.notify(no, { kind: "warning" });
      return panel?.setBody(body());
    }
    if (/^corner[A-Z]/.test(id)) return corner.press(id);
    const fix = /^fix(\d+)$/.exec(id);
    if (fix) {
      if (inspecting) {
        const issue=inspecting.issue;
        await showInspection(null);
        if (findings[Number(fix[1])]!==issue) return;
      }
      const f = findings[Number(fix[1])]?.fix;
      if (f?.kind === "void" && f.cab != null) await voids.refit(room, await cabinets(), f.cab);
      else if (f?.kind === "corner" && f.cab != null) await corner.refit(voids.hung(), f.cab);
      // Its hinge side is the Cabinet generator's: selected, its button to turn the door is there.
      else if (f?.kind === "hinge" && f.cab != null) await model.select([{ kind: "instance", id: f.cab }]);
      else if (f?.kind === "picks" && f.picks) await model.select(f.picks);
      else if (f?.kind === "corners") await build(keepCorners(room, voids.hung().flatMap((x) => cornerOf(room, x) ?? [])), f.what ?? "Fit the room to the corner upper");
      else if (f?.kind === "pack" && f.run) await packRun(f.run);
      else if (f?.kind === "shorten" && f.run) await shortenRun(f.run);
      else if (f?.kind === "relabel") await relabelAll();
      else if (f?.kind === "place" && f.cab != null) return placeCabinet(f.cab);
      else if (f?.kind === "change" && f.run) {
        open = "runs";
        editRun = f.run;
      }
      else if (f?.kind === "run" && f.wall != null && f.cabs) await makeRunFor(f.wall, f.cabs);
      else if (f?.kind === "runs") await adoptLoose();
      else if (f?.kind === "tops") await build(room, "Fit the countertops to the cabinets");
      else if (f?.kind === "floor" && f.cab != null) await putOnFloor(f.cab);
      else if (f?.kind === "hang" && f.cab != null && f.to != null) await hangUpper(f.cab, f.to);
      else if (f?.kind === "tall" && f.cab != null) await putOnTallRun(f.cab);
      else if (f?.kind === "depth" && f.run && f.to) {
        const to = f.to;
        if (await rebuild({ ...room, runs: room.runs.map((r) => (r.id === f.run ? { ...r, depth: to } : r)) }, `Run ${f.run} depth`)) await ui.notify(`Run ${f.run} is ${fmtU(to)} deep now.`);
      }
      else if (f?.kind === "turn" && typeof f.wall === "number") return turnWalls(f.wall, "Put the room inside its walls");
      else if (f?.kind === "close") {
        const c = closeGap(room);
        if ("error" in c) await ui.notify(c.error, { kind: "error" });
        else await build(c.room, "Close the room");
      } else if (f?.kind === "heights") {
        const h = readHeights(proj);
        if (h) await build(snapRuns(room, h), "Set runs and top to the project's heights");
      } else if (f?.kind === "lower" && f.half != null && f.to) {
        const to = f.to;
        await build({ ...room, halves: room.halves.map((h) => (h.id === f.half ? { ...h, height: to } : h)) }, `Lower half wall H${f.half}`);
      }
      return refresh();
    }
    if (id.startsWith("paint_")) {
      const k = id.slice(6);
      if (!isPaintKind(k)) return;
      // While painting, only the kind changes: the line goes on.
      if (painter) {
        await setPaintKind(k);
        return panel?.setBody(body());
      }
      askedKind = k;
      return ui.activateTool(room.sketch || !hasPlan() ? "sketch" : "walls");
    }
    if (id === "raise" || id === "unraise") {
      const { sketch: _, ...rest } = room;
      await rebuild(id === "raise" ? rest : { ...rest, sketch: true }, id === "raise" ? "Raise the walls" : "Back to the sketch");
      return;
    }
    if (id === "drawRun") return ui.activateTool("run");
    if (id === "pick") return ui.activateTool("pick");
    if (id === "besideLeft" || id === "besideRight") return pressBeside(id === "besideLeft" ? "left" : "right");
    if (id === "besideFit_left" || id === "besideFit_right") return pressBeside(id === "besideFit_left" ? "left" : "right", true);
    if (id === "trimPair") {
      trimDraft = {id:applianceState.edit,left:IN,right:IN};
      return panel?.setBody(body());
    }
    if ((id === "trimApply" || id === "trimSelect") && trimDraft?.id === applianceState.edit) {
      const {cabs,frames} = await scan();
      const plan = reserveTrim(room,cabs,trimDraft.id,trimDraft.left,trimDraft.right,fmtU,frames);
      if (id === "trimSelect") {
        if ("target" in plan && plan.target != null) await model.select([{ kind: "instance", id: plan.target }]);
        return ui.notify("Open Cabinet → Size to change the width, then return to Appliances.");
      }
      if ("error" in plan) return ui.notify(plan.error,{kind:"warning"});
      if (await build(plan.room, "Reserve dishwasher trim", (b) => {
        const nodes = [...plan.ids,...plan.supports].map((node) => ({node}));
        if (nodes.length) b.transform(nodes,/** @type {import("sawhorse").Transform} */ ({...IDENTITY, translation:plan.translation}));
        relabel(b,plan.after,plan.room);
      },plan.after)) trimDraft = null;
      return refresh();
    }
    if (id === "edgeReset") return rebuild({ ...room, runs:room.runs.map((r) => r.id === edgeRun ? { ...r, edge:undefined } : r) }, "Reset countertop edge");
    const inspect = /^inspectAppliance_(\d+)$/.exec(id);
    if (inspect) {
      const a = await applianceOf({ kind: "solid", id: Number(inspect[1]) });
      open = "appliances";
      trimDraft = null;
      applianceChange(room, lastCabs, "appEdit", a ? String(a.id) : "", null);
      if (!a) await ui.notify("Choose the appliance by run in Edit appliance.", { kind: "warning" });
      return panel?.setBody(body());
    }
    const upper = /^appUpper_(\d+)$/.exec(id);
    if (upper) {
      const run = room.runs.find(r => r.over === applianceState.edit);
      const member = run && membership(room, await cabinets()).byRun.get(run.id)?.find(m => m.cab.id === Number(upper[1]));
      if (member) return model.select([{ kind: "instance", id: member.cab.id }]);
      return refresh();
    }
    if (id === "appPlace") return carryAppliance({ kind: applianceState.kind });
    if (id === "appMove") {
      const a = (room.appliances ?? []).find((x) => x.id === applianceState.edit);
      return a ? carryAppliance({ kind: a.kind, id: a.id }) : refresh();
    }
    if (/^appAdd(_\d+)?$/.test(id)) return addFromPanel(id);
    if (/^app(Over|Remove|Samsung|Handle|HoodStart|HoodBespoke|HoodUnder|HoodChimney|HoodFewer|HoodApply|HoodCancel|HoodRemove)$/.test(id)) {
      const x = applianceAction(room, lastCabs, id, readHeights(proj));
      if (x.room && id==="appSamsung") return rebuildAppliance(x.room,x.title ?? "Samsung appliance");
      if (x.room) return rebuild(x.room, x.title ?? "Appliance");
      if (x.error) await ui.notify(x.error, { kind: "error" });
      return refresh();
    }
    if (id === "runAlong") {
      const sides = faces(room);
      const g = sides.find((x) => `${x.i}` === alongKey) ?? sides[0];
      if (!g) return;
      const k = settings.runKind;
      const { runs, why } = runsAlong(room, g.i, k, settings[k]);
      if (!runs.length) return ui.notify(`${faceLabel(g)}: ${why}`, { kind: "error" });
      editRun = "";
      if (runs.length === 1) fill.drawn(runs[0].id);
      if (await rebuild({ ...room, runs: [...room.runs, ...runs] }, `Run ${runs.map((r) => r.id).join(", ")}`)) await ui.notify(`Run ${runs.map((r) => `${r.id} ${fmtU(r.to - r.from)}`).join(", ")} on ${faceLabel(g).split(" · ")[0].toLowerCase()}. ${afterRun(runs.length > 1)}`);
      return;
    }
    if (id === "measureWindow") {
      // Shop starting measurements. The sill still needs checking on site.
      const wall = segs(room.walls).find((w) => String(w.i) === editWall);
      windowDraft = { wall: wall ? Number(wall.i) : wallCount(room.walls) === 1 ? 0 : -1, right: fromRight,
        offset: 44 * IN, width: 46 * IN, height: 46 * IN, sill: d0.window.sill };
      open = "openings";
      return panel?.setBody(body());
    }
    if (id === "cancelWindow") {
      windowDraft = null;
      return panel?.setBody(body());
    }
    if (id === "addWindow" && windowDraft) {
      const plan = windowOnWall(room, windowDraft);
      if ("error" in plan) return ui.notify(plan.error, { kind: "error" });
      if (await build({ ...room, openings: [...room.openings, plan.opening] }, "Place window")) {
        editOpening = String(plan.opening.id);
        windowDraft = null;
        sinkBase = "";
      }
      return refresh();
    }
    if (id === "centerSink") {
      const { cabs, frames } = await scan();
      const cab = cabs.find((c) => String(c.id) === sinkBase && isPlain(c.node.transform));
      const o = room.openings.find((x) => String(x.id) === editOpening && x.kind === "window");
      if (!o || !cab) return refresh();
      const target = underWindow(room, o, cab, cabs, frames);
      if ("error" in target) return ui.notify(target.error, { kind: "error" });
      return drop(cab, target.spot, cabs);
    }
    if (id === "drawOpening") return ui.activateTool("opening");
    if (id === "addUppers" || id === "addUppersOne") return addUppers(id === "addUppers" ? room.runs : room.runs.filter((r) => r.id === editRun));
    if (id === "deleteHalf") {
      const h = room.halves.find((x) => `${x.id}` === editHalf);
      if (!h) return;
      editHalf = "";
      return rebuild({ ...room, halves: room.halves.filter((x) => x.id !== h.id), runs: room.runs.filter((r) => halfOf(room, r.wall)?.half.id !== h.id) }, `Remove half wall H${h.id}`);
    }
    if (id === "place") return ui.activateTool("place");
    if (id.startsWith("fillRun_")) {
      if (filling) return;
      filling = true;
      try {
        return await fill.press(id, room, await cabinets(), editRun, { frames: lastFrames, ladder: !!proj && typeof proj === "object" && /** @type {{ base?: unknown }} */ (proj).base === "frame" });
      } finally {
        filling = false;
        if (owed) later();
      }
    }
    const gapOf = /^gap(\d+)$/.exec(id);
    if (gapOf) {
      // The same question as for an empty run, for this free space: it is asked at the top of the panel.
      const g = findings[Number(gapOf[1])]?.fill;
      // The whole of an empty run is asked for as a run just drawn is; free space on a run by where it is.
      editRun = "";
      if (g?.where) fill.gap(g.run, g.a, g.b, g.where);
      else if (g) fill.drawn(g.run);
      return refresh();
    }
    const placeIt = /^placeIt_(\d+)$/.exec(id);
    if (placeIt) return placeCabinet(Number(placeIt[1]));
    const add = /^add_(\d+)_([A-Z]{1,2})$/.exec(id);
    if (add) return addToRun(Number(add[1]), add[2]).then(refresh);
    if (id === "relabel") return relabelAll().then(refresh);
    if (id === "flip") {
      // With the walls in one piece there is nothing to pick: the piece turns. In several, the picked wall says which.
      const i = editWall === "" ? (room.walls.more ? -1 : 0) : Number(editWall);
      if (i < 0 || i >= wallCount(room.walls)) return void (await ui.notify(PICK_WALL, { kind: "warning" }));
      return turnWalls(i, room.walls.more ? `Room on the other side of wall ${wallName(i)}` : "Room on the other side of the walls");
    }
    if (id === "deleteWall") {
      const i = editWall === "" ? -1 : Number(editWall);
      if (i < 0 || i >= wallCount(room.walls)) return void (await ui.notify(PICK_WALL, { kind: "warning" }));
      const goes = goesLine(room, i, true);
      if (goes && !(await ui.confirm({ title: `Remove wall ${wallName(i)}?`, text: goes, ok: "Remove" }))) return;
      editWall = "";
      return rebuild(removeWall(room, i), `Remove wall ${wallName(i)}`);
    }
    if (id === "clearRoom") {
      if (!(await ui.confirm({ title: "Remove the room?", text: removeRoomLine(room), ok: "Remove" }))) return;
      return rebuild({ ...emptyRoom(metric()), walls: { ...emptyRoom(metric()).walls, thickness: room.walls.thickness, height: room.walls.height }, top: room.top }, "Remove the room");
    }
    if (id === "toggleGuide") {
      const runs = room.runs.map((r) => r.id === editRun ? { ...r, cleared: !r.cleared } : r);
      return rebuild({ ...room, runs }, `Toggle run ${editRun} guide`);
    }
    if (/^select(Run|Half)(Here)?$/.test(id)) {
      const { byRun } = membership(room, await cabinets());
      const run = room.runs.find((x) => id.endsWith("Here") ? byRun.get(x.id)?.some((m) => m.cab.id === besideNow?.id) : x.id === editRun);
      if (!run || (await model.document()).context != null) return ui.notify("Leave the open group and choose the run again.");
      const items = rowMembers(run, id.startsWith("selectHalf"), byRun);
      if (!items.length) return ui.notify("No cabinets on this run.");
      await model.select(items.map((m) => ({ kind: "instance", id: m.cab.id })));
      return ui.notify(`${items.length} cabinet${items.length === 1 ? "" : "s"} selected. Press Delete to clear them and keep the measurements.`);
    }
    if (id === "deleteRun") {
      const runs = room.runs.filter((r) => r.id !== editRun);
      const gone = editRun;
      editRun = "";
      return rebuild({ ...room, runs }, `Remove run ${gone}`);
    }
    if (id === "deleteOpening") {
      const openings = room.openings.filter((o) => `${o.id}` !== editOpening);
      editOpening = "";
      return rebuild({ ...room, openings }, "Remove an opening");
    }
  },
});

// --- Tools: shared ----------------------------------------------------------------------

/** A tool whose handlers say what went wrong in the status line instead of failing silently.
 * @param {import("sawhorse").ToolSpec} spec @returns {import("sawhorse").ToolSpec} */
function guarded(spec) {
  /** @param {((...a: any[]) => unknown) | undefined} f */
  const wrap = (f) =>
    f &&
    (async (/** @type {any[]} */ ...a) => {
      try {
        return await f(...a);
      } catch (e) {
        await ui.notify(`Something went wrong: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
      }
    });
  return { ...spec, onActivate: wrap(spec.onActivate), onEvent: wrap(spec.onEvent), onValue: wrap(spec.onValue), onCancel: wrap(spec.onCancel) };
}

/** @type {import("sawhorse").Plane} */
const FLOOR = { origin: [0, 0, 0], normal: [0, 0, 1] };

/** Where the cursor is on the floor: the snap when it is on the floor, else (walls not shown) the foot of a wall the eye ray
 * meets first, else the eye ray down to the floor. @param {import("sawhorse").ToolEvent} e @returns {V2 | null} */
function floorPoint(e) {
  if (e.snap && Math.abs(e.snap.point[2]) < 1e-6) return [e.snap.point[0], e.snap.point[1]];
  if (wallsMode !== "full") {
    const w = wallUnderRay(room, e.ray, aimHeight(metric()));
    if (w) return w;
  }
  const { origin, dir } = e.ray;
  if (Math.abs(dir[2]) > 1e-9) {
    const t = -origin[2] / dir[2];
    if (t > 0) return [origin[0] + dir[0] * t, origin[1] + dir[1] * t];
  }
  // On a wall's face: straight down from the snap.
  return e.snap ? [e.snap.point[0], e.snap.point[1]] : null;
}
/** @param {V2} p @param {number} [z] @returns {V3} */
const v3 = (p, z = 0) => [p[0], p[1], z];
const lift = 2 * MARK;

/** A line on the floor along each wall face, worked out once per room: drawn while the walls are not, so there is a wall to aim at. @type {WeakMap<object, any[]>} */
const wallLineCache = new WeakMap();
function wallLines() {
  let c = wallLineCache.get(room);
  if (!c) {
    c = faceLines(room).map(([a, b]) => ({ kind: "segments", points: [v3(a, lift), v3(b, lift)], color: "muted", width: 2 }));
    wallLineCache.set(room, c);
  }
  return c;
}

/** The room's runs and openings, drawn and named, for a tool's picture; with the walls not shown, a line on the floor for each wall face. */
function roomPicture() {
  /** @type {any[]} */
  const overlay = wallsMode === "full" ? [] : [...wallLines()];
  /** @type {{ at: V3, text: string }[]} */
  const labels = [];
  for (const r of room.runs) {
    const z = r.kind === "wall" ? r.bottom : lift;
    const rect = runRect(room, r);
    overlay.push({ kind: "loop", points: rect.map((p) => v3(p, z)), color: "muted", width: 1 });
    const mid = at(face(room, r.wall), (r.from + r.to) / 2, r.depth / 2);
    labels.push({ at: v3(mid, z), text: `${r.id} · ${fmtU(r.to - r.from)}` });
  }
  return { overlay, labels };
}

const reach = () => 12 * IN;
/** How near a wall, an end or a neighbour catches: the panel's Catch within, 0 with Snap off. */
const near = () => nearOf(settings);
/** The grid a point rounds to: the room's step, none with Snap off. */
const grid = () => gridOf(settings);
/** How near a wall a click on it is: not a snap, so Snap off leaves it alone. */
const touch = () => (metric() ? 50 * 0.001 : 2 * IN);

// --- The pen: where a wall's corner goes ---------------------------------------------------

/** Where the eye ray meets the floor. The app's snaps are not used: in a sketch they are the corners of the marks, an
 * inch to one side of the line. @param {import("sawhorse").ToolEvent} e @returns {V2 | null} */
function rayFloor(e) {
  const { origin, dir } = e.ray;
  if (Math.abs(dir[2]) < 1e-9) return null;
  const t = -origin[2] / dir[2];
  return t > 0 ? [origin[0] + dir[0] * t, origin[1] + dir[1] * t] : null;
}
/** Every corner and end drawn, and every wall's face, worked out once per room. @type {WeakMap<object, { ends: V2[], faces: [V2, V2][] }>} */
const penCache = new WeakMap();
function penTargets() {
  let c = penCache.get(room);
  if (!c) {
    c = { ends: [...chainsOf(room.walls).flatMap((x) => x.pts), ...room.halves.flatMap((h) => [h.a, h.b])], faces: faces(room).map((g) => /** @type {[V2, V2]} */ ([g.a, g.b])) };
    penCache.set(room, c);
  }
  return c;
}
/** The pen's point for an event: straight from `from` (square to `prev`), caught by an end, lined up, on a face. Alt: any angle.
 * @param {import("sawhorse").ToolEvent} e @param {V2 | null} from @param {V2 | null} prev @param {V2[]} drawing corners of what is being drawn
 * @returns {import("./pen.js").Pen | null} */
function penAt(e, from, prev, drawing) {
  const p = rayFloor(e);
  if (!p) return null;
  const t = penTargets();
  return penPoint(p, { from, ends: drawing.length ? [...t.ends, ...drawing] : t.ends, faces: t.faces, prev, step: grid(), free: e.alt, catchEnd: metric() ? 0.1 : CATCH_END_IN * IN, catchLine: near() });
}
/** The overlay for the pen: a ring on every end it can catch, a larger one on the end it caught, a dashed line to the end a
 * corner lines up with. @param {import("./pen.js").Pen | null} pen @param {V2[]} drawing */
function penMarks(pen, drawing) {
  const r = metric() ? 0.04 : 1.5 * IN;
  /** @type {any[]} */
  const out = [...penTargets().ends, ...drawing].map((q) => ({ kind: "loop", points: ring(q, r).map((x) => v3(x, lift)), color: "muted", width: 1 }));
  if (pen?.end) out.push({ kind: "loop", points: ring(pen.end, 2 * r).map((x) => v3(x, lift)), color: "endpoint", width: 2.5 });
  if (pen?.guide) out.push({ kind: "segments", points: [v3(pen.guide, lift), v3(pen.p, lift)], color: "from-point", width: 1, dashed: true });
  return out;
}
/** The colour of a wall being drawn: red or green along the floor's axes, as the app's own line tool. @param {import("./pen.js").Pen | null} pen */
const penColor = (pen) => (pen?.dir && pen.how !== "free" ? (pen.dir[1] === 0 ? "axis-x" : pen.dir[0] === 0 ? "axis-y" : "accent") : "accent");
/** What the pen caught, for the status line. @param {import("./pen.js").Pen | null} pen */
const penSays = (pen) => (pen?.how === "end" ? "On an end. " : pen?.how === "lined" ? "Lined up. " : pen?.how === "face" ? "On a wall. " : "");
/** The direction of the last wall of a chain, for the next to keep square to it. @param {V2[]} pts @returns {V2 | null} */
const lastDir = (pts) => (pts.length >= 2 ? [pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]] : null);

// --- Tools: Run and Opening (two clicks along a wall) ------------------------------------

/** @type {{ wall: WallKey, s: number } | null} */
let first = null;
/** @type {{ wall: WallKey, s: number } | null} */
let hover = null;
/** The last click was not near any wall: the status says so until the next move or click. */
let missed = false;

/** The span between the first click and the cursor on the first click's wall. @returns {[number, number] | null} */
function span() {
  if (!first || !hover || hover.wall !== first.wall) return null;
  return [Math.min(first.s, hover.s), Math.max(first.s, hover.s)];
}

/** Where the cursor is on a wall, snapped: any face for a run, a room wall for an opening.
 * @param {import("sawhorse").ToolEvent} e @param {string} [kind] the run's kind, none for an opening */
function onWall(e, kind) {
  const p = floorPoint(e);
  if (!p || !faces(room).length || (!kind && !wallCount(room.walls))) return null;
  const hit = nearestWall(room, p, reach(), !kind);
  if (!hit) return null;
  const wall = first ? first.wall : hit.wall;
  if (first && hit.wall !== first.wall) {
    // Past the wall's end: keep to the first click's wall.
    const g = face(room, wall);
    const s = Math.min(Math.max((p[0] - g.a[0]) * g.dir[0] + (p[1] - g.a[1]) * g.dir[1], 0), g.len);
    return { wall, s: snapOnWall(room, wall, s, grid(), near(), kind).s };
  }
  return { wall, s: snapOnWall(room, wall, hit.s, grid(), near(), kind).s };
}

/** A run being drawn, with the panel's sizes for its kind. @param {WallKey} wall @param {number} from @param {number} to @returns {Run} */
function draftRun(wall, from, to) {
  const k = settings.runKind;
  return { id: nextRunId(room.runs), wall, from, to, kind: k, depth: settings[k].depth, height: settings[k].height, bottom: k === "wall" ? settings[k].bottom : 0 };
}

/** @param {import("sawhorse").Tool} tool @param {"run" | "opening"} which */
async function showSpan(tool, which) {
  const pic = roomPicture();
  const sp = span();
  const kindName = which === "run" ? (settings.runKind === "wall" ? "uppers" : `${KIND_LABEL[settings.runKind].toLowerCase()} run`) : settings.openKind;
  if (hover) {
    const g = face(room, hover.wall);
    pic.overlay.push({ kind: "segments", points: [v3(g.a, lift), v3(g.b, lift)], color: "preview", width: 2 });
    pic.overlay.push({ kind: "segments", points: [v3(at(g, hover.s, -g.t), lift), v3(at(g, hover.s, which === "run" ? settings[settings.runKind].depth : 6 * IN), lift)], color: "accent", width: 2 });
  }
  if (sp && first) {
    const g = face(room, first.wall);
    if (which === "run") {
      const r = draftRun(first.wall, sp[0], sp[1]);
      const z = r.kind === "wall" ? r.bottom : lift;
      pic.overlay.push({ kind: "loop", points: runRect(room, r).map((p) => v3(p, z)), color: "accent", width: 2 });
    } else {
      const k = settings.openKind;
      const sill = k === "window" ? settings.window.sill : 0;
      const head = settings[k].head;
      const a = at(g, sp[0], 1 * MARK);
      const b = at(g, sp[1], 1 * MARK);
      pic.overlay.push({ kind: "loop", points: [v3(a, sill), v3(b, sill), v3(b, head), v3(a, head)], color: "accent", width: 2 });
    }
    pic.labels.push({ at: v3(at(g, (sp[0] + sp[1]) / 2, 3 * IN), lift), text: fmtU(sp[1] - sp[0]) });
  }
  await tool.setView({
    ...pic,
    busy: !!first,
    status: spanStatus({ walls: !(!faces(room).length || (which === "opening" && !wallCount(room.walls))), first: !!first, kindName, plural: kindName === "uppers", missed, reach: fmtU(reach()) }),
    value: sp ? fmt(sp[1] - sp[0]) : "",
    inference: { plane: FLOOR, grid: true },
  });
}

/** Select one cabinet and start the Place tool, which picks up the one selected. @param {number} id the cabinet's model id */
async function placeCabinet(id) {
  await model.select([{ kind: "instance", id }]);
  return ui.activateTool("place");
}

/** Add the run or opening from `a` to `b` on `wall`. @param {"run" | "opening"} which @param {WallKey} wall @param {number} a @param {number} b @param {number} keep where it was started */
async function addSpan(which, wall, a, b, keep) {
  if (b - a <= TOL) return;
  if (which === "run") {
    const h = halfOf(room, wall);
    if (h && settings.runKind === "wall") return ui.notify(`Uppers hang on a full wall, not on half wall H${h.half.id} (${fmtU(h.half.height)} high).`, { kind: "error" });
    const r = clearOfDoors(room, draftRun(wall, a, b), keep);
    if (!r) return ui.notify("Start the run past the door or walkway: base and tall runs stop at them.", { kind: "error" });
    const cut = r.to - r.from < b - a - TOL;
    // Re-measuring inside a run should fill that stretch, never stack two runs.
    const existing = room.runs.find((x) => x.wall === wall && x.kind === r.kind && x.from <= r.from + TOL && x.to >= r.to - TOL);
    if (existing) {
      const forward = runEnds(room, existing).forward;
      const start = forward ? r.from - existing.from : existing.to - r.to;
      const end = start + r.to - r.from;
      if (!spanFree(room, existing, await cabinets(), start, end))
        return ui.notify(`Run ${existing.id} already has cabinets or an appliance there. Measure the free space beside them.`, { kind: "warning" });
      editRun = "";
      if (start <= TOL && end >= existing.to - existing.from - TOL) fill.drawn(existing.id);
      else fill.gap(existing.id, start, end, "in the measured stretch");
      await refresh();
      await ui.notify(`Run ${existing.id} · ${fmtU(end - start)} free. Choose cabinets in Room.`);
      return;
    }
    editRun = "";
    fill.drawn(r.id);
    if (await rebuild({ ...room, runs: [...room.runs, r] }, `Run ${r.id}`)) await ui.notify(`Run ${r.id}: ${fmtU(r.to - r.from)} on wall ${wallName(wall)}${cut ? ", stopped at the door" : ""}. ${afterRun()}`);
    return;
  }
  const k = settings.openKind;
  if (typeof wall !== "number") return ui.notify("Click on a wall, not on open floor.", { kind: "error" });
  const hit = room.openings.find((o) => o.wall === wall && o.from < b - TOL && o.to > a + TOL);
  if (hit) return ui.notify(overlapLine(hit.kind, wallName(wall)), { kind: "error" });
  const head = Math.min(settings[k].head, room.walls.height);
  const sill = k === "window" ? settings.window.sill : 0;
  if (head <= sill) return ui.notify("Raise the top, or lower the sill.", { kind: "error" });
  const id = room.openings.reduce((m, o) => Math.max(m, o.id), 0) + 1;
  if (await rebuild({ ...room, openings: [...room.openings, { id, wall, from: a, to: b, kind: k, sill, head }] }, `Mark a ${k}`) && head < settings[k].head) await ui.notify(topSetLine(fmtU(head)));
}

/** @param {"run" | "opening"} which */
function spanTool(which) {
  return {
    id: which,
    onActivate: (/** @type {import("sawhorse").Tool} */ tool) => {
      first = null;
      hover = null;
      missed = false;
      return showSpan(tool, which);
    },
    onDeactivate: () => {
      first = null;
      hover = null;
      missed = false;
    },
    async onEvent(/** @type {import("sawhorse").ToolEvent} */ e, /** @type {import("sawhorse").Tool} */ tool) {
      if (e.type === "leave") {
        hover = null;
        return showSpan(tool, which);
      }
      hover = onWall(e, which === "run" ? settings.runKind : undefined);
      missed = e.type === "click" && !hover;
      if (e.type === "click" && hover) {
        if (!first) first = hover;
        else {
          const sp = span();
          const f = first;
          first = null;
          if (sp) await addSpan(which, f.wall, sp[0], sp[1], f.s);
        }
      }
      return showSpan(tool, which);
    },
    async onValue(/** @type {string} */ text, /** @type {import("sawhorse").Tool} */ tool) {
      if (!first) return ui.notify("Click on a wall where it starts, then type its length.", { kind: "warning" });
      const r = units.read(text);
      if (!r.ok || r.metres <= 0) return ui.notify(r.ok ? "It must be longer than zero." : r.error, { kind: "error" });
      const g = face(room, first.wall);
      const back = hover && hover.wall === first.wall && hover.s < first.s;
      const a = back ? Math.max(0, first.s - r.metres) : first.s;
      const b = back ? first.s : Math.min(g.len, first.s + r.metres);
      const f = first;
      first = null;
      if (b - a < r.metres - TOL) await ui.notify(onlyLeftLine(fmtU(b - a), wallName(f.wall), which === "run" ? "run" : settings.openKind), { kind: "warning" });
      await addSpan(which, f.wall, a, b, f.s);
      return showSpan(tool, which);
    },
    onCancel: (/** @type {import("sawhorse").Tool} */ tool) => {
      first = null;
      missed = false;
      return showSpan(tool, which);
    },
  };
}
await ui.registerTool(guarded(spanTool("run")));
await ui.registerTool(guarded(spanTool("opening")));

// --- Tool: the wall painter (Walls, Sketch, Half wall, Invisible wall) ---------------------

/** The corners clicked so far. @type {V2[]} */
let chain = [];
/** The kind of each stretch between them: `kinds[i]` runs from `chain[i]` to `chain[i + 1]`. @type {PaintKind[]} */
let kinds = [];
/** @type {V2 | null} */
let cursor = null;
/** What the pen did for the cursor. @type {import("./pen.js").Pen | null} */
let wallPen = null;
/** A door, window or walkway marked on a wall already drawn: the Opening tool's two clicks, inside the painter. */
const marking = spanTool("opening");

/** What the view keeps on screen: the last corners (a typed wall may end past the edge), or, with
 * no room yet, 12 ft of floor to draw one on. @returns {V3[]} */
const wallsInView = () => (chain.length ? chain.slice(-2).map((p) => v3(p)) : hasPlan() ? [] : [[0, 0, 0], [144 * IN, 144 * IN, 0]]);

/** A stretch drawn in the view as its kind is drawn in the sketch: a wall solid, a half wall dotted, an invisible wall
 * dashed, a door, window or walkway wide in the selection's colour. @param {V2} a @param {V2} b @param {PaintKind} k @param {string} color */
function stretch(a, b, k, color) {
  if (isOpeningKind(k)) return { kind: "segments", points: [v3(a, lift), v3(b, lift)], color: "preview", width: 5 };
  return { kind: "segments", points: [v3(a, lift), v3(b, lift)], color, width: k === "half" ? 3 : 2, dashed: k === "half" || k === "line" };
}
const KIND_NAME = Object.fromEntries(PAINT_KINDS);

/** @param {import("sawhorse").Tool} tool */
async function showWalls(tool) {
  const last = chain[chain.length - 1];
  const closing = cursor && chain.length >= 3 && Math.hypot(cursor[0] - chain[0][0], cursor[1] - chain[0][1]) <= TOL;
  const pic = roomPicture();
  const overlay = [...pic.overlay, ...penMarks(cursor ? wallPen : null, chain)];
  const labels = pic.labels;
  for (let i = 0; i < kinds.length; i++) {
    overlay.push(stretch(chain[i], chain[i + 1], kinds[i], closing ? "ok" : "accent"));
    if (isOpeningKind(kinds[i])) labels.push({ at: v3([(chain[i][0] + chain[i + 1][0]) / 2, (chain[i][1] + chain[i + 1][1]) / 2], lift), text: KIND_NAME[kinds[i]] });
  }
  if (last && cursor) {
    overlay.push(stretch(last, cursor, paintKind, closing ? "ok" : penColor(wallPen)));
    labels.push({ at: v3([(last[0] + cursor[0]) / 2, (last[1] + cursor[1]) / 2]), text: `${KIND_NAME[paintKind]} · ${fmtU(Math.hypot(cursor[0] - last[0], cursor[1] - last[1]))}` });
  }
  const what = KIND_NAME[paintKind];
  await tool.setView({
    overlay,
    labels,
    busy: chain.length > 0,
    status:
      (cursor ? penSays(wallPen) : "") +
      // Short: a status that wraps to two lines shrinks the view under the cursor.
      (!chain.length
        ? isOpeningKind(paintKind)
          ? `${what}: click its two edges on a wall, or start at an end.`
          : hasPlan()
            ? `${what}: click where it starts.`
            : "Click the room's first inside corner on the floor."
        : closing
          ? "Click to close the room."
          : `${what}: next corner, or type a length. Esc ends. Alt: any angle.`) +
      (cursor && wallPen ? sayAfter(penTail(wallPen.how, grid())) : ""),
    value: last && cursor ? fmt(Math.hypot(cursor[0] - last[0], cursor[1] - last[1])) : "",
    inference: { plane: FLOOR, grid: false },
    inView: wallsInView(),
  });
}

/** Whether what is painted into a new room is a sketch (the Sketch tool and the panel): a room already a sketch stays one. */
let drawingSketch = false;

/** Put what was painted in the room, with what is already there. @param {boolean} closed */
async function keepWalls(closed) {
  const pts = chain.slice();
  const ks = kinds.slice();
  chain = [];
  kinds = [];
  cursor = null;
  if (pts.length < 2) return;
  // Walls added to a raised room are raised; the first ones are a sketch when the Sketch tool or the panel draws them.
  const sketchy = hasPlan() ? !!room.sketch : drawingSketch;
  const { sketch: _, ...kept } = room;
  const start = wallCount(room.walls) ? room.walls : { ...room.walls, thickness: settings.thickness, height: settings.wallHeight };
  const strokes = ks.map((kind, i) => ({ kind, a: pts[i], b: pts[i + 1] }));
  const sizes = { door: { sill: 0, head: settings.door.head }, window: { sill: settings.window.sill, head: settings.window.head }, walkway: { sill: 0, head: settings.walkway.head } };
  const x = paintRoom({ ...kept, ...(sketchy ? { sketch: /** @type {const} */ (true) } : {}), walls: start }, strokes, { closed, half: settings.half, sizes });
  if ("error" in x) return ui.notify(x.error, { kind: "error" });
  if (!x.walls && !x.halves.length) return ui.notify("A walkway on its own is open floor: nothing to draw.", { kind: "info" });
  const n = wallCount(x.room.walls);
  const onlyHalves = !x.walls;
  const h = x.room.halves.find((y) => y.id === x.halves[0]);
  const halfName = h && isLine(h) ? "Invisible wall" : "Half wall";
  const title = onlyHalves ? `${halfName} H${x.halves.join(", H")}` : sketchy ? "Sketch the walls" : closed ? "Draw the room" : "Draw walls";
  if (!(await rebuild(x.room, title))) return;
  if (x.clamped !== null) await ui.notify(topSetLine(fmtU(x.clamped)));
  if (onlyHalves) await ui.notify(`${halfName} H${x.halves.join(", H")}. Draw a base run on each face for a peninsula; one top covers both.`);
  else await ui.notify(sketchy ? `${n} walls sketched. Check the lengths in the plan, add runs, then Raise the walls.` : `${n} walls drawn. Next: Run, along a wall.`);
}
/** @param {boolean} closed @param {import("sawhorse").Tool} tool */
async function finishWalls(closed, tool) {
  await keepWalls(closed);
  await showWalls(tool);
}

/** Whether a door, window or walkway starts on a wall already drawn, away from its ends: then it is marked on that wall.
 * @param {import("sawhorse").ToolEvent} e */
function onWallMiddle(e) {
  if (chain.length || !isOpeningKind(paintKind)) return false;
  if (first) return true;
  const p = rayFloor(e);
  const hit = p && nearestWall(room, p, touch(), true);
  if (!hit || typeof hit.wall !== "number") return false;
  const keep = metric() ? 0.1 : CATCH_END_IN * IN;
  return hit.s > keep && hit.s < seg(room.walls, hit.wall).len - keep;
}

/** Set the next stretch's kind from the panel: the line goes on, the view follows. @param {PaintKind} k */
async function setPaintKind(k) {
  paintKind = k;
  if (isOpeningKind(k)) settings.openKind = k;
  if (painter) await showWalls(painter);
}

/** The painter, under each of its rail names: Walls draws raised walls in a new room, the others a sketch; Half wall and
 * Invisible wall start on that kind. @param {"walls" | "sketch" | "half" | "line"} id @returns {import("sawhorse").ToolSpec} */
const wallsTool = (id) => ({
  id,
  onActivate: (tool) => {
    drawingSketch = id !== "walls";
    paintKind = askedKind ?? (id === "half" || id === "line" ? id : "wall");
    askedKind = null;
    if (isOpeningKind(paintKind)) settings.openKind = paintKind;
    painter = tool;
    chain = [];
    kinds = [];
    cursor = null;
    first = null;
    hover = null;
    void panel?.setBody(body());
    return showWalls(tool);
  },
  // Another tool picked: what was drawn stays.
  onDeactivate: () => {
    painter = null;
    first = null;
    void panel?.setBody(body());
    return keepWalls(false);
  },
  async onEvent(e, tool) {
    if (onWallMiddle(e)) return marking.onEvent(e, tool);
    if (e.type === "leave") {
      cursor = null;
      return showWalls(tool);
    }
    const pen = penAt(e, chain[chain.length - 1] ?? null, lastDir(chain), chain.slice(0, -1));
    if (!pen) return;
    const p = pen.p;
    cursor = p;
    wallPen = pen;
    if (e.type === "click") {
      if (chain.length >= 3 && Math.hypot(p[0] - chain[0][0], p[1] - chain[0][1]) <= TOL) {
        kinds.push(paintKind);
        chain.push(chain[0]);
        // The closing corner is the first: paintRoom is told the line is closed and leaves it out.
        return finishWalls(true, tool);
      }
      const last = chain[chain.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > TOL) {
        if (last) kinds.push(paintKind);
        chain.push(p);
      }
    } else if (e.type === "dblclick") return finishWalls(false, tool);
    return showWalls(tool);
  },
  async onValue(text, tool) {
    if (first) return marking.onValue?.(text, tool);
    const last = chain[chain.length - 1];
    if (!last) return ui.notify("Click the first corner, then type the length.", { kind: "warning" });
    const r = units.read(text);
    if (!r.ok || r.metres <= 0) return ui.notify(r.ok ? "It must be longer than zero." : r.error, { kind: "error" });
    // Toward the cursor, along the direction the pen kept it to.
    const dir = wallPen?.dir ?? (cursor ? [cursor[0] - last[0], cursor[1] - last[1]] : [1, 0]);
    const l = Math.hypot(dir[0], dir[1]) || 1;
    kinds.push(paintKind);
    chain.push([last[0] + (dir[0] / l) * r.metres, last[1] + (dir[1] / l) * r.metres]);
    return showWalls(tool);
  },
  onCancel: (tool) => {
    if (first) return marking.onCancel?.(tool);
    if (chain.length >= 2) return finishWalls(false, tool);
    chain = [];
    kinds = [];
    return showWalls(tool);
  },
});
await ui.registerTool(guarded(wallsTool("walls")));
await ui.registerTool(guarded(wallsTool("sketch")));
await ui.registerTool(guarded(wallsTool("half")));
await ui.registerTool(guarded(wallsTool("line")));

// --- Tool: Place -------------------------------------------------------------------------

/** The cabinet being placed, or a carried appliance's stand-in (`carryApp`). @type {import("./room.js").Cab | null} */
let carry = null;
/** The cabinets read when the carry was picked up, for the moves while `lastCabs` is empty. @type {Cab[]} */
let carryCabs = [];
/** @type {import("./placespot.js").Spot | null} */
let spot = null;

/** The top-level cabinet a picked thing is in. @param {import("sawhorse").SelectionItem | null | undefined} it @param {Cab[]} cabs */
async function cabinetOf(it, cabs) {
  if (!it) return null;
  /** @type {number | null} */
  let node = it.kind === "instance" || it.kind === "group" ? it.id : null;
  if (it.kind === "solid") node = (await model.solid(it.id))?.parent ?? null;
  else if (it.kind === "face") node = (await model.solid(it.solid))?.parent ?? null;
  if (node == null) return null;
  const nodes = new Map((await model.nodes()).map((n) => [n.id, n]));
  for (let n = nodes.get(node); n; n = n.parent == null ? undefined : nodes.get(n.parent)) {
    const c = cabs.find((x) => x.id === n?.id);
    if (c) return c;
  }
  return null;
}

/** The appliance Place carries in place of a cabinet (`carry` is then its stand-in): a new one of a kind, or the room's own being
 * moved. @type {import("./appliances.js").Carried | null} */
let carryApp = null;
/** The appliance Place picks up as it starts (a panel button asked for it). @type {import("./appliances.js").Carried | null} */
let askedApp = null;
/** The Place tool while it is the active tool. @type {import("sawhorse").Tool | null} */
let placer = null;

/** Carry an appliance with Place: a new one of a kind, or the room's own. @param {import("./appliances.js").Carried} what */
async function carryAppliance(what) {
  if (!faces(room).length) return void (await ui.notify(NO_WALL, { kind: "warning" }));
  if (placer) {
    carryApp = what;
    carry = standIn(room, what);
    spot = null;
    return showPlace(placer);
  }
  askedApp = what;
  return ui.activateTool("place");
}

/** The room's appliance a picked thing is part of (its solids are in the room's group, on the appliances' tag), or null.
 * @param {import("sawhorse").SelectionItem | null | undefined} it */
async function applianceOf(it) {
  if (!it || (it.kind !== "solid" && it.kind !== "face")) return null;
  const sd = await model.solid(it.kind === "solid" ? it.id : it.solid);
  return sd && sd.parent === groupId && sd.tag === APPLIANCES_TAG ? applianceForPart(room, sd.name) : null;
}

/** Where the carried cabinet goes for the cursor at `p` (placespot.js: over a run, or against a wall it starts or lengthens a run).
 * An upper standing low hangs at the uppers' bottom (the project's, or the Runs group's). A carried appliance of the room's own is
 * not in its own way. @param {V2} p @param {import("./room.js").Cab} c @param {Cab[]} cabs */
const spotFor = (p, c, cabs) => placeSpotFor({ room: carryApp ? withoutCarried(room, carryApp) : room, frames: lastFrames, reach: reach(), grid: grid(), near: near(), hangAt: settings.wall.bottom }, p, c, cabs);
/** @param {import("sawhorse").Tool} tool */
async function showPlace(tool) {
  const pic = roomPicture();
  if (carry && spot) {
    const fp = footprint({ ...carry, world: spot.frame });
    pic.overlay.push({ kind: "loop", points: fp.corners.map((p) => v3(p, fp.z0 + lift)), color: spot.ok ? "ok" : "warning", width: 2 });
    pic.overlay.push({ kind: "loop", points: fp.corners.map((p) => v3(p, fp.z1)), color: spot.ok ? "ok" : "warning", width: 1, dashed: true });
    // The first edge is the front. A bolder line makes the turn visible even on a square cabinet.
    if (!spot.refused) pic.overlay.push({ kind: "segments", points: fp.corners.slice(0, 2).map((p) => v3(p, fp.z1)), color: spot.ok ? "ok" : "warning", width: 4 });
    const cx = fp.corners.reduce((s, p) => s + p[0], 0) / 4;
    const cy = fp.corners.reduce((s, p) => s + p[1], 0) / 4;
    if (!spot.refused) pic.labels.push({ at: [cx, cy, fp.z1], text: `${spot.run.id} · ${wallLabel(spot.run.wall)} · ${spot.through ? `Front aligned · ${fmtU(spot.through)} through line` : `${fmtU(spot.t)} from its left`}${spot.ok ? "" : ` · ${spot.why}`}` });
  }
  await tool.setView({
    ...pic,
    busy: !!carry,
    status: !faces(room).length ? NO_WALL : !carry ? "Click a cabinet or an appliance to place it." : spot ? (spot.ok ? `Click to put ${bareName(carry.name)} on run ${spot.run.id}.${sayAfter(caughtLine(spot.caught))}` : spot.refused ? `${spot.why} Move it over a ${KIND_WORD[kindOf(carry)]} run or against a wall.` : `${placeNo(bareName(carry.name), spot.why)}${sayAfter(caughtLine(spot.caught))}`) : carryApp ? `Move the ${carry.name.toLowerCase()} against a wall or beside a cabinet.${carryApp.id == null ? " Esc drops it." : " Esc leaves it where it is."}` : `Move ${bareName(carry.name)} over a run or against a wall. Esc leaves it where it is.`,
    inference: { plane: FLOOR, grid: false },
  });
}

/** @param {Room} next @param {string} title */
async function rebuildAppliance(next, title) {
  const plan = followUpper(room, next, lastCabs);
  if ("error" in plan) {
    await ui.notify(plan.error, { kind: "warning" });
    await refresh();
    return false;
  }
  if (!plan.moves.size) return rebuild(plan.room, title);
  const after = movedCabs(lastCabs, plan.moves);
  const ok = await build(plan.room, title, (b) => {
    for (const c of lastCabs) {
      const to = plan.moves.get(c.id);
      if (to) b.transform([{ node: c.id }], /** @type {import("sawhorse").Transform} */ (moveTo(IDENTITY, c.world, to)));
    }
    relabel(b, after, plan.room);
  }, after);
  await refresh();
  return ok;
}

/** Put the carried appliance where the spot says: one undo step with the run made or lengthened for it. @param {import("./appliances.js").Carried} what @param {NonNullable<typeof spot>} s */
async function dropAppliance(what, s) {
  const x = placeAppliance(room, await cabinets(), what, s.run, s.t);
  if ("error" in x) return void (await ui.notify(x.error, { kind: "warning" }));
  applianceState.edit = x.appliance.id;
  if (await rebuildAppliance(x.room, `${what.id == null ? "Add" : "Move"} ${x.appliance.name}`)) await ui.notify(`${x.appliance.name} is on run ${s.run.id}, wall ${wallName(s.run.wall)}.`);
}

/** @param {import("./room.js").Cab} c @param {NonNullable<typeof spot>} s @param {Cab[]} [checked] */
async function drop(c, s, checked) {
  const cabs = checked ?? await cabinets();
  const me = cabs.find((x) => x.id === c.id);
  if (!me) return;
  const title = `Place ${bareName(c.name)} on run ${s.run.id}`;
  if (s.made) {
    // A run started or joined here: the room and the cabinet move in one undo step.
    const moves = new Map([[c.id, s.frame]]);
    const next = fitRuns(withRun(room, s.run), movedCabs(cabs, moves), cabs, s.run.id);
    const ok = await build(next, title, (b) => {
      b.transform([{ node: c.id }], /** @type {import("sawhorse").Transform} */ (moveTo(IDENTITY, me.world, s.frame)));
      relabel(b, movedCabs(cabs, moves), next);
    }, movedCabs(cabs, moves));
    if (ok) await ui.notify(`Run ${s.run.id}: ${fmtU(s.run.to - s.run.from)} on wall ${wallName(s.run.wall)}.`);
    await refresh();
    return;
  }
  await moveOnRuns(title, cabs, new Map([[c.id, s.frame]]));
  await refresh();
}

await ui.registerTool(guarded({
  id: "place",
  async onActivate(tool) {
    spot = null;
    carry = null;
    carryApp = null;
    placer = tool;
    // An appliance the panel asked for is the one to place.
    if (askedApp) {
      carryApp = askedApp;
      askedApp = null;
      carry = standIn(room, carryApp);
      if (!carry) carryApp = null;
      return showPlace(tool);
    }
    // A cabinet already selected is the one to place.
    const sel = await model.selection();
    if (sel.length === 1) {
      carryCabs = await cabinets();
      carry = await cabinetOf(sel[0], carryCabs);
    }
    return showPlace(tool);
  },
  onDeactivate: () => {
    carry = null;
    carryApp = null;
    placer = null;
    spot = null;
  },
  async onEvent(e, tool) {
    if (e.type === "leave") {
      spot = null;
      return showPlace(tool);
    }
    if (!carry) {
      if (e.type === "click") {
        const cabs = await cabinets();
        carryCabs = cabs;
        const it = e.picked?.entity ?? e.snap?.entity;
        carry = await cabinetOf(it, cabs);
        if (!carry) {
          // One of the room's appliances: it is carried as a cabinet is.
          const a = await applianceOf(it);
          if (a) {
            carryApp = { kind: a.kind, id: a.id };
            carry = standIn(room, carryApp);
          }
        }
        if (!carry) await ui.notify("Click a cabinet or an appliance, not a wall.", { kind: "warning" });
      }
      return showPlace(tool);
    }
    const p = floorPoint(e);
    // The cabinets as last read (refresh keeps them; carryCabs from the click that picked the carry): no model read per move.
    spot = p ? spotFor(p, carry, lastCabs.length ? lastCabs : carryCabs) : null;
    if (e.type === "click") {
      if (spot?.ok) {
        const c = carry;
        const s = spot;
        const app = carryApp;
        carry = null;
        carryApp = null;
        spot = null;
        if (app) await dropAppliance(app, s);
        else await drop(c, s);
      } else if (spot) await ui.notify(spot.refused ? spot.why : placeNo(bareName(carry.name), spot.why), { kind: "warning" });
    }
    return showPlace(tool);
  },
  onCancel: (tool) => {
    carry = null;
    carryApp = null;
    spot = null;
    return showPlace(tool);
  },
}));

// --- Right-click a face: the selected cabinet goes against it ----------------------------

/** The face a right-click landed on, as against.js reads it: a wall solid of the room (full or low), a cabinet's solid, or anything else.
 * @param {import("sawhorse").SurfaceHit | null | undefined} surface @param {Cab[]} cabs @returns {Promise<import("./against.js").Face | null>} */
async function faceOf(surface, cabs) {
  if (!surface || surface.at.kind !== "face") return null;
  const solid = await model.solid(surface.at.solid);
  const base = { normal: surface.frame.normal, point: surface.point };
  if (solid && groupId != null && solid.parent === groupId && (solid.tag === WALLS_TAG || solid.tag === LOW_TAG)) return { ...base, part: "wall" };
  const cab = await cabinetOf({ kind: "solid", id: surface.at.solid }, cabs);
  return cab ? { ...base, part: "cabinet", cab: cab.id } : { ...base, part: "other" };
}

await ui.registerCommand({
  id: "against-face",
  /** @param {import("sawhorse").ViewClick} [click] */
  run: async (click) => {
    try {
      const { cabs, frames } = await scan();
      const sel = click?.selection ?? [];
      const mine = sel.length === 1 ? await cabinetOf(sel[0], cabs) : null;
      const found = against(room, cabs, frames, mine?.id ?? null, mine ? await faceOf(click?.snap?.surface, cabs) : null, { reach: reach(), grid: grid(), near: near(), hangAt: settings.wall.bottom });
      if ("error" in found) return void (await ui.notify(found.error, { kind: "warning" }));
      await drop(found.cab, found.spot);
      await model.select([{ kind: "instance", id: found.cab.id }]);
    } catch (e) {
      await ui.notify(`Something went wrong: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    }
  },
});

// --- Tool: Pick a wall to change its length ------------------------------------------------

/** The wall under the cursor, as a face key, while the Pick tool is active. @type {import("./room.js").WallKey | null} */
let pickHover = null;

/** The status line, the picked wall's length in the value box (else the wall under the cursor's), and the picked wall drawn.
 * @param {import("sawhorse").Tool} tool */
async function showPick(tool) {
  const pic = roomPicture();
  const p = pickFrom(room, editWall, editHalf);
  if (p) for (const g of facesOf(room, p)) pic.overlay.push({ kind: "segments", points: [v3(g.a, lift), v3(g.b, lift)], color: "accent", width: 4 });
  const under = pickHover == null ? null : pickOf(room, pickHover);
  if (under) for (const g of facesOf(room, under)) pic.overlay.push({ kind: "segments", points: [v3(g.a, lift), v3(g.b, lift)], color: "preview", width: 3 });
  const len = p ? lengthOf(room, p) : under ? lengthOf(room, under) : null;
  await tool.setView({ ...pic, busy: p != null, status: pickStatus(room, p, pickHover), value: len == null ? "" : fmt(len) });
}

const pickTool = guarded({
  id: "pick",
  onActivate(tool) {
    picking = true;
    pickHover = null;
    void panel?.setBody(body());
    return showPick(tool);
  },
  onDeactivate() {
    picking = false;
    pickHover = null;
    void panel?.setBody(body());
  },
  async onEvent(e, tool) {
    if (e.type === "leave") {
      pickHover = null;
      return showPick(tool);
    }
    const p = rayFloor(e);
    pickHover = p ? wallUnder(room, p, reach()) : null;
    const hit = pickHover == null ? null : pickOf(room, pickHover);
    if (e.type === "click" && hit) {
      // The panel's own selects hold the pick: the same Change wall or Change half wall the panel would set.
      editWall = "wall" in hit ? `${hit.wall}` : "";
      editHalf = "half" in hit ? `${hit.half}` : "";
      open = "room";
      await panel?.setBody(body());
    }
    return showPick(tool);
  },
  async onValue(text, tool) {
    const p = pickFrom(room, editWall, editHalf);
    if (!p) return ui.notify("Click a wall first, then type its length.", { kind: "warning" });
    const r = units.read(text);
    if (!r.ok || r.metres <= 0) return ui.notify(r.ok ? "It must be longer than zero." : r.error, { kind: "error" });
    await applyLength(lengthChange(room, p, r.metres, fmtU));
    return showPick(tool);
  },
  onCancel(tool) {
    editWall = "";
    editHalf = "";
    void panel?.setBody(body());
    return showPick(tool);
  },
});
await ui.registerTool(pickTool);

// --- Tool: Void ----------------------------------------------------------------------------

/** Why the space under the cursor, or the one clicked last, is none; "" when it is one. */
let voidWhy = "";
/** The spaces drawn: the one under the cursor, and the one the panel's block is about. @param {import("sawhorse").Tool} tool @param {import("./voidspace.js").Space | null} under
 * @param {V2[] | null} [above] the corner upper there would be, when the floor there is no space */
async function showVoid(tool, under, above = null) {
  const pic = roomPicture();
  const picked = voids.shown();
  for (const [o, color, width] of /** @type {const} */ ([[above, "preview", 3], [corner.shown(), "accent", 4]])) if (o) pic.overlay.push({ kind: "loop", points: o.map((p) => v3(p, lift)), color, width });
  for (const [s, color, width] of /** @type {const} */ ([[under, "preview", 3], [picked, "accent", 4]])) {
    if (!s) continue;
    pic.overlay.push({ kind: "loop", points: s.outline.map((p) => v3(p, lift)), color, width });
    const mid = s.outline.reduce((t, p) => [t[0] + p[0] / s.outline.length, t[1] + p[1] / s.outline.length], [0, 0]);
    if (s === picked || !picked) pic.labels.push({ at: v3([mid[0], mid[1]], lift), text: `${fmtU(s.front.width)} front` });
  }
  await tool.setView({ ...pic, busy: false, status: under ? "Click to cut a cabinet to this space." : above ? "Click to hang one upper across this corner." : voidWhy || (hasPlan() ? "Click the empty space between two cabinets or runs." : NO_WALL) });
}
await ui.registerTool(guarded({
  id: "void",
  onActivate(tool) {
    voidWhy = "";
    return showVoid(tool, null);
  },
  async onEvent(e, tool) {
    const p = e.type === "leave" ? null : rayFloor(e);
    if (!p) return showVoid(tool, null);
    if (e.type === "click") {
      voidWhy = voids.click(room, lastCabs, p);
      // No space on the floor, but a corner overhead: an upper across it. With both, the panel's block offers the upper too.
      const at = cornerNear(room, p);
      overhead = at && corner.preview(at) ? at : null;
      if (!voidWhy) corner.close();
      else if (overhead) {
        voids.close();
        voidWhy = corner.start(overhead);
      }
      if (voidWhy) await ui.notify(voidWhy, { kind: "warning" });
      await panel?.setBody(body());
      return showVoid(tool, null);
    }
    const under = voids.hover(room, lastCabs, p);
    const at = under.space ? null : cornerNear(room, p);
    return showVoid(tool, under.space, at && corner.preview(at));
  },
  onCancel(tool) {
    voidWhy = "";
    return showVoid(tool, null);
  },
}));

// Measurements only. Match the live room group, even between a drop and the panel refresh.
await plugin.answer("openings", async (data, from) => {
  if (from.id !== "com.sawhorse3d.cabinet-generator" || groupId == null) return [];
  if (data && typeof data === "object" && "ids" in data && "delta" in data && "group" in data && data.group === groupId &&
      Array.isArray(data.ids) && data.ids.every(Number.isSafeInteger) && typeof data.delta === "number" && Number.isFinite(data.delta)) {
    return checkSlide(room, await cabinets(), data.ids, data.delta);
  }
  if (data !== groupId) return [];
  const { byRun } = membership(room, lastCabs);
  return (room.appliances ?? []).map((a) => {
    const list = byRun.get(a.run) ?? [];
    const left = a.at - a.clear.left;
    const right = a.at + a.width + a.clear.right;
    return {
      id: a.id, name: a.name, kind: a.kind, width: a.width, ...a.clear, overDepth: applianceState.overDepth,
      uppers: room.runs.filter((r) => r.over === a.id).flatMap((r) => (byRun.get(r.id) ?? []).filter((m) => {
        const b = alongRun(room, r, m.cab);
        return Math.abs(b.z0 - a.bottom - a.height - a.clear.above) <= TOL && Math.abs(b.z1 - r.bottom - r.height) <= TOL;
      }).map((m) => m.cab.id)),
      before: list.find((m) => Math.abs(m.t1 - left) <= TOL)?.cab.id ?? null,
      after: list.find((m) => Math.abs(m.t0 - right) <= TOL)?.cab.id ?? null,
    };
  });
});

// --- Keeping up with the model -----------------------------------------------------------

let pending = /** @type {ReturnType<typeof setTimeout> | null} */ (null);
/** The model changed while a run was being filled. Its cabinets, their ladder and the uppers' run come in steps, and a check between two of
 * them found cabinets on no run: "1 problem to fix before cutting" for a row that was being built right. It is checked once it is whole. */
let owed = false;
const later = () => {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    owed = filling;
    if (!filling) refresh();
  }, 150);
};
events.on("documentChanged", later);
events.on("selectionChanged", later);
events.on("documentOpened", () => {
  documentVersion++;
  inspecting=null;
  followIssue=false;
  applianceChange(room, [], "appEdit", "", null);
  applianceState.run = "";
  windowDraft = null;
  diagonal = null;
  editWall = "";
  trimDraft = null;
  edgeRun = "";
  // Walls half drawn belong to the document that closed.
  chain = [];
  kinds = [];
  fill.reset();
  voids.reset();
  corner.reset();
  editRun = "";
  // And so do the cabinets last seen: nothing was deleted from this one, and none of its cabinets is new.
  laminateKnown = new Map();
  seen = null;
  stood = null;
  later();
});
events.on("unitsChanged", later);

await refresh();
