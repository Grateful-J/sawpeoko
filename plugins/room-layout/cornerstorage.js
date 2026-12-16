// @ts-check
// Planning only. Sources and starting values in docs/research/upper-storage.md.
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {NonNullable<Corner["wrap"]>} Wrap */
const IN = 0.0254;
export const STEM = { width: 4.0625*IN, depth: 9.0625*IN, height: IN };

/** Keep the original scaled preview for rooms without specified stock.
 * @param {Corner} c @param {Wrap} w */
export function skin(c, w) {
  return w.stock !== undefined ? w.stock : Math.min(0.018, c.depth/8, (Math.min(c.reach,w.reach)-c.depth)/8, c.height/(8*w.levels.length+1));
}

/** Circle about the inside corner of the closed doors. Checks fixed ends and backs only.
 * @param {Corner} c @param {Wrap} w */
export function sweep(c, w) {
  return Math.min(c.depth - 2*skin(c,w), Math.min(c.reach,w.reach) - c.depth);
}

/** @param {Corner} c @param {Wrap} w */
export function storageIssue(c, w) {
  if (w.divider === undefined && w.stock === undefined && w.diameter === undefined && w.rails === undefined) return "";
  const t = skin(c,w);
  if (!Number.isFinite(t) || t <= 0 || t*8 > Math.min(c.depth, Math.min(c.reach,w.reach)-c.depth)+1e-9 ||
      t*(8*w.levels.length+1) > c.height + 1e-9) return "Reduce the stock thickness or enlarge the preview.";
  if (w.diameter !== undefined && (!w.levels.includes("susan") || !Number.isFinite(w.diameter) ||
      w.diameter <= 0 || w.diameter/2 >= sweep(c,w))) return "Use a smaller Lazy Susan to clear the ends and backs.";
  if (w.diameter !== undefined && Math.abs(w.diameter-18*IN) < 1e-9 && (c.height-t)/w.levels.length-t <= 4.6875*IN)
    return "Remove a shelf to clear the bottom mount post.";
  if (w.divider !== undefined) {
    if (w.divider!==true || c.turn || Math.abs(c.reach-w.reach)<=4*t)
      return "Remove the divider or extend the upper return to make a separate door pair.";
    if (w.levels.includes("tray")) return "The full-width tray crosses the divider. Choose shelves or remove the divider.";
    if (w.levels.some((level,i)=>level==="glasses" && !w.rails?.[i]))
      return "Set glass rows on each glass level to check the divider.";
  }
  if (w.rails === undefined) return "";
  if (!Array.isArray(w.rails) || w.rails.length > w.levels.length) return "Choose rails for a glass level.";
  for (const [i,r] of w.rails.entries()) {
    if (r === null) continue;
    if (!r || w.levels[i] !== "glasses" || !Array.isArray(r.arms) || r.arms.length !== 2 ||
        !r.arms.some(a => a?.rows > 0)) return "Choose at least one glass row or switch to shelves.";
    if (!Number.isFinite(r.pitch) || r.pitch < STEM.width-1e-9) return "Space the glass rows at least 4 1/16 in apart.";
    if (c.depth-2*t < STEM.depth-1e-9) return "Deepen the box to fit the 9 1/16 in rail.";
    if (!Number.isFinite(r.drop) || r.drop <= 0 || r.drop+STEM.height >= (c.height-t)/w.levels.length-t)
      return "Use a shorter glass or remove a shelf for more headroom.";
    for (const [j,a] of r.arms.entries()) {
      if (!a || !Number.isInteger(a.rows) || a.rows < 0 || a.rows > 32 || !Number.isFinite(a.start) || a.start < 0)
        return "Use 0 to 32 rows per wall and a nonnegative start.";
      if (w.divider && a.rows && j===Number(w.reach>c.reach)) {
        const seam=Math.min(c.reach,w.reach)-c.depth;
        if (a.start<seam-1e-9 && a.start+a.rows*r.pitch>seam-t+1e-9)
          return "Move glass rows clear of the divider or remove it.";
      }
      if (a.rows && a.start + a.rows*r.pitch > (j ? w.reach : c.reach)-c.depth-t+1e-9)
        return "Move the glass rows closer to the elbow or use fewer rows.";
    }
  }
  return "";
}

/** Detach an edit from the saved room. Preserve physical walls on reversal.
 * @param {Wrap} w @param {boolean} [swap] @returns {Wrap} */
export function copyWrap(w, swap = false) {
  return { reach: w.reach, levels: [...w.levels],
    ...(w.stock !== undefined ? { stock: w.stock } : {}),
    ...(w.divider ? {divider:w.divider} : {}),
    ...(w.diameter !== undefined ? { diameter: w.diameter } : {}),
    ...(w.rails ? { rails: w.rails.map(r => {
      if (!r) return null;
      const arms = r.arms.map(({rows,start}) => ({rows,start}));
      return { pitch: r.pitch, drop: r.drop, arms: swap ? arms.reverse() : arms };
    }) } : {}) };
}

/** @param {Wrap} w */
export function trimStorage(w) {
  if (!w.levels.includes("susan")) delete w.diameter;
  if (!w.rails) return;
  w.rails = w.levels.map((v,i) => v === "glasses" ? w.rails?.[i] ?? null : null);
  if (!w.rails.some(Boolean)) delete w.rails;
}

/** @param {Corner} c @param {Wrap} w @param {string} id @param {unknown} value */
export function setStorage(c,w,id,value) {
  const n = typeof value === "number" && Number.isFinite(value) ? value : null;
  if (id === "diagonalDivider") {
    if (value===true) w.divider=true;
    else delete w.divider;
  }
  if (id === "diagonalStock" && n !== null) w.stock = n;
  if (id === "diagonalDiameter" && n !== null) w.diameter = n;
  if (id === "diagonalSizeTray") {
    if (value) w.diameter = 18*IN;
    else delete w.diameter;
  }
  const m = /^diagonal(Rails|Pitch|Drop|Rows|Start)(\d+)(?:_(0|1))?$/.exec(id);
  if (!m) return;
  const i = Number(m[2]);
  if (w.levels[i] !== "glasses") return;
  if (m[1] === "Rails") {
    w.rails ??= w.levels.map(() => null);
    const long = Number(w.reach > c.reach);
    w.rails[i] = value ? { pitch: STEM.width, drop: 8*IN,
      arms: [0,1].map(j => ({rows: j === long ? 1 : 0, start: 0})) } : null;
    trimStorage(w);
  }
  const r = w.rails?.[i];
  if (!r || n === null) return;
  if (m[1] === "Pitch") r.pitch = n;
  if (m[1] === "Drop") r.drop = n;
  const arm = r.arms[Number(m[3])];
  if (arm && m[1] === "Rows") arm.rows = n;
  if (arm && m[1] === "Start") arm.start = n;
}
