// What a design comes to: its cabinets, whether everything fits and can be reached, whether the cables do, what to do in what
// order, the weight and the shelf's sag. The planner shows it, and nothing with a "stop" in it goes into the model.
import { defaults, normalize, plan, type BomItem, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { BAYS, GEAR, GEAR_IDS, IN, REACH, SHEETS, SLIDES, boxOf, built, down, gearSize, inFrom, layout, meets, runnerPart, type BayId, type Box, type Design, type Layout } from "./bench";
import { CABLES, SLACK, reaches, type Reach } from "./cables";
import { woodDrawers, type DrawerRoom, type WoodPlan } from "./drawers";

export interface Cabinet {
  sizes: Sizes;
  parts: Part[];
  error: string | null;
  /** Drawers with no slides. */
  wood?: WoodPlan;
}
export interface Check {
  level: "stop" | "warn" | "todo";
  text: string;
  fix?: string;
  /** A to-do's place in the order of work. */
  step?: number;
}
export interface Drawer extends Pick<DrawerRoom, "w" | "d" | "h" | "face"> {
  bay: BayId;
  lb: number;
  travel: number;
  length: number;
}
export interface Review {
  L: Layout;
  cabs: Partial<Record<BayId, Cabinet>>;
  reach: Reach[];
  checks: Check[];
  drawers: Drawer[];
  /** Room in the drawers, cubic feet. */
  space: number;
  /** Pounds to slide the heaviest drawer, from shut and at full reach; null on runners. */
  pull: { lb: number; shut: [number, number]; out: [number, number] } | null;
  /** Strips that close the gaps under the 2x4s: left edge, width, height. */
  fillers: { x: number; w: number; h: number }[];
  weight: { total: number; rating: number };
  sag: number;
  ok: boolean;
}

/** Inches to the nearest 1/16, as a tape reads. */
export function frac(v: number): string {
  const n = Math.round(Math.abs(v) * 16), w = Math.floor(n / 16), r = n % 16;
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a), q = r ? g(r, 16) : 1;
  return `${v < 0 && n ? "-" : ""}${r ? `${w ? `${w} ` : ""}${r / q}/${16 / q}` : w} in`;
}
/** A length as a person says a cable: feet and whole inches. */
export const feet = (v: number) => (v < 24 ? `${Math.round(v)} in` : `${Math.floor(Math.round(v) / 12)} ft${Math.round(v) % 12 ? ` ${Math.round(v) % 12} in` : ""}`);

const PLY = 42, MDF = 46, RATING = 600; // lb a cubic foot, and what Kreg says the bench holds

/** The generator's settings for one bay's cabinet, or null where none is built. */
export function cabinetSizes(d: Design, id: BayId, L = layout(d)): Sizes | null {
  if (!built(d, id)) return null;
  const b = d.bays[id], room = L.room[id], drawers = b.kind === "drawers", wood = drawers && d.slides === "wood";
  const s: Partial<Sizes> = {
    ...defaults(false),
    name: `Kreg table ${id} ${drawers ? "drawers" : "shelves"}`,
    stock: d.stock, base: "none", nailers: "none", band: false, top: "full", shopStep: IN / 32,
    width: down(room.w - 2 * d.side) * IN, height: down(room.h - (room.h < L.opening ? 0 : d.top)) * IN, depth: d.depth * IN,
    thickness: d.sheets.box * IN, frontThickness: d.sheets.box * IN, drawerThickness: d.sheets.drawer * IN, backThickness: d.sheets.thin * IN,
    layout: drawers && !wood ? "drawers" : "shelves",
    ...(wood
      ? { shelves: 0 }
      : drawers
        ? { drawers: b.count, drawerFronts: b.topFront > 0 ? "graduated" : "equal", ...(b.topFront > 0 ? { drawerFront: b.topFront * IN } : {}), runner: SLIDES[d.slides].nl, drawerPull: d.notched ? "notch" : "none" }
        : b.kind === "slots" ? { shelves: b.count, shelfType: "slots" } : { shelves: b.count, shelfType: "adjustable" }),
  };
  return normalize(s as Record<string, unknown>, false);
}

