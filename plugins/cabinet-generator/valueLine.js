// @ts-check
// Early models stored the eight pockets in the solids but no kit flag in the
// settings. Only recover that exact pattern. A pull alone is not a kit.
import { apply, applyVector, invert } from "./row.js";
import { planCabinet } from "./trim.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./row.js").Frame} Frame */
/** @typedef {import("sawhorse").Face} Face */

/** Compare the bottoms of the saved pockets in cabinet coordinates with the
 * candidate plan. Tolerance is 0.1 micrometre, for coordinate transform noise.
 * @param {Sizes} s @param {boolean} metric @param {Frame} world
 * @param {Face[]} faces @returns {Sizes["valueLineMarks"]} */
export function savedMarks(s, metric, world, faces) {
  const home = invert(world);
  const plan = planCabinet({ ...s, valueLineMarks: "checked" }, metric);
  const area = 8 * Math.sin(Math.PI / 8) * .002 ** 2; // 16-sided, 4 mm diameter
  const caps = faces.filter(f => Math.abs(f.area - area) < 1e-12)
    .map(f => ({ at: apply(home, f.centroid), normal: applyVector(home, f.normal) }));
  if (!caps.length) return;
  if (plan.error) return "review";
  let found = 0;
  for (const part of plan.parts) {
    if (part.name !== "Bottom" && part.name !== "Drawer front") continue;
    const axis = part.name === "Bottom" ? 2 : 1;
    const at = part.copies[0].at;
    const depth = part.blank[axis] - .002;
    const actual = caps.filter(c => Math.abs(c.normal[axis] - 1) < 1e-7 && Math.abs(c.at[axis] - at[axis] - depth) < 1e-7);
    if (!actual.length) continue;
    if (actual.length !== 4) return "review";
    for (const [ring] of part.mesh.faces) {
      if (ring.length !== 16 || !ring.every(i => Math.abs(part.mesh.positions[i][axis] - depth) < 1e-7)) continue;
      const center = at.map((v,k) => v + ring.reduce((sum,i) => sum + part.mesh.positions[i][k], 0) / ring.length);
      if (!actual.some(c => center.every((v,k) => Math.abs(c.at[k] - v) < 1e-7))) return "review";
      found++;
    }
  }
  return found === 8 ? "saved" : found ? "review" : undefined;
}
