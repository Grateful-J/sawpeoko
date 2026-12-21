// @ts-check
import { hasDoors, hasFaces } from "./sections.js";
import { LAM_KEYS } from "./laminate.js";
import { heightKind, projectHeight, sheetsMatch } from "./project.js";
import { pullsDiffer } from "./pulls.js";
import { remeasured } from "./remeasured.js";
import { sharedDiffers } from "./shared.js";
// What a cabinet's settings do that the project does not (docs/PROJECT-DEFAULTS.md): a thickness
// that is not one of its sheets, a toe kick under a ladder base, edges that are not its laminate
// facing. Pure: settings and project in, one line each out, with the fix when it is unambiguous.
// A sheet measured again is redrawn (remeasured.js); any other thickness has no fix (the line says where to choose its sheet).

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./project.js").Project} Project */
/** One difference: its text (no cabinet name) and the fix that settles it: "kick" (remove its toe
 * kick), "facing" (use the laminate facing), "height" (make it the project's height, the button's words in `label`; `kind` the height's kind and
 * `want` the project's height in metres, for one button over several), "sheets" (draw it for its sheets as they measure now), or null (none: the owner chooses).
 * @typedef {{ text: string, fix: "kick" | "facing" | "stock" | "height" | "pulls" | "shared" | "shop" | "sheets" | null, label?: string, kind?: "base" | "wall" | "tall", want?: number }} Difference */

/** Two lengths, each written with the digits that tell them apart when they print the same: inches to the thousandth (31.819 in),
 * millimetres one decimal more than a whole millimetre (800.4 mm); more digits only when a thousandth does not tell them apart.
 * @param {number} a @param {number} b @param {boolean} metric @returns {[string, string]} */
export function sayBoth(a, b, metric) {
  const q = metric ? 0.001 : 0.0254;
  const unit = metric ? "mm" : "in";
  for (let d = metric ? 1 : 3; d <= 6; d++) {
    const x = `${(a / q).toFixed(d)} ${unit}`;
    const y = `${(b / q).toFixed(d)} ${unit}`;
    if (x !== y || d === 6) return [x, y];
  }
  return [`${a}`, `${b}`];
}

/** The same difference on several cabinets is one line: each line of the list once, in the order first met, with the cabinets it is
 * true of. Two heights that read differently are two lines, so a bar kept low on purpose is never in one button with the boxes a hair off.
 * @param {{ id: number, name: string, lines: Difference[] }[]} list @param {(l: Difference) => boolean} [keep]
 * @returns {{ line: Difference, cabs: { id: number, name: string }[] }[]} */
export function grouped(list, keep = () => true) {
  /** @type {Map<string, { line: Difference, cabs: { id: number, name: string }[] }>} */
  const by = new Map();
  for (const { id, name, lines } of list)
    for (const line of lines.filter(keep)) {
      const key = JSON.stringify([line.fix, line.text]);
      const g = by.get(key) ?? { line, cabs: [] };
      by.set(key, g);
      g.cabs.push({ id, name });
    }
  return [...by.values()];
}

/** Cabinets by name in one short line: up to three of them, or two and how many more. @param {string[]} names */
export const who = (names) => (names.length <= 3 ? names.join(", ") : `${names[0]}, ${names[1]} and ${names.length - 2} more`);

/** Whether two lengths are the same stock: within a tenth of a millimetre. @param {number} a @param {number} b */
const same = (a, b) => Math.abs(a - b) < 1e-4;

/**
 * Whether an upper hangs higher than the project's uppers do: over a refrigerator, a range hood or a window. Its height is its
 * own, so the project's is not offered for it: 39 in from there is through the ceiling, or down into what it clears. More than
 * 1/2 in (a starting value) above the project's upper bottom; less is an upper hung a hair off, and still listed.
 * @param {Sizes} s @param {number} z the cabinet's bottom, the world's z in metres @param {Project | null} project
 */
export function hungHigher(s, z, project) {
  return heightKind(s) === "wall" && !!project?.heights && z > project.heights.upperBottom + 0.0127;
}

/**
 * The lines for one cabinet, in the order: toe kick, sheets, edges. Nothing when there is no project.
 * @param {Sizes} s @param {Project | null} project @param {(m: number) => string} say a thickness as text
 * @param {(m: number) => string} [len] a height as text (the panel's length writer); `say` when none
 * @param {boolean} [metric] the cabinet's units: a height that prints the same as the project's is written to the finer step (sayBoth)
 * @returns {Difference[]}
 */
