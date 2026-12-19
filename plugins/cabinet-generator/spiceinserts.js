// @ts-check
// Envelope checks and bought display parts only. See docs/research/upper-storage.md.
import { partMesh } from "./mesh.js";
import { BEHIND_DOOR, HINGE_IN } from "./trays.js";

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./mesh.js").V3} V3 */
const IN = 0.0254;
const DEEP = 10.59375*IN, HIGH = 10.5*IN;
const lip = .004, gap = .006;

/** @param {Sizes["spice"]} style */
export const onTracks = style => style === "rail" || style === "twin";

/** @param {Sizes} s */
export function insert(s) {
  const covered = s.sec1Front === "door";
  const margin = covered ? HINGE_IN : .012;
  const y = covered ? BEHIND_DOOR : 0;
  if (onTracks(s.spice)) {
    const twin = s.spice === "twin";
    const wide = (twin ? 8.59375 : 4.40625)*IN;
    return { code: twin ? "5WU2-9W2-1" : "5WU2-5W1-1", y, wide, tracks: twin ? 2 : 1,
      minW: Math.max((twin ? 9 : 6)*IN, covered ? wide+2*margin : wide), minD: Math.max(10.75*IN, y+DEEP),
      minH: (s.spiceShort ? 12 : 14)*IN };
  }
  const jar = s.jarWidth ?? 0, height = s.jarHeight ?? 0;
  const a = (s.spiceAngle ?? 0)*Math.PI/180;
  const cos = Math.cos(a), sin = Math.sin(a);
  return { y, margin, jar, height, cos, sin, minW: jar + gap + 2*margin,
    minD: y + (height+lip)*cos + (jar+lip)*sin, minH: ((height+lip)*sin + (jar+lip)*cos + gap)*(s.spiceLevels ?? 0) };
}

/** What to buy for a rack on tracks, for the shopping list: the maker's unit, with its own slides. It screws to the cabinet's
 * floor, so it is listed on the Bottom. Nothing for a rack that is only drawn. @param {Sizes} s @returns {import("./cabinet.js").BomItem[]} */
export function insertBom(s) {
  if (!onTracks(s.spice)) return [];
  const { code, tracks } = insert(s);
  return [{ item: `Rev-A-Shelf two-tier spice ${tracks === 2 ? "unit, two pull-outs" : "pull-out"}, ball-bearing slides included`, sku: code, qty: 1, unit: "each" }];
}

/** @param {Sizes} s @param {number} depth */
export function insertIssue(s,depth) {
  if (s.front !== "overlay") return "Use overlay doors with this spice insert.";
  if (s.sec1Front === "door" && s.hingeClose === "push") return "Choose a hinge without a push adapter for this rack.";
  const spec = insert(s);
  if (spec.tracks !== undefined) {
    if (s.spiceLevels !== 2) return "Choose the two-tier sliding rack again.";
  } else if (!(spec.jar > 0 && spec.height > 0 && (s.spiceAngle ?? 0) >= 5 && (s.spiceAngle ?? 0) <= 60)) {
    return "Enter the jar width and height and a tilt from 5 to 60 degrees.";
  }
  if (s.width-2*s.thickness < spec.minW-1e-9) return "Widen the cabinet for the insert and hinge clearance.";
  if (depth - (s.back ? 0 : s.thickness) < spec.minD-1e-9) return "Deepen the cabinet for the insert or remove the lower door.";
  if (s.sec1High < spec.minH-1e-9) return spec.tracks
    ? "Raise the rack opening to " + (s.spiceShort ? "12" : "14") + " in."
    : "Use fewer tiers or reduce the jar tilt.";
  return null;
}

