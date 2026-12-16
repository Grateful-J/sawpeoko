// @ts-check
// "Uppers over it" / "Base under it" (docs/ONE-FLOW.md, F6): what the button would make for a selected row, or the one line that
// says why not. Pure (no app calls): main.js passes the row, the project, the draft and the cabinets already in the model, and
// makes what comes back in one batch. One new cabinet per span of overrow.js, started as a new cabinet is started from the panel
// (a preset, the project's height for its kind, no toe kick under a ladder base, the project's pulls; the draft carries the
// project's sheet and facing), at the span's width. Its depth is typed (a starting value: the preset's), its bottom the
// project's upper bottom (uppers) or the floor (base). Unit-tested in src/plugins/cabinet-overrowplan.test.ts.
import { applyPreset } from "./cabinet.js";
import { framesOverRow, spansOverRow } from "./overrow.js";
import { specialUpper } from "./specialuppers.js";
import { dealerStock, heightKind, projectHeight, shopPatch, withEdgeBand, withFacing, withSheets, withoutKick } from "./project.js";
import { pullPatch } from "./pulls.js";
import { sharedPatch } from "./shared.js";
import { apply, freeName, TOUCH } from "./row.js";
import { planCabinet } from "./trim.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./row.js").Frame} Frame */
/** A cabinet of the model, with its settings. @typedef {import("./row.js").Cab & { sizes: Sizes }} Standing */
/** What the button makes: for each span, the new cabinet's settings, plan and frame (in the model's axes).
 * @typedef {{ sizes: Sizes, planned: ReturnType<typeof planCabinet>, frame: Frame, over: string[] }} Made */
/** @typedef {{ mode: "uppers" | "base", error: string, there?: true } | { mode: "uppers" | "base", error?: undefined, line: string, depth: number, made: Made[], label: string, done: string }} Offer */

/** The name a new cabinet of each starting point starts with (the panel's own: PRESETS). */
export const FIRST = { wall: "Wall 1", base: "Base 1", tall: "Pantry 1" };

/** A new cabinet of `preset` as the panel starts one from `draft` under `project`: its kind's height from the project, no toe kick
 * under a ladder base, the project's pulls; then the width and depth (and name) given. @param {Sizes} draft @param {"wall" | "base" | "tall"} preset
 * @param {import("./project.js").Project | null} project @param {boolean} metric @param {string} name @param {number} width @param {number | null} depth */
export function startedOver(draft, preset, project, metric, name, width, depth) {
  const started = applyPreset({ ...draft, name: FIRST[preset] }, preset, metric);
  let s = project?.base === "frame" ? withoutKick(started) : started;
  const h = projectHeight(project, heightKind(started));
  if (h !== null) s = { ...s, height: h };
  s = { ...s, ...sharedPatch(s, project?.shared), ownShared: false };
  s = { ...s, ...pullPatch(s, project?.pulls ?? null), ownPulls: false };
  s = withSheets({ ...s, ...shopPatch(project) }, project);
  return { ...s, name, width, depth: depth ?? started.depth };
}

/** The cabinets of a row that are selected, in the row's order: the row a selection of some of its cabinets makes its offer from.
 * @template {{ id: number }} T @param {T[]} row @param {Set<number>} ids @returns {T[]} */
export const selectedOf = (row, ids) => row.filter((c) => ids.has(c.id));

/** The panel draft can still be on the app defaults after opening a saved project.
 * Keep a matching sheet, otherwise take the selected cabinet's project sheet or the main one.
 * @param {Sizes} start @param {Sizes} base @param {import("./project.js").Project | null} project @param {boolean} metric */
function spiceAbove(start, base, project, metric) {
  const stocks = project?.stocks ?? [];
  const match = (/** @type {Sizes} */ s) => stocks.find(x => x.name === s.stock && Math.abs(x.thickness-s.thickness) < 1e-9);
  const sheet = match(start) ?? match(base) ?? stocks[0];
  const s = {
    ...specialUpper(start, "spice", metric), name: start.name, width: start.width,
    ...(sheet ? { stock: sheet.name, thickness: sheet.thickness, frontThickness: sheet.thickness, doorStock: "", doorThickness: 0 } : {}),
    ...(project?.back ? { backThickness: project.back } : {}),
  };
  return dealerStock(project?.facing ? withFacing(s, project.facing) : withEdgeBand(s, project),project);
}

/** Whether a frame stands upright and square to the model's axes (turned in quarters at most): what a row on a wall is. @param {Frame} w */
const plain = (w) => Math.abs(w.linear[2][0]) < 1e-6 && Math.abs(w.linear[2][1]) < 1e-6 && Math.abs(w.linear[2][2] - 1) < 1e-6 && w.linear.every((r) => r.every((v) => Math.min(Math.abs(v), Math.abs(Math.abs(v) - 1)) < 1e-6));

/**
 * Whether two cabinets' boxes share space: more than TOUCH along z and along each box's own sides (the axes that can part two
 * upright boxes), so a row standing at any angle is measured as it stands.
 * @param {Frame} v @param {{ width: number, depth: number, height: number }} a @param {Frame} w @param {{ width: number, depth: number, height: number }} b
 */
