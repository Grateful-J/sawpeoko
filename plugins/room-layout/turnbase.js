// @ts-check
// A footprint and hardware envelope, never a drilling pattern.
// See docs/research/turntable-base.md.
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {NonNullable<Corner["turn"]>} Turn */
const IN = .0254;
export const KIT = 28*IN;

/** @param {Corner} c @param {Turn} turn */
export function turnClearance(c,turn) {
  const t = c.wrap?.stock ?? 0;
  const radius = turn.diameter/2;
  const nearest = Math.min(c.reach,c.wrap?.reach ?? 0);
  // The center is the same distance off each wall. Check both ends and backs.
  return Math.min(turn.pivot,nearest-turn.pivot)-t-radius;
}

/** @param {Corner} c @param {Turn} turn */
export function turnIssue(c,turn) {
  const w = c.wrap;
  if (!w || w.diameter !== undefined || w.rails !== undefined || w.levels.length !== 2 ||
      !w.levels.every(level=>level === "susan") || !w.stock || !Number.isFinite(w.stock) ||
      !["6472","custom"].includes(turn.model)) return "Choose the two-tier Lazy Susan base again.";
  const t = w.stock, inside = c.height-2*t;
  if (![turn.pivot,turn.diameter,turn.rise].every(Number.isFinite) || turn.diameter <= 4*t)
    return "Enter a tray diameter, post position and upper tray height.";
  if (turn.model === "6472") {
    if (Math.abs(turn.diameter-KIT)>1e-9) return "Choose Custom to change the 28 in diameter.";
    if (inside < 26*IN-1e-9 || inside > 31*IN+1e-9) return "Use 26–31 in inside for the 6472 post or choose Custom.";
  }
  if (turn.pivot > c.depth-2*t) return "Move the post back so the parked notch clears the doors.";
  if (turnClearance(c,turn)<=1e-9) return "Move the post or enlarge the case to clear the full tray circle.";
  if (turn.rise<=3*t || turn.rise>=inside-2*t) return "Move the upper tray clear of the lower tray and top.";
  return "";
}

/** Park the notch towards the room. Its inner corner leaves the hub intact.
 * @param {Corner} c @param {Turn} turn @param {number} t
 * @param {(name:string, poly:import("./room.js").V2[], low:number, high:number, mat:import("./items.js").Item["mat"])=>void} add */
export function turnItems(c,turn,t,add) {
  const {pivot:p,diameter,rise} = turn;
  const r = diameter/2, offset = Math.min((c.depth-t-p)*.75,r/3);
  const start = Math.acos(offset/r);
  const floor = c.bottom+t;
  /** @type {import("./room.js").V2[]} */
  const outline = [[p+offset,p+offset]];
  for (let i=0;i<=48;i++) {
    const a = start+(2.5*Math.PI-2*start)*i/48;
    outline.push([p+r*Math.cos(a),p+r*Math.sin(a)]);
  }
  /** @type {import("./room.js").V2[]} */
  const post = Array.from({length:16},(_,i)=>[p+t/2*Math.cos(i*Math.PI/8),p+t/2*Math.sin(i*Math.PI/8)]);
  let z = floor;
  for (const [level,lo] of [floor+t,floor+rise].entries()) {
    add("Post",post,z,lo,"appliance_trim");
    add(level ? "Upper tray" : "Lower tray",outline,lo,lo+t,"base");
    z = lo+t;
  }
  add("Post",post,z,c.bottom+c.height-t,"appliance_trim");
}
