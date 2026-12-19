// @ts-check
// A planning envelope, never a cut part or a claim of installation clearance.
// Derive everything from the range so moving it never leaves an orphan hood.
import { applianceBox, applianceRect, face, footprint, hitsCorner, hoodBox, overlaps, prism, TOL } from "./room.js";
import { hoodSpace, storageItems } from "./hoodstorage.js";
import { readHood } from "./appliancekinds.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./appliancekinds.js").Appliance} Appliance */
/** @typedef {import("./room.js").Cab} Cab */

/** @param {Room} room @param {Appliance} a @param {Cab[]} cabs */
export function hoodProblem(room, a, cabs) {
  if (!a.hood) return "";
  const unit = a.hood.microwave ? "microwave" : "hood";
  const assembly = a.hood.microwave ? "microwave and cabinet" : "range hood";
  if (!readHood(a.hood)) return a.hood.microwave
    ? "Enter positive microwave, cabinet, gap and duct bay sizes with 0 to 12 whole shelves."
    : "Enter positive hood dimensions and a gap above the range.";
  if (a.hood.cabinet) {
    const space = hoodSpace(a,a.hood,a.hood.cabinet);
    if (space.error) return space.error;
    if (a.hood.cabinet.top > room.walls.height + 1e-9) return "Lower the cabinet top to fit below the ceiling.";
  }
  if (room.runs.some((r) => r.over === a.id)) return `Remove the linked upper run before adding the ${unit}.`;
  const b = hoodBox(room, a);
  if (!b || typeof b.wall !== "number") return a.hood.microwave ? "Place the range against a full wall for the microwave." : "Place the range against a full wall for a wall hood.";
  if (hitsCorner(room, b.poly, b.z0, b.z1)) return `Move the ${assembly} clear of the diagonal or L-shaped upper.`;
  if (b.from < -TOL || b.to > face(room, b.wall).len + TOL) return `Move the range or narrow the ${unit} to fit the wall.`;
  if (b.z1 > room.walls.height + TOL) return `Reduce the ${unit} height or check the ceiling height.`;
  if (a.hood.gap < a.clear.above - TOL) return `Increase the ${unit} gap to leave the space specified above the range.`;
  const hole = room.openings.find((o) => o.wall === b.wall && o.from < b.to - TOL && b.from < o.to - TOL && o.sill < b.z1 - TOL && b.z0 < o.head - TOL);
  if (hole) return `Move the ${assembly} clear of ${hole.kind} ${hole.id}.`;
  /** @param {{poly: import("./room.js").V2[], z0: number, z1: number}} box */
  const hits = (box) => b.z0 < box.z1 - TOL && box.z0 < b.z1 - TOL && overlaps(b.poly, box.poly);
  for (const c of cabs) {
    const f = footprint(c);
    if (hits({ poly: f.corners, z0: f.z0, z1: f.z1 })) return `Move ${c.name} clear of the ${assembly}.`;
  }
  for (const other of room.appliances ?? []) {
    if (other.id === a.id) continue;
    const space = applianceBox(room, other)?.space;
    const hood = other.hood && hoodBox(room, other);
    if ((space && hits(space)) || (hood && hits(hood))) return `Keep the ${unit} clear of ${other.name} and its opening.`;
  }
  return "";
}

/** A thin lip, sloping canopy and flue. Proportions illustrate the envelope only.
 * @param {Room} room @param {Appliance} a @returns {import("./items.js").Item[]} */
export function hoodItems(room, a) {
  const h = a.hood;
  const b = hoodBox(room, a);
  if (!h || !b) return [];
  if (h.cabinet) return readHood(h) ? storageItems(room,a,h,h.cabinet) : [];
  const lip = b.z0 + Math.min(0.05, h.height / 6);
  const neck = b.z0 + Math.min(0.23, h.height / 2);
  const inset = h.width * 0.3;
  const flue = applianceRect(room, a, b.t + inset, b.t + h.width - inset, 0, h.depth / 2, neck, b.z1);
  if (!flue) return [];
  const upper = prism(flue.poly, neck, b.z1);
  const canopy = prism(b.poly, lip, neck);
  // Both rectangles share the same oriented corners. Replace just the top ring.
  canopy.positions.splice(4, 4, ...upper.positions.slice(0, 4));
  return [
    { name: `${a.name} hood · lip`, tag: "appliances", mat: "appliance_trim", ...prism(b.poly, b.z0, lip) },
    { name: `${a.name} hood · canopy`, tag: "appliances", mat: "appliance_door", ...canopy },
    { name: `${a.name} hood · flue`, tag: "appliances", mat: "appliance", ...upper },
  ];
}
