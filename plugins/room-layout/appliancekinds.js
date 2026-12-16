// @ts-check
// The appliances a room can hold: each kind's name, the run it goes on, its starting size and the space it needs
// round it, and how a read-back appliance is checked. Pure data, no imports, so room.js can read a saved room with it.
//
// Editable starting values. Samsung models and clearance choices are documented in
// docs/research/bespoke-appliances.md, with the shop's own tape measurements: the larger of the two is the start.
// The gas range model is still unknown.
// Wine fridge: TCL TRW052S3AS, from TCL's manual (docs/research/hardware-sources.md): unit
// 23.4 x 33.1 x 22.4 in (W x H x D, p. 10) in a cut-out of more than 23.8 W x 33.2 H in (p. 13). That leaves 0.4 in
// across, 0.2 in a side, and 0.1 in over it: room to slide it out for service, under a countertop that runs over it.

/** @typedef {"range" | "refrigerator" | "dishwasher" | "wine" | "winerack" | "microwave" | "other"} ApplianceKind */
/** `reach`: how far a range's front handle stands from the wall (the shop's tape, docs/research/bespoke-appliances.md).
 * `taped`: the sizes are the shop's own tape measurements of its `model`, not the maker's sheet.
 * The run kind a kind goes on: base (a floor strip), tall (floor to the upper top) or wall (a microwave in the uppers' band).
 * `counter`: a countertop over a base run passes `over` the appliance (a dishwasher under the counter) or `stop`s at it.
 * Sizes in inches here (starting values); room.js keeps metres. @type {Record<ApplianceKind, { label: string, run: "base" | "tall" | "wall", width: number, height: number, depth: number, left: number, right: number, above: number, rear?: number, reach?: number, model?: string, taped?: boolean, counter: "over" | "stop" }>} */
export const KINDS = {
  range: { label: "Range", run: "base", width: 30, height: 36, depth: 27.5, reach: 30, left: 0, right: 0, above: 0, counter: "stop" },
  refrigerator: { label: "Refrigerator", run: "tall", model: "RF24BB620012", taped: true, width: 36, height: 70.25, depth: 28.75, left: 0.375, right: 0.375, above: 0.375, rear: 2, counter: "stop" },
  dishwasher: { label: "Dishwasher", run: "base", model: "DW80BB707012AA", width: 23.875, height: 33.875, depth: 25, left: 0.0625, right: 0.0625, above: 0.25, counter: "over" },
  // TCL TRW052S3AS (above): it slides in under the countertop, which runs over it.
  wine: { label: "Wine fridge", run: "base", width: 23.4, height: 33.1, depth: 22.4, left: 0.2, right: 0.2, above: 0.1, counter: "over" },
  // A bought rack to stand in the run, its size typed: drawn with cells for 750 ml bottles (appmodels.js), never cut.
  winerack: { label: "Wine rack", run: "base", width: 12, height: 34, depth: 24, left: 0, right: 0, above: 0, counter: "over" },
  microwave: { label: "Microwave over the range", run: "wall", model: "ME19CB704112AA", width: 29.875, height: 17.0625, depth: 16.5, left: 0.0625, right: 0.0625, above: 0, counter: "stop" },
  other: { label: "Other appliance", run: "base", width: 24, height: 34, depth: 24, left: 0, right: 0, above: 0, counter: "stop" },
};

/** A kind's name inside a sentence, with its article: "a refrigerator", "another appliance". @param {ApplianceKind} kind @param {boolean} [capital] at a sentence's start */
export const aKind = (kind, capital = false) => {
  const s = kind === "other" ? "another appliance" : `a ${KINDS[kind].label.toLowerCase()}`;
  return capital ? s[0].toUpperCase() + s.slice(1) : s;
};

/** Where an appliance's door opens: toward the room (the front) or to a side as you face the wall. */
export const OPENS = ["front", "left", "right"];

/** A refrigerator's style: how its doors are split. French door: two doors over a freezer drawer. Side-by-side: two full-height
 * doors. Top freezer: a freezer door over a fridge door. Bottom freezer: a fridge door over a freezer drawer. Single: one door.
 * @typedef {"french" | "side" | "top" | "bottom" | "single"} FridgeStyle */
export const FRIDGE_STYLES = /** @type {FridgeStyle[]} */ (["french", "side", "top", "bottom", "single"]);
/** The panel's name for each style. @type {Record<FridgeStyle, string>} */
export const FRIDGE_LABEL = { french: "French door", side: "Side by side", top: "Top freezer", bottom: "Bottom freezer", single: "Single door" };

