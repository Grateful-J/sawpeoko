// @ts-check
// Doors and drawers that cannot open in the room (Rows and base frames). Pure: a cabinet's own
// fronts (cabinet.js frontZones), the other cabinets, the room's walls and appliance boxes in;
// the clashes out. Everything is in the cabinet's own axes, as runfill.js boxOf maps the model
// into them: x across from its left side, y 0 at its carcass front with the fronts at negative
// y, z up. Touching by half a millimetre is not a clash (TOL, row.js).
//
// Numbers: the swing is 90 degrees (a door blocked before that is plainly blocked). The drawer
// travels the length of the runner the plan chose (TANDEM 563H, full extension: cabinet.js
// RUNNERS). The clearance is 2 1/2 in (CLEARANCE, sources below). A pull stands 7/8 in out
// of its front (PULL_OUT, the shop's own, measured) wherever a front has one. A range's front
// handle is counted once its depth is typed in Room layout (the part "front handle"): how high it stands was
// not measured, so it counts over the range's whole height. What could not be checked is said (notChecked).
//
// Sources for CLEARANCE (docs/research/blind-corner-sources.md and row-features-sources.md):
// JLC, where cabinets meet at a corner: "use filler strips to provide at least 2 1/2 inches of
// clearance in each direction" (for 3/4 in overlay doors with 1 in deep handles). Sutherland:
// a filler of at least 1 in is required. Decor: a filler holds the door and handle off the
// neighbouring cabinet or appliance. IKEA's 50 mm (Canada: 1 in) is not used here: the sources
// disagree and JLC's figure is the one the shop checks against.
import { invert, applyVector, TOUCH } from "./row.js";
import { boxOf, solidBlocker } from "./runfill.js";
import { frontProud } from "./trim.js";
import { hasDoors, hasFaces } from "./sections.js";

const IN = 0.0254;
/** The gap a door or drawer front keeps from a neighbour that is deeper, a wall, or a corner (the Journal of Light Construction). */
export const CLEARANCE = 2.5 * IN;

/** How far a pull stands out of its front: the shop's own pulls, about 7/8 in by the owner's tape (docs/research/pulls-sources.md). */
export const PULL_OUT = 0.875 * IN;
/** A pull lies within this of the door's free edge: the edge pull's 25 mm and 150 mm (pulls-sources.md), or the outer half of a wider door. */
const PULL_SPAN = 0.175;
/** A wall of the room as the checks name it: "room wall 2", as an upper cabinet may be called "Wall 2". @param {string | null} name the solid's */
export const roomWall = (name) => (name === null ? "a wall" : name.replace(/^Wall (?=\d)/, "room wall "));

/** How far the pulls of a cabinet's doors and drawers stand out of them: 0 where it has none (a push latch, a notch, no such fronts).
 * @param {Sizes} s @returns {{ door: number, drawer: number }} */
export function pullsOf(s) {
  return {
    door: hasDoors(s) && s.doorPull !== "none" && s.hingeClose !== "push" && !s.zenyoung ? PULL_OUT : 0,
    drawer: hasFaces(s) && s.drawerPull !== "none" && s.drawerPull !== "notch" ? PULL_OUT : 0,
  };
}

/** One thing in a cabinet's way, in its own axes. `turned`: its fronts face across this cabinet's front
 * (a cabinet round a corner); `cab`: a cabinet (not a wall or an appliance box); `proud`: how far its
 * fronts, and their pulls when they face this cabinet, stand out from its carcass (0 or absent for a wall or an appliance).
 * @typedef {{ name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cab: boolean, turned: boolean, proud?: number }} Obstacle */
/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./row.js").Cab} Cab */
/** @typedef {{ hinge: "left" | "right", x0: number, x1: number, z0: number, z1: number, y: number, pair: boolean, blind: boolean, no: number }} Leaf */
/** A front's rectangle in the cabinet's axes: x across, z up, on the plane y. @typedef {{ x0: number, x1: number, z0: number, z1: number, y: number }} Front */
/** @typedef {Front} Drawer */
/** @typedef {{ leaves: Leaf[], drawers: Drawer[], doorBands: number }} Zones */
/** The cabinet being checked: its name, its fronts, its runner (`travel` in metres, 0 without drawers), how far its pulls stand out (absent: none) and the blind end's x range (null when not blind). @typedef {{ name: string, zones: Zones, travel: number, runner: string, blind: { x0: number, x1: number } | null, pulls?: { door: number, drawer: number } }} Self */
/** One line for the panel: the clash, its reason, and the fix when there is one (the hinge side). @typedef {{ text: string, why: string, fix?: "hinge" }} Line */

