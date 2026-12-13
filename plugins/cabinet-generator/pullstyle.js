// @ts-check
// The styles and finishes a pull can be picked in, and the project's choice for each of its four places: upper and lower
// cabinets, doors and drawers. Read by the generator and by Project setup, so both name and check them the same way.

/** @typedef {import("./pullstyle.js").Look} Look */
/** @typedef {import("./pullstyle.js").Place} Place */
/** @typedef {import("./pullstyle.js").PullFinish} PullFinish */
/** @typedef {import("./pullstyle.js").PullStyle} PullStyle */

/** The drawn styles. A cup is for drawers only. @type {Record<Look, string>} */
export const LOOKS = { bar: "Bar", arch: "Arch", knob: "Knob", cup: "Cup" };
export const DOOR_LOOKS = /** @type {Look[]} */ (["bar", "arch", "knob"]);
export const DRAWER_LOOKS = /** @type {Look[]} */ (["bar", "arch", "knob", "cup"]);

/** How each finish is drawn: by eye, no maker prints a colour value. @type {Record<PullFinish, { label: string, color: [number, number, number, number] }>} */
export const PULL_FINISHES = {
  champagne: { label: "Champagne bronze", color: [197, 152, 94, 255] },
  black: { label: "Matte black", color: [38, 38, 40, 255] },
  nickel: { label: "Brushed nickel", color: [172, 170, 164, 255] },
  chrome: { label: "Polished chrome", color: [206, 210, 214, 255] },
  bronze: { label: "Oil-rubbed bronze", color: [66, 50, 40, 255] },
};

/** The four places a project picks a pull for. @type {Place[]} */
export const PLACES = ["upperDoor", "upperDrawer", "lowerDoor", "lowerDrawer"];
export const isDoorPlace = (/** @type {Place} */ p) => p === "upperDoor" || p === "lowerDoor";

/** A stored style, checked: every place a known pick, and the edge pull only with its measured pilot. Null when any is not.
 * "holes" is a pull that is drilled for and not drawn. @param {unknown} raw @param {boolean} pilot @returns {PullStyle | null} */
export function readStyle(raw, pilot) {
  if (!raw || typeof raw !== "object") return null;
  const o = /** @type {Record<string, unknown>} */ (raw);
  const finish = /** @type {PullFinish[]} */ (Object.keys(PULL_FINISHES)).find((k) => k === o.finish);
  if (!finish) return null;
  /** @type {Record<string, unknown>} */
  const out = { finish };
  for (const p of PLACES) {
    const looks = isDoorPlace(p) ? DOOR_LOOKS : DRAWER_LOOKS;
    const pick = o[p] === "holes" || (o[p] === "edge" && pilot) ? o[p] : looks.find((k) => k === o[p]);
    if (!pick) return null;
    out[p] = pick;
  }
  return /** @type {PullStyle} */ (/** @type {unknown} */ (out));
}

/** The style a project has, also one saved before there were styles: its edge pulls everywhere, or holes only.
 * @param {{ style?: PullStyle, goldenwarm?: unknown }} pulls @returns {PullStyle} */
export function styleOf(pulls) {
  if (pulls.style) return pulls.style;
  const pick = pulls.goldenwarm ? "edge" : "holes";
  return { finish: "champagne", upperDoor: pick, upperDrawer: pick, lowerDoor: pick, lowerDrawer: pick };
}