/** The kinds drawn in a colour of their own, and the colours: white glass (the start), stainless steel or black. @typedef {"white" | "stainless" | "black"} Finish */
export const FINISHES = /** @type {Finish[]} */ (["white", "stainless", "black"]);
/** @type {Record<Finish, string>} */
export const FINISH_LABEL = { white: "White glass", stainless: "Stainless steel", black: "Black" };
export const FINISHED = /** @type {ApplianceKind[]} */ (["range", "dishwasher", "microwave", "refrigerator"]);

/** A refrigerator's details, in metres: the door's thickness, the gap between doors, the toe grille's height, a handle's length
 * and how far it stands out, and the freezer's share of the height (a French door, top or bottom freezer) and of the width
 * (side by side). The shares are fractions. @typedef {{ door: number, gap: number, grille: number, handle: number, out: number, freezer: number, sideFreezer: number }} FridgeLook */
/** The starting values of a refrigerator's details. Labelled starting values, not a maker's figures: the owner's models are not
 * known, and docs/research/refrigerator-enclosure-sources.md gives none of these. The freezer door's share of a side-by-side's
 * width is a starting value too (a real one is narrower than half; no source read gives it). @type {FridgeLook} */
export const FRIDGE_START = { door: 0.75 * 0.0254, gap: 0.125 * 0.0254, grille: 3 * 0.0254, handle: 12 * 0.0254, out: 1 * 0.0254, freezer: 0.35, sideFreezer: 0.35 };
/** The keys of a refrigerator's details, in the panel's order. @type {(keyof FridgeLook)[]} */
export const FRIDGE_KEYS = /** @type {(keyof FridgeLook)[]} */ (Object.keys(FRIDGE_START));

/** The kinds, in the order the panel lists them. @type {ApplianceKind[]} */
export const KIND_KEYS = /** @type {ApplianceKind[]} */ (Object.keys(KINDS));

/** @typedef {{route:"rear"|"turn"|"rise",width:number,depth:number,top:number,stock:number,zone:number,shelves:number,open:boolean}} HoodCabinet */
/** One assembly above a range. A microwave finish selects the Bespoke example
 * with a concealed duct bay and upper storage. Dimensions and cooking gap in metres.
 * @typedef {{ width: number, depth: number, height: number, gap: number, microwave?: Finish, cabinet?: HoodCabinet }} Hood */

/** An appliance placed on a run: `at` its left side from the run's left end (metres), `width`, `height`, `depth` its box
 * (depth from the wall), `bottom` its floor height (wall-run appliances: their own height), `clear` the space it needs
 * round it (left and right along the run, above it), `counter` and `opens` as above. `style` is a refrigerator's door
 * split (absent: French door, as drawn before styles existed). `look` is a refrigerator's details (FRIDGE_START), kept only
 * where they differ from the start: absent on a fridge saved before details existed (fridge.js lookFor), `{}` on a new one.
 * `finish` is the colour of a kind that has one (FINISHED; absent: white).
 * `reach` is how far a range's front handle stands from the wall, `depth` or more; absent: nobody measured it (a range saved before).
 * @typedef {{ id: number, kind: ApplianceKind, name: string, run: string, at: number, width: number, height: number, depth: number, bottom: number, hood?: Hood, trim?: { left: number, right: number }, recessed?: boolean, clear: { left: number, right: number, above: number, rear?: number }, counter: "over" | "stop", opens: "front" | "left" | "right", style?: FridgeStyle, look?: Partial<FridgeLook>, finish?: Finish, reach?: number }} Appliance */

const finite = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
const nonneg = (/** @type {unknown} */ v) => finite(v) && /** @type {number} */ (v) >= 0;
const pos = (/** @type {unknown} */ v) => finite(v) && /** @type {number} */ (v) > 0;

/** Read only complete planning dimensions. Never fill missing dimensions on load.
 * @param {unknown} raw @returns {Hood | undefined} */
