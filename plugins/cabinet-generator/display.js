// @ts-check
// Only these purchased parts are exempt from the wood list. Use the same
// inventory when creating the model and checking it before machining.
import { gripParts } from "./handles.js";
import { microFloor, microOn, microShown } from "./microwave.js";
import { between, sectionsOf } from "./sections.js";
import { sinkShown } from "./sinkbase.js";
import { spiceShown } from "./specialuppers.js";
import { bowlShown } from "./undermount.js";

/** @param {ReturnType<typeof import("./cabinet.js").plan>} planned @param {import("./cabinet.js").Sizes} s */
export function displayParts(planned, s) {
  const appliances = s.spice ? spiceShown(s) : [...sinkShown(s), ...bowlShown(s), ...(microOn(s) ? microShown(s, microFloor(s, sectionsOf(s), between(s))) : [])];
  const parts = [...gripParts(planned.grips ?? []), ...appliances];
  if (parts.some(p => !p.bought)) throw Error("Add the wood to the cabinet plan before drawing it.");
  return parts;
}
