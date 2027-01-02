// @ts-check
import { checkWood, STRIP_HOLD } from "./construction.js";
// A void filler: a base cabinet cut to the shape of a space no square box fills (behind an angled wall, round a corner, in a bay).
// The Room layout plugin reads the space from its walls and what stands beside it and asks for the cabinet (runmake.js's way);
// what comes in is another plugin's data, so all of it is checked here. Pure: main.js reads the model and makes the parts.
//
// The front is planned by the planner as a plain cabinet as wide as the doors need (cabinet.js): its doors, hinge cups, bands, toe
// kick and the two sides the hinge plates screw to are that cabinet's own parts. Where a side of the space is square to the front,
// that side is the space's. Where it is not, the two sides are posts and the space's own uprights stand behind them. Only the
// uprights and the decks (bottom, top, shelves) are worked out here, from voidplan.js. Tested in src/plugins/cabinet-void.test.ts.
//
// Asked to hang (`hang`), it is a corner upper: the same box with no toe kick, its backs the hanging rails (they are whole sheets of the
// cabinet's plywood behind every deck), its wall gap smaller. A filler on the floor never reads `hang`.
import { frontLam, lamStrips, pieceItem, readPiece, sheetOf, stripItems, underLam } from "./laminate.js";
import { bandFor, bandList, bandPart, doorCore, doorStandOff, doorThick, grainFor } from "./cabinet.js";
import { blindStile } from "./blind.js";
import { pullsOf } from "./clearance.js";
import { gripParts } from "./handles.js";
import { pullPatch } from "./pulls.js";
import { partMesh } from "./mesh.js";
import { startedOver } from "./overrowplan.js";
import { freeName } from "./row.js";
import { planCabinet } from "./trim.js";
import { fillerStart } from "./trimsizes.js";
import { BEARING, disc, HINGE, TURNTABLE, turntableItems, turntables } from "./turntable.js";
import { squareDepth, trayFor, traysOn } from "./voidtray.js";
import { along, area, blankOf, corners, dot, edge, inset, layout, left, mouth, outlineProblem, plate, reach, seated, squareSides, sub, uprightsOf } from "./voidplan.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./cabinet.js").Part} Part */
/** @typedef {import("./row.js").Frame} Frame */
/** @typedef {import("./voidplan.js").V2} V2 */
/** @typedef {[number, number, number]} V3 */
/** What stands on a level: nothing but the shelf itself, a turntable, a slide-out tray, or (the bottom one only) a pull-out with its own front. @typedef {"shelf" | "turntable" | "tray" | "pullout"} Inside */
/** What the room asks for, checked. `outline` in the cabinet's own axes (voidplan.js), `wall[i]` whether edge i is a wall, `turn` how far the
 * front beside each end turns in toward this one (radians, 0 in line), `fillers` the strips asked for (null: worked out here).
 * @typedef {{ outline: V2[], wall: boolean[], width: number, frame: Frame, turn: { left: number, right: number },
 *   fillers: { left: number | null, right: number | null }, shelves: number, hinge: "left" | "right" | null, replace: number | null, top?: number,
 *   hang?: { bottom: number, height: number, open?: true, pull?: number }, inside?: Inside[] }} VoidAsk `top`: how high the
 * cabinets beside it are above the floor; left out, the project's height. `hang`: an upper, its bottom above the floor and how tall it is, `open` its shelves with no doors. `inside`: what is
 * on each level, the bottom's first; left out, nothing on any */
/** What a planned filler is, for the room to say: its doors, how wide they open, its floor (m²), and how it goes in: "any" time, "first" (before what stands
 * beside it), or "built" (no straight way in past the walls: put together where it stands).
 * @typedef {{ doors: number, opening: number, deep: number, floor: number, goes: "any" | "first" | "built", strips: { left: number, right: number } }} VoidInfo */

/** A pull-out right out: its front from `x0` to `x1` along the front and as far as `out` in front of it, its pull with it; how wide and deep it is inside, and how high
 * each of its levels is. @typedef {{ x0: number, x1: number, out: number, wide: number, deep: number, levels: 1 | 2, clear: number }} Pulled */
/** One step of putting it together: the pieces (by name) that go on together, and the way they come from (a direction in the cabinet's axes, null for
 * the first, laid down). `pass`: how far the decks go past the right and left ends of the piece they are set in (less than 0: stop short of it),
 * facing its dados; `to`: the piece the end of this one meets.
 * @typedef {{ kind: "lay" | "decks" | "upright" | "post" | "kick" | "filler" | "strips" | "tray" | "turntable" | "pullout" | "door" | "front", pieces: string[], from: V3 | null, pass?: { right: number, left: number }, to?: string,
 *   mid?: { back: number, over: number }, on?: string[], gap?: number }} VoidStep `gap`: how far apart a tray's two strips stand; `mid`: a turntable's middle, back from the decks' front edge and over from the left post's inner face;
 * `on`: the level each stands on. It goes in from the front tilted */

const IN = 0.0254;
const MM = 0.001;
/** The first name a filler takes. */
export const VOID_NAME = "Void filler 1";
/** The first name one that hangs takes. */
export const CORNER_NAME = "Corner upper 1";
/** The name of its bottom: what tells the room (and this plugin) one of these from a square cabinet. */
export const VOID_BOTTOM = "Void bottom";
/** The most shelves one takes. */
export const MAX_SHELVES = 6;
/** Left at a wall, to scribe to: the room's own allowance (room-layout fillrun.js scribeRoom). A starting value. @param {boolean} metric */
export const wallGap = (metric) => (metric ? 12 * MM : IN / 2);
/** Left at a wall behind one that hangs: it is screwed to the wall, so only what a corner out of square takes. A starting value: no
 * maker's figure was found. @param {boolean} metric */
export const hungGap = (metric) => (metric ? 3 * MM : IN / 8);
/** Left at a cabinet or an appliance, to slide in by. A starting value: no maker's figure was found. @param {boolean} metric */
export const besideGap = (metric) => (metric ? 1.5 * MM : IN / 16);
/** The room between a deck and a post it passes, and between a post and an upright. A starting value, the planner's own panel gap. */
const CLEAR = IN / 32;
/** The narrowest strip of deck kept beside a post, and the narrowest filler strip. Starting values. */
const LEAST_DECK = IN;
const LEAST_STRIP = 0.75 * IN;
/** A front that turns in past this has no room to open against its neighbour: 100 degrees. */
const MOST_TURN = (100 * Math.PI) / 180;
/** In line: less than a degree. */
const IN_LINE = Math.PI / 180;
/** Tops this near are one: the project's own number is kept. */
const SAME_TOP = 0.0001;
/** No base cabinet is this high: a wrong number, not a height. */
const HIGHEST = 2;
/** No upper hangs from higher than this, or is taller: a wrong number. */
const HUNG_MOST = 3;

/** @param {string} line @returns {never} */
const refuse = (line) => {
  throw new Error(line);
};
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
/** @param {unknown} v @returns {v is number} */
const finite = (v) => typeof v === "number" && Number.isFinite(v);
/** @param {unknown} v @returns {v is V2} */
const point = (v) => Array.isArray(v) && v.length === 2 && v.every((x) => finite(x) && Math.abs(x) < 1000);