export function readHood(raw) {
  if (!raw || typeof raw !== "object") return;
  const { width, depth, height, gap, cabinet, microwave: finish } = /** @type {Hood} */ (raw);
  if (![width, depth, height, gap].every((n) => pos(n) && n > 0.001 && n < 100)) return;
  if (finish !== undefined && cabinet?.route !== "turn") return;
  // A colour this version does not know is drawn white: the microwave, its cabinet and the space they take stay in the room.
  const microwave = finish === undefined || FINISHES.includes(finish) ? finish : "white";
  if (cabinet === undefined) return { width, depth, height, gap };
  if (!cabinet || typeof cabinet !== "object") return;
  const {route, top, stock, zone, shelves, open} = cabinet;
  if (!["rear","turn","rise"].includes(route) || ![cabinet.width,cabinet.depth,top,stock,zone].every(n=>pos(n) && n>0.001 && n<100) ||
      !Number.isInteger(shelves) || shelves<0 || shelves>12 || typeof open!=="boolean") return;
  return {width, depth, height, gap, ...(microwave ? {microwave} : {}), cabinet:{route, width:cabinet.width, depth:cabinet.depth, top, stock, zone, shelves, open}};
}

/** A refrigerator's details as saved: the keys that are numbers in range (a share strictly between 0 and 1, the others more
 * than 0 or none at all), the rest dropped. Absent (a fridge saved before details) stays absent; a non-object is absent too.
 * @param {unknown} raw @returns {Partial<FridgeLook> | undefined} */
export function readLook(raw) {
  if (!raw || typeof raw !== "object") return undefined;
  const r = /** @type {Record<string, unknown>} */ (raw);
  /** @type {Partial<FridgeLook>} */
  const out = {};
  for (const k of FRIDGE_KEYS) {
    const v = r[k];
    if (!finite(v)) continue;
    const x = /** @type {number} */ (v);
    const share = k === "freezer" || k === "sideFreezer";
    if (share ? x > 0 && x < 1 : k === "door" || k === "handle" || k === "out" ? x > 0 : x >= 0) out[k] = x;
  }
  return out;
}

/** An appliance read back from the document: null when any part of it is not one (the rest of the room is kept).
 * @param {unknown} raw @returns {Appliance | null} */
export function readAppliance(raw) {
  if (!raw || typeof raw !== "object") return null;
  const a = /** @type {Record<string, any>} */ (raw);
  const c = a.clear;
  if (!Number.isInteger(a.id) || !KIND_KEYS.includes(a.kind) || typeof a.name !== "string" || typeof a.run !== "string") return null;
  if (!finite(a.at) || !pos(a.width) || !pos(a.height) || !pos(a.depth) || !nonneg(a.bottom)) return null;
  if (!c || typeof c !== "object" || !nonneg(c.left) || !nonneg(c.right) || !nonneg(c.above)) return null;
  if (a.counter !== "over" && a.counter !== "stop") return null;
  if (!OPENS.includes(a.opens)) return null;
  if (a.kind === "refrigerator" && c.rear !== undefined && (!nonneg(c.rear) || c.rear >= 100)) return null;
  const hood = a.kind === "range" ? readHood(a.hood) : undefined;
  const style = a.kind === "refrigerator" && FRIDGE_STYLES.includes(a.style) ? { style: a.style } : {};
  const look = a.kind === "refrigerator" ? readLook(a.look) : undefined;
  const finish = FINISHED.includes(a.kind) && FINISHES.includes(a.finish) ? { finish: a.finish } : {};
  // A handle that cannot be (behind its front) is dropped: the range is read as one nobody measured.
  const reach = a.kind === "range" && finite(a.reach) && a.reach >= a.depth && a.reach < 100 ? { reach: a.reach } : {};
  return { id: a.id, kind: a.kind, name: a.name.slice(0, 40), run: a.run, at: a.at, width: a.width, height: a.height, depth: a.depth, bottom: a.bottom, clear: { left: c.left, right: c.right, above: c.above, ...(a.kind==="refrigerator" && c.rear!==undefined ? {rear:c.rear} : {}) }, ...(a.kind==="refrigerator" && a.recessed===true ? {recessed:true} : {}), counter: a.counter, opens: a.opens, ...style, ...finish, ...(hood ? { hood } : {}),
    ...(a.kind === "dishwasher" && a.trim && nonneg(a.trim.left) && nonneg(a.trim.right) && a.trim.left <= c.left && a.trim.right <= c.right ? { trim: { left:a.trim.left, right:a.trim.right } } : {}), ...(look ? { look } : {}), ...reach };
}

/** The appliances a saved room holds, the valid ones. Absent in a room saved before appliances existed: [].
 * @param {unknown} raw @returns {Appliance[]} */
export function readAppliances(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const a = readAppliance(x);
    return a ? [a] : [];
  });
}