const lap = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ b0, /** @type {number} */ b1) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * Room layout's wall-aligned microwave (appmodels.js), including a standalone preview.
 * Rotate the panel about the front edge opposite the controls. The case behind
 * it tells us which way is out. Skip incomplete, duplicated or oblique sets.
 * @typedef {{ parent: number | null, name: string | null, visible: boolean, min: number[], max: number[] }} PreviewSolid
 * @param {PreviewSolid[]} solids
 */
export function openMicrowaves(solids) {
  /** @type {Map<string, PreviewSolid | null>} */
  const parts = new Map();
  for (const s of solids) {
    if (!s.visible || !s.name || !/\bmicrowave(?:, (?:door|controls))?$/i.test(s.name)) continue;
    const key = s.parent + "/" + s.name;
    parts.set(key, parts.has(key) ? null : s);
  }
  /** @type {{ name: string, min: number[], max: number[] }[]} */
  const out = [];
  const near = (/** @type {number} */ x, /** @type {number} */ y) => Math.abs(x - y) <= TOUCH;
  for (const [key, body] of parts) {
    const door = parts.get(key + ", door");
    const pad = parts.get(key + ", controls");
    if (!body || !door || !pad) continue;
    if (![body, door, pad].every(s => [0, 1, 2].every(i => Number.isFinite(s.min[i]) && Number.isFinite(s.max[i]) && s.max[i] > s.min[i])
      && near(s.min[2], body.min[2]) && near(s.max[2], body.max[2]))) continue;
    const x = door.max[0] - door.min[0] > door.max[1] - door.min[1] ? 0 : 1;
    const y = 1 - x;
    if (!near(door.min[y], pad.min[y]) || !near(door.max[y], pad.max[y])) continue;
    const outward = near(door.min[y], body.max[y]) ? 1 : near(door.max[y], body.min[y]) ? -1 : 0;
    const across = near(door.max[x], pad.min[x]) ? 1 : near(door.min[x], pad.max[x]) ? -1 : 0;
    if (!outward || !across || !near(body.min[x], Math.min(door.min[x], pad.min[x])) || !near(body.max[x], Math.max(door.max[x], pad.max[x]))) continue;
    const hinge = across > 0 ? door.min[x] : door.max[x];
    const front = outward > 0 ? door.max[y] : door.min[y];
    const back = hinge + across * (door.max[y] - door.min[y]);
    const end = front + outward * (door.max[x] - door.min[x]);
    const min = [...door.min], max = [...door.max];
    min[x] = Math.min(hinge, back);
    max[x] = Math.max(hinge, back);
    min[y] = Math.min(front, end);
    max[y] = Math.max(front, end);
    out.push({ name: body.name ?? "Microwave", min, max });
  }
  return out;
}

/** The parts a drawn appliance has past its own box (room-layout's appmodels.js): pulls, knobs and grates, which no check counts.
 * A range's "front handle" is not one of them: it is measured. */
const PAST_BOX = /, (door pull|knob \d+|dial|handle|window|oven window|burner \d+|grates(?: \d+)?)$/;

/** The room's solids with each drawn appliance (a range, a dishwasher, a wine fridge, a wine rack, a microwave: a case, and parts
 * named for it) as one box of its own size, so a check reads the same whatever is drawn on its front. A refrigerator's parts, a
 * plain box and a wall stay as they are. @template {{ name: string, min: number[], max: number[] }} T @param {T[]} solids @returns {T[]} */