/** The room's question, checked and in the cabinet's own axes. Throws the one line. @param {unknown} data @returns {VoidAsk} */
export function readVoid(data) {
  if (!plain(data)) return refuse("Say what shape the space is.");
  const { outline, wall, front, turn, fillers, shelves, hinge, replace, top, hang, inside } = data;
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > 12 || !outline.every(point)) return refuse("The space needs 3 to 12 corners.");
  if (!Array.isArray(wall) || wall.length !== outline.length || !wall.every((w) => typeof w === "boolean")) return refuse("Say which sides of the space are walls.");
  if (!plain(front) || !point(front.at) || !point(front.dir) || !finite(front.width) || !(front.width > 0)) return refuse("Say where the front of the space is.");
  const at = front.at;
  const l = Math.hypot(...front.dir);
  if (!(Math.abs(l - 1) < 1e-6)) return refuse("Say which way the front of the space runs.");
  const x = /** @type {V2} */ ([front.dir[0] / l, front.dir[1] / l]);
  const own = /** @type {V2[]} */ (outline.map((p) => [dot(sub(p, at), x), dot(sub(p, at), left(x))]));
  for (const p of own.slice(0, 2)) if (Math.abs(p[1]) < 1e-6) p[1] = 0;
  const bad = outlineProblem(own);
  if (bad) return refuse(bad);
  if (own[0][0] > 1e-6 || own[1][0] < front.width - 1e-6) return refuse("The front of the space is not on its outline.");
  // Read off a float: an end that is the opening's is exactly it.
  if (Math.abs(own[0][0]) < 1e-6) own[0][0] = 0;
  if (Math.abs(own[1][0] - front.width) < 1e-6) own[1][0] = front.width;
  const turns = plain(turn) ? turn : {};
  const side = (/** @type {"left" | "right"} */ k) => {
    const v = turns[k] ?? 0;
    if (!finite(v) || Math.abs(v) > Math.PI) return refuse("Say how the fronts beside the space turn.");
    return Math.max(0, v);
  };
  const strips = plain(fillers) ? fillers : {};
  const strip = (/** @type {"left" | "right"} */ k) => {
    const v = strips[k] ?? null;
    if (v !== null && !(finite(v) && v >= 0 && v < 1)) return refuse("A filler strip is 0 or wider.");
    return /** @type {number | null} */ (v);
  };
  const n = shelves ?? 1;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_SHELVES) return refuse(`Choose 0 to ${MAX_SHELVES} shelves.`);
  if (hinge !== undefined && hinge !== null && hinge !== "left" && hinge !== "right") return refuse("A door hinges on its left or its right.");
  if (replace !== undefined && replace !== null && !(typeof replace === "number" && Number.isSafeInteger(replace) && replace >= 0)) return refuse("Say which filler to replace.");
  if (top !== undefined && !(finite(top) && top > 0 && top < HIGHEST)) return refuse("Say how high the cabinets beside the space are.");
  if (hang !== undefined && !(plain(hang) && finite(hang.bottom) && hang.bottom > 0 && hang.bottom < HUNG_MOST && finite(hang.height) && hang.height > 0 && hang.height < HUNG_MOST)) return refuse("Say how high it hangs and how tall it is.");
  if (hang !== undefined && plain(hang) && hang.open !== undefined && typeof hang.open !== "boolean") return refuse("Say whether it has doors.");
  if (hang !== undefined && top !== undefined) return refuse("It hangs on the wall or stands on the floor, not both.");
  if (inside !== undefined && !(Array.isArray(inside) && inside.length === n + 1 && inside.every((x, i) => x === "shelf" || x === "turntable" || x === "tray" || (x === "pullout" && !i)))) return refuse("Say what is on each level.");
  // A pull-out has a front of its own under the door, up to `pull` over the cabinet's bottom.
  const pull = plain(hang) ? hang.pull : undefined;
  if (pull !== undefined && !(plain(hang) && finite(pull) && pull > 0 && pull < /** @type {number} */ (hang.height) && !hang.open)) return refuse("Say how tall the pull-out's front is: less than the cabinet, with a door over it.");
  if ((pull !== undefined) !== (Array.isArray(inside) && inside[0] === "pullout") || (pull !== undefined && n < 1)) return refuse("A pull-out goes on the bottom level of a cabinet that hangs, with a shelf over it.");
  const up = hang === undefined ? null : /** @type {{ bottom: number, height: number, open?: boolean, pull?: number }} */ (hang);
  return {
    outline: own, wall: /** @type {boolean[]} */ (wall), width: front.width,
    frame: { linear: [[x[0], -x[1], 0], [x[1], x[0], 0], [0, 0, 1]], translation: [at[0], at[1], up ? up.bottom : 0] },
    turn: { left: side("left"), right: side("right") }, fillers: { left: strip("left"), right: strip("right") },
    shelves: n, hinge: hinge ?? null, replace: /** @type {number | null} */ (replace ?? null), ...(top === undefined ? {} : { top: /** @type {number} */ (top) }), ...(up ? { hang: { bottom: up.bottom, height: up.height, ...(up.open ? { open: /** @type {const} */ (true) } : {}), ...(up.pull === undefined ? {} : { pull: up.pull }) } } : {}),
    ...(Array.isArray(inside) && inside.some((x) => x !== "shelf") ? { inside: /** @type {Inside[]} */ (inside) } : {}),
  };
}

/** The settings the front is planned with: the project's base cabinet, its doors, its own toe kick (it stands on the floor: a ladder is
 * square), fixed shelves in dados, and nothing on its ends. Its width and depth are set when the posts are known. Its height is the project's, or that of the
 * cabinets beside it where they are another: one countertop goes over them all.
 * @param {Sizes} draft @param {import("./project.js").Project | null} project @param {boolean} metric @param {VoidAsk} ask @param {string} name @returns {Sizes} */
function frontSizes(draft, project, metric, ask, name) {
  // The sheet the panel's next cabinet is cut from, when it is one of the project's; else the project's first, never another.
  const sheets = project?.stocks ?? [];
  const named = !sheets.length || sheets.some((x) => x.name === draft.stock && Math.abs(x.thickness - draft.thickness) < 1e-9);
  const sheet = named ? {} : { stock: sheets[0].name, thickness: sheets[0].thickness, frontThickness: sheets[0].thickness, doorThickness: 0, doorStock: "" };
  if (ask.hang) {
    const u = startedOver({ ...draft, ...sheet, ...clean }, "wall", project, metric, name, ask.width, null);
    return { ...u, ...clean, ...(ask.hang.pull ? frontPull(u, project) : {}), ...(ask.hang.open ? { layout: /** @type {const} */ ("shelves") } : {}), base: "none", height: ask.hang.height, shelves: ask.shelves, hingeSide: ask.hinge ?? u.hingeSide };
  }
  const s = startedOver({ ...draft, ...sheet, ...clean }, "base", project, metric, name, ask.width, null);
  const ladder = s.base === "toekick" ? null : project?.heights?.ladder ?? s.toeKick;
  const own = ladder === null ? s.height : s.height + ladder;
  const height = ask.top !== undefined && Math.abs(ask.top - own) > SAME_TOP ? ask.top : own;
  return {
    ...s, ...clean, base: "toekick", height, ...(ladder === null ? {} : { toeKick: ladder }),
    shelves: ask.shelves, hingeSide: ask.hinge ?? s.hingeSide,
  };
}
/** The pull of a pull-out's front: the project's for the drawers of an upper, and near the top of a front this tall, as the trash pull-out's is. The settings its cabinet
 * starts from have a door alone, so nothing has given them one yet. @param {Sizes} u @param {import("./project.js").Project | null} project @returns {Partial<Sizes>} */
