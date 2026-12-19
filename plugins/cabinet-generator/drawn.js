// @ts-check
// Shapes for what is bought and only drawn (a sink, a pull, an appliance's door): rounds and rounded boxes whose small
// facets read as one surface. Nothing here is ever cut. Pure: points in, a closed solid out, every face wound outward.
// The cabinet generator and the room layout each have this file, the same to the letter (a plugin has only its own files).

/** @typedef {[number, number]} V2 */
/** @typedef {[number, number, number]} V3 */
/** `edge_flags`: edges not drawn as lines, as [point, point, 1 soft + 2 smooth + 4 hidden].
 * @typedef {{ name: string, positions: V3[], faces: number[][][], merge_coplanar: boolean, edge_flags?: [number, number, number][] }} Mesh */

/** Edge flags, as the app stores them: no line; shaded across as one round; not drawn at all. */
const SOFT = 1;
const SMOOTH = 2;
const HIDDEN = 4;

/** @param {V3} a @param {V3} b @returns {V3} */
const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {V3} a @param {V3} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A loop's normal, as long as twice its area (Newell). @param {V3[]} p @returns {V3} */
export function normalOf(p) {
  const n = /** @type {V3} */ ([0, 0, 0]);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  });
  return n;
}

/** A rounded rectangle's outline, counterclockwise from its corner at (x0, y0), `steps` facets to a corner. `r`: one radius, or one
 * a corner, in that order. @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @param {number | [number, number, number, number]} r @param {number} [steps] @returns {V2[]} */
export function rounded(x0, x1, y0, y1, r, steps = 4) {
  const rs = typeof r === "number" ? [r, r, r, r] : r;
  return [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].flatMap(([x, y, sx, sy], k) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = Math.PI * (1 + k / 2 + i / steps / 2);
      return /** @type {V2} */ ([x + sx * rs[k] + rs[k] * Math.cos(a), y + sy * rs[k] + rs[k] * Math.sin(a)]);
    }),
  );
}

/** A circle's outline, `n` facets. @param {number} r @param {number} [n] @returns {V2[]} */
export const circle = (r, n = 24) => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);

/** Every edge two faces share at less than `angle` degrees has no line, and is shaded across when both are facets of a round; a flat
 * beside a round (one face four times as broad as the other) keeps its own even tone. Every edge `hide` picks is not drawn. @template {{ positions: V3[], faces: number[][][] }} M @param {M} mesh @param {number} [angle] @param {(a: V3, b: V3) => boolean} [hide]
 * @returns {M & { edge_flags?: [number, number, number][] }} */
export function softened(mesh, angle = 50, hide = () => false) {
  const least = Math.cos((angle * Math.PI) / 180);
  /** @type {Map<string, { a: number, b: number, n: V3[], area: number[] }>} */
  const edges = new Map();
  for (const face of mesh.faces) {
    const n = normalOf(face[0].map((i) => mesh.positions[i]));
    const len = Math.hypot(...n) || 1;
    const unit = /** @type {V3} */ (n.map((v) => v / len));
    for (const loop of face)
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        const e = edges.get(key);
        if (e) {
          e.n.push(unit);
          e.area.push(len);
        } else edges.set(key, { a, b, n: [unit], area: [len] });
      });
  }
  /** @type {[number, number, number][]} */
  const flags = [];
  for (const { a, b, n, area } of edges.values()) {
    const round = n.length === 2 && dot(n[0], n[1]) > least;
    const facets = round && Math.max(...area) < 4 * Math.min(...area);
    const gone = hide(mesh.positions[a], mesh.positions[b]);
    if (round || gone) flags.push([a, b, (round ? SOFT : 0) + (facets ? SMOOTH : 0) + (gone ? HIDDEN : 0)]);
  }
  return flags.length ? { ...mesh, edge_flags: flags } : mesh;
}

/** A solid through `rings`, each the same number of points, in order from its first end to its last: both ends closed, and walls
 * from each ring to the next. `round`: no ends, the last ring joined to the first (a frame).
 * @param {string} name @param {V3[][]} rings @param {{ angle?: number, hide?: (a: V3, b: V3) => boolean, round?: boolean }} [how] @returns {Mesh} */