export function wholeAppliances(solids) {
  /** @type {Map<string, T>} */
  const whole = new Map();
  /** @type {T[]} */
  const out = [];
  for (const x of solids) {
    const base = x.name.replace(/, [^,]+$/, "");
    const own = base === x.name ? null : whole.get(base);
    if (own) {
      if (PAST_BOX.test(x.name)) continue;
      own.min = own.min.map((v, k) => Math.min(v, x.min[k]));
      own.max = own.max.map((v, k) => Math.max(v, x.max[k]));
      continue;
    }
    const copy = { ...x };
    if (!/^Refrigerator\b/.test(x.name)) whole.set(x.name, copy);
    out.push(copy);
  }
  return out;
}

/** The ranges among the room's solids with no measured handle: a range is known by its oven glass. @param {{ name: string }[]} solids @returns {string[]} */
export function bareRanges(solids) {
  const names = new Set(solids.map((x) => x.name));
  return [...names].flatMap((n) => {
    const range = /^(.*), oven glass$/.exec(n)?.[1];
    return range && !names.has(`${range}, front handle`) ? [range] : [];
  });
}

/** A bought pull-out's maker gives no travel (no source read has one), so whether it opens fully is not known: the room in front
 * of its front is said instead. Null when that is twice the cabinet's depth or more: what sits inside a box cannot come out further.
 * @param {string} name @param {number} depth the cabinet's @param {Front[]} fronts @param {Obstacle[]} obstacles @param {(m: number) => string} say @param {number} [pull] @returns {Line | null} */
export function pullRoom(name, depth, fronts, obstacles, say, pull = 0) {
  const at = Math.min(...fronts.map((f) => drawerHit(f, Infinity, obstacles, pull)?.at ?? Infinity));
  return at >= 2 * depth ? null : { text: `${name}: ${say(at)} clear in front of its pull-out`, why: "How far a bought pull-out travels is not known here. Check its sheet: it must need less than this." };
}

/** What the check left out, a line each: an empty list of clashes is not a pass when something was not looked at.
 * @param {{ failed?: boolean, moved?: boolean, cabinets?: string[], pulls?: Line[], ranges?: string[] }} left @returns {Line[]} */
export function notChecked({ failed = false, moved = false, cabinets = [], pulls = [], ranges = [] }) {
  if (failed) return [{ text: "Doors and drawers were not checked", why: "Something in the model could not be read. Undo the last change, or save and open the project again." }];
  /** @type {Line[]} */
  const out = [];
  if (moved) out.push({ text: "Walls and appliances were not checked: the Room was moved", why: "Only cabinets are checked against each other. Undo the move, or put the Room back where it was drawn." });
  for (const name of cabinets) out.push({ text: `${name}'s doors and drawers were not checked`, why: "It cannot be built with the sizes it has. Select it and follow the message in its panel." });
  out.push(...pulls);
  for (const name of ranges) out.push({ text: `${name}'s handle is not counted`, why: "Doors and drawers near it are checked against its front, not its handle. Select the range in the room and type Depth to handle." });
  return out;
}

/**
 * Everything in one cabinet's way, in its own axes: the other cabinets (their boxes with what
 * stands beside them and their fronts), and the room's solids (walls, appliance boxes: `min`,
 * `max` in the model). The cabinet itself is left out.
 * @param {Cab} own @param {(Cab & { sizes?: Sizes })[]} others @param {{ name: string, min: number[], max: number[] }[]} solids
 * @returns {Obstacle[]}
 */
export function obstaclesOf(own, others, solids) {
  const inv = invert(own.world);
  /** @type {Obstacle[]} */
  const out = [];
  for (const o of others) {
    if (o.id === own.id) continue;
    // Which way its front faces, in this cabinet's axes: across it when it is turned a quarter.
    const fwd = applyVector(inv, applyVector(o.world, [0, -1, 0]));
    // Its pulls count when it faces this one (across a corner or an aisle). Beside it, facing the same way, nothing opens into them.
    const pulls = o.sizes && fwd[1] > -0.5 ? pullsOf(o.sizes) : { door: 0, drawer: 0 };
    const proud = o.sizes ? frontProud(o.sizes) + Math.max(pulls.door, pulls.drawer) : 0;
    const b = boxOf(inv, o, true, proud, true);
    out.push({ name: o.name, ...b, cab: true, turned: Math.abs(fwd[1]) < 0.5, proud });
  }
  for (const x of solids) out.push({ ...solidBlocker(own.world, x, x.name, true), cab: false, turned: false });
  return out;
}

