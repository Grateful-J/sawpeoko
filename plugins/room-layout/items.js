// @ts-check
// What a room is built from, as plain data: each solid's name, which tag and material it takes (by
// key; main.js has the names) and its polygon soup. A raised room (no `sketch` flag: every room
// saved before the sketch existed) builds what it always did; a sketch builds flat marks for its
// walls instead. Pure: no app calls.
import { applianceBox, cornerBox, cornerIssue, halfLines, halfPieces, prism, runMark, tops, wallPieces } from "./room.js";
import { sketchMarks } from "./sketch.js";
import { hoodItems } from "./hood.js";
import { fridgeParts } from "./fridge.js";
import { modelParts } from "./appmodels.js";
import { wrapItems } from "./wrap.js";
import { plate } from "./solidplate.js";
import { softened } from "./drawn.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {{ name: string, tag: "walls" | "runs" | "tops" | "appliances", mat: "wall" | "wall_run" | "top" | "base" | "tall" | "appliance" | "appliance_door" | import("./appmodels.js").Mat, positions: import("./room.js").V3[], faces: number[][][], edge_flags?: [number, number, number][] }} Item */

/** Illustrative skins inside the footprint. Nothing here is machining stock.
 * @param {Room} room @param {import("./room.js").Corner} c @returns {Item[]} */
function cornerItems(room, c) {
  const b = cornerBox(room.walls, c);
  if (!b || c.cut || cornerIssue(room.walls, c)) return [];
  if (c.wrap) return wrapItems(c, b);
  const { point: p, z0, z1 } = b;
  const { reach: r, depth: d } = c;
  const t = Math.min(0.018, d / 6, (r - d) / 6, c.height / (3 * (c.shelves + 2)));
  /** @type {Item[]} */
  const out = [];
  /** @param {string} name @param {import("./room.js").V2[]} poly @param {number} lo @param {number} hi */
  function add(name, poly, lo, hi) {
    out.push({ name: "Diagonal upper · " + name, tag: "runs", mat: name === "Door" ? "base" : "wall_run", ...prism(poly, lo, hi) });
  }
  add("Bottom", b.poly, z0, z0 + t);
  add("Top", b.poly, z1 - t, z1);
  add("Side", [p(r-t,0), p(r,0), p(r,d), p(r-t,d)], z0+t, z1-t);
  add("Side", [p(0,r-t), p(d,r-t), p(d,r), p(0,r)], z0+t, z1-t);
  add("Back", [p(0,0), p(r-t,0), p(r-t,t), p(0,t)], z0+t, z1-t);
  add("Back", [p(0,t), p(t,t), p(t,r-t), p(0,r-t)], z0+t, z1-t);
  if (!c.open) add("Door", [p(r,d), p(d,r), p(d,r-t), p(r-t,d)], z0+t, z1-t);
  for (let i = 1; i <= c.shelves; i++) {
    const z = z0 + t + (c.height - 2*t) * i / (c.shelves+1);
    add("Shelf", [p(t,t), p(r-t,t), p(r-t,d), p(d,r-t), p(t,r-t)], z-t/2, z+t/2);
  }
  return out;
}

/** An appliance's solids: a refrigerator's parts (fridge.js), a drawn kind's (appmodels.js), or its one box.
 * @param {Room} room @param {import("./appliancekinds.js").Appliance} a @returns {Omit<Item, "tag">[]} */
function appliancePieces(room, a) {
  /** @param {{ name: string, mat: Item["mat"], poly: import("./room.js").V2[], z0: number, z1: number }} p */
  const solid = ({ name, mat, poly, z0, z1 }) => ({ name, mat, ...prism(poly, z0, z1) });
  if (a.kind === "refrigerator")
    return (fridgeParts(room, a) ?? []).map((p) => {
      if (!p.mesh) return solid(p);
      const { positions, faces, edge_flags } = p.mesh;
      return { name: p.name, mat: p.mat, positions, faces, ...(edge_flags ? { edge_flags } : {}) };
    });
  const b = applianceBox(room, a);
  if (!b) return [];
  const pieces = /** @type {Omit<Item, "tag">[]} */ (modelParts(room, a) ?? [solid({ name: a.name, mat: "appliance", ...b.box })]);
  // Reserve full-depth strips outside the manufacturer's opening. These are placeholders.
  if (a.trim) for (const side of /** @type {const} */ (["left","right"])) {
    const width = a.trim[side];
    if (!width) continue;
    const at = side === "left" ? a.at - a.clear.left : a.at + a.width + a.clear.right - width;
    const strip = applianceBox(room, { ...a, at, width });
    if (strip) pieces.push(solid({ name: a.name + " · " + side + " trim allowance", mat:"base", ...strip.box }));
  }
  return pieces;
}

/** @param {Room} room @param {import("./room.js").Cab[]} [cabs] the cabinets the tops follow @param {{ name: string, poly: import("./room.js").V2[], z0: number, z1: number }[]} [more] tops over
 * what is on no run (the void fillers') @returns {Item[]} */
export function roomItems(room, cabs = [], more = []) {
  /** @type {Item[]} */
  const walls = room.sketch
    ? sketchMarks(room).map((m) => ({ name: m.name, tag: "walls", mat: m.style === "invisible" ? "wall_run" : "wall", ...prism(m.poly, m.z0, m.z1) }))
    : [
        ...wallPieces(room).map((p) => ({ name: `Wall ${p.wall + 1}`, tag: /** @type {const} */ ("walls"), mat: /** @type {const} */ ("wall"), ...prism(p.poly, p.z0, p.z1) })),
        ...halfPieces(room).map((p) => ({ name: `Half wall H${p.half}`, tag: /** @type {const} */ ("walls"), mat: /** @type {const} */ ("wall"), ...prism(p.poly, p.z0, p.z1) })),
        ...halfLines(room).map((l) => ({ name: `Invisible wall H${l.half}`, tag: /** @type {const} */ ("walls"), mat: /** @type {const} */ ("wall_run"), ...prism(l.poly, l.z0, l.z1) })),
      ];
  return [
    ...walls,
    ...(room.corners?.flatMap(c => cornerItems(room, c)) ?? []),
    ...tops(room, cabs).map((t) => ({ name: t.solid ?? t.name, tag: /** @type {const} */ ("tops"), mat: /** @type {const} */ ("top"), ...(t.holes ? softened(plate(t.shape ?? t.poly, t.holes, t.z0, t.z1), 25) : prism(t.shape ?? t.poly, t.z0, t.z1)) })),
    ...more.map((t) => ({ name: t.name, tag: /** @type {const} */ ("tops"), mat: /** @type {const} */ ("top"), ...prism(t.poly, t.z0, t.z1) })),
    ...room.runs.filter((r) => !r.cleared).map((r) => {
      const m = runMark(room, r);
      return { name: `Run ${r.id}`, tag: /** @type {const} */ ("runs"), mat: r.kind === "wall" ? /** @type {const} */ ("wall_run") : r.kind, ...prism(m.poly, m.z0, m.z1) };
    }),
    // An appliance is drawn to look at, never cut: its own tag, the room's group is left out of the cut list.
    ...(room.appliances ?? []).flatMap((a) => appliancePieces(room, a).map((p) => ({ ...p, tag: /** @type {const} */ ("appliances") }))),
    ...(room.appliances ?? []).flatMap((a) => a.hood ? hoodItems(room, a) : []),
  ];
}
