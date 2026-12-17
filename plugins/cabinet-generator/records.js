// @ts-check
// Which instance a record kept in the document belongs to. No imports: the app reads this when it opens a document, and the
// builder is not part of what it starts with. Pure, tested in src/plugins/keep.test.ts.

/** The parts something was made with, as kept beside its settings. @typedef {{ p?: number, n?: number, k?: number[] }} Stamp */

// --- which parts an entry describes ------------------------------------------------------------
//
// The document's store is not part of Undo, and the kernel hands ids out again after an Undo:
// an entry kept by instance id alone could describe parts that are no longer there (an edit
// made inside an open cabinet, undone), or a node that is not a cabinet at all. So each entry
// says which parts it was made with, and is taken only for an instance holding them. A
// cabinet rebuilt in place (the same instance, new parts) moves its earlier entry to
// "n<id>/<its first part>", so an Undo finds it again.

/** What to keep of the children an instance was made with. @param {number[]} kids @returns {Stamp} */
export function stampOf(kids) {
  const ids = [...kids].sort((a, b) => a - b);
  if (!ids.length) return {};
  return ids.every((v, i) => v === ids[0] + i) ? { p: ids[0], n: ids.length } : { p: ids[0], k: ids };
}

/** Whether `id` is one of the parts an entry was made with. @param {Stamp} kept @param {number} id */
export const madeWith = (kept, id) => (Array.isArray(kept.k) ? kept.k.includes(id) : typeof kept.p === "number" && typeof kept.n === "number" && id >= kept.p && id < kept.p + kept.n);

/** Whether an entry describes an instance with these children: any of the parts it was made
 * with still in it (one deleted by hand does not make it a stranger). An entry that does not
 * say (an older file) does. @param {Stamp | null | undefined} kept @param {number[]} kids */
export function describes(kept, kids) {
  if (!kept || typeof kept !== "object") return false;
  if (typeof kept.p !== "number") return true;
  return kids.some((c) => madeWith(kept, c));
}

/** The children this plugin did not make (added by hand); none when the entry does not say.
 * @param {Stamp} kept @param {number[]} kids */
export const strangers = (kept, kids) => (typeof kept.p === "number" ? kids.filter((c) => !madeWith(kept, c)) : []);

/**
 * The entry for an instance: its own when it describes the instance's children, else the
 * earlier one of the same instance that does (an edit in place, undone). Null when none does.
 * @template {Stamp} T @param {Record<string, T>} all @param {number} id @param {number[]} kids
 * @returns {{ key: string, kept: T } | null}
 */
export function keptFor(all, id, kids) {
  const own = all[`n${id}`];
  if (own && typeof own === "object" && describes(own, kids)) return { key: `n${id}`, kept: own };
  if (!own || typeof own !== "object") return null;
  for (const c of kids) {
    const h = all[`n${id}/${c}`];
    if (h && typeof h === "object" && describes(h, kids)) return { key: `n${id}/${c}`, kept: h };
  }
  return null;
}

/**
 * The records of a document just opened, down to what is in it. There is nothing to undo yet, so an entry for something
 * that is gone has no use; and it does harm: the kernel hands the ids of a saved file's deleted nodes out again, so an old
 * entry would come to describe a new part (a base frame read as the cabinet that once had its id). Each instance keeps the
 * one entry that describes it, under its own key. Where two records claim the same instance, the one with the larger share of the parts
 * it was made with is right. A key that is not one of ours is left alone.
 * @template {Record<string, Record<string, any>>} R @param {R} records by name ("cabinets", "bases", "voids")
 * @param {readonly { id: number, parent: number | null }[]} nodes @returns {R}
 */
export function onlyStanding(records, nodes) {
  /** @type {Map<number, number[]>} */
  const kids = new Map(nodes.map((n) => [n.id, []]));
  for (const n of nodes) if (n.parent != null) kids.get(n.parent)?.push(n.id);
  const share = (/** @type {Stamp} */ kept, /** @type {number[]} */ own) => {
    const made = Array.isArray(kept.k) ? kept.k.length : typeof kept.n === "number" ? kept.n : 0;
    return made > 0 ? own.filter((c) => madeWith(kept, c)).length / made : 0;
  };
  /** @type {Map<number, { name: string, share: number }>} */
  const claims = new Map();
  /** @type {Record<string, Record<string, any>>} */
  const out = {};
  for (const [name, all] of Object.entries(records)) {
    out[name] = {};
    for (const key of Object.keys(all)) {
      const m = /^n(\d+)(\/\d+)?$/.exec(key);
      if (!m) {
        out[name][key] = all[key];
        continue;
      }
      const id = Number(m[1]), own = kids.get(id);
      if (!own || m[2]) continue;
      const found = keptFor(all, id, own);
      if (!found) continue;
      const mine = { name, share: share(found.kept, own) }, other = claims.get(id);
      if (other && other.share >= mine.share) continue;
      if (other) delete out[other.name][key];
      claims.set(id, mine);
      out[name][key] = found.kept;
    }
  }
  return /** @type {R} */ (out);
}