/**
 * How far a drawer front can come out before it meets an obstacle in front of it: the front's
 * rectangle swept forward from its face. `at` is the travel that meets it; a hit is one that is
 * met inside the travel. Its pull goes first, `pull` in front of the face.
 * @param {Drawer} front @param {number} travel @param {Obstacle[]} obstacles @param {number} [pull] @returns {{ ob: Obstacle, at: number } | null}
 */
export function drawerHit(front, travel, obstacles, pull = 0) {
  /** @type {{ ob: Obstacle, at: number } | null} */
  let best = null;
  for (const ob of obstacles) {
    if (!(ob.y0 < front.y - TOUCH)) continue;
    if (!(lap(front.x0, front.x1, ob.x0, ob.x1) > TOUCH && lap(front.z0, front.z1, ob.z0, ob.z1) > TOUCH)) continue;
    const at = Math.max(0, front.y - pull - ob.y1);
    if (at < travel - TOUCH && (!best || at < best.at)) best = { ob, at };
  }
  return best;
}

/**
 * The door leaf's swing, in plan: a quarter disc about its hinge edge on the front plane, radius
 * the leaf's width, from closed to 90 degrees out in front. An obstacle is hit when its box
 * (clipped to the swing side) comes nearer the hinge than the radius.
 * @param {Leaf} leaf @param {Obstacle[]} obstacles @returns {{ ob: Obstacle, dist: number, radius: number } | null}
 */
export function doorHit(leaf, obstacles) {
  const hx = leaf.hinge === "left" ? leaf.x0 : leaf.x1;
  // Mirror a right hinge so the swing is always toward +x.
  const k = leaf.hinge === "left" ? 1 : -1;
  const radius = leaf.x1 - leaf.x0;
  /** @type {{ ob: Obstacle, dist: number } | null} */
  let best = null;
  for (const ob of obstacles) {
    if (!(lap(leaf.z0, leaf.z1, ob.z0, ob.z1) > TOUCH)) continue;
    const cy1 = Math.min(ob.y1, leaf.y);
    if (!(cy1 > ob.y0 + TOUCH)) continue;
    const a = k * (ob.x0 - hx);
    const b = k * (ob.x1 - hx);
    const u0 = Math.max(Math.min(a, b), 0);
    if (!(Math.max(a, b) > u0 + TOUCH)) continue;
    const dist = Math.hypot(u0, leaf.y - cy1);
    if (dist < radius - TOUCH && (!best || dist < best.dist)) best = { ob, dist };
  }
  return best ? { ...best, radius } : null;
}

/**
 * What a door's pull meets as the door comes to 90 degrees: open, its face looks toward the hinge side, and the pull stands `pull`
 * out of it past the hinge edge, in the part of the leaf by its free edge. (On the way there the pull stays inside the circle the
 * free edge draws, which doorHit checks: sqrt((w - e)^2 + pull^2) is less than w for a pull e in from the edge.)
 * `gap` is the room between the hinge edge and the obstacle.
 * @param {Leaf} leaf @param {number} pull @param {Obstacle[]} obstacles @returns {{ ob: Obstacle, gap: number } | null}
 */
export function pullHit(leaf, pull, obstacles) {
  if (!(pull > 0)) return null;
  const hx = leaf.hinge === "left" ? leaf.x0 : leaf.x1;
  const k = leaf.hinge === "left" ? 1 : -1;
  const width = leaf.x1 - leaf.x0;
  const near = Math.max(0, Math.min(width / 2, width - PULL_SPAN));
  /** @type {{ ob: Obstacle, gap: number } | null} */
  let best = null;
  for (const ob of obstacles) {
    if (!(lap(leaf.z0, leaf.z1, ob.z0, ob.z1) > TOUCH)) continue;
    if (!(lap(leaf.y - width, leaf.y - near, ob.y0, ob.y1) > TOUCH)) continue;
    const far = Math.max(k * (ob.x0 - hx), k * (ob.x1 - hx));
    const close = Math.min(k * (ob.x0 - hx), k * (ob.x1 - hx));
    if (!(far > -pull + TOUCH && close < -TOUCH)) continue;
    const gap = Math.max(0, -far);
    if (!best || gap < best.gap) best = { ob, gap };
  }
  return best;
}

