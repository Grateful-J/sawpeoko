// @ts-check
// Bar, arch, knob and cup pulls, drawn on the holes the generator drills for them. Bought, never cut. The hole spacing is the
// cabinet's; every other size here is how the pull is drawn, by eye: no cut, hole or clearance is taken from it.
//
// Drawn in their own axes first: u along the pull, v across it, o out from the front's face. A cup's v is up.
import { LOOKS, PULL_FINISHES } from "./pullstyle.js";
import { BRONZE, bronzePart } from "./goldenwarm.js";
import { softened } from "./drawn.js";

/** @typedef {import("./cabinet.js").Part} Part */
/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("./mesh.js").V3} V3 */
/** @typedef {import("./handles.js").Handle} Handle */
/** @typedef {import("./handles.js").Grip} Grip */

const MM = 0.001;
export const HANDLE = "Cabinet pull";

/** A pull's material. @param {import("./pullstyle.js").PullFinish} finish */
export const pullMaterial = (finish) => ({ name: `Pull · ${PULL_FINISHES[finish].label}`, color: PULL_FINISHES[finish].color });

/** @typedef {{ points: V3[], faces: number[][] }} Shape points as (u, v, o) */

/** A profile in (u, o), counterclockwise, `wide` across. @param {[number, number][]} profile @param {number} wide @returns {Shape} */
function extrude(profile, wide) {
  const n = profile.length;
  const points = /** @type {V3[]} */ ([-wide / 2, wide / 2].flatMap((v) => profile.map(([u, o]) => [u, v, o])));
  const ids = profile.map((_, i) => i);
  return { points, faces: [ids, ids.map((i) => i + n).reverse(), ...ids.map((i) => [(i + 1) % n, i, i + n, ((i + 1) % n) + n])] };
}

/** A flat bar on two posts. @param {number} half half the hole spacing @returns {Shape} */
function bar(half) {
  const f = Math.min(5 * MM, half / 2);
  const [end, low, high] = [half + 12 * MM, 22 * MM, 32 * MM];
  return extrude([[-half - f, 0], [-half + f, 0], [-half + f, low], [half - f, low], [half - f, 0], [half + f, 0], [half + f, low], [end, low], [end, high], [-end, high], [-end, low], [-half - f, low]], 10 * MM);
}

const STEPS = 10;
/** A bow from hole to hole. @param {number} half @returns {Shape} */
function arch(half) {
  const f = Math.min(6 * MM, half / 2);
  const bow = (/** @type {number} */ a, /** @type {number} */ r, /** @type {number} */ k) => /** @type {[number, number]} */ ([a * Math.cos((Math.PI * k) / STEPS), k === 0 || k === STEPS ? 0 : r * Math.sin((Math.PI * k) / STEPS)]);
  const ks = Array.from({ length: STEPS + 1 }, (_, k) => k);
  return extrude([...ks.map((k) => bow(half + f, 32 * MM, k)), ...ks.map((k) => bow(half - f, 24 * MM, STEPS - k))], 12 * MM);
}

/** A round knob on a stem. @returns {Shape} */
function knob() {
  const rings = [[7, 0], [5, 12], [15, 18], [15, 24], [10, 28]].map(([r, o]) => [r * MM, o * MM]);
  const n = 16;
  const points = /** @type {V3[]} */ (rings.flatMap(([r, o]) => Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n), o])));
  const ids = Array.from({ length: n }, (_, k) => k);
  const last = (rings.length - 1) * n;
  return { points, faces: [[...ids].reverse(), ids.map((k) => last + k), ...rings.slice(1).flatMap((_, i) => ids.map((k) => [i * n + k, i * n + ((k + 1) % n), (i + 1) * n + ((k + 1) % n), (i + 1) * n + k]))] };
}

