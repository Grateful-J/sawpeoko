// @ts-check
import { hasBoxes } from "./sections.js";
// A sheet measured again after its cabinets were drawn: the project has the new thickness, the cabinets the old one, and
// their dados, drawers and runners are sized for the old. Which parts of a cabinet that is, and the cabinet drawn for the
// sheets as they measure now. Pure: settings and project in. Nothing is guessed: a sheet is the one of the same name, and a
// cabinet on a sheet the project does not have is left to its "not a project sheet" line (differ.js).

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./project.js").Project} Project */
/** One sheet of a cabinet that measures something else now: what is cut from it, and both thicknesses in metres.
 * @typedef {{ part: "carcass" | "doors" | "drawer boxes" | "back", from: number, to: number }} Remeasured */

/** The main sheet may have no name: it is the cabinet's when it is this near, half the step between the nominal sheets (1/4, 1/2, 3/4 in). */
export const NEAR = 0.0254 / 8;
/** Two thicknesses are one within a tenth of a millimetre (differ.js). @param {number} a @param {number} b */
const same = (a, b) => Math.abs(a - b) < 1e-4;

/** The cabinet on its sheets as the project measures them now, and what that changes (nothing: the same object, an empty list).
 * @param {Sizes} s @param {Project | null} project @returns {{ sizes: Sizes, changed: Remeasured[] }} */
export function remeasured(s, project) {
  /** @type {Remeasured[]} */
  const changed = [];
  let sizes = s;
  if (!project) return { sizes, changed };
  /** The project's sheet of this name at another thickness than `t`, or null. @param {string | undefined} name @param {number} t */
  const now = (name, t) => {
    const x = project.stocks.find((q) => q.name === (name ?? ""));
    return x && !same(x.thickness, t) && (x.name || Math.abs(x.thickness - t) <= NEAR) ? x.thickness : null;
  };
  // Plain boxes and dealer-faced fronts have a line and a fix of their own (project.js dealerStock).
  if (!project.dealerFronts) {
    const box = now(s.stock, s.thickness);
    if (box !== null) {
      changed.push({ part: "carcass", from: s.thickness, to: box });
      // Drawer faces cut from the carcass sheet go with it.
      sizes = { ...sizes, thickness: box, ...(same(s.frontThickness, s.thickness) ? { frontThickness: box } : {}) };
    }
    const door = s.doorThickness > 0 && s.doorStock ? now(s.doorStock, s.doorThickness) : null;
    if (door !== null) {
      changed.push({ part: "doors", from: s.doorThickness, to: door });
      sizes = { ...sizes, doorThickness: door, ...(same(s.frontThickness, s.doorThickness) ? { frontThickness: door } : {}) };
    }
  }
  // A bought trash pull-out has no box of ours.
  const boxes = hasBoxes(s) && !(s.layout === "trash" && s.trashUnit !== "built");
  if (boxes && project.box !== null && !same(project.box, s.drawerThickness)) {
    changed.push({ part: "drawer boxes", from: s.drawerThickness, to: project.box });
    sizes = { ...sizes, drawerThickness: project.box };
  }
  // The same sheet is the back's and the drawer bottoms'.
  if ((s.back || boxes) && project.back !== null && !same(project.back, s.backThickness)) {
    changed.push({ part: "back", from: s.backThickness, to: project.back });
    sizes = { ...sizes, backThickness: project.back };
  }
  return { sizes, changed };
}