/**
 * The nearest obstacle beside a leaf's edge on one side that is deeper than the front (a wall, an
 * appliance, a cabinet standing further out) or, with `turned`, a cabinet turned across. Null when
 * none. `gap` is the room between the edge and it (negative when they overlap).
 * @param {Front} leaf @param {"left" | "right"} side @param {Obstacle[]} obstacles @param {boolean} turned
 * @returns {{ ob: Obstacle, gap: number } | null}
 */
export function sideGap(leaf, side, obstacles, turned) {
  const edge = side === "right" ? leaf.x1 : leaf.x0;
  /** @type {{ ob: Obstacle, gap: number } | null} */
  let best = null;
  for (const ob of obstacles) {
    if (ob.turned !== turned) continue;
    if (!(ob.y0 < leaf.y - TOUCH)) continue;
    if (!(lap(leaf.z0, leaf.z1, ob.z0, ob.z1) > TOUCH && lap(ob.y0, ob.y1, leaf.y, 0) > TOUCH)) continue;
    const beyond = side === "right" ? ob.x1 > edge + TOUCH : ob.x0 < edge - TOUCH;
    if (!beyond) continue;
    const gap = side === "right" ? ob.x0 - edge : edge - ob.x1;
    if (!best || gap < best.gap) best = { ob, gap };
  }
  return best;
}

/** Whether a side is hard against something: closer than the clearance. @param {Leaf} leaf @param {"left" | "right"} side @param {Obstacle[]} obstacles */
const tight = (leaf, side, obstacles) => {
  const g = sideGap(leaf, side, obstacles, false);
  return g && g.gap < CLEARANCE - TOUCH ? g : null;
};

/**
 * The clashes of one cabinet's fronts, as lines for the panel (a line is one clash or one warning).
 * `say` writes a length. Blind corner bases: the corner neighbour, which stands in front of the
 * blind end by design, is left out of the door checks (a blind door is not flagged at its blind end).
 * @param {Self} self @param {Obstacle[]} obstacles @param {(m: number) => string} say @returns {Line[]}
 */
