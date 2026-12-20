// @ts-check
// What is kept of a void filler in the document, and the three things the Room layout plugin asks of this one about them
// (docs/adr/0015-plugins-asking-plugins.md): "void-offers" (what would be made in each of a few spaces, changing nothing), "make-void"
// (make one, or make one again where it stands) and "voids" (the ones in the model). Pure (no app calls): main.js reads the model and
// makes what comes back. The store is small (64 KB for the whole plugin), so an entry is too: the space in the filler's own axes to a
// micrometre, what was asked, and the settings its front was planned with. Planned again from that it is the same cabinet, which the
// assembly sheets do. Unit-tested in src/plugins/cabinet-voidkeep.test.ts.
import { describes, pack, unpack, validFrame } from "./keep.js";
import { apply } from "./row.js";
import { buildVoid, goesLine, planVoid, readVoid, stepLines } from "./voidbox.js";
import { apart } from "./voidplan.js";

/** @typedef {import("./voidbox.js").VoidAsk} VoidAsk */
/** @typedef {import("./voidplan.js").V2} V2 */
/** @typedef {import("./row.js").Frame} Frame */
/** A filler as kept: `o` its outline, `w` its walls (one letter an edge, "1" a wall), `x` the opening, `t` the turns, `f` the strips asked for, `s` the shelves,
 * `h` the hinge side, `u` how high it hangs and how tall it is (an upper), `q` how high over its bottom a pull-out's front ends, `c` its front when it has no doors, `i` what is on its levels (one letter each from the bottom, LETTER), `by` how the room chose its front (the room's own words, kept for it); its settings (keep.js pack), frame and parts.
 * @typedef {{ o: V2[], w: string, x: number, t: [number, number], f?: [number | null, number | null], s: number, h?: "left" | "right", u?: [number, number], q?: number, c?: "open", i?: string, by?: string }} KeptSpace */
/** @typedef {import("./keep.js").Kept & { v: KeptSpace }} KeptVoid */

/** The document key they are under. */
export const VOIDS = "voids";
/** The most spaces asked about at once. */
export const MOST_ASKED = 6;
/** The longest note the room may leave with one. */
const BY_MAX = 80;
/** What is on a level, in one letter. @type {Record<import("./voidbox.js").Inside, string>} */
const LETTER = { shelf: "s", turntable: "t", tray: "p", pullout: "d" };
const IDENTITY = { at: [0, 0], dir: [1, 0] };
/** To a micrometre. @param {number} v */
const um = (v) => Math.round(v * 1e6) / 1e6;

/** @param {unknown} v */
const noteOf = (v) => (typeof v === "string" && v.length <= BY_MAX && /^[\x20-\x7e]*$/.test(v) ? v : "");

/** @param {VoidAsk} ask @param {import("./cabinet.js").Sizes} sizes the settings its front is planned with @param {boolean} metric @param {string} [by] */
export function packVoid(ask, sizes, metric, by = "") {
  const { left, right } = ask.fillers;
  /** @type {KeptSpace} */
  const v = {
    o: ask.outline.map(([x, y]) => [um(x), um(y)]), w: ask.wall.map((w) => (w ? "1" : "0")).join(""), x: um(ask.width), t: [um(ask.turn.left), um(ask.turn.right)], s: ask.shelves,
    ...(left === null && right === null ? {} : { f: [left, right] }), ...(ask.hinge ? { h: ask.hinge } : {}), ...(ask.hang ? { u: /** @type {[number, number]} */ ([um(ask.hang.bottom), um(ask.hang.height)]), ...(ask.hang.pull === undefined ? {} : { q: um(ask.hang.pull) }), ...(ask.hang.open ? { c: /** @type {const} */ ("open") } : {}) } : {}),
    ...(ask.inside ? { i: ask.inside.map((x) => LETTER[x]).join("") } : {}), ...(by ? { by } : {}),
  };
  return { v, ...pack(sizes, metric) };
}

