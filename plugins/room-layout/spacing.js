// @ts-check
import { changeAppliance } from "./appliances.js";
import { checkSlide } from "./fit.js";
import { project, sSpan, tops, frameUnder, membership, movedBox, runEnds, TOL, withRun } from "./room.js";
/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */

/** Keep installation space clear inside the two trim strips. Anchor the opening on the left
 * and slide the cabinets it reaches as a group. Never silently resize a cabinet or move a wall.
 * @template {Cab} C
 * @param {Room} room @param {C[]} cabs @param {number} id @param {number} left @param {number} right
 * @param {(m:number)=>string} fmt @param {import('./room.js').FrameBox[]} [frames] */
export function reserveTrim(room, cabs, id, left, right, fmt, frames = []) {
  const a = room.appliances?.find((x) => x.id === id);
  const r = room.runs.find((x) => x.id === a?.run);
  if (!a || a.kind !== "dishwasher" || !r || typeof r.wall !== "number") return { error: "Choose a dishwasher on a wall run." };
  if (![left, right].every((v) => Number.isFinite(v) && v >= 0)) return { error: "Enter a positive trim width or zero." };
  if (room.runs.some((x) => x.over === id)) return { error: "Move the linked upper before changing this opening." };
  const dl = left - (a.trim?.left ?? 0);
  const dr = right - (a.trim?.right ?? 0);
  const clear = { ...a.clear, left: a.clear.left - (a.trim?.left ?? 0) + left, right: a.clear.right - (a.trim?.right ?? 0) + right };
  const at = a.at + dl;
  const end = a.at + a.width + a.clear.right;
  const by = dl + dr;
  const row = membership(room, cabs).byRun.get(r.id) ?? [];
  const next = [];
  // Leave a separate row across a gap where it is. checkSlide guards its near end.
  for (const m of row) {
    if (m.t0 < end - TOL) continue;
    if (next.length && m.t0 > next[next.length - 1].t1 + TOL) break;
    next.push(m);
  }
  const delta = next.length && (Math.abs(next[0].t0 - end) <= TOL || next[0].t0 < end + by - TOL) ? end + by - next[0].t0 : 0;
  const ids = Math.abs(delta) > TOL ? next.map((m) => m.cab.id) : [];
  const { g, forward, length } = runEnds(room, r);
  const v = /** @type {[number, number, number]} */ ([g.u[0] * delta, g.u[1] * delta, 0]);
  const far = next[next.length - 1];
  const needed = Math.max(end + by, far ? far.t1 + delta : 0);
  const grow = Math.max(0, needed - length);
  const roomLeft = forward ? g.len - r.to : r.from;
  if (grow > roomLeft + TOL) return { target: far?.cab.id, error: `Run ${r.id} needs ${fmt(grow)} more. ${far && far.t1 - far.t0 > grow ? `Narrow ${far.cab.name} to ${fmt(far.t1 - far.t0 - grow)} or reduce the trim.` : "Reduce the trim."}` };
  let base = room;
  if (grow > TOL) {
    const wider = { ...r, ...(forward ? { to: r.to + grow } : { from: r.from - grow }) };
    if (room.runs.some((x) => x !== r && x.kind !== "wall" && x.wall === r.wall && x.to > wider.from + TOL && x.from < wider.to - TOL)) return { error: "The next run blocks this move." };
    base = withRun(room, wider);
  }
  const after = cabs.map((c) => {
    if (!ids.includes(c.id)) return c;
    const p = c.world.translation;
    const world = { ...c.world, translation: /** @type {[number,number,number]} */ ([p[0]+v[0],p[1]+v[1],p[2]]) };
    return { ...c, world, ...(c.sink ? {sink:movedBox(c.sink,c.world,world)} : {}) };
  });
  const result = changeAppliance(base, after, id, { at, clear, trim: left || right ? { left, right } : undefined });
  if ("error" in result) return result;
  const updated = result.room;
  const error = ids.length ? checkSlide(updated, cabs, ids, delta) : null;
  if (error) return { error };
  const supports = [];
  for (const frame of frames) {
    const on = cabs.filter((c) => frameUnder(c, [frame]));
    if (!on.some((c) => ids.includes(c.id))) continue;
    if (on.some((c) => !ids.includes(c.id))) return {error:"Split the shared base frame before moving this row."};
    supports.push(frame.id);
  }
  return { room: updated, ids, supports, after, delta, translation: v };
}

/** Distance along the appliance wall to a perpendicular peninsula reaching across its front.
 * Compare with NKBA guideline 13, not a door swing or installation clearance.
 * @param {Room} room @param {Cab[]} cabs @param {number} id */
export function returnGap(room, cabs, id) {
  const a = room.appliances?.find((x) => x.id === id);
  const r = room.runs.find((x) => x.id === a?.run);
  if (!a || !r) return Infinity;
  const { g } = runEnds(room, r);
  const [lo, hi] = sSpan(room, r, a.at, a.at + a.width);
  let gap = Infinity;
  for (const s of tops(room, cabs)) {
    if (!s.name.startsWith("Top H") || !room.halves.some((h) => s.name === "Top H" + h.id || s.name.startsWith("Top H" + h.id + " ("))) continue;
    const ps = s.poly.map((p) => project(g, p));
    if (Math.abs(ps[0].s - ps[1].s) > TOL || Math.min(...ps.map((p) => p.d)) > a.depth + TOL || Math.max(...ps.map((p) => p.d)) <= a.depth + TOL) continue;
    const ss = ps.map((p) => p.s);
    gap = Math.min(gap, Math.max(0, lo - Math.max(...ss), Math.min(...ss) - hi));
  }
  return gap;
}
