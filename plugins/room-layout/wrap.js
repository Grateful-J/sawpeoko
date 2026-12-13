// @ts-check
// Display geometry only. Keep every insert inside the closed envelope. No
// runner travel, hinge motion, shelf loading or drilling inferred from it.
import { turnItems } from "./turnbase.js";
import { upperParts } from "./upperparts.js";
import { STEM } from "./cornerstorage.js";
import { prism } from "./room.js";
import { rect } from "./solidplate.js";

/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./items.js").Item} Item */

/** @param {import("./room.js").Corner} c
 * @param {NonNullable<ReturnType<typeof import("./room.js").cornerBox>>} b */
export function wrapItems(c, b) {
  /** @type {Item[]} */
  const out = [];
  if (!c.wrap) return out;
  const { reach: r, depth: d, wrap: { reach: q, levels } } = c;
  const { point: p, z0, z1 } = b;
  const {t,front,pitch,deck,backs,ends,arms,divider,shelves}=upperParts(c,c.wrap);
  /** @param {string} name @param {V2[]} poly @param {number} lo @param {number} hi @param {Item["mat"]} [mat] */
  function add(name, poly, lo, hi, mat = "wall_run") {
    out.push({ name: (c.turn ? "Lazy Susan base · " : "L-shaped upper · ") + name, tag: "runs", mat, ...prism(poly.map(v => p(v[0],v[1])), lo, hi) });
  }
  add("Bottom", deck(0), z0, z0+t);
  add("Top", deck(0), z1-t, z1);
  for (const poly of backs) add("Back",poly,z0+t,z1-t);
  for (const poly of ends) add("End",poly,z0+t,z1-t);

  if (divider) add("Hinge divider",divider,z0+t,z1-t);
  const faces=c.open ? null : arms();
  for (const [arm, length] of [r, q].entries()) {
    /** @param {number} a @param {number} b @param {number} near @param {number} far */
    const strip = (a, b, near, far) => arm ? rect(near, far, a, b) : rect(a, b, near, far);
    if (faces) for (const door of faces[arm].doors) add("Door",door.poly,z0,z1,"base");
    for (const [i, level] of levels.entries()) {
      const lo = z0 + i*pitch + t, hi = lo + pitch - t;
      if (level === "tray") {
        const a = d+t, end = length-2*t;
        add("Pull-out tray", strip(a,end,2*t,front-t), lo, lo+t/2, "base");
        for (const x of [a,end-t/2])
          add("Tray side", strip(x,x+t/2,2*t,front-t), lo+t/2, lo+2*t, "base");
        add("Tray lip", strip(a+t/2,end-t/2,front-1.5*t,front-t), lo+t/2, lo+1.5*t, "base");
      } else if (level === "glasses") {
        // Stemware lanes open toward each face, with a pair of L rails per lane.
        const cfg = c.wrap.rails?.[i];
        const group = cfg?.arms[arm];
        const lanes = group?.rows ?? Math.max(1, Math.min(8, Math.floor((length-d)/0.1)));
        if (!lanes) continue;
        const step = cfg?.pitch ?? (length-d-t)/lanes;
        const rear = cfg ? front-STEM.depth : 2*t;
        const h = cfg ? STEM.height/1.25 : t;
        const lip = Math.min(t,step/5);
        for (let j = 0; j < lanes; j++) {
          const x = d + (group?.start ?? 0) + step*(j+0.5);
          for (const side of [-1,1]) {
            const edge = x + side*lip*1.5;
            add("Glass rail", strip(edge-lip/5,edge+lip/5,rear,front), hi-h, hi, "appliance_trim");
            const centre = edge-side*lip/2;
            add("Glass ledge", strip(centre-lip*0.7,centre+lip*0.7,rear,front), hi-1.25*h, hi-h, "appliance_trim");
          }
        }
      }
    }
  }
  if (c.turn) {
    turnItems(c,c.turn,t,add);
    return out;
  }
  const shelfPanels=c.shelves ? shelves() : [];
  for (const [i, level] of levels.entries()) {
    const z = z0 + i*pitch;
    if (i) for (const panel of shelfPanels) add("Shelf",panel,z,z+t);
    if (level !== "susan") continue;
    const radius = c.wrap.diameter ? c.wrap.diameter/2 : Math.min(front-2*t, r-front-2*t, q-front-2*t);
    /** @type {V2[]} */
    const tray = [[front,front]];
    for (let j = 0; j <= 36; j++) {
      const angle = Math.PI/2 + j*Math.PI/24;
      tray.push([front+radius*Math.cos(angle), front+radius*Math.sin(angle)]);
    }
    add("Lazy Susan", tray, z+1.5*t, z+2*t, "base");
    add("Turntable base", rect(front-2*t,front-t,front-2*t,front-t), z+t, z+1.5*t, "appliance_trim");
  }
  return out;
}