export function differences(s, project, say, len = say, metric = false) {
  /** @type {Difference[]} */
  const out = [];
  if (!project) return out;
  if (project.base === "frame" && s.base === "toekick") out.push({ text: "has a toe kick", fix: "kick" });
  // Its sheets measured again: said with both numbers. What is left is read on the cabinet as it would be then.
  const again = remeasured(s, project);
  for (const c of again.changed) out.push({ text: `${c.part} drawn for ${say(c.from)}, the sheet is ${say(c.to)}`, fix: "sheets" });
  const on = again.sizes;
  if (project.dealerFronts && project.stocks[1]) {
    const [box,face] = project.stocks;
    if (!s.dealerFronts || s.stock!==box.name || s.doorStock!==face.name || s.thickness!==box.thickness ||
        s.doorThickness!==face.thickness || s.frontThickness!==face.thickness || s.lamFronts)
      out.push({text:"Use plain boxes and dealer-faced fronts",fix:"stock"});
  } else if (project.stocks.length) {
    const isSheet = (/** @type {number} */ t) => project.stocks.some((x) => same(x.thickness, t));
    const choose = "choose its sheet in 4 · Materials";
    if (!isSheet(on.thickness)) out.push({ text: `${say(on.thickness)} is not a project sheet: ${choose}`, fix: null });
    else if (on.stock && !project.stocks.some((x) => x.name === on.stock && same(x.thickness, on.thickness))) out.push({ text: `sheet "${on.stock}" is not a project sheet: ${choose}`, fix: null });
    const drawers = hasFaces(s);
    const doors = hasDoors(s);
    if (doors && on.doorThickness > 0 && !isSheet(on.doorThickness)) out.push({ text: `doors ${say(on.doorThickness)} are not a project sheet: ${choose}`, fix: null });
    if (drawers && !same(on.frontThickness, on.thickness) && !isSheet(on.frontThickness)) out.push({ text: `drawer faces ${say(on.frontThickness)} are not a project sheet: ${choose}`, fix: null });
  }
  // Heights: a cabinet that is not the project's height for its kind (one with a toe kick under a ladder base is left to its toe-kick line).
  const kind = heightKind(s);
  // A cabinet a microwave hangs under (otr) is as tall as the space above the microwave leaves: its height is its own.
  const want = s.otr || (project.base === "frame" && s.base === "toekick") ? null : projectHeight(project, kind);
  // With the project's grid (read with the document's units) a height off it by any amount is listed, so a 31.8189 in box made
  // before is offered the 31 13/16 in one; without it, half a millimetre is the same.
  if (want !== null && Math.abs(s.height - want) > (project.grid ? 1e-6 : 0.0005)) {
    const name = kind === "wall" ? "wall cabinets are" : kind === "tall" ? "tall boxes are" : "base boxes are";
    // Two heights that print the same (31 13/16 in and 31.8189 in) are written finer, so the line shows the difference.
    let [a, b] = [len(s.height), len(want)];
    // "~ 31 5/16 in" and "31 5/16 in" read as the same size too.
    if (a.replace(/^~ /, "") === b.replace(/^~ /, "")) [a, b] = sayBoth(s.height, want, metric);
    out.push({ text: `${a} tall, the project's ${name} ${b}`, fix: "height", label: `Make it ${b} tall`, kind, want });
  }
  const f = project.facing;
  if (f) {
    const faced = s.band && s.band1Size === "custom" && same(s.band1Thick, f.thickness) && s.band1Name === f.name && s.bandFronts === "1" && s.bandCarcass === "1" && s.bandShelves === "1";
    if (f.sheets) {
      if (!faced || !sheetsMatch(s, f)) out.push({ text: "laminate is not the project's", fix: "facing", label: "Use the project's laminate" });
    } else if (!faced || LAM_KEYS.some((k) => k in s)) out.push({ text: "edges are not the laminate facing", fix: "facing" });
  }
  const pulled = pullsDiffer(s, project.pulls ?? null);
  if (pulled) out.push({ text: pulled, fix: "pulls", label: "Use the project's pulls" });
  const own = sharedDiffers(s, project.shared);
  if (own) out.push({ text: `${own} not the project's`, fix: "shared", label: `Use the project's ${own}` });
  // Shop sizes: the project's cabinets have their parts on a whole step; one made before is offered it.
  if (project.shopStep && !(typeof s.shopStep === "number" && s.shopStep > 0)) {
    const mm = Math.abs(project.shopStep - 0.001) < 1e-12;
    out.push({ text: `sizes are exact, not to ${mm ? "the whole mm" : "1/32 in"}`, fix: "shop", label: mm ? "Sizes to the whole mm" : "Sizes to 1/32 in" });
  }
  return out;
}
