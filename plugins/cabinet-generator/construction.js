// @ts-check
// A new kind of wood has to pass this boundary BEFORE it can become a model
// component. Never infer a joint from a Hand row, the part count or a hole on
// some other face. Existing incomplete designs remain readable for repair.
/** @typedef {import("./cabinet.js").Part} Part */
/** @typedef {import("./cabinet.js").Sizes} Sizes */

export const STRIP_HOLD = "Hold the runner strip. Provide CNC pilots and registration to its support. The slide holes only mount the runner.";

const supported = new Set([
  "Left side", "Right side", "Top", "Bottom", "Shelf", "Front stretcher", "Rear stretcher",
  "Top nailer", "Bottom nailer", "Back", "Toe kick", "Door", "Left door", "Right door",
  "Drawer front", "Drawer side", "Drawer back", "Drawer sub-front", "Drawer bottom",
  "Tray front", "Tray side", "Tray back", "Tray bottom", "Bin frame", "Drawer shelf", "Drawer rail",
  "Left filler", "Right filler", "Void bottom", "Void top", "Void shelf",
  "Void left post", "Void right post", "Void left side", "Void right side",
]);

// These legacy parts have outlines, but the generator never made the named
// connection. Remove a hold only with a measured mating check and a cut-file test.
const missing = new Map([
  ["Runner strip", STRIP_HOLD],
  ["Blind panel", "Provide CNC pilots and registration to the blind stile."],
  ["Blind stile", "Provide CNC attachment points to the top and bottom."],
  ["Microwave rail", "Provide CNC attachment points to the shelf."],
  ["Microwave side strip", "Provide CNC attachment points to the side."],
  ["Sink post", "Provide CNC attachment points to the side."],
  ["Sink rail", "Provide CNC attachment points to the side and posts."],
  ["Pan rack bottom", "Provide CNC registration for the dividers."],
  ["Pan divider", "Provide CNC attachment points to the rack bottom."],
  ["Left end panel", "Provide CNC attachment points through the side."],
  ["Right end panel", "Provide CNC attachment points through the side."],
  ["Toe kick skin", "Provide CNC attachment points to the kick."],
  ["Void turntable", "Provide CNC bearing positions and access holes."],
  ...["left", "right"].flatMap(side => ["filler", "cleat"].map(kind =>
    /** @type {[string,string]} */ ([`Void ${side} ${kind}`, "Provide CNC attachment points for the corner filler."]))),
]);

// Existing process notes. Assembly/gluing, after-finishing work, underside
// locks and inaccessible edges cannot be machined in the same face-up setup.
// Parts named in missing above remain blocked even if they have a process note.
const handNotes = new Set([
  "Assembly", "Edge strips", "Edge banding", "Laminate", "Left laminate", "Right laminate", "Underside laminate",
  "Drawer", "Tray", "Back", "Nailers", "Sides", "Stretchers", "Undermount sink", "Microwave", "Sink support", "Boxes", "Pan rack",
  "Left filler", "Right filler", ...missing.keys(),
]);

/** @param {Part[]} parts @param {string[][]} [rows] */
export function checkWood(parts, rows = []) {
  for (const [about, , , , how] of rows) {
    if ((how === "Hand" && !handNotes.has(about)) || (how === "By hand" && !/door/i.test(about)))
      throw Error(`${about}: add the CNC work or document why it cannot be machined from this face.`);
  }
  for (const p of parts) {
    if (p.bought || !(supported.has(p.name) || missing.has(p.name) || /^Void back [1-9]\d*$/.test(p.name)))
      throw Error(`${p.name}: define its cuts, registration and attachment before drawing it.`);
    if (!p.copies.length || !p.mesh.faces.length || !p.blank.every(v => Number.isFinite(v) && v > 0))
      throw Error(`${p.name}: provide a selectable solid for each blank.`);
  }
}

/** @param {string} part @param {Sizes} s */
export function attachmentIssue(part, s) {
  const hold = missing.get(part);
  if (hold) return hold;
  if (/^Void (back \d+|(left|right) side)$/.test(part)) return "Provide CNC screw locations from the upright into the decks.";
  if (part === "Back" && s.backMount !== "groove") return "Use a grooved back or provide a CNC attachment pattern.";
  if (part === "Bottom" && !s.dados && s.fastener === "none") return "Choose a machined carcass joint.";
  if (/^(Left|Right) filler$/.test(part) && (!s.hardware || !s.fillerHoles)) return "Turn on filler screw holes and rebuild.";
  if (part === "Drawer sub-front" && !s.faceMount) return "Use supported edge pulls and Match drawer faces, or provide a matched CNC face pattern.";
  if (part === "Drawer front" && s.layout === "trash" && s.trashUnit !== "built" &&
      (s.trashUnit === "rv-4vlwcsc" ? s.valueLineMarks !== "checked" : !s.hingeMarks || s.front !== "overlay"))
    return "Verify the pull-out kit and enable the floor and bracket marks.";
  if (/^(Left door|Right door|Door)$/.test(part) && !s.hingeMarks) return "Turn on Mark the hinge screws and rebuild.";
  if (!s.hardware && /^(Left door|Right door|Door|Drawer front|Tray front)$/.test(part)) return "Turn on hardware drilling and rebuild.";
  if (!s.dados && (part === "Top nailer" || part === "Bottom nailer")) return "Use dado joints for the nailers.";
  return null;
}

/** Work formerly assigned to a builder even though the CNC can reach it.
 * @param {string[][]} rows */
export function rowIssues(rows) {
  const issues = new Set();
  for (const [part, , , , how] of rows) {
    if (how.startsWith("Not drilled") || how === "By hand")
      issues.add(part + " needs CNC mounting locations. Change the hardware or front.");
    if (how !== "Hand") continue;
    if (part === "Boxes") issues.add("Provide CNC registration and fasteners between stacked boxes.");
    if (part === "Back") issues.add("Provide CNC clearance for the back corners or change the groove.");
    if (part === "Nailers") issues.add("Provide CNC relief at the ends of the nailer dados.");
  }
  return [...issues];
}
