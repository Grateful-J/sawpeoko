// @ts-check
// What the plugin keeps in the document (saved inside the .shz, 64 KB for the whole plugin):
// each cabinet's settings and frame, each base frame's. Pure, so it is tested on its own.
//
// - Compact: a cabinet's settings are kept as what differs from a frozen baseline
//   (baseline.js), about a fifth of the whole, so a big kitchen fits.
// - Bounded: every entry for something still in the model is kept; entries for what is not
//   (an undone or replaced cabinet, kept so Undo finds it again) go oldest first while the
//   record is over its budget.
// - Read with suspicion: a document can come from anyone. A frame that is not three finite
//   rows and a finite translation, or cannot be inverted, is not used.
import { BASELINE } from "./baseline.js";
import { defaults, normalize } from "./cabinet.js";
import { describes } from "./records.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./row.js").Frame} Frame */
/** A cabinet as kept: what differs from the baseline (`d`, with `m` for the metric one), or
 * (before 1.7.0) the whole settings; its frame; and the parts it was made with (`p`, `n`:
 * the ids of the instance's children when it was made, the first and how many; or `k`, all
 * of them, when they were not one run). Entries without parts (older files) are taken as
 * they were.
 * @typedef {{ d?: Record<string, unknown>, m?: 1, sizes?: Partial<Sizes>, frame?: unknown, p?: number, n?: number, k?: number[] }} Kept */
/** The parts something was made with, as kept beside its settings. @typedef {{ p?: number, n?: number, k?: number[] }} Stamp */

/** What differs from the baseline of the document's units. @param {Sizes} s @param {boolean} metric */
export function pack(s, metric) {
  const base = metric ? BASELINE.mm : BASELINE.in;
  // A setting newer than the baseline is kept only when it is not what reading the cabinet back
  // fills in (normalize's default), so a cabinet that leaves it alone stores nothing for it.
  const filled = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (normalize({ ...base }, metric)));
  /** @type {Record<string, unknown>} */
  const d = {};
  for (const [k, v] of Object.entries(s)) if (base[k] !== v && !(!(k in base) && filled[k] === v)) d[k] = v;
  // The blind corner's widths mean nothing while the cabinet is not blind: kept only when it is.
  if (s.blind === "none") {
    delete d.blindWidth;
    delete d.blindPanel;
  }
  return metric ? { d, m: /** @type {const} */ (1) } : { d };
}

/** A kept cabinet's settings, whole, in the document's units; null when there are none.
 * @param {Kept | null | undefined} kept @param {boolean} metric @returns {Sizes | null} */
export function unpack(kept, metric) {
  if (!kept || typeof kept !== "object") return null;
  const saved = kept.d && typeof kept.d === "object" && !Array.isArray(kept.d)
    ? { ...(kept.m === 1 ? BASELINE.mm : BASELINE.in), ...kept.d }
    : kept.sizes && typeof kept.sizes === "object" ? kept.sizes : null;
  if (!saved) return null;
  // Matched fronts saved before the height cutoff had two full rows.
  return normalize(saved.faceMount === true && !("facePairBelow" in saved) ? { ...saved, faceRows:true } : saved, metric);
}

/** A frame read from a document, or null when it is not one: three rows of three finite
 * numbers, a finite translation, and a determinant well away from 0. @param {unknown} f @returns {Frame | null} */
export function validFrame(f) {
  if (!f || typeof f !== "object") return null;
  const { linear, translation } = /** @type {{ linear?: unknown, translation?: unknown }} */ (f);
  const finite3 = (/** @type {unknown} */ r) => Array.isArray(r) && r.length === 3 && r.every((v) => typeof v === "number" && Number.isFinite(v));
  if (!Array.isArray(linear) || linear.length !== 3 || !linear.every(finite3) || !finite3(translation)) return null;
  const [[a, b, c], [d, e, g], [h, i, j]] = /** @type {number[][]} */ (linear);
  const det = a * (e * j - g * i) - b * (d * j - g * h) + c * (d * i - e * h);
  if (!(Math.abs(det) > 1e-9)) return null;
  return { linear: /** @type {number[][]} */ (linear).map((r) => [...r]), translation: /** @type {[number, number, number]} */ ([.../** @type {number[]} */ (translation)]) };
}

/**
 * Drop entries not in `live` until the record's JSON is at most `budget` characters: the ones
 * longest out of the model first, whenever they were made. What Undo brings back is what was
 * taken out last, and a cabinet or a frame made first is often the one changed now. So every
 * call puts the live entries after the dead: one that dies later stands behind those that died
 * before it. `gone`: the keys this change replaced, the newest dead of all (a record last kept by
 * a version that did not sort them so says nothing of when they died). Entries in `live` are
 * never dropped. Returns the record.
 * @template T @param {Record<string, T>} all @param {Set<string>} live @param {number} budget @param {string[]} [gone]
 */
