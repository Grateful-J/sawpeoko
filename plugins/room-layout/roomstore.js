// @ts-check
// The rooms the document keeps: the one drawn now, and earlier ones so an Undo finds the room it brings back with its sizes. Each
// change of a room is a new group in the model, so each is an entry of its own (main.js build). Pure: main.js reads and writes the
// store. Unit-tested in src/plugins/room-store.test.ts.

/** The most rooms kept. */
export const KEEP = 20;
/** Of the plugin's 64 KB in the document (the app refuses a write over it): the rooms. The rest is for the project's heights, the
 * lights and what is written round them. */
export const BUDGET = 56 * 1024;

/**
 * Keep room `next` under `key`, and earlier rooms as far as there is space for them: the oldest go first, the one it replaced
 * (`was`: the next Undo brings it back) last, and `next` never. Returns the record.
 * @template T @param {Record<string, T>} all @param {string} key @param {T} next @param {string | null} [was]
 * @param {{ keep?: number, budget?: number }} [most]
 */
export function keepRoom(all, key, next, was = null, { keep = KEEP, budget = BUDGET } = {}) {
  const before = was != null && was !== key ? all[was] : undefined;
  delete all[key];
  if (was != null && before !== undefined) {
    delete all[was];
    all[was] = before;
  }
  all[key] = next;
  let size = JSON.stringify(all).length;
  for (const k of Object.keys(all)) {
    if (k === key || (size <= budget && Object.keys(all).length <= keep)) break;
    size -= JSON.stringify({ [k]: all[k] }).length - 1;
    delete all[k];
  }
  return all;
}