/** A kept filler's space and settings, checked; null when it is not one. @param {unknown} kept @returns {{ ask: VoidAsk, sizes: import("./cabinet.js").Sizes, metric: boolean, by: string } | null} */
export function unpackVoid(kept) {
  if (!kept || typeof kept !== "object") return null;
  const { v, m, frame } = /** @type {Partial<KeptVoid>} */ (kept);
  if (!v || typeof v !== "object" || typeof v.w !== "string" || !Array.isArray(v.t)) return null;
  const metric = m === 1;
  const sizes = unpack(/** @type {KeptVoid} */ (kept), metric);
  const at = validFrame(frame);
  if (!sizes || !at) return null;
  try {
    const ask = readVoid({ outline: v.o, wall: [...v.w].map((c) => c === "1"), front: { ...IDENTITY, width: v.x }, turn: { left: v.t[0], right: v.t[1] }, fillers: Array.isArray(v.f) ? { left: v.f[0], right: v.f[1] } : undefined, shelves: v.s, hinge: v.h, ...(v.u === undefined ? {} : { hang: Array.isArray(v.u) ? { bottom: v.u[0], height: v.u[1], ...(v.q === undefined ? {} : { pull: v.q }), ...(v.c === "open" ? { open: true } : {}) } : null }),
      ...(v.i === undefined ? {} : { inside: typeof v.i === "string" ? [...v.i].map((c) => Object.entries(LETTER).find(([, l]) => l === c)?.[0] ?? null) : null }) });
    return { ask: { ...ask, frame: at }, sizes, metric, by: noteOf(v.by) };
  } catch {
    return null;
  }
}

/** A kept filler planned again: the cabinet that was made. Throws the planner's line. @param {unknown} kept */
export function rebuilt(kept) {
  const k = unpackVoid(kept);
  return k ? { ...buildVoid(k.ask, k.sizes, k.metric), metric: k.metric } : null;
}

/** The fillers standing in a model, each planned again from what is kept: only those whose entry describes the parts they have.
 * @param {unknown} store the document's entries @param {{ id: number, kind: string, name: string | null, label: string, parent: number | null }[]} nodes */
export function standing(store, nodes) {
  const all = store && typeof store === "object" && !Array.isArray(store) ? /** @type {Record<string, import("./keep.js").Stamp>} */ (store) : {};
  return nodes.flatMap((n) => {
    const kept = n.kind === "instance" ? all[`n${n.id}`] : undefined;
    if (!kept || !describes(kept, nodes.filter((c) => c.parent === n.id).map((c) => c.id))) return [];
    try {
      const plan = rebuilt(kept);
      return plan ? [{ id: n.id, name: n.name ?? n.label, plan }] : [];
    } catch {
      return [];
    }
  });
}

/** "void-offers": for each space, what would be made in it or the one line that says why nothing is. @param {unknown} data
 * @param {{ draft: import("./cabinet.js").Sizes, project: import("./project.js").Project | null, metric: boolean, say: (m: number) => string }} at `say` writes a length
 * @returns {({ info: import("./voidbox.js").VoidInfo, height: number, goes: string, sheet: string, steps: string[], leaves?: import("./voidbox.js").Leaf[], rounds?: number[], trays?: ({ wide: number, deep: number } | null)[], noTray?: string, slide?: { x0: number, x1: number, out: number }, pulled?: import("./voidbox.js").Pulled } | { why: string })[]} `sheet`: what the box is cut from, `leaves`: the doors of one that hangs, as they swing, `rounds`: how wide a turntable each of its levels takes (0: none) */
