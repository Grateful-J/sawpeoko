// @ts-check
// The project's pulls (docs/PROJECT-DEFAULTS.md) applied to a cabinet, and the check that a cabinet's
// pulls are the project's. Pure: settings in, settings out. A cabinet with no doors and no drawers
// (a shelf unit) has no pulls and is never listed. A bought trash pull-out's front is the maker's.
import { hasDoors, hasFaces, sectionsOf } from "./sections.js";
import { heightKind } from "./project.js";
import { styleOf } from "./pullstyle.js";
import { apronOn } from "./sinkbase.js";

/** @typedef {import("./project.js").ProjectPulls} ProjectPulls */
/** @typedef {import("./cabinet.js").Sizes} Sizes */

/** The fields of a cabinet a pull sets. */
const DOOR_KEYS = ["doorLook", "doorPull", "doorPullFrom", "doorPullEnd", "doorPullEdge", "doorPullSpacing"];
const DRAWER_KEYS = ["drawerLook", "drawerPull", "drawerPullFromTop", "pullSpacing", "drawerTwoAt"];

/** Whether a cabinet has drawer pulls to set: drawers that are not bought. @param {Sizes} s */
const hasDrawerPulls = (s) => hasFaces(s) && !(s.layout === "trash" && s.trashUnit !== "built");

/**
 * The cabinet's pull settings the project gives it: a door takes its kind's rule (base doors are
 * pulled at their tops, wall and tall doors at their bottoms, as the presets do), a drawer takes the
 * drawer rule (a wall cabinet's the upper one, when there is one). With a style, each place has its own: a wall
 * cabinet takes the upper ones, a base or tall one the lower ones. Only the fields of what the cabinet
 * has. Nothing for a cabinet with neither, or when the project sets no pulls.
 * @param {Sizes} s
 * @param {ProjectPulls | null} pulls
 * @returns {Record<string, string | number>}
 */
export function pullPatch(s, pulls) {
  if (!pulls) return {};
  /** @type {Record<string, string | number>} */
  const out = {};
  const doors = hasDoors(s) && !s.zenyoung && s.hingeClose !== "push";
  const kind = heightKind(s);
  const style = styleOf(pulls);
  const doorPick = kind === "wall" ? style.upperDoor : style.lowerDoor;
  const drawerPick = kind === "wall" ? style.upperDrawer : style.lowerDrawer;
  const onEdge = !!pulls.goldenwarm;
  const edgeDoors = onEdge && doors && doorPick === "edge";
  const edgeDrawers = onEdge && hasFaces(s) && drawerPick === "edge";
  const drawer = (kind === "wall" && pulls.upperDrawer) || pulls.drawer;
  if (edgeDoors || edgeDrawers) Object.assign(out, pulls.goldenwarm, edgeDoors ? { doorPull: "goldenwarm" } : {}, edgeDrawers ? { drawerPull: "goldenwarm", drawerTwoAt: drawer.twoAt } : {});
  const faceDoors = doors && !edgeDoors;
  // With a style a bought pull-out's front has a pull too; a pull-out's tall front takes it near its top, as its starting cabinet does.
  const drawers = (pulls.style ? hasFaces(s) : hasDrawerPulls(s)) && !edgeDrawers;
  const type = pulls.style && s.layout === "trash" && drawer.type !== "none" ? "top" : drawer.type;
  if (!faceDoors && !drawers) return out;
  out.pullHole = pulls.hole;
  // A style says how they are drawn; a project saved before there was one says nothing of it.
  if (pulls.style) out.pullFinish = style.finish;
  if (faceDoors) {
    const r = pulls[kind];
    // Doors over each other meet within reach: a pull goes near that end, not as far up as a full-height door's.
    const stackedDoors = !!pulls.style && kind === "tall" && sectionsOf(s).filter((x) => x.inside !== "drawers" && x.front === "door").length > 1;
    if (pulls.style) out.doorLook = doorPick === "holes" ? "" : doorPick;
    // A farmhouse sink's short doors have the front stretcher behind their tops: their pull stays as far down as the sink put it.
    const end = apronOn(s) ? Math.max(r.end, s.doorPullEnd) : stackedDoors ? pulls.base.end : r.end;
    Object.assign(out, { doorPull: r.type, doorPullFrom: kind === "base" ? "top" : "bottom", doorPullEnd: end, doorPullEdge: r.edge, doorPullSpacing: r.spacing });
  }
  if (drawers) Object.assign(out, { ...(pulls.style ? { drawerLook: drawerPick === "holes" ? "" : drawerPick } : {}), drawerPull: type, drawerPullFromTop: drawer.fromTop, pullSpacing: drawer.spacing, drawerTwoAt: drawer.twoAt });
  return out;
}

/** Whether two numbers are the same length: within a tenth of a millimetre. @param {unknown} a @param {unknown} b */
const same = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-4 : a === b);
/** A cabinet's setting by name, as the comparison reads it. @param {Sizes} s @param {string} k */
const at = (s, k) => /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (s))[k];

/**
 * What about a cabinet's pulls is not the project's, as the words the differ says: "door pulls",
 * "drawer pulls", or both; null when they are the project's or it has none. Only the fields the
 * project sets are compared, and a pull hole only where the cabinet has a pull. A cabinet whose pulls were
 * picked for it alone (`ownPulls`) is never listed.
 * @param {Sizes} s @param {ProjectPulls | null} pulls @returns {string | null}
 */
export function pullsDiffer(s, pulls) {
  if (s.ownPulls) return null;
  const want = pullPatch(s, pulls);
  const keys = Object.keys(want);
  if (!keys.length) return null;
  /** @type {string[]} */
  const what = [];
  if (DOOR_KEYS.some((k) => k in want && !same(want[k], at(s, k)))) what.push("door pulls");
  if (DRAWER_KEYS.some((k) => k in want && !same(want[k], at(s, k)))) what.push("drawer pulls");
  if (["pullHole", "edgeSetback", "edgeDiameter", "edgeDepth"].some(k => k in want && (k === "pullHole" ? !same(want[k], at(s, k)) : want[k] !== at(s,k)))) what.push("the pull hole");
  if ("pullFinish" in want && want.pullFinish !== s.pullFinish && ((want.doorLook && want.doorPull !== "none") || (want.drawerLook && want.drawerPull !== "none"))) what.push("the finish");
  return what.length ? `${what.join(" and ")} not the project's` : null;
}
