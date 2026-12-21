// @ts-check
// What the next new cabinet starts as, once one is made (docs/ONE-FLOW.md, F7). It used to be
// everything the last cabinet had, so its end pieces, appliance opening, blind corner and sink
// came along without a word. Now it starts from the project, with the few things a run of
// cabinets shares carried over. Pure: settings in, settings out.
import { PRESETS } from "./cabinet.js";
import { microDefaults } from "./microwave.js";
import { bowlDefaults } from "./undermount.js";
import { trimDefaults } from "./trimsizes.js";
import { pullPatch } from "./pulls.js";
import { sharedPatch } from "./shared.js";
import { dealerStock, heightKind, projectHeight, shopPatch, withEdgeBand, withFacing, withoutKick } from "./project.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./project.js").Project} Project */

/** What a new cabinet takes from the one before it, as the panel names it: size, layout, shelves,
 * drawers, doors and the hinge side. Listed for the test and the docs: they are not touched, so
 * they stay as typed (and so does every setting the project has no word on: joinery, back,
 * dados, grain, hardware). */
export const CARRIED = ["width", "height", "depth", "layout", "shelves", "shelfType", "drawers", "drawerFronts", "doors", "hingeSide"];

/** What a new cabinet starts without, whatever the last one had: a feature of its own place in
 * a row (end pieces, fillers, appliance openings, the blind corner, the sink, the microwave). */
export const RESET = ["endLeft", "endRight", "fillerLeft", "fillerRight", "openLeft", "openRight", "openLeftWidth", "openRightWidth", "blind", "blindWidth", "blindPanel", "sinkWidth", "sinkApron", "endScribe", "endLaminate", "otr"];

/**
 * The settings of the next new cabinet. `typed` is what the cabinet just made was built from;
 * `project` is Project setup's (null: none, and nothing is taken from it); `metric` picks the
 * units of the starting values.
 * @param {Sizes} typed @param {Project | null} project @param {boolean} metric @returns {Sizes}
 */
export function nextDraft(typed, project, metric) {
  const start = /** @type {Record<string, unknown>} */ (trimDefaults(metric));
  /** @type {Record<string, unknown>} */
  const reset = {};
  for (const k of RESET) reset[k] = start[k];
  /** @type {Sizes} */
  let s = { ...typed, ...reset, ...bowlDefaults(), ...microDefaults() };
  delete s.zenyoung;
  delete s.exactDepth;
  delete s.sinkAccess;
  delete s.otrAccess;
  // Its fillers are gone (RESET), and so are their screw holes.
  delete s.fillerHoles;
  delete s.valueLineMarks;
  // One microwave to a kitchen: its section is shelves in the next cabinet.
  for (const k of /** @type {const} */ (["sec1In", "sec2In", "sec3In", "sec4In"])) if (s[k] === "microwave") s[k] = "shelves";
  if (!project) return s;
  // The project's main sheet: its thickness for the carcass and the faces, and its name on the materials.
  const sheet = project.stocks[0];
  if (sheet) s = { ...s, thickness: sheet.thickness, frontThickness: sheet.thickness, stock: sheet.name };
  if (project.box !== null) s = { ...s, drawerThickness: project.box };
  if (project.back !== null) s = { ...s, backThickness: project.back };
  // A ladder base takes the kick off the box; the project's heights then give the box's height for its kind.
  if (project.base === "frame") s = withoutKick(s);
  const h = projectHeight(project, heightKind(s));
  if (h !== null) s = { ...s, height: h };
  // What the last cabinet had of its own, its fronts, hinges, shelves or pulls, was its own: the next has the project's.
  if (project.shared) s = { ...s, ...sharedPatch(s, project.shared), ownShared: false };
  if (project.pulls) s = { ...s, ...pullPatch(s, project.pulls), ownPulls: false };
  s = { ...s, ...shopPatch(project) };
  s = project.facing ? withFacing(s, project.facing) : withEdgeBand(s, project);
  return dealerStock(s,project);
}

const IN = 0.0254;
const MM = 0.001;
const same = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) < 1e-6;

