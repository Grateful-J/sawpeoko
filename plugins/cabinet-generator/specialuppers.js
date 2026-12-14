// @ts-check
// Variations of the wall cabinet. The carcass, divider, fronts and open shelves
// go through the regular planner. Only the bought inserts are display parts.
import { sideLam, underLam } from "./laminate.js";
import { insertIssue, insertParts, onTracks } from "./spiceinserts.js";
import { partMesh } from "./mesh.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {"pullout" | "open" | "door" | "angled" | "rail" | "twin"} Spice */
/** @typedef {{ spice?: Spice, spiceLevels?: number, spiceDepth?: number, jarHeight?: number, jarWidth?: number, spiceAngle?: number, spiceShort?: boolean }} SpiceSizes */
const IN = 0.0254;
export const SPECIAL_UPPERS = [
  { id: "spice", label: "Spice rack · storage above" },
  { id: "upper-left", label: "Corner upper · blind left" },
  { id: "upper-right", label: "Corner upper · blind right" },
];

/** @param {Record<string, unknown>} v @returns {SpiceSizes} */
export function readSpice(v) {
  const num = (/** @type {unknown} */ n) => typeof n === "number" && Number.isFinite(n) ? n : 0;
  if (v.spice === "rail" || v.spice === "twin")
    return { spice:v.spice, spiceLevels:num(v.spiceLevels), spiceShort:v.spiceShort === true };
  if (v.spice === "angled") return { spice:v.spice, spiceLevels:num(v.spiceLevels), spiceAngle:num(v.spiceAngle),
    jarWidth:num(v.jarWidth), jarHeight:num(v.jarHeight) };
  if (v.spice !== "pullout" && v.spice !== "door" && v.spice !== "open") return {};
  return { spice: v.spice, spiceLevels: num(v.spiceLevels), spiceDepth: num(v.spiceDepth) };
}

/** @param {Sizes} s @returns {Sizes} */
export function plainUpper(s) {
  if (!s.spice) return s;
  const { spice, spiceLevels, spiceDepth, jarHeight, jarWidth, spiceAngle, spiceShort, ...rest } = s;
  return rest;
}

/** Editable shop starting sizes, not a specific insert. @param {Sizes} s @param {Spice} style @param {boolean} metric @returns {Sizes} */
export function spiceStyle(s, style, metric) {
  const levels = onTracks(style) ? 2 : s.spiceLevels ?? 3;
  const opts = onTracks(style) ? { spiceShort:false } : style === "angled"
    ? { jarWidth:2*IN, jarHeight:4*IN, spiceAngle:20 }
    : { spiceDepth: style === "door" ? (metric ? 75 / 1000 : 3 * IN) : (metric ? 250 / 1000 : 10 * IN) };
  return { ...plainUpper(s), layout: "sections", sections: 2, stack: "one", doors: "one", front: "overlay",
    spice: style, spiceLevels: levels, ...opts,
    sec1In: "shelves", sec1Count: style === "open" ? levels - 1 : 0, sec1Front: style === "door" || ((style === "angled" || onTracks(style)) && s.sec1Front === "door") ? "door" : "open",
    sec2In: "shelves", sec2Front: "door" };
}

/** @param {Sizes} wall @param {string} id @param {boolean} metric @returns {Sizes} */
export function specialUpper(wall, id, metric) {
  const number = /(\d+)$/.exec(wall.name)?.[1] ?? "1";
  if (id === "spice") return spiceStyle({ ...wall, name: `Spice rack ${number}`, width: metric ? 0.3 : 12 * IN,
    sec1High: metric ? 0.4 : 16 * IN, sec2Count: 1, hingeInset: metric ? 0.05 : 2 * IN }, "pullout", metric);
  const side = id === "upper-left" ? "left" : "right";
  return { ...wall, name: `Corner upper ${side} ${number}`, blind: side, blindWidth: metric ? 0.4 : 16 * IN,
    width: metric ? 0.76 : 30 * IN, doors: "one", front: "overlay" };
}