function share(v, a, w, b) {
  const corners = (/** @type {Frame} */ f, /** @type {{ width: number, depth: number, height: number }} */ c) => [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => apply(f, [x * c.width, y * c.depth, z * c.height]))));
  const [p, q] = [corners(v, a), corners(w, b)];
  const axes = [[0, 0, 1], ...[v, w].flatMap((f) => [0, 1].map((k) => { const l = Math.hypot(f.linear[0][k], f.linear[1][k]) || 1; return [f.linear[0][k] / l, f.linear[1][k] / l, 0]; }))];
  return axes.every((u) => {
    const [s, t] = [p, q].map((pts) => pts.map((x) => x[0] * u[0] + x[1] * u[1] + x[2] * u[2]));
    return Math.min(Math.max(...s), Math.max(...t)) - Math.max(Math.min(...s), Math.min(...t)) > TOUCH;
  });
}

/**
 * The line that refuses, when a new cabinet would stand in one already in the model, else "". A box that only touches does not count.
 * @param {{ sizes: Sizes, frame: Frame }[]} made @param {import("./row.js").Cab[]} others
 */
export function standingIn(made, others) {
  for (const m of made) {
    const hit = others.find((o) => share(m.frame, m.sizes, o.world, o));
    if (hit) return `${hit.name} already stands where ${m.sizes.name} would go: move it, or delete it first.`;
  }
  return "";
}

/**
 * The offer for a selected row. Null when it is not a row of one kind (all base, or all wall; talls are left out) so there is
 * nothing to offer; else the line the note says and what is made, or the one line saying what to change.
 * @param {{ spice?: boolean, row: Standing[], others: Standing[], project: import("./project.js").Project | null, draft: Sizes, metric: boolean, taken: Set<string>, say: (m: number) => string, depths?: { uppers?: number | null, base?: number | null } }} p
 * @returns {Offer | null}
 */
export function overRowOffer(p) {
  const row = p.row.map((c) => ({ ...c, kind: heightKind(c.sizes) }));
  const bases = row.filter((c) => c.kind === "base").length;
  const walls = row.filter((c) => c.kind === "wall").length;
  if (p.spice && (row.length !== 1 || bases !== 1)) return { mode: "uppers", error: "Select one base cabinet for the spice rack." };
  if (!bases && !walls) return null;
  const mode = bases ? "uppers" : "base";
  if (bases && walls) return { mode, error: "This row has base and wall cabinets together: select a row of one kind." };
  const preset = mode === "uppers" ? "wall" : "base";
  const heights = p.project?.heights;
  if (!heights) return { mode, error: "Set the heights in Project setup first." };
  if (!row.every((c) => plain(c.world))) return { mode, error: "This row is turned off the room's axes: set it square in Room layout first." };
  const { spans, skipped } = spansOverRow(row, mode === "uppers" ? "base" : "wall");
  const gone = skipped.map((s) => `${s.name} ${s.why}: it is left out.`);
  if (!spans.length) return { mode, error: `Nothing to make here. ${gone.join(" ")}`.trim() };
  // The uppers hang at the upper bottom; the bases stand on the floor, or on the ladder when the project is a ladder base (its top).
  const bottom = mode === "uppers" ? heights.upperBottom : p.project?.base === "frame" ? heights.ladder : 0;
  const names = new Set(p.taken);
  const first = startedOver(p.draft, preset, p.project, p.metric, "x", spans[0].x1 - spans[0].x0, p.depths?.[mode] ?? null);
  if (!(first.depth > 0 && Number.isFinite(first.depth))) return { mode, error: "Type a depth more than 0." };
  const frames = framesOverRow(row, spans, first.depth, bottom);
  /** @type {Made[]} */
  const made = [];
  for (const [i, s] of spans.entries()) {
    const name = freeName(p.spice ? "Spice rack 1" : FIRST[preset], names);
    names.add(name);
    const start = startedOver(p.draft, preset, p.project, p.metric, name, s.x1 - s.x0, first.depth);
    const sizes = p.spice ? spiceAbove(start, row[0].sizes, p.project, p.metric) : start;
    const planned = planCabinet(sizes, p.metric);
    if (planned.error) return { mode, error: `${name} (${p.say(sizes.width)} over ${s.over.join(", ")}): ${planned.error}` };
    made.push({ sizes, planned, frame: frames[i], over: s.over });
  }
  // Nothing is made where a cabinet already stands. A row that has its uppers (or its bases) already is as it should be: nobody
  // asked for more, so it is said as a fact and not as something to move or delete.
  const stuck = standingIn(made, p.others);
  if (stuck) {
    const kin = p.others.filter((o) => heightKind(o.sizes) === preset);
    return made.every((m) => standingIn([m], kin)) ? { mode, there: true, error: `Cabinets already stand ${mode === "uppers" ? "over" : "under"} this row.` } : { mode, error: stuck };
  }
  const total = made.reduce((t, m) => t + m.sizes.width, 0);
  const h = made[0].sizes.height;
  const line =
    mode === "uppers"
      ? `Uppers over this row: ${p.say(total)}, ${p.say(first.depth)} deep, ${p.say(h)} high, from ${p.say(bottom)}.`
      : `Base cabinets under this row: ${p.say(total)}, ${p.say(first.depth)} deep, ${p.say(h)} high. A ladder base is made from the Rows panel as for any row.`;
  if (p.spice) return { mode, line, depth: first.depth, made, label: "Spice rack above", done: `Made ${made[0].sizes.name} above ${row[0].name}. Check the insert and clearances.` };
  const n = made.length;
  return { mode, line: [line, ...gone].join(" "), depth: first.depth, made, label: mode === "uppers" ? "Uppers over it" : "Base under it", done: `Made ${n} ${mode === "uppers" ? (n === 1 ? "upper" : "uppers") : n === 1 ? "base cabinet" : "base cabinets"} ${mode === "uppers" ? "over" : "under"} the row.` };
}