/** @param {Sizes} s @param {number} left @param {number} right @param {string} material */
export function insertParts(s,left,right,material) {
  const spec = insert(s), x = left+s.thickness, y = spec.y, z = s.thickness;
  const clear = s.width-left-right-2*s.thickness;
  /** @type {import("./cabinet.js").Part[]} */
  const parts = [];
  /** @param {string} name @param {V3} blank @param {V3[]} places @param {number} [sin] @param {number} [cos] */
  function add(name,blank,places,sin=0,cos=1) {
    if (!places.length) return;
    const bottle = name.endsWith(" jars");
    const mesh = bottle ? jarMesh(name,blank,!!sin) : partMesh(name,blank);
    if (sin) mesh.positions = mesh.positions.map(([u,v,w]) => [u,v*cos-w*sin,v*sin+w*cos]);
    parts.push({name,blank,mesh,material:bottle ? JARS.name : material,grain:"none",bought:true,copies:places.map(at=>({name,at}))});
  }
  if (spec.tracks !== undefined) {
    // Two-tier slides. Only the outer envelope comes from the maker.
    const start = x+(clear-spec.wide)/2, pitch = spec.wide/spec.tracks;
    const jar = 2*IN, height = (s.spiceShort ? 2.5 : 5)*IN;
    const deck = pitch-gap, rise = HIGH-.05;
    /** @type {V3[]} */ const slides = [];
    /** @type {V3[]} */ const frames = [];
    /** @type {V3[]} */ const trays = [];
    /** @type {V3[]} */ const fences = [];
    /** @type {V3[]} */ const jars = [];
    for (let i=0; i<spec.tracks; i++) {
      const a = start+i*pitch+gap/2;
      slides.push([a+deck/4,y,z],[a+deck*.75-lip,y,z]);
      for (const side of [a,a+deck-lip]) frames.push([side,y+DEEP-lip,z+.012]);
      for (const base of [z+.012,z+rise]) {
        trays.push([a,y,base]);
        fences.push([a,y,base+.046]);
        for (let j=0; j<4; j++) jars.push([a+(deck-jar)/2,y+.012+j*(jar+gap),base+lip]);
      }
    }
    add("Spice tracks",[lip,DEEP,.012],slides);
    add("Spice uprights",[lip,lip,HIGH-.012],frames);
    add("Spice trays",[deck,DEEP-lip,lip],trays);
    add("Spice guards",[deck,lip,lip],fences);
    add("Upright jars",[jar,jar,height],jars);
  } else {
    const {sin,cos,margin,jar,height} = spec;
    const width = clear-2*margin, levels = s.spiceLevels ?? 0;
    const count = Math.min(24, Math.floor((width+1e-9)/(jar+gap)));
    /** @type {V3[]} */ const decks = [];
    /** @type {V3[]} */ const lips = [];
    /** @type {V3[]} */ const jars = [];
    for (let i=0; i<levels; i++) {
      const base = z+i*s.sec1High/levels, front = y+(jar+lip)*sin;
      decks.push([x+margin,front,base]);
      lips.push([x+margin,front-lip*sin,base+lip*cos]);
      for (let j=0; j<count; j++) jars.push([x+(clear-count*(jar+gap)+gap)/2+j*(jar+gap),
        front+lip*(cos-sin),base+lip*(cos+sin)]);
    }
    add("Angled spice shelves",[width,height+lip,lip],decks,sin,cos);
    add("Spice stops",[width,lip,Math.min(.018,jar)],lips,sin,cos);
    add("Angled jars",[jar,height,jar],jars,sin,cos);
  }
  return parts;
}

/** @type {{name:string, color:[number,number,number,number]}} */
export const JARS = {name:"Amber spice jars",color:[178,112,56,255]};

/** One faceted bottle per definition, repeated at the rack's stations.
 * @param {string} name @param {V3} blank @param {boolean} tipped */
function jarMesh(name,blank,tipped) {
  const n = 12, r = blank[0]/2, h = tipped ? blank[1] : blank[2];
  /** @type {V3[]} */ const positions = [];
  /** @type {number[][][]} */ const faces = [];
  const rings = [[0,1],[.8,1],[.86,.79],[.88,.79],[.89,.88],[1,.88]];
  for (const [j,[level,scale]] of rings.entries()) {
    const loop = [];
    for (let i=0; i<n; i++) {
      const angle = 2*Math.PI*i/n;
      const x = r*(1+scale*Math.cos(angle)), y = r*(1+scale*Math.sin(angle));
      positions.push(tipped ? [x,h*level,2*r-y] : [x,y,h*level]);
      const a = j*n+i, b = j*n+(i+1)%n;
      loop.push(a);
      if (j) faces.push([[a-n,b-n,b,a]]);
    }
    if (!j) faces.push([loop.reverse()]);
    if (j === rings.length-1) faces.push([loop]);
  }
  return { name, positions, faces, merge_coplanar:false };
}