/** @param {Sizes} s @param {number} insideDepth */
export function spiceIssue(s, insideDepth) {
  if (!s.spice) return null;
  const levels = s.spiceLevels ?? 0;
  const custom = s.spice === "angled" || onTracks(s.spice);
  if (s.layout !== "sections" || s.sections !== 2 || s.stack !== "one" || s.nailers !== "both" || s.base !== "none" || s.top !== "full" || s.doors !== "one"
    || s.sec1In !== "shelves" || (custom ? s.sec1Front === "shared" : s.sec1Front !== (s.spice === "door" ? "door" : "open")) || s.sec1Count !== (s.spice === "open" ? levels - 1 : 0)
    || s.sec2In !== "shelves" || s.sec2Front !== "door") return "Choose Spice rack again to restore the upper and its storage door.";
  if (!Number.isInteger(levels) || levels < 1 || levels > 12) return "Choose 1 to 12 spice tiers.";
  if (custom) return insertIssue(s, insideDepth);
  if (s.spice === "open") return null;
  const depth = s.spiceDepth ?? 0;
  if (!(depth > 0.012 && depth <= insideDepth)) return "Change the rack depth to fit inside the cabinet.";
  if (s.width - 2 * s.thickness <= 2 * margin(s) + 0.012) return "Make the cabinet wider to fit the spice rack.";
  if (s.sec1High / levels <= 0.04) return "Use fewer spice tiers or a taller rack.";
  return null;
}

// Starting drawing allowances only. No mounting holes or runner dimensions derive from these.
/** @param {Sizes} s */
const margin = (s) => s.spice === "door" ? 0.04 : 0.012;
/** @type {{name: string, color: [number, number, number, number]}} */
export const RACK = { name: "Spice organizer", color: [92, 101, 108, 255] };

/** @param {Sizes} s @returns {import("./cabinet.js").Part[]} */
export function spiceShown(s) {
  if (!s.spice || s.spice === "open") return [];
  const levels = s.spiceLevels ?? 0;
  const depth = s.spiceDepth ?? 0;
  const { left, right } = sideLam(s);
  // The rack stands on the wood, which a laminated underside lifts.
  const lift = underLam(s)?.thickness ?? 0;
  if (s.spice === "angled" || onTracks(s.spice)) {
    const made = insertParts(s,left,right,RACK.name);
    return lift ? made.map((p) => ({ ...p, copies: p.copies.map((c) => ({ ...c, at: /** @type {import("./mesh.js").V3} */ ([c.at[0], c.at[1], c.at[2] + lift]) })) })) : made;
  }
  const x = s.thickness + margin(s);
  const width = s.width - left - right - 2 * x;
  const pitch = s.sec1High / levels;
  /** @type {import("./cabinet.js").Part[]} */
  const parts = [];
  /** @param {string} name @param {import("./mesh.js").V3} blank @param {import("./mesh.js").V3[]} ats */
  function add(name, blank, ats) {
    parts.push({ name, material: RACK.name, blank, copies: ats.map((at) => ({ at, name })), mesh: partMesh(name, blank), grain: "none", bought: true });
  }
  const start = x + left;
  const bottom = lift + s.thickness + 0.006;
  const rail = 0.004;
  const door = s.spice === "door";
  const back = door ? 0 : depth - rail;
  const front = door ? depth - rail : 0;
  add(door ? "Spice door rails" : "Spice pull-out uprights", [rail, rail, s.sec1High - 0.012],
    [[start, back, bottom], [start + width - rail, back, bottom]]);
  if (!door) add("Spice runner allowance", [rail, depth, rail],
    [[start, 0, lift + s.thickness], [start + width - rail, 0, lift + s.thickness]]);
  const zs = Array.from({ length: levels }, (_, i) => bottom + pitch * i);
  add("Spice baskets", [width, depth - rail, rail], zs.map((z) => [start, door ? rail : 0, z]));
  add("Spice basket lips", [width, rail, 0.024], zs.map((z) => [start, front, z + rail]));
  return parts;
}