const kept = new Map<string, Cabinet>();
/** One bay's cabinet. Kept while nothing it is made of changes: a box dragged across the plan asks for it at every move. */
export function cabinet(d: Design, id: BayId, L = layout(d)): Cabinet | null {
  const sizes = cabinetSizes(d, id, L);
  if (!sizes) return null;
  const b = d.bays[id], wood = b.kind === "drawers" && d.slides === "wood" ? { count: b.count, topFront: b.topFront, notched: d.notched } : null;
  const key = JSON.stringify([sizes, wood]);
  let c = kept.get(key);
  if (!c) {
    if (kept.size > 60) kept.clear();
    if (wood) {
      const w = woodDrawers(sizes, wood), pins: BomItem[] = [{ item: `3/8 in dowel, ${frac(w.peg.long)} long (drawer stop pin)`, qty: 2, unit: "each" }];
      c = { sizes, parts: w.parts.map((p) => (p.name === "Drawer bottom" ? { ...p, bom: pins } : p)), error: w.error, wood: w };
    } else {
      const p = plan(sizes, false);
      c = { sizes, parts: p.parts, error: p.error };
    }
    kept.set(key, c);
  }
  return c;
}

/** Cubic feet of a part's solid. */
function volume(p: Part): number {
  let v = 0;
  for (const face of p.mesh.faces) for (const loop of face) for (let i = 1; i + 1 < loop.length; i++) {
    const [a, b, c] = [p.mesh.positions[loop[0]], p.mesh.positions[loop[i]], p.mesh.positions[loop[i + 1]]];
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return Math.abs(v / 6) / (12 * IN) ** 3;
}
const pounds = (parts: Part[]) => parts.reduce((n, p) => n + volume(p) * p.copies.length, 0) * PLY;

/** What is inside each drawer, top to bottom of the list as bottom to top of the cabinet. */
function drawersOf(d: Design, id: BayId, c: Cabinet): Drawer[] {
  const count = d.bays[id].count;
  if (c.wood) {
    const lb = pounds(c.parts.filter((p) => p.name.startsWith("Drawer "))) / count;
    return c.wood.rooms.map(({ w, d: deep, h, face }) => ({ bay: id, w, d: deep, h, face, lb, travel: c.wood!.travel, length: c.wood!.length }));
  }
  // On runners: between the sides, and from its bottom up to the sides' top edge.
  const flat = (n: string) => c.parts.filter((p) => p.name === n).flatMap((p) => p.copies.map((q) => ({ z: q.at[2], b: p.blank }))).sort((a, z) => a.z - z.z);
  const sides = flat("Drawer side").filter((_, i) => i % 2 === 0), floors = flat("Drawer bottom"), fronts = flat("Drawer sub-front"), faces = flat("Drawer front"), nl = SLIDES[d.slides].nl / 25.4;
  return sides.map((q, i) => ({ bay: id, w: fronts[i].b[0] / IN, d: q.b[1] / IN - 2 * d.sheets.drawer, h: (q.z + q.b[2] - floors[i].z - floors[i].b[2]) / IN, face: faces[i].b[2] / IN, lb: 0, travel: nl, length: nl }));
}

/** The cabinet in a bay, from above, with its drawer fronts. */
export const cabinetBox = (d: Design, L: Layout, id: BayId): Box => ({ x0: L.room[id].x + d.side, x1: L.room[id].x + L.room[id].w - d.side, y0: L.front - d.sheets.box, y1: L.back });

/** Dry wood on wood slides at 0.25 to 0.5 of its weight. Past half way the drawer's back end also pushes up on the slot. */
function pullOf(d: Design, drawers: Drawer[]): Review["pull"] {
  const lb = d.loads.perDrawer + Math.max(...drawers.map((q) => q.lb)), long = drawers[0].length, held = long - drawers[0].travel;
  const bears = 1 + (2 * Math.max(0, long / 2 - held)) / held;
  return { lb, shut: [0.25 * lb, 0.5 * lb], out: [0.25 * lb * bears, 0.5 * lb * bears] };
}
/** Mid-span sag of a spread load: 5wL^4 / 384EI. */
const sagOf = (lb: number, span: number, ei: number) => (5 * lb * span ** 3) / (384 * ei);

type Say = (level: "stop" | "warn", text: string, fix?: string) => void;
type Then = (step: number, text: string) => void;

/** The E-stop: never out front, never out of reach, and never behind something. */
function stopChecks(d: Design, L: Layout, say: Say, then: Then) {
  const f = d.facts, s = L.stop, { side, far } = inFrom(d, s.box), hits = BAYS.filter((id) => built(d, id) && L.room[id].h < L.opening);
  if (s.box.y0 < 3) return say("stop", "The E-stop is out front, where stock and hips press it.", "Keep it behind the front rail, 3 in back or more.");
  if (s.box.x0 < L.leg - 1e-6 || s.box.x1 > f.outer - L.leg + 1e-6 || s.box.y1 > f.outer - L.leg + 1e-6) say("stop", "The E-stop sticks out past the rails.", "Move it in under the top.");
  if (far > 14) say("stop", `The E-stop is ${frac(far)} in under the table: too far to find in a hurry.`, "Keep it within 14 in of an edge.");
  if (side === "back") say("warn", "The E-stop is at the back. You would have to walk round the table to stop the machine.", "Put it at the front or the right side.");
  const away = Math.hypot(s.tip - d.gear.computer.x, (s.box.y0 + s.box.y1) / 2 - d.gear.computer.y);
  if (away > 30 && side !== "back") say("warn", `The E-stop is ${Math.round(away)} in from the laptop: a step away, not an arm's reach.`);
  for (const id of hits) then(11, `The ${id} cabinet stops ${REACH} in short of the rail, so a hand goes in over it. Keep ${frac(d.hand)} clear in front of the button.`);
  if (L.notch) {
    if (L.notch.w > f.panelClear - 0.5) say("stop", `The notch to reach the E-stop would run into the switch plate, ${frac(f.panelClear)} in from the panel's edge.`, "Use less hand room, or put the E-stop on the right side rail.");
    else then(5, `Cut a notch ${frac(L.notch.w)} wide x ${frac(L.notch.h)} high in the grey panel's top left corner, to reach the E-stop through. Unplug the table first, and look behind the panel for cables. The BitZero holder moves down, below it.`);
  }
  const on = BAYS.find((id) => built(d, id) && Math.abs(s.dir > 0 ? s.box.x0 - cabinetBox(d, L, id).x1 : s.box.x1 - cabinetBox(d, L, id).x0) < 0.3);
  then(9, on ? `Screw the E-stop to the ${on} cabinet's side, up under the 2x4, its button facing ${s.dir > 0 ? "right" : "left"}. Use screws of 1/2 in or less, so they do not come through.` : "Screw the E-stop to a block under the 2x4 or the rail. Its button faces sideways, never out.");
  then(12, "Press the E-stop with nothing cutting before the next job, and practise finding it without looking. The rail hides it when you stand: put a red arrow on the rail above it.");
}

/** Everything on the shelf has its own place, and the spindle box has air round it. */
function placeChecks(d: Design, L: Layout, say: Say) {
  const at = GEAR_IDS.map((id) => ({ id, box: boxOf(d.gear[id], gearSize(d, id)), on: GEAR[id].on }));
  const shelf = at.filter((g) => g.on === "shelf"), cabs = BAYS.filter((id) => built(d, id)).map((id) => ({ id, box: cabinetBox(d, L, id) }));
  for (const g of shelf) {
    const name = GEAR[g.id].label, b = g.box, high = gearSize(d, g.id)[2];
    if (b.x0 < 0 || b.y0 < 0 || b.x1 > d.facts.outer || b.y1 > d.facts.outer) say("stop", `The ${name} hangs off the shelf.`, "Move it in.");
    if (high > L.opening) say("stop", `The ${name} is too tall to go under the rail.`);
    for (const c of cabs) if (meets(b, c.box)) say("stop", `The ${name} stands where the ${c.id} cabinet goes.`, "Move it behind the cabinet.");
  }
  if (shelf.length === 2 && meets(shelf[0].box, shelf[1].box)) say("stop", "The spindle box and the controller stand in the same place.", "Move one of them.");
  const vfd = shelf.find((g) => g.id === "vfd")!, AIR = 11.8;
  const near = [...cabs.map((c) => ({ what: `the ${c.id} cabinet`, box: c.box })), ...shelf.filter((g) => g !== vfd).map((g) => ({ what: "the controller", box: g.box }))].filter((q) => meets(vfd.box, q.box, AIR));
  if (near.length) say("warn", `The spindle box has less than 12 in of air to ${near.map((q) => q.what).join(" and ")}.`, "Carbide asks for 30 cm clear round it, most of all at its vented left side.");
  if (inFrom(d, vfd.box).far > 20) say("warn", "The spindle box is out of reach. Its Spindle Enable button has to be easy to get at.", "Keep it near an edge.");
}

function cableChecks(reach: Reach[], say: Say, then: Then) {
  for (const r of reach) {
    const c = CABLES[r.id];
    if (r.state === "short") say(c.buy ? "warn" : "stop", `The ${lower(c.label)} will not reach. Pulled straight, with ${SLACK} in of slack at each plug, it takes ${feet(Math.ceil(r.straight))}, and you have ${feet(Math.floor(r.have!))}.`, c.longer);
    if (r.state === "straight") say("warn", `The ${lower(c.label)} reaches only cutting across under the table. Along the frame it takes ${feet(Math.ceil(r.square))}, and you have ${feet(Math.floor(r.have!))}.`, c.longer);
  }
  const ask = reach.filter((r) => r.state === "unknown").map((r) => `${lower(CABLES[r.id].label)} (${feet(Math.ceil(r.square))})`);
  if (ask.length) then(2, `Measure the cables nobody has published a length for, and type them in. Along the frame they take: ${ask.join(", ")}.`);
}
const lower = (s: string) => (/^[A-Z][a-z]+ /.test(s) && !s.startsWith("Bit") ? s[0].toLowerCase() + s.slice(1) : s);

/** Everything the planner and the model need to know about a design. */
export function review(d: Design): Review {
  const L = layout(d), f = d.facts, checks: Check[] = [], cabs: Review["cabs"] = {}, drawers: Drawer[] = [];
  const say: Say = (level, text, fix) => checks.push({ level, text, ...(fix ? { fix } : {}) });
  const then: Then = (step, text) => checks.push({ level: "todo", step, text });
  let wood = 0, runners = 0;
  if (f.clear >= f.outer) say("stop", "The opening between the legs must be narrower than the outside span.", "Measure both widths again.");
  if (L.opening < 12) say("warn", `Only ${frac(L.opening)} under the rail. Check the rail's height.`);
  for (const id of BAYS) {
    const c = cabinet(d, id, L), b = d.bays[id];
    if (!c) continue;
    cabs[id] = c;
    if (c.error) {
      say("stop", `The ${id} bay: ${c.error}`, b.kind === "drawers" ? "Use fewer drawers, or change the top drawer's height." : "Use fewer shelves.");
      continue;
    }
    if (L.back > f.block && c.sizes.height / IN > L.studBottom) say("stop", `The ${id} cabinet would hit the cross-block.`, "Make it shallower.");
    wood += pounds(c.parts);
    if (b.kind === "drawers") {
      drawers.push(...drawersOf(d, id, c));
      if (!c.wood) runners += b.count;
    }
  }
  const ready = (id: BayId) => cabs[id] && !cabs[id].error;

  // Strips that close the gap under each 2x4, where cabinets stand on both sides of it.
  const fillers: Review["fillers"] = [], edge = (id: BayId, end: 1 | -1) => L.room[id].x + (L.room[id].w + (end * cabs[id]!.sizes.width) / IN) / 2;
  for (const [a, b] of [["left", "middle"], ["middle", "right"]] as const) {
    if (!ready(a) || !ready(b)) continue;
    const top = a === "left" ? L.opening - f.switchDown - 0.125 : Infinity; // it stops under the light switch
    fillers.push({ x: edge(a, 1), w: edge(b, -1) - edge(a, 1), h: down(Math.min(top, cabs[a]!.sizes.height / IN, cabs[b]!.sizes.height / IN)) });
  }
  // A strip under the right 2x4 hides the E-stop's box and keeps stock off it; the button reaches past.
  if (L.notch && ready("middle")) fillers.push({ x: edge("middle", 1), w: L.studs[1] + f.stud - edge("middle", 1), h: down(L.studBottom) });
  if (fillers.length) then(10, `Rip ${fillers.length === 1 ? "a filler strip" : "two filler strips"} on the track saw for the gaps under the 2x4s: ${fillers.map((q) => `${frac(q.w)} x ${frac(q.h)}`).join(" and ")}. Cut to the gaps you measure once the cabinets are in.`);

  stopChecks(d, L, say, then);
  placeChecks(d, L, say);
  const reach = reaches(d, L);
  cableChecks(reach, say, then);

  if (cabs.middle) {
    then(3, "The plywood divider in the middle bay comes out, and the E-stop with it.");
    then(4, "Check the light switch under the left 2x4. In the photo it is flush with the middle bay's edge; a hair past it and it has to move over.");
  }
  if (ready("left")) then(8, `The left cabinet closes the front ${frac(L.back)} of the left side. Toolboxes go behind it, reached from the side, 12 in clear of the spindle box.`);
  if (d.bays.right.kind !== "panel") say("warn", "The right bay's grey panel and its outlets have to move first. Mains wiring: have an electrician do it, or check it.");
  if (runners) then(2, `Needs ${runners} ${runners === 1 ? "pair" : "pairs"} of Blum ${runnerPart(d.slides)}. Check the number on yours, and count them, before cutting: the screw holes are for that part.`);
  const pull = d.slides === "wood" && drawers.length ? pullOf(d, drawers) : null;
  const pins = BAYS.map((id) => cabs[id]?.wood).find((w) => w && !w.error)?.peg;
  if (pull && pins) {
    then(2, "Cut one slot and a strip of the 1/2 in sheet as a test first. The slot is 1/32 in over your caliper number; it should slide with no rattle.");
    then(6, "Sand the slots and the drawer bottoms' edges and rub them with paste wax. Leave them bare: no varnish where wood slides on wood.");
    then(7, `Cut ${drawers.length * 2} stop pins from 3/8 in dowel, ${frac(pins.long)} long. Slide a drawer in, then push a pin out through each side from the inside. Snug, not glued: pull them in and the drawer comes out.`);
    then(13, "Nothing but friction holds these drawers shut. Empty or tape the heavy ones before you roll the table.");
  }

  const top = ((f.outer + 2 * f.over) ** 2 * f.mdf) / 1728 * MDF, shelf = ((f.clear + 2) ** 2 * f.mdf) / 1728 * MDF, filled = drawers.length * d.loads.perDrawer;
  const total = d.loads.machine + d.loads.spindle + top + shelf + wood + (d.joists ? 18 : 0) + filled + d.loads.stuff;
  if (total > RATING) say("warn", `About ${Math.round(total)} lb on a bench Kreg rates at ${RATING}.`, "Put less in it, or store the heavy boxes somewhere else.");
  const mdfEI = (427e3 * (f.clear * f.mdf ** 3)) / 12, joistEI = 2 * 1.4e6 * 5.359, sag = sagOf(wood + filled + d.loads.stuff, f.clear, mdfEI + (d.joists ? joistEI : 0));
  if (sag > 0.125 && Object.keys(cabs).length) say("warn", `The shelf would sag about ${sag.toFixed(2)} in in the middle, enough to rack the drawers.`, "Put two 2x4s under it, as under the top.");
  if (!d.taped) then(1, `Tape the opening under the rail and caliper the ${Object.keys(SHEETS).length} sheets, then tick "I measured these". Until then the parts are named DRAFT.`);

  const order = { stop: 0, warn: 1, todo: 2 };
  checks.sort((a, b) => order[a.level] - order[b.level] || (a.step ?? 0) - (b.step ?? 0));
  const space = drawers.reduce((n, q) => n + q.w * q.d * q.h, 0) / 1728;
  return { L, cabs, reach, checks, drawers, space, pull, fillers, weight: { total, rating: RATING }, sag, ok: !checks.some((c) => c.level === "stop") };
}

/** A copy whose drawers fit the room they have now: equal fronts first, then fewer. */
export function fitted(d: Design): Design {
  const out = structuredClone(d), L = layout(out);
  for (const id of BAYS) {
    const b = out.bays[id];
    if (b.kind !== "drawers") continue;
    if (cabinet(out, id, L)?.error) b.topFront = 0;
    while (b.count > 1 && cabinet(out, id, L)?.error) b.count--;
  }
  return out;
}