/** What `fitDraft` last fitted a new cabinet to: the project's base, heights, sizes step, sheets and roll of edging. Kept beside the settings. @param {Project | null} project */
export const fitOf = (project) => (project ? { base: project.base, heights: project.heights ?? null, grid: project.grid ?? 0, shopStep: project.shopStep ?? 0, stocks: project.stocks, box: project.box, back: project.back, roll: rollOf(project) } : null);

/** The project's laminate when it comes as a roll for the edges (one cut from sheets is the draft's already: main.js `projectDraft`). @param {Project} project */
const rollOf = (project) => (project.facing && !project.facing.sheets ? project.facing : null);

/**
 * A new cabinet not made yet, on the project's sheets: the main one, or the one of the name it has (picked in Materials),
 * as the project measures it, with the project's drawer box and back. Until this a file opened on another computer, or after another
 * project, made its first cabinet from that project's sheet, and every one after it from its own (`nextDraft`).
 * @param {Sizes} s @param {Project} project @returns {Sizes}
 */
function onSheets(s, project) {
  const main = project.stocks[0];
  const named = (/** @type {string | undefined} */ name) => (name ? project.stocks.find((x) => x.name === name) : undefined);
  let out = s;
  if (main) {
    const own = named(s.stock) ?? main;
    if (own.name !== (s.stock ?? "") || !same(own.thickness, s.thickness)) out = { ...out, stock: own.name, thickness: own.thickness, frontThickness: own.thickness };
    // Doors on a sheet of their own: the project's of that name, or with the carcass when it has none.
    const face = named(out.doorStock);
    if (out.doorStock && (!face || !same(face.thickness, out.doorThickness)))
      out = face ? { ...out, doorThickness: face.thickness, frontThickness: face.thickness } : { ...out, doorStock: "", doorThickness: 0, frontThickness: out.thickness };
  }
  if (project.box !== null) out = { ...out, drawerThickness: project.box };
  if (project.back !== null) out = { ...out, backThickness: project.back };
  const roll = rollOf(project);
  return dealerStock(roll ? withFacing(out, roll) : out, project);
}

/**
 * The settings of a new cabinet not made yet, fitted to a project that has just been set or changed: no toe kick over a ladder
 * base (and the kick back when the project goes back to toe kicks), the project's height for its kind, its sheets and its sizes step. Until
 * this the first cabinet of a project had the panel's own start, 34 1/2 in and a toe kick, and was listed as different from the
 * project it was made in; the ones after it were right (`nextDraft`). A height the person typed is kept: one that is no starting
 * point's, and not what the project before gave.
 * @param {Sizes} s @param {Project | null} project @param {unknown} was what `fitOf` gave last time (from storage; anything else is none) @param {boolean} metric @returns {Sizes}
 */
export function fitDraft(s, project, was, metric) {
  if (!project) return s;
  const before = was && typeof was === "object" ? /** @type {{ base?: unknown, heights?: unknown, grid?: unknown, shopStep?: unknown }} */ (was) : null;
  const kind = heightKind(s);
  const full = s.height + (s.base === "toekick" ? 0 : s.toeKick);
  const starts = PRESETS.map((p) => (metric ? p.mm[1] * MM : p.in[1] * IN));
  const last = before?.heights && typeof before.heights === "object" && (before.base === "frame" || before.base === "toekick")
    ? projectHeight(/** @type {any} */ ({ heights: before.heights, base: before.base, grid: typeof before.grid === "number" ? before.grid : 0 }), kind) : null;
  const typed = !starts.some((h) => same(h, s.height) || (kind !== "wall" && same(h, full))) && !(last !== null && same(last, s.height));
  let out = onSheets(s, project);
  if (project.base === "frame") out = withoutKick(out);
  else if (before?.base === "frame" && out.base === "none" && kind !== "wall") out = { ...out, base: "toekick", height: out.height + out.toeKick };
  const h = projectHeight(project, kind);
  if (h !== null && !typed) out = { ...out, height: h };
  if (project.shopStep) return { ...out, ...shopPatch(project) };
  // The project's step is gone, and the cabinet had it from there.
  if (typeof before?.shopStep === "number" && before.shopStep > 0 && typeof out.shopStep === "number" && same(out.shopStep, before.shopStep)) {
    out = { ...out };
    delete out.shopStep;
  }
  return out;
}