function frontPull(u, project) {
  const own = /** @type {Partial<Sizes>} */ (pullPatch({ ...u, layout: "trash", trashUnit: "built", hung: true }, project?.pulls ?? null));
  return { ...own, ...((own.drawerPull ?? u.drawerPull) === "center" ? { drawerPull: /** @type {const} */ ("top") } : {}) };
}
/** What a filler never has, whatever the panel's next cabinet does. */
const clean = /** @type {const} */ ({
  layout: "doors", doors: "auto", front: "overlay", top: "full", shelfType: "fixed", back: false, nailers: "none", blind: "none",
  dados: true, dadoEnd: "stopped", fastener: "none", endLeft: "none", endRight: "none", openLeft: "none", openRight: "none", kickSkin: "none", apron: "none", bowl: "none",
});

/**
 * One end of the front: where its post's outer face goes, the filler strip beside it, and the cleat behind the strip. Worked from that end
 * inward. A strip spans from the fronts beside it to the doors, with nothing behind it but what is put there: at a blind end the shut
 * front's own upright, at any other a cleat that fills the way from the side to the post.
 * @param {{ turn: number, strip: number | null, own: number | null, reach: number, start: number, side: number | null, td: number, gap: number, metric: boolean, open?: boolean }} e `open` no doors to make room for, `start` the
 * first place a front may be (a wall's gap, an angled wall's at the doors' faces), `own` the side's outer face when
 * the side is square to the front, `reach` how far that end's upright comes into the opening, `side` how far it does in the
 * first thickness behind the front (null at a blind end)
 * @returns {{ post: number, strip: { from: number, width: number } | null, cleat: { from: number, width: number } | null }}
 */
function endOf({ turn, strip, own, reach: r, start, side, td, gap, metric, open: none = false }) {
  if (none) return { post: Math.max(start, r + CLEAR, own ?? 0), strip: null, cleat: null };
  if (turn > MOST_TURN) return refuse("The front beside this space closes over it: give it more room, or another front.");
  const inLine = turn < IN_LINE;
  // Beside a front that turns in, the two doors' faces meet this far along: their thickness at half the turn.
  const from = Math.max(start, inLine ? gap / 2 : td * Math.tan(turn / 2) + gap);
  const want = strip ?? (turn > Math.PI / 3 ? fillerStart(metric) : 0);
  if (inLine && !want && own !== null && from <= own + gap / 2 + 1e-9) return { post: own, strip: null, cleat: null };
  const post = Math.max(from - gap / 2, r + CLEAR, own ?? 0);
  const open = post + gap / 2 - from;
  const wide = Math.max(want, open > gap + IN / 4 ? open - gap : 0);
  if (!wide) return { post, strip: null, cleat: null };
  const width = Math.max(wide, LEAST_STRIP);
  const back = side === null ? null : Math.max(side + CLEAR, start);
  const p = Math.max(post, from + width + gap / 2, back === null ? 0 : back + LEAST_STRIP);
  return { post: p, strip: { from, width: p - gap / 2 - from }, cleat: back === null ? null : { from: back, width: p - back } };
}

/** Parts moved across the cabinet. @param {Part} p @param {number} x @param {string} [name] @returns {Part} */
const moved = (p, x, name = p.name) => ({ ...p, name, mesh: { ...p.mesh, name }, copies: p.copies.map((c) => ({ ...c, at: /** @type {V3} */ ([c.at[0] + x, c.at[1], c.at[2]]), name: name === p.name ? c.name : name })) });

/** The filler for a checked question, named and planned as a new one. @param {VoidAsk} ask
 * @param {{ draft: Sizes, project: import("./project.js").Project | null, metric: boolean, taken?: Set<string>, tell?: boolean }} at `tell`: say which levels take a tray too */
export const planVoid = (ask, at) => buildVoid(ask, frontSizes(at.draft, at.project, at.metric, ask, freeName(ask.hang ? CORNER_NAME : VOID_NAME, at.taken ?? new Set())), at.metric, at.tell);

/** A door as it swings, finished: from `x0` to `x1` along the front, its faces `back` and `face` in front of the box, its pull `pull` past its face.
 * @typedef {{ hinge: "left" | "right", x0: number, x1: number, back: number, face: number, pull: number }} Leaf */
/** The doors of a front planned as a plain cabinet whose left side is at `x`. @param {Part[]} doors @param {number} x @param {Sizes} s @returns {Leaf[]} */
function leavesOf(doors, x, s) {
  return doors.map((p) => {
    const x0 = p.copies[0].at[0] - (p.offset?.[0] ?? 0) + x;
    const hinge = /^left/i.test(p.name) ? "left" : /^right/i.test(p.name) ? "right" : s.hingeSide === "right" ? "right" : "left";
    return { hinge, x0, x1: x0 + (p.finished ?? p.blank)[0], back: doorStandOff(s), face: doorStandOff(s) + doorThick(s), pull: pullsOf(s).door };
  });
}