export function prune(all, live, budget, gone = []) {
  const dead = Object.keys(all).filter((k) => !live.has(k));
  const last = gone.filter((k) => dead.includes(k));
  const inOrder = [...dead.filter((k) => !last.includes(k)), ...last, ...Object.keys(all).filter((k) => live.has(k))];
  for (const k of inOrder) {
    const v = all[k];
    delete all[k];
    all[k] = v;
  }
  let size = JSON.stringify(all).length;
  // An earlier state of a cabinet edited in place ("n12/40") is one of the dead like any other:
  // Undo needs the newest, whichever kind it is.
  for (const k of inOrder) {
    if (size <= budget || live.has(k)) break;
    size -= JSON.stringify({ [k]: all[k] }).length - 1;
    delete all[k];
  }
  return all;
}

// Which parts an entry describes: records.js, a small file of its own, since the app reads it when a document opens.
export { describes, keptFor, madeWith, onlyStanding, stampOf, strangers } from "./records.js";

/**
 * Keep an entry for an instance. An entry it replaces that was made with other parts (a
 * rebuild in place) moves to "n<id>/<its first part>", for Undo. Returns the record.
 * @template {Stamp} T @param {Record<string, T>} all @param {number} id @param {T} entry
 */
export function keep(all, id, entry) {
  const key = `n${id}`;
  const prev = all[key];
  delete all[key];
  if (prev && typeof prev === "object" && typeof prev.p === "number" && prev.p !== entry.p) {
    delete all[`${key}/${prev.p}`];
    all[`${key}/${prev.p}`] = prev;
  }
  all[key] = entry;
  return all;
}

/**
 * The keys of a record that describe the model now: every group and instance ("n12"), and
 * each earlier entry of an instance that describes its children now (an Undo brought them
 * back). Prune never drops these.
 * @param {Record<string, unknown>} all @param {{ id: number, parent: number | null }[]} nodes
 */
export function liveKeysOf(all, nodes) {
  const live = new Set(nodes.map((n) => `n${n.id}`));
  /** @type {Map<number, number[]>} */
  const kids = new Map();
  for (const n of nodes) if (n.parent != null) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n.id]);
  for (const k of Object.keys(all)) {
    const m = /^n(\d+)\/\d+$/.exec(k);
    if (m && describes(/** @type {Stamp} */ (all[k]), kids.get(Number(m[1])) ?? [])) live.add(k);
  }
  return live;
}

/** Whether a kept cabinet was made in metric units (its own, whatever the document's are now):
 * a cabinet kept whole by an older version says nothing, and takes the document's.
 * @param {Kept} kept @param {boolean} fallback */
export const keptMetric = (kept, fallback) => (kept.d && typeof kept.d === "object" ? kept.m === 1 : fallback);

/** Of the plugin's 64 KB: the cabinets (with their earlier states), and the base frames. The
 * rest is left for the other keys (the last cabinet, the legacy one) and the JSON around them.
 * The void fillers' undone states are kept up to `voids`, out of the cabinets' share (main.js). */
export const BUDGET = { cabinets: 52 * 1024, bases: 10 * 1024, voids: 6 * 1024 };

/** The version of the panel's remembered draft (the new-cabinet settings). 2: the joint clearance
 * starts at 0.015 in (0.4 mm). A draft kept without a stamp, or with an older one, whose clearance is
 * the old 0.008 in (0.2 mm) takes the new start; anything else is left as it is. Cabinets already
 * made are not touched (they are kept against the frozen baseline). */
export const DRAFT_VERSION = 2;

/** The draft to show and the version it is now. @param {unknown} raw the draft as stored
 * @param {number} version its stamp (0 when it has none) @param {boolean} metric
 * @returns {{ draft: Sizes, version: number, changed: boolean }} */
export function migrateDraft(raw, version, metric) {
  // Match Project setup's orderedRunner even before the first Apply. A saved zero means Automatic.
  const start = !metric && raw == null ? { runner: 533 } : null;
  const draft = normalize(/** @type {Partial<Sizes> | null} */ (raw && typeof raw === "object" ? raw : start), metric);
  if (version >= DRAFT_VERSION) return { draft, version, changed: false };
  const said = raw && typeof raw === "object" && typeof (/** @type {{ fit?: unknown }} */ (raw).fit) === "number" ? /** @type {{ fit: number }} */ (raw).fit : null;
  // Either unit system's old default (a draft may have been kept in the other units).
  const olds = [0.2 * 0.001, 0.008 * 0.0254];
  if (said === null || !olds.some((old) => Math.abs(said - old) <= 1e-12)) return { draft, version: DRAFT_VERSION, changed: false };
  return { draft: { ...draft, fit: defaults(metric).fit }, version: DRAFT_VERSION, changed: true };
}

// A replacement's geometry and its saved finish become visible in two steps.
// Room layout must read the pair together. Never hold a write while calling
// back into Room layout (for example, when checking an appliance opening).
export function cabinetSaves() {
  let saved = Promise.resolve();
  return {
    /** @template T @param {() => Promise<T>} commitAndRemember */
    write(commitAndRemember) {
      const result = saved.then(commitAndRemember);
      // Propagate an error to the editor, but let later reads and writes proceed.
      saved = result.then(() => {}, () => {});
      return result;
    },
    /** @template T @param {() => Promise<T>} measure */
    async read(measure) {
      for (;;) {
        const before = saved;
        await before;
        const value = await measure();
        if (before === saved) return value;
      }
    },
  };
}