export function voidOffers(data, at) {
  const list = data && typeof data === "object" ? /** @type {{ spaces?: unknown }} */ (data).spaces : null;
  if (!Array.isArray(list) || !list.length || list.length > MOST_ASKED) throw new Error(`Ask about 1 to ${MOST_ASKED} spaces.`);
  return list.map((x) => {
    try {
      const p = planVoid(readVoid(x), { ...at, tell: true });
      return { info: p.info, height: p.sizes.height, goes: goesLine(p.info.goes), sheet: `${p.from.stock || "plywood"}, ${at.say(p.from.thickness)}`, steps: stepLines(p.steps, p.info, at.say), ...(p.leaves ? { leaves: p.leaves } : {}), ...(p.rounds ? { rounds: p.rounds } : {}), ...(p.trays ? { trays: p.trays } : {}), ...(p.noTray ? { noTray: p.noTray } : {}), ...(p.slide ? { slide: p.slide } : {}), ...(p.pulled ? { pulled: p.pulled } : {}) };
    } catch (e) {
      return { why: e instanceof Error ? e.message : String(e) };
    }
  });
}

/** Where a filler stands on the floor, in the model. @param {V2[]} outline @param {Frame} world @returns {V2[]} */
export const footprint = (outline, world) => outline.map(([x, y]) => { const p = apply(world, [x, y, 0]); return [p[0], p[1]]; });

/**
 * "make-void": the filler for checked data, refused where a cabinet already stands in the space. `others` the cabinets in the model;
 * The question may name cabinets it takes the place of (`instead`, their ids): the ones that stand in the space are `gone`, and any other still
 * stops it. `fillers` the other fillers' places, and from where to where each is above the floor (left out: from the floor up). Throws the one line. @param {unknown} data
 * @param {{ draft: import("./cabinet.js").Sizes, project: import("./project.js").Project | null, metric: boolean, others: import("./row.js").Cab[], fillers: { name: string, foot: V2[], lo?: number, hi?: number }[], taken: Set<string> }} at
 */
export function planMakeVoid(data, at) {
  const ask = readVoid(data);
  const made = planVoid(ask, at);
  const foot = footprint(ask.outline, ask.frame);
  const instead = data && typeof data === "object" ? /** @type {{ instead?: unknown }} */ (data).instead ?? [] : [];
  if (!Array.isArray(instead) || instead.length > MOST_ASKED || !instead.every((x) => Number.isSafeInteger(x))) throw new Error("Say which cabinets it takes the place of.");
  /** @type {import("./row.js").Cab[]} */
  const gone = [];
  const lo = ask.hang?.bottom ?? 0;
  const hi = lo + made.sizes.height;
  for (const c of at.others) {
    const z = c.world.translation[2];
    if (z >= hi - 1e-4 || z + c.height <= lo + 1e-4) continue;
    const box = /** @type {V2[]} */ ([[0, 0], [c.width, 0], [c.width, c.depth], [0, c.depth]]);
    if (clearBy(foot, footprint(box, c.world))) continue;
    if (instead.includes(c.id)) gone.push(c);
    else throw new Error(`${c.name} stands in this space. Move it, then click the space again.`);
  }
  for (const f of at.fillers) if ((f.lo ?? 0) < hi - 1e-4 && (f.hi ?? Infinity) > lo + 1e-4 && !clearBy(foot, f.foot)) throw new Error(`${f.name} is already in this space. Select it to change it.`);
  return { ...made, ask, gone, by: noteOf(data && typeof data === "object" ? /** @type {{ by?: unknown }} */ (data).by : "") };
}

/** Two footprints apart, or touching within 1 mm: a space read off a cabinet's own side. @param {V2[]} p @param {V2[]} q */
function clearBy(p, q) {
  const mid = (/** @type {V2[]} */ s) => [0, 1].map((k) => s.reduce((t, a) => t + a[k], 0) / s.length);
  const [cx, cy] = mid(p);
  const in_ = /** @type {V2[]} */ (p.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy); return [x - ((x - cx) / l) * 1.5e-3, y - ((y - cy) / l) * 1.5e-3]; }));
  return apart(in_, q);
}