/** A deck's name, from the planner's for the same rail. @param {string} n */
const deckName = (n) => (n === "Bottom" ? VOID_BOTTOM : `Void ${n.toLowerCase()}`);
/** The decks of a front planned as a plain cabinet, each with the planner's name for it. The shelf over a pull-out, its divider, is the first shelf here. @param {Part[]} parts */
function decksOf(parts) {
  const all = parts.filter((p) => p.name === "Bottom" || p.name === "Top" || p.name === "Shelf").flatMap((p) => p.copies.map((c) => ({ p, at: c.at, n: c.name ?? p.name })));
  if (all.some((d) => d.n.startsWith("Divider"))) all.filter((d) => d.p.name === "Shelf").sort((a, b) => a.at[2] - b.at[2]).forEach((d, i, l) => { d.n = l.length > 1 ? `Shelf ${i + 1}` : "Shelf"; });
  return all;
}
/** A pull-out's own pieces in a front planned as a plain cabinet, but for its front. @param {Part} p */
const isPullOut = (p) => p.name === "Runner strip" || (/^Drawer /.test(p.name) && p.name !== "Drawer front");
/** Its pieces by the name they have here: it is the planner's drawer 1. @param {Part} p @returns {Part} */
const asPullOut = (p) => ({ ...p, copies: p.copies.map((c) => ({ ...c, name: (c.name ?? p.name).replace(/^Drawer 1\b/, "Pull-out") })) });
/** What it makes, or the line that stops it. @template T @param {() => T} make @returns {T | string} */
function attempt(make) {
  try {
    return make();
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Whether a piece can leave in a straight line past edges with these inward normals, and so come in by it. @param {V2[]} normals */
function wayOut(normals) {
  const ways = normals.flatMap((n) => /** @type {V2[]} */ ([n, [-n[1], n[0]], [n[1], -n[0]]]));
  return !normals.length || ways.some((w) => normals.every((n) => dot(w, n) >= -1e-6));
}

/**
 * The filler with the settings its front is planned with (frontSizes; kept in the document, so it is planned again the same). Throws the
 * one line that says what stops it.
 * @param {VoidAsk} ask @param {Sizes} s @param {boolean} metric @param {boolean} [tell] say which levels take a tray, whatever is asked for
 * @returns {{ name: string, sizes: Sizes, from: Sizes, parts: Part[], shown: Part[], frame: Frame, hung?: number, leaves?: Leaf[], rounds?: number[], trays?: ({ wide: number, deep: number } | null)[], noTray?: string, slide?: { x0: number, x1: number, out: number }, pulled?: Pulled, info: VoidInfo, steps: VoidStep[] }} `hung` how high its bottom hangs, `leaves` its doors as they swing, `rounds` how wide a turntable each level takes (the bottom's first, 0 for none); `sizes` as built (its front's width and its
 * toe kick's setback worked out), `from` the settings given, to keep; `shown` what is bought and only drawn (the doors' edge pulls)
 */
export function buildVoid(ask, s, metric, tell = false) {
  const name = s.name;
  const t = s.thickness;
  const gaps = ask.outline.map((_, i) => (i && ask.wall[i] ? (ask.hang ? hungGap(metric) : wallGap(metric)) : besideGap(metric)));
  const shape = { outline: ask.outline, width: ask.width, gaps, t };
  const sq = squareSides(shape);
  const td = doorThick(s) + doorStandOff(s);
  // A wall goes on in front of the space: the fronts keep its gap there too.
  const [m0, m1] = [mouth(shape, 0), mouth(shape, -td)];
  const n = ask.outline.length;
  const shut = { left: ask.outline[0][0] < -1e-6, right: ask.outline[1][0] > ask.width + 1e-6 };
  const sides = reach(shape, t);
  const starts = { left: Math.max(m0.left, ask.wall[n - 1] ? m1.left : 0), right: ask.width - Math.min(m0.right, ask.wall[1] ? m1.right : ask.width) };
  // The posts are as deep as the planner's toe kick needs, or less where the space is shallower, with the kick set back less.
  const least = blindStile(metric);
  // One that hangs has no kick, and its posts stay short: what turns or slides inside passes behind them.
  const full = ask.hang ? least : 2 * (s.toeSetback + t) + CLEAR;
  const kick = s.base === "toekick" ? s.toeKick : 0;
  const open = !!ask.hang?.open;
  /** @type {Error | null} */
  let why = null;
  for (let depth = Math.max(full, least); depth >= least - 1e-9; depth = depth > least && depth - IN / 2 < least ? least : depth - IN / 2) {
    let posts;
    let l;
    let r;
    try {
      const in_ = reach(shape, depth);
      l = endOf({ turn: ask.turn.left, strip: ask.fillers.left, own: sq.left, reach: in_.left, start: starts.left, side: shut.left ? null : sides.left, td, gap: s.gap, metric, open });
      r = endOf({ turn: ask.turn.right, strip: ask.fillers.right, own: sq.right === null ? null : ask.width - sq.right, reach: ask.width - in_.right, start: starts.right, side: shut.right ? null : ask.width - sides.right, td, gap: s.gap, metric, open });
      posts = { left: l.post, right: ask.width - r.post, depth };
      if (!(posts.right - posts.left > 4 * t)) return refuse("The front is too narrow for a door once its ends are clear: choose another front, or leave it open.");
      const set = { ...shape, tongue: 0, notch: 0, front: 0, clear: CLEAR, least: LEAST_DECK, posts };
      layout(set);
    } catch (e) {
      why = /** @type {Error} */ (e);
      continue;
    }
    return made(posts, l, r);
  }
  throw why ?? new Error("The space is too shallow for a cabinet.");

  /** @param {{ left: number, right: number, depth: number }} posts @param {ReturnType<typeof endOf>} endL @param {ReturnType<typeof endOf>} endR */
  function made(posts, endL, endR) {
    const [stripL, stripR] = [endL.strip, endR.strip];
    // A cleat stands in front of the decks beside its post.
    const ledge = endL.cleat || endR.cleat ? t + CLEAR : 0;
    const uprights = uprightsOf(shape, posts);
    const ownL = sq.left !== null && Math.abs(sq.left - posts.left) < 1e-6;
    const ownR = sq.right !== null && Math.abs(sq.right - posts.right) < 1e-6;
    const deepL = ownL ? uprights[uprights.length - 1].length : posts.depth;
    const deepR = ownR ? uprights[0].length : posts.depth;
    if (Math.min(deepL, deepR) < least - 1e-6) return refuse("The space is too shallow for a cabinet with doors.");
    const toeSetback = Math.min(s.toeSetback, Math.min(deepL, deepR) / 2 - t - CLEAR / 2);
    const width = posts.right - posts.left;
    /** How far back the space is square behind the opening. */
    const square = () => squareDepth(uprights.map((u) => inset({ q: u.start, d: u.dir }, t)), posts.left + t, posts.right - t);
    // A pull-out under the door: two sections, the line between their fronts in the middle of the shelf between them.
    const pull = ask.hang?.pull ?? 0;
    /** @type {Partial<Sizes>} */
    const split = pull ? {
      layout: "sections", stack: "one", sections: 2, sec1In: "drawers", sec1Count: 1, sec1High: pull - (underLam(s)?.thickness ?? 0) - 1.5 * t, sec1Front: "door",
      sec2In: "shelves", sec2Count: ask.shelves - 1, sec2Front: "door", runner: 0, faceMount: false, pullOut: { deep: square() },
      // Both fronts are the one sheet.
      frontThickness: doorCore(s),
    } : {};
    /** The front as a plain cabinet, its sides `depth` deep. @param {number} depth @param {{ z0: number, z1: number }[]} [keepOff] the trays' strips */
    const front = (depth, keepOff) => {
      const p = planCabinet({ ...s, ...split, width, depth, toeSetback, ...(ask.hang ? { hung: /** @type {const} */ (true) } : {}), ...(keepOff ? { keepOff } : {}) }, metric);
      // The planner's drawer 1 is the pull-out here, and its sections the pull-out and the door.
      return p.error ? refuse(!pull ? p.error : /^The sections do not fit/.test(p.error) ? "No room is left for a door over the pull-out: make its front shorter." : p.error.replace(/\bDrawer 1\b/, "The pull-out")) : p;
    };
    // The trays stand on the decks, and the decks are where they are with none: the front is planned again only for its hinges to miss them.
    const slid = (ask.hang && tell) || ask.inside?.includes("tray") ? traysOf(front(deepL).parts) : null;
    const { parts: L, grips = [] } = front(deepL, slid?.off);
    const R = Math.abs(deepL - deepR) < 1e-9 ? L : front(deepR, slid?.off).parts;
    /** @param {Part[]} parts @param {string} n */
    const one = (parts, n) => parts.find((p) => p.name === n) ?? refuse(`The planner made no ${n.toLowerCase()}.`);
    const sideL = one(L, "Left side");
    const doors = L.filter((p) => /door$/i.test(p.name));
    const under = L.filter((p) => p.name === "Drawer front");
    /** @type {Part[]} */
    const parts = [
      ...[...doors, ...under.map(asPullOut)].map((p) => moved(p, posts.left)),
      moved(sideL, posts.left, ownL ? "Void left side" : "Void left post"),
      moved(one(R, "Right side"), posts.left, ownR ? "Void right side" : "Void right post"),
    ];
    // The laminate under it covers the whole floor between its backs, and both posts: not the plain cabinet's bottom the front was planned with.
    const lam = underLam(s);
    const floor = () => blankOf([...corners(shape, t, posts), [posts.left, 0], [posts.left, deepL], [posts.right, 0], [posts.right, deepR]], [[1, 0], ...uprights.map((u) => u.dir)]);
    const covered = (/** @type {import("./cabinet.js").BomItem[]} */ bom) => bom.map((b) => (lam && readPiece(b.item)?.what === "underside" ? pieceItem(lam, "underside", ...floor()) : b));
    // The decks: where the planner put its rails, with its front edge, tongues and notches, in the space's shape.
    const rails = decksOf(L);
    /** What each rail's outline is, for which uprights it reaches. @type {{ deck: V2[], deep: number }[]} */
    const decks = [];
    for (const { p, at: a, n } of rails) {
      const ys = [...new Set(p.mesh.positions.map((v) => Math.round(v[1] * 1e7)))].sort((x, y) => x - y);
      const { deck } = layout({ ...shape, tongue: t - a[0], notch: ys.length > 2 ? a[1] + ys[1] / 1e7 : a[1], front: a[1], ledge, clear: CLEAR, least: LEAST_DECK, posts });
      decks.push({ deck, deep: a[0] });
      const kind = p.name === "Bottom" ? VOID_BOTTOM : `Void ${p.name.toLowerCase()}`;
      const { mesh, blank, at: lo } = plate(kind, deck, p.blank[2]);
      parts.push({ name: kind, material: p.material, blank, copies: [{ at: [lo[0], lo[1], a[2]], name: n === "Bottom" ? VOID_BOTTOM : `Void ${n.toLowerCase()}` }], mesh, grain: grainFor(s, p.name, blank), ...(p.bom ? { bom: n === "Bottom" ? covered(p.bom) : p.bom } : {}) });
    }
    // The space's own uprights, each with the decks' dados run right across it: both their ends are out of sight.
    const high = s.height;
    let no = 0;
    /** The uprights that are made, in order round the space from the front's right end, with their names. @type {{ u: import("./voidplan.js").Upright, name: string }[]} */
    const round = [];
    uprights.forEach((u, i) => {
      if (i === 0 && ownR) return void round.push({ u, name: "Void right side" });
      if (i === uprights.length - 1 && ownL) return void round.push({ u, name: "Void left side" });
      // A side so short that its post stands in front of all of it holds nothing: it is left out.
      if (!decks.every((d) => seated(d.deck, u, d.deep) >= LEAST_DECK)) return;
      no++;
      const size = /** @type {V3} */ ([u.length, t, high]);
      const cuts = rails.map((r) => ({ min: /** @type {V3} */ ([0, t - s.dadoDepth, r.at[2] - s.fit / 2]), max: /** @type {V3} */ ([u.length, t, r.at[2] + t + s.fit / 2]) }));
      const n = `Void back ${no}`;
      round.push({ u, name: n });
      parts.push({
        name: n, material: sideL.material, blank: size, mesh: partMesh(n, size, cuts), grain: grainFor(s, "Void back", size),
        copies: [{ at: [u.start[0], u.start[1], 0], name: n, turn: [[u.dir[0], -u.dir[1], 0], [u.dir[1], u.dir[0], 0], [0, 0, 1]] }],
      });
    });
    parts.push(...L.filter((p) => p.name === "Toe kick").map((p) => moved(p, posts.left)));
    // The filler strips stand in line with the doors, as tall as they are.
    const door = open ? null : doors[0];
    const foot = (/** @type {Part} */ p) => p.copies[0].at[2] - (p.offset?.[2] ?? 0);
    const z0 = under.length ? foot(under[0]) : door ? foot(door) : 0;
    const tall = door ? (under.length ? foot(door) - z0 : 0) + (door.finished ?? door.blank)[2] : 0;
    for (const [cleat, right] of /** @type {const} */ ([[endL.cleat, false], [endR.cleat, true]])) {
      if (!cleat) continue;
      const n = right ? "Void right cleat" : "Void left cleat";
      const size = /** @type {V3} */ ([cleat.width, t, s.height - kick]);
      parts.push({ name: n, material: sideL.material, blank: size, copies: [{ at: [right ? ask.width - cleat.from - cleat.width : cleat.from, 0, kick], name: n }], mesh: partMesh(n, size), grain: grainFor(s, "Blind stile", size) });
    }
    for (const [strip, right] of /** @type {const} */ ([[stripL, false], [stripR, true]]))
      if (strip && door) parts.push(stripPart(s, metric, s.dealerFronts ? sideL.material : door.material, [strip.width, s.dealerFronts ? t : doorThick(s), tall], [right ? ask.width - strip.from - strip.width : strip.from, s.dealerFronts ? -td+doorThick(s)-t : -td, z0], right ? "Void right filler" : "Void left filler"));
    const rounds = ask.hang || ask.inside ? roundsOf() : null;
    const spin = ask.inside?.includes("turntable") && rounds ? spun(rounds) : null;
    if (spin) parts.push(spin.part);
    if (slid?.parts) parts.push(...slid.parts);
    const pulled = under.length ? pulledOf(under[0]) : null;
    if (pulled) parts.push(...pulled.parts.map((p) => moved(p, posts.left)));
    checkWood(parts);
    const normals = ask.outline.map((p, i) => ({ n: left(edge(ask.outline, i).d), wall: i > 0 && ask.wall[i] })).slice(1);
    // Behind a blind end the neighbour stands in front of it.
    /** @type {VoidInfo["goes"]} */
    const goes = !wayOut(normals.filter((x) => x.wall).map((x) => x.n)) ? "built" : wayOut([...normals.map((x) => x.n), ...(shut.left || shut.right ? [/** @type {V2} */ ([0, 1])] : [])]) ? "any" : "first";
    return {
      steps: stepsOf(round, decks[0], parts, { posts: [...(ownR ? [] : ["Void right post"]), ...(ownL ? [] : ["Void left post"])], spin: spin?.step, slide: slid?.steps, pull: pulled?.steps }),
      name, from: s, sizes: { ...s, width, depth: Math.max(...ask.outline.map((p) => p[1])), toeSetback }, parts, shown: gripParts(grips).map((g) => moved(g, posts.left)), frame: ask.frame, ...(ask.hang ? { hung: ask.hang.bottom, leaves: leavesOf(doors, posts.left, s), rounds: rounds?.wide, ...(slid ? { trays: slid.takes, ...(slid.why ? { noTray: slid.why } : {}), ...(slid.slide ? { slide: slid.slide } : {}) } : {}), ...(pulled ? { pulled: pulled.way } : {}) } : {}),
      info: {
        doors: doors.length, opening: width - 2 * t, deep: Math.max(...ask.outline.map((p) => p[1])), floor: area(ask.outline),
        goes,
        strips: { left: stripL?.width ?? 0, right: stripR?.width ?? 0 },
      },
    };

    /** The pull-out: where its front goes when it is right out, taken to come out as far as its box is long, and how it goes in. @param {Part} face */
    function pulledOf(face) {
      const part = (/** @type {string} */ n) => one(L, n);
      const long = part("Drawer side").blank[1];
      const x0 = face.copies[0].at[0] - (face.offset?.[0] ?? 0) + posts.left;
      const [bottom, shelf] = [part("Drawer bottom"), L.find((p) => p.name === "Drawer shelf")];
      const floor = bottom.copies[0].at[2] + bottom.blank[2];
      const parts = L.filter(isPullOut).map(asPullOut);
      const named = (/** @type {Part[]} */ l) => l.flatMap((p) => p.copies.map((c) => c.name ?? p.name));
      const strips = parts.filter((p) => p.name === "Runner strip");
      const [a, b] = strips.map((p) => p.copies[0].at[0]).sort((u, v) => u - v);
      /** @type {VoidStep[]} */
      const steps = [
        { kind: "strips", pieces: named(strips), from: [0, -1, 0], on: [VOID_BOTTOM], gap: b - a - strips[0].blank[0] },
        { kind: "pullout", pieces: named(parts.filter((p) => !strips.includes(p))), from: [0, -1, 0] },
        { kind: "front", pieces: named([asPullOut(face)]), from: [0, -1, 0] },
      ];
      return {
        parts,
        way: {
          x0, x1: x0 + (face.finished ?? face.blank)[0], out: long + doorThick(s) + pullsOf(/** @type {Sizes} */ ({ ...s, ...split })).drawer, wide: part("Drawer sub-front").blank[0], deep: long - 2 * s.drawerThickness,
          levels: /** @type {1 | 2} */ (shelf ? 2 : 1), clear: shelf ? shelf.copies[0].at[2] - floor : pull - t / 2 - floor,
        },
        steps,
      };
    }
    /** The tray each level takes, and the trays asked for. @param {Part[]} plain the front's parts with no tray in it */
    function traysOf(plain) {
      const z = decksOf(plain).map((d) => ({ z: d.at[2], name: deckName(d.n) })).sort((a, b) => a.z - b.z);
      const deep = square();
      /** Levels one height take one tray. @type {Map<number, import("./voidtray.js").Tray | string>} */
      const known = new Map();
      const each = z.slice(1).map((d, i) => {
        if (pull && !i) return "The pull-out is there.";
        const high = d.z - z[i].z - t;
        const key = Math.round(high * 1e6);
        if (!known.has(key)) known.set(key, attempt(() => trayFor(s, { width, deep, high, metric })));
        return /** @type {import("./voidtray.js").Tray | string} */ (known.get(key));
      });
      const takes = each.map((x) => (typeof x === "string" ? null : x.inside));
      const one = /** @type {import("./voidtray.js").Tray | undefined} */ (each.find((x) => typeof x !== "string"));
      const slide = one && { ...one.slide, x0: one.slide.x0 + posts.left, x1: one.slide.x1 + posts.left };
      // Why none does, when none does.
      const why = one ? "" : `${each[each.length - 1]}`;
      const on = (ask.inside ?? []).flatMap((x, i) => (x === "tray" ? [i] : []));
      if (!on.length) return { takes, slide, why };
      for (const i of on) if (typeof each[i] === "string") return refuse(`Level ${i + 1} from the bottom takes no slide-out tray. ${each[i]}`);
      const tray = /** @type {import("./voidtray.js").Tray} */ (each[on[0]]);
      const floors = on.map((i) => z[i].z + t);
      const made = traysOn(tray, posts.left, floors);
      const names = made.flatMap((p) => p.copies.map((c) => c.name ?? p.name));
      /** @type {VoidStep[]} */
      const steps = [
        { kind: "strips", pieces: names.filter((n) => / strip$/.test(n)), from: [0, -1, 0], on: on.map((i) => z[i].name), gap: tray.gap },
        { kind: "tray", pieces: names.filter((n) => !/ strip$/.test(n)), from: [0, -1, 0] },
      ];
      return { takes, slide, why, parts: made, steps, off: floors.map((f) => ({ z0: f, z1: f + tray.strip })) };
    }
    /** The turntable each level takes, and where its middle is. */
    function roundsOf() {
      // Either post may carry the hinges: the hinge side can be changed later.
      const [l, r] = [posts.left + t, posts.right - t];
      const boxes = [
        { x0: posts.left, x1: l, y0: 0, y1: deepL }, { x0: r, x1: posts.right, y0: 0, y1: deepR },
        ...(open ? [] : [{ x0: l, x1: l + HINGE.in, y0: 0, y1: HINGE.back }, { x0: r - HINGE.in, x1: r, y0: 0, y1: HINGE.back }]),
        ...(endL.cleat ? [{ x0: endL.cleat.from, x1: endL.cleat.from + endL.cleat.width, y0: 0, y1: t }] : []),
        ...(endR.cleat ? [{ x0: ask.width - endR.cleat.from - endR.cleat.width, x1: ask.width - endR.cleat.from, y0: 0, y1: t }] : []),
      ];
      const xs = ask.outline.map((p) => p[0]);
      const at = levels();
      const out = turntables({
        lines: [...uprights.map((u) => inset({ q: u.start, d: u.dir }, t)), { q: [0, rails[0].at[1]], d: [1, 0] }], boxes,
        span: { x0: Math.min(...xs), x1: Math.max(...xs), y0: 0, y1: Math.max(...ask.outline.map((p) => p[1])) },
        opening: r - l, hinges: open ? 0 : Math.min(2, doors.length), heights: at.slice(1).map((z, i) => z.z - at[i].z - t), t, metric,
      });
      return pull ? { ...out, wide: out.wide.map((w, i) => (i ? w : 0)) } : out;
    }
    /** The decks from the bottom up: where each is, and its name. */
    function levels() {
      return rails.map((d) => ({ z: d.at[2], name: deckName(d.n) })).sort((a, b) => a.z - b.z);
    }
    /** The turntables asked for: one size, the least of theirs, so one fits where another did. @param {{ at: V2, wide: number[] }} o */
    function spun({ at, wide }) {
      const on = (ask.inside ?? []).flatMap((x, i) => (x === "turntable" ? [i] : []));
      const none = on.filter((i) => !wide[i]);
      if (none.length) return refuse(`Level ${none[0] + 1} from the bottom is too tight for a 12 in turntable: choose a plain shelf there.`);
      const w = Math.min(...on.map((i) => wide[i]));
      const { mesh, blank, at: lo } = plate(TURNTABLE, disc(at, w), t);
      const all = levels();
      const names = on.map((_, k) => (on.length > 1 ? `${TURNTABLE} ${k + 1}` : TURNTABLE));
      /** @type {Part} */
      const part = {
        name: TURNTABLE, material: sideL.material, blank, mesh, grain: grainFor(s, "Shelf", blank), bom: turntableItems(w),
        copies: on.map((i, k) => ({ at: /** @type {V3} */ ([lo[0], lo[1], all[i].z + t + BEARING]), name: names[k] })),
      };
      /** @type {VoidStep} */
      const step = { kind: "turntable", pieces: names, from: [0, -1, 0], mid: { back: at[1] - rails[0].at[1], over: at[0] - posts.left - t }, on: on.map((i) => all[i].name) };
      return { part, step };
    }
  }
}

/**
 * The order it goes together in, one straight move a step. The decks are cut to the space's shape, so they set every angle: the longest
 * upright is laid down, the decks stand in its dados, and each next upright is pressed square onto their edges, working both ways round
 * from it. A post slides in from the front, its dados open at the back; then the kick, the filler strips and the doors. No step needs a
 * piece bent, tilted or left out until later (tested: each piece moved in along its way, past every piece already there).
 * @param {{ u: import("./voidplan.js").Upright, name: string }[]} round @param {{ deck: V2[], deep: number }} d a deck, and how far behind the uprights' outer faces its edge is
 * @param {Part[]} parts @param {{ posts: string[], spin?: VoidStep, slide?: VoidStep[], pull?: VoidStep[] }} o `spin` the turntables' step: the one piece that is tilted, and the one that comes out again; `slide` the trays' steps, `pull` a pull-out's
 * @returns {VoidStep[]}
 */
function stepsOf(round, d, parts, { posts, spin, slide = [], pull = [] }) {
  const names = (/** @type {RegExp} */ re) => parts.flatMap((p) => p.copies.map((c) => c.name ?? p.name)).filter((n) => re.test(n));
  const backs = round.filter((r) => r.name.startsWith("Void back"));
  const first = (backs.length ? backs : round).reduce((a, b) => (b.u.length > a.u.length + 1e-9 ? b : a));
  const at = round.indexOf(first);
  const inward = (/** @type {{ u: import("./voidplan.js").Upright }} */ r) => left(r.u.dir);
  /** @param {V2} n @param {1 | -1} k @returns {V3} */
  const way = (n, k) => [n[0] * k || 0, n[1] * k || 0, 0];
  // How far the decks' edge in the first upright's dados goes past its ends.
  const seat = along(first.u.start, inward(first), d.deep);
  const on = d.deck.filter((p) => Math.abs(dot(sub(p, seat), inward(first))) < 1e-6).map((p) => dot(sub(p, first.u.start), first.u.dir));
  const pass = { right: -Math.min(...on), left: Math.max(...on) - first.u.length };
  const FRONT = /** @type {V3} */ ([0, -1, 0]);
  /** @param {number} i @param {number} from @returns {VoidStep} */
  const press = (i, from) => ({ kind: "upright", pieces: [round[i].name], from: way(inward(round[i]), -1), to: round[from].name });
  return [
    { kind: "lay", pieces: [first.name], from: null },
    { kind: "decks", pieces: names(/^Void (bottom|top|shelf)/), from: way(inward(first), 1), pass },
    ...Array.from({ length: at }, (_, k) => press(at - 1 - k, at - k)),
    ...Array.from({ length: round.length - 1 - at }, (_, k) => press(at + 1 + k, at + k)),
    ...posts.map((n) => /** @type {VoidStep} */ ({ kind: "post", pieces: [n], from: FRONT })),
    ...names(/^Toe kick$/).map((n) => /** @type {VoidStep} */ ({ kind: "kick", pieces: [n], from: FRONT })),
    // A strip and its cleat are one piece by then, screwed together on the bench.
    ...names(/^Void (left|right) filler$/).map((n) => /** @type {VoidStep} */ ({ kind: "filler", pieces: [n, ...names(new RegExp(`^${n.replace("filler", "cleat")}$`))], from: FRONT })),
    ...pull.slice(0, 1),
    ...slide,
    ...(spin ? [spin] : []),
    ...pull.slice(1, 2),
    ...names(/door$/i).map((n) => /** @type {VoidStep} */ ({ kind: "door", pieces: [n], from: FRONT })),
    ...pull.slice(2),
  ];
}

/** "a", "a and b", "a, b and c". @param {string[]} l */
const listed = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);
/** A piece as a sentence names it: "back 2", "right post". @param {string} n */
const short = (n) => { const x = n.replace(/^Void /, ""); return `${x[0].toLowerCase()}${x.slice(1)}`; };

/**
 * The build order in words, a group of lines for each step, with the pieces those lines are about (a phone shows a step's
 * pieces in its picture). Flattened, it is `stepLines`, line for line. `say` writes a length. Screws are said, and no hole is drilled for them: clamps do not grip a
 * box whose sides are not square to each other, and the uprights' outer faces are never seen. `letter`: a piece's letter on its sheet, when it has one.
 * @param {VoidStep[]} steps @param {VoidInfo} info @param {(m: number) => string} say @param {(piece: string) => string} [letter]
 * @returns {{ pieces: string[], lines: string[] }[]}
 */
export function stepGroups(steps, info, say, letter = () => "") {
  const said = (/** @type {string} */ n) => `${short(n)}${letter(n) && ` (${letter(n)})`}`;
  /** @type {{ pieces: string[], lines: string[] }[]} */
  const groups = [];
  /** @type {string[]} */
  let out = [];
  let held = "";
  /** The piece laid down first, as the plan names it. @type {string[]} */
  let laid = [];
  const past = (/** @type {number} */ v, /** @type {string} */ end) => (Math.abs(v) < IN / 64 ? `level with its ${end} end` : `${say(Math.abs(v))} ${v > 0 ? "past" : "short of"} its ${end} end`);
  for (const s of steps) {
    out = [];
    groups.push({ pieces: s.pieces, lines: out });
    const what = s.pieces.map(said);
    if (s.kind === "lay") {
      held = what[0];
      laid = s.pieces.slice(0, 1);
      out.push(`Lay ${held} down, its dados up and its top away from you. Dry fit everything first.`);
    } else if (s.kind === "decks") {
      const list = [...what].sort((a, b) => Number(b.startsWith("bottom")) - Number(a.startsWith("bottom")));
      const all = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
      out.push(`Glue its dados and stand the ${all} in them: they go ${past(s.pass?.right ?? 0, "right")} and ${past(s.pass?.left ?? 0, "left")}.`);
    } else if (s.kind === "upright") out.push(`Press ${what[0]} straight onto the decks' edges, its end against ${said(s.to ?? "")}. Screw through it into each deck.`);
    else if (s.kind === "post") out.push(`Glue the dados of the ${what[0]} and slide it in from the front, level with the decks' fronts.`);
    else if (s.kind === "kick") out.push(`Glue the ${what[0]} in between, under the bottom.`);
    else if (s.kind === "filler" && what[1]) out.push(`Screw the ${what[1]} to the back of the ${what[0]}, level with it at the door. Slide them in against the post and screw through the post into the cleat.`);
    else if (s.kind === "filler") out.push(`Screw the ${what[0]} on from inside, through the upright behind it.`);
    else if (s.kind === "strips") {
      const on = (s.on ?? []).map(said);
      out.push(`Preview shows ${listed(what)} down on ${listed(on.map(x => `the ${x}`))}, each against its post and level with the post's front. A pair stands ${say(s.gap ?? 0)} apart. ${STRIP_HOLD}`);
    } else if (s.kind === "tray") {
      const n = new Set(s.pieces.map((p) => /^Tray \d+/.exec(p)?.[0])).size;
      out.push(`Put ${n > 1 ? "each tray" : "the tray"} together on the bench: its sides on its front, the bottom in from behind, the back on it.`);
      out.push(`Screw the runners to the strips in the holes there, and a locking device under each front corner of ${n > 1 ? "each" : "the"} tray. Pull the runners out, set ${n > 1 ? "each" : "the"} tray on them and push it closed.`);
    } else if (s.kind === "turntable") {
      const many = what.length > 1;
      const on = (s.on ?? []).map(said);
      out.push(`Screw a bearing to the middle of ${many ? "each turntable's" : `the ${what[0]}'s`} underside. Over one corner hole of its other plate, drill a hole through the turntable your screwdriver fits in.`);
      out.push(`Tilt ${many ? `${what.slice(0, -1).join(", ")} and ${what[what.length - 1]}` : `the ${what[0]}`} in through the door opening, onto the ${on.length > 1 ? `${on.slice(0, -1).join(", ")} and ${on[on.length - 1]}` : on[0]}. The bearing's middle goes ${say(s.mid?.back ?? 0)} back from the shelf's front edge and ${say(s.mid?.over ?? 0)} over from the left post. Turn the hole to each corner and screw down through it.`);
    }
    else if (s.kind === "pullout") {
      const named = (/** @type {RegExp} */ re) => s.pieces.filter((n) => re.test(n)).map(said);
      const [shelf] = named(/shelf$/);
      out.push(`Put the pull-out together on the bench: its sides on the ${named(/sub-front$/)[0]}, the bottom in from behind${shelf ? `, the ${shelf} in the sub-front's dado` : ""}, then the back onto the bottom${shelf ? " with the shelf's tongue through its slot" : ""}.`);
      if (shelf) out.push(`Glue ${listed(named(/rail$/).map((n) => `the ${n}`))} along that shelf, level with its underside and against the sub-front and the back.`);
      out.push("Screw its runners to its strips in the holes there, and a locking device under each front corner. Pull the runners out, set it on them and push it closed.");
    } else if (s.kind === "front") out.push(`Screw the ${what[0]} on from inside it, its edges in line with the door's and the gap between them even.`);
    else out.push(`Hang the ${what[0]}.`);
  }
  // The first upright is screwed once the box can be turned over: before the first line that starts "Glue the ", or last.
  const screw = { pieces: laid, lines: [`Screw through ${held} into each deck.`] };
  const gi = groups.findIndex((g) => g.lines.some((l) => l.startsWith("Glue the ")));
  if (gi < 0) groups.push(screw);
  else {
    const g = groups[gi];
    const li = g.lines.findIndex((l) => l.startsWith("Glue the "));
    // Mid-step (a pull-out's rails): the step is said in two parts, the screws between them, as the lines always had it.
    if (li === 0) groups.splice(gi, 0, screw);
    else groups.splice(gi, 1, { pieces: g.pieces, lines: g.lines.slice(0, li) }, screw, { pieces: g.pieces, lines: g.lines.slice(li) });
  }
  return groups.filter((g) => g.lines.length);
}

/**
 * The build order in words, one line a step. `say` writes a length. `letter`: a piece's letter on its sheet, when it has one.
 * @param {VoidStep[]} steps @param {VoidInfo} info @param {(m: number) => string} say @param {(piece: string) => string} [letter] @returns {string[]}
 */
export function stepLines(steps, info, say, letter = () => "") {
  return stepGroups(steps, info, say, letter).flatMap((g) => g.lines);
}

/** How it goes into the kitchen, in words; "" when there is nothing to say. @param {VoidInfo["goes"]} goes */
export const goesLine = (goes) => (goes === "first" ? "Set it in before the cabinets beside it." : goes === "built" ? "It cannot slide in past the walls: put it together where it stands." : "");

/** A filler strip in door stock, banded as the doors are. @param {Sizes} s @param {boolean} metric @param {string} material @param {V3} size @param {V3} at @param {string} name @returns {Part} */
function stripPart(s, metric, material, size, at, name) {
  const band = bandFor(s, "fronts", metric);
  const grain = grainFor(s, "Blind panel", size);
  // Laminated as the doors beside it are: its wood a layer in from each face.
  const lam = frontLam(s);
  /** @type {import("./cabinet.js").BomItem[]} */
  const faces = lam ? [pieceItem(sheetOf(s), "filler face", size[2], size[0], 2)] : [];
  const whole = size;
  if (lam) {
    size = [size[0], size[1] - 2 * lam, size[2]];
    at = [at[0], at[1] + lam, at[2]];
  }
  if (!band) return { name, material, blank: size, copies: [{ at, name }], mesh: partMesh(name, size), grain, ...(lam ? { finished: whole, offset: /** @type {V3} */ ([0, lam, 0]), bom: faces } : {}) };
  const b = bandPart(name, size, [], [], /** @type {const} */ (["left", "right", "bottom", "top"]).map((edge) => ({ edge, band })), s.bandPremill);
  const metres = b.bands.reduce((m, e) => m + e.run + s.bandWasteEnd, 0);
  return {
    name, material, blank: b.blank, copies: [{ at: /** @type {V3} */ (at.map((v, k) => v + b.move[k])), name }], mesh: partMesh(name, b.blank), grain,
    bom: [...(lamStrips(s) ? stripItems(s, b.bands.map((e) => e.run), size[1]) : [{ item: `Edge banding, ${bandList(s, metric)[band.n - 1].label}`, qty: Math.ceil(metres * 1000 - 1e-6) / 1000, unit: /** @type {const} */ ("m") }]), ...faces],
    finished: [b.finished[0], whole[1], b.finished[2]], offset: [b.offset[0], b.offset[1] + lam, b.offset[2]], bands: b.bands,
  };
}
