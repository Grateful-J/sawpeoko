// @ts-check
// Which parts of a cabinet are its fronts (doors, drawer faces, their pulls), by the names the
// planner gives them, and which parts of a rebuilt cabinet are hidden as they were before it.
// Pure, and it imports nothing: the app's Outliner reads the same names (src/lib/doors.ts).
// Hiding a part changes no size, cut or file.

const DOOR = /^(?:Door|(?:Left|Right) door)(?: \d+)?$/;
const DRAWER = /^Drawer(?: \d+)? front$/;
/** The pulls' names (goldenwarm.js, handles.js): a test holds them to what the planner makes. */
const PULLS = ["Goldenwarm edge pull", "Cabinet pull"];

/** A door or drawer face, a pull, or neither. A blind panel is fixed: it is not a front that comes off.
 * @param {string | null | undefined} name @returns {"face" | "pull" | null} */
export function frontKind(name) {
  if (!name) return null;
  return DOOR.test(name) || DRAWER.test(name) ? "face" : PULLS.includes(name) ? "pull" : null;
}

/**
 * Which of a rebuilt cabinet's parts (`now`, by name, in order) are hidden, from what it was made of
 * before (`was`). Fronts that were all off stay off whatever they became: one door made two, or
 * doors made drawers. Any other part is hidden when the one of its name was (the third of a name is
 * the third). Pulls of one name are matched only while there are as many of them.
 * @param {{ name: string, hidden: boolean }[]} was @param {string[]} now @returns {boolean[]}
 */
export function stayHidden(was, now) {
  if (!was.some((x) => x.hidden)) return now.map(() => false);
  const off = (/** @type {{ hidden: boolean }[]} */ list) => list.length > 0 && list.every((x) => x.hidden);
  const faces = off(was.filter((x) => frontKind(x.name) === "face"));
  const oldPulls = was.filter((x) => frontKind(x.name) === "pull");
  const pulls = oldPulls.length ? off(oldPulls) : faces;
  /** @type {Map<string, boolean[]>} */
  const before = new Map();
  for (const x of was) before.set(x.name, [...(before.get(x.name) ?? []), x.hidden]);
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const n of now) count.set(n, (count.get(n) ?? 0) + 1);
  /** @type {Map<string, number>} */
  const at = new Map();
  return now.map((name) => {
    const k = at.get(name) ?? 0;
    at.set(name, k + 1);
    const kind = frontKind(name);
    if ((kind === "face" && faces) || (kind === "pull" && pulls)) return true;
    const old = before.get(name) ?? [];
    if (kind === "pull" && old.length !== count.get(name)) return false;
    return old[k] ?? false;
  });
}