/** A cup: a quarter round open at its bottom and back, closed at its ends. Its holes are 20 mm over its lower edge. @param {number} half @returns {Shape} */
function cup(half) {
  const [end, skin, deep, high] = [half + 12 * MM, 2 * MM, 25 * MM, 35 * MM];
  const n = 6;
  const curve = (/** @type {number} */ d, /** @type {number} */ h) => Array.from({ length: n + 1 }, (_, k) => (k === 0 ? [d, 0] : k === n ? [0, h] : [d * Math.cos((Math.PI * k) / (2 * n)), h * Math.sin((Math.PI * k) / (2 * n))]));
  /** @type {V3[]} */
  const points = [];
  const add = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ o) => points.push([u, v - 20 * MM, o]) - 1;
  const outer = curve(deep, high);
  const inner = curve(deep - skin, high - skin);
  // Each end: the outer round and its corner at the face; the pocket's round and its corner.
  const [ol, or] = [-end, end].map((u) => ({ arc: outer.map(([o, v]) => add(u, v, o)), corner: add(u, 0, 0) }));
  const [il, ir] = [-end + skin, end - skin].map((u) => ({ arc: inner.map(([o, v]) => add(u, v, o)), corner: add(u, 0, 0) }));
  const ks = Array.from({ length: n }, (_, k) => k);
  return {
    points,
    faces: [
      [ol.corner, ...ol.arc], [or.corner, ...[...or.arc].reverse()],
      ...ks.map((k) => [ol.arc[k], or.arc[k], or.arc[k + 1], ol.arc[k + 1]]),
      [il.corner, ...[...il.arc].reverse()], [ir.corner, ...ir.arc],
      ...ks.map((k) => [il.arc[k + 1], ir.arc[k + 1], ir.arc[k], il.arc[k]]),
      [ol.corner, ol.arc[n], or.arc[n], or.corner, ir.corner, ir.arc[n], il.arc[n], il.corner],
      [ol.corner, il.corner, il.arc[0], ir.arc[0], ir.corner, or.corner, or.arc[0], ol.arc[0]],
    ],
  };
}

/** Six times a closed shape's volume, by the fans of its faces: its sign says which way they are wound. @param {V3[]} p @param {number[][]} faces */
function volume6(p, faces) {
  let sum = 0;
  for (const f of faces)
    for (let i = 1; i + 1 < f.length; i++) {
      const [a, b, c] = [p[f[0]], p[f[i]], p[f[i + 1]]];
      sum += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
  return sum;
}

/** The pulls of one look, size and direction: one part, a copy at each. @param {Handle[]} same @returns {Part} */
function handlePart(same) {
  const { look, along, spacing, finish } = same[0];
  const half = spacing / 2;
  const shape = look === "knob" ? knob() : look === "cup" ? cup(half) : look === "arch" ? arch(half) : bar(half);
  // u across the front and v up it, or the pull turned upright: u up and v to the left. Out of the face is -y.
  const turned = /** @type {V3[]} */ (shape.points.map(([u, v, o]) => (along === "x" ? [u, -o, v] : [-v, -o, u])));
  const lo = /** @type {V3} */ ([0, 1, 2].map((k) => Math.min(...turned.map((p) => p[k]))));
  const positions = /** @type {V3[]} */ (turned.map((p) => p.map((v, k) => v - lo[k])));
  const blank = /** @type {V3} */ ([0, 1, 2].map((k) => Math.max(...positions.map((p) => p[k]))));
  const out = volume6(positions, shape.faces) > 0 ? shape.faces : shape.faces.map((f) => [...f].reverse());
  return {
    name: HANDLE, material: pullMaterial(finish).name, blank, grain: "none", bought: true,
    copies: same.map((h) => ({ at: /** @type {V3} */ ([h.x + lo[0], h.y + lo[1], h.z + lo[2]]), name: HANDLE })),
    mesh: softened({ name: HANDLE, positions, faces: out.map((f) => [f]), merge_coplanar: false }),
  };
}

/** Everything a plan's pulls are drawn as: each edge pull, and one part for the pulls that are alike. @param {Grip[]} grips @returns {Part[]} */
export function gripParts(grips) {
  /** @type {Map<string, Handle[]>} */
  const alike = new Map();
  /** @type {Part[]} */
  const out = [];
  for (const g of grips) {
    if (!("look" in g)) out.push(bronzePart(g));
    else {
      const key = `${g.look} ${g.along} ${g.spacing} ${g.finish}`;
      alike.set(key, [...(alike.get(key) ?? []), g]);
    }
  }
  return [...out, ...[...alike.values()].map(handlePart)];
}

/** The materials a cabinet's drawn pulls are in. @param {Sizes} s @param {boolean} doors @param {boolean} drawers */
export const gripMaterials = (s, doors, drawers) => [
  ...(s.doorPull === "goldenwarm" || s.drawerPull === "goldenwarm" ? [BRONZE] : []),
  ...((doors && s.doorLook) || (drawers && s.drawerLook) ? [pullMaterial(s.pullFinish)] : []),
];

/** What the shopping list calls a pull. @param {import("./pullstyle.js").Look} look @param {import("./pullstyle.js").PullFinish} finish @param {string} spacing as text */
export const handleItem = (look, finish, spacing) => `Pull, ${LOOKS[look].toLowerCase()}, ${PULL_FINISHES[finish].label.toLowerCase()}${look === "knob" ? "" : `, ${spacing} hole centres`}`;