export function frontLines(self, obstacles, say) {
  /** @type {Line[]} */
  const out = [];
  const z = self.zones;
  const pulls = self.pulls ?? { door: 0, drawer: 0 };
  const obs = self.blind ? obstacles.filter((ob) => !(ob.cab && lap(ob.x0, ob.x1, self.blind?.x0 ?? 0, self.blind?.x1 ?? 0) > TOUCH)) : obstacles;
  // Drawers, top first: a runner's full travel, and where the front meets what is in its way.
  const drawers = [...z.drawers].sort((a, b) => b.z1 - a.z1);
  if (self.travel > 0)
    drawers.forEach((f, i) => {
      const hit = drawerHit(f, self.travel, obs, pulls.drawer);
      if (!hit) return;
      out.push({
        text: `${self.name}: drawer ${i + 1} hits ${hit.ob.name} when pulled out`,
        why: `It runs ${say(self.travel)} (${self.runner}). ${pulls.drawer ? `Its pull, ${say(pulls.drawer)} out,` : "It"} meets ${hit.ob.name} after ${say(hit.at)}, so the last ${say(self.travel - hit.at)} of its travel is blocked.`,
      });
    });
  // Doors: the swing, the pull side and the hinge side of a single leaf.
  for (const leaf of z.leaves) {
    const name = leaf.pair ? `${leaf.hinge === "left" ? "Left" : "Right"} door` : "Door";
    const label = z.doorBands > 1 ? `${name} ${leaf.no}` : name;
    const swing = doorHit(leaf, obs);
    if (swing) {
      const other = { ...leaf, hinge: /** @type {"left" | "right"} */ (leaf.hinge === "left" ? "right" : "left") };
      const clears = !leaf.pair && !leaf.blind && !doorHit(other, obs) && !pullHit(other, pulls.door, obs);
      out.push({
        text: `${self.name}: ${label} hits ${swing.ob.name} when opened`,
        why: `It swings ${say(swing.radius)} from its hinge edge, and ${swing.ob.name} is ${say(swing.dist)} from that edge in its path.`,
        ...(clears ? { fix: /** @type {"hinge"} */ ("hinge") } : {}),
      });
      continue;
    }
    const struck = pullHit(leaf, pulls.door, obs);
    if (struck) {
      const other = { ...leaf, hinge: /** @type {"left" | "right"} */ (leaf.hinge === "left" ? "right" : "left") };
      const clears = !leaf.pair && !leaf.blind && !doorHit(other, obs) && !pullHit(other, pulls.door, obs);
      out.push({
        text: `${self.name}: ${label}'s pull hits ${struck.ob.name} when opened`,
        why: `Open, the pull stands ${say(pulls.door)} past the hinge edge, and ${struck.ob.name} is ${say(struck.gap)} from that edge. Add a filler of ${say(CLEARANCE)} at the hinge side.`,
        ...(clears ? { fix: /** @type {"hinge"} */ ("hinge") } : {}),
      });
      continue;
    }
    if (leaf.pair || leaf.blind) continue;
    const pullSide = leaf.hinge === "left" ? "right" : "left";
    const pull = tight(leaf, pullSide, obs);
    if (pull) {
      // The other hinge side clears the pull, and is not hard itself: one button.
      const flipped = { ...leaf, hinge: /** @type {"left" | "right"} */ (leaf.hinge === "left" ? "right" : "left") };
      const clears = !tight(leaf, leaf.hinge, obs) && !doorHit(flipped, obs) && !pullHit(flipped, pulls.door, obs);
      out.push({
        text: `${self.name}: ${label}'s pull side is ${say(Math.max(0, pull.gap))} from ${pull.ob.name}`,
        why: `It needs ${say(CLEARANCE)} to open and pull clear of ${pull.ob.name}, which stands deeper than the front. The Journal of Light Construction, a builders' trade magazine, gives 2 1/2 in at an inside corner.`,
        ...(clears ? { fix: /** @type {"hinge"} */ ("hinge") } : {}),
      });
    }
    const hinge = sideGap(leaf, leaf.hinge, obs, false);
    if (hinge && hinge.gap < CLEARANCE - TOUCH)
      out.push({
        text: `${self.name}: ${label}'s hinge side is ${say(Math.max(0, hinge.gap))} from ${hinge.ob.name}: add a filler`,
        why: `The hinges need ${say(CLEARANCE)} at the hinge edge to open clear of ${hinge.ob.name}, which stands deeper than the front. The Journal of Light Construction, a builders' trade magazine, gives 2 1/2 in; Sutherlands, a lumber yard, asks a filler of at least 1 in in its cabinet install guide.`,
      });
  }
  // A cabinet turned across the corner from one of the fronts, nearer than the clearance. The clearance is a filler's
  // width (JLC: "a 2 1/2-inch filler strip on each side"), so it is measured to the turned cabinet's carcass: its own
  // fronts and their pulls, which stand out toward this one, are added back.
  const fronts = [...z.leaves.map((l) => ({ ...l, label: z.doorBands > 1 ? `door ${l.no}` : "door" })), ...drawers.map((d, i) => ({ ...d, label: `drawer ${i + 1}` }))];
  for (const f of fronts) {
    const corner = sideGap(f, "right", obs, true) ?? sideGap(f, "left", obs, true);
    const gap = corner ? corner.gap + (corner.ob.proud ?? 0) : Infinity;
    if (!corner || gap >= CLEARANCE - TOUCH) continue;
    out.push({
      text: `${self.name}: ${corner.ob.name} stands at the inside corner, ${say(Math.max(0, gap))} from its ${f.label}`,
      why: `Fronts that meet at a corner need ${say(CLEARANCE)} of filler between this ${f.label} and ${corner.ob.name}'s carcass. The Journal of Light Construction, a builders' trade magazine, puts a 2 1/2 in filler strip on each side; Decor Cabinets, a cabinet maker, says a filler holds the door and handle off the neighbour. Its fronts face across this one's.`,
    });
    break;
  }
  return out;
}