export function loft(name, rings, { angle, hide, round = false } = {}) {
  const n = rings[0].length;
  const ids = Array.from({ length: n }, (_, i) => i);
  const last = (rings.length - 1) * n;
  const positions = rings.flat();
  const walls = (round ? rings : rings.slice(1)).flatMap((_, k) => ids.map((i) => {
    const j = (i + 1) % n;
    const up = ((k + 1) % rings.length) * n;
    return [[k * n + i, k * n + j, up + j, up + i]];
  }));
  let faces = round ? walls : [[[...ids].reverse()], [ids.map((i) => last + i)], ...walls];
  // Six times its volume, from one of its points: inside out, every face is turned.
  const o = positions[0];
  const volume = faces.reduce((v, [f]) => v + f.slice(2).reduce((s, _, i) => {
    const [a, b, c] = [f[0], f[i + 1], f[i + 2]].map((p) => less(positions[p], o));
    return s + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }, 0), 0);
  if (volume < 0) faces = faces.map((f) => f.map((l) => [...l].reverse()));
  return softened({ name, positions, faces, merge_coplanar: false }, angle, hide);
}

/** A turned shape standing on z = 0: `profile` is [radius, height] from its first end to its last, its middle at (`at`, `at`) so it starts
 * at zero. @param {string} name @param {V2[]} profile @param {number} [n] @returns {Mesh} */
export function turned(name, profile, n = 24) {
  const at = Math.max(...profile.map(([r]) => r));
  return loft(name, profile.map(([r, z]) => circle(r, n).map(([x, y]) => /** @type {V3} */ ([at + x, at + y, z]))));
}

/** A flat panel with round corners (`r`) and a front edge eased by `ease`: its outline `u0` to `u1`, `v0` to `v1`, from `lo` out to its face
 * at `hi`. @param {string} name @param {[number, number, number, number]} outline @param {number} lo @param {number} hi @param {number} r @param {number} ease
 * @param {(u: number, v: number, w: number) => V3} [place] where a point stands @returns {Mesh} */
export function eased(name, [u0, u1, v0, v1], lo, hi, r, ease, place = (u, v, w) => [u, v, w]) {
  const e = Math.min(ease, (hi - lo) / 2, (u1 - u0) / 6, (v1 - v0) / 6);
  const c = Math.max(Math.min(r, (u1 - u0) / 3, (v1 - v0) / 3), e * 1.25);
  const ring = (/** @type {number} */ inset, /** @type {number} */ w) => rounded(u0 + inset, u1 - inset, v0 + inset, v1 - inset, c - inset, 3).map(([u, v]) => place(u, v, w));
  return loft(name, [ring(0, lo), ...[0, 1, 2].map((k) => ring(e * (1 - Math.cos((Math.PI * k) / 4)), hi - e * (1 - Math.sin((Math.PI * k) / 4))))]);
}

/** A round bar along a flat path, mitred where it turns, so every facet is flat. @param {string} name @param {V2[]} path @param {number} r
 * @param {(a: number, b: number, c: number) => V3} place a point: `a`, `b` in the path's plane, `c` out of it @param {number} [n] @returns {Mesh} */
export function tube(name, path, r, place, n = 10) {
  const along = path.slice(1).map((p, i) => {
    const d = [p[0] - path[i][0], p[1] - path[i][1]];
    const len = Math.hypot(d[0], d[1]);
    return [d[0] / len, d[1] / len];
  });
  return loft(name, path.map((p, i) => {
    const [u, v] = [along[Math.max(0, i - 1)], along[Math.min(along.length - 1, i)]];
    const [x, y] = [-u[1] - v[1], u[0] + v[0]];
    const len = Math.hypot(x, y);
    // The mitre stands across the turn's middle: longer than the radius by the half turn's cosine.
    const k = 1 / (len / 2) / len;
    return circle(r, n).map(([a, c]) => place(p[0] + x * k * a, p[1] + y * k * a, c));
  }));
}

/** A pull's path: out from the face at one end, along, and back at the other: `len` long over all, its outer side `out` from the face, its
 * turns `bend` round. @param {number} len @param {number} out @param {number} r the bar's radius @param {number} bend @returns {V2[]} */
export function bow(len, out, r, bend) {
  const [end, far] = [len / 2 - r, out - r];
  const b = Math.min(bend, far * 0.8, end * 0.8);
  const turn = [0, 1, 2, 3].map((k) => /** @type {V2} */ ([end - b * (1 - Math.cos((Math.PI * k) / 6)), far - b * (1 - Math.sin((Math.PI * k) / 6))]));
  return [[end, 0], ...turn, .../** @type {V2[]} */ ([...turn].reverse().map(([u, o]) => [-u, o])), [-end, 0]];
}
