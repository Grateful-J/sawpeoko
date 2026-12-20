// @ts-check
// The shape of a void filler, in plan: a cabinet with as many sides as the space has. Pure geometry, no cabinet rules.
//
// Axes are the cabinet's own (cabinet.js): x across its front from the left end of the opening, y = 0 the carcass front with the
// doors in front of it at negative y, y into the space. The outline goes anticlockwise from above and starts with its front edge,
// which may run past the opening at either end: there it is shut by what stands in front of it (a blind end).
//
// Every upright is a plain rectangle with square ends, and every deck (bottom, top, shelf) meets its face square, at any angle
// between the walls, so a dado takes it and nothing is cut on a bevel. At a square corner one upright covers the other's end; at
// any other the two meet at their inside corner and the wedge left behind them is inside the wall gap, never seen.

/** @typedef {[number, number]} V2 */
/** A straight line: a point and a unit direction, the space on its left. @typedef {{ q: V2, d: V2 }} Line */
/** One upright: `start` its outer corner where it begins, `dir` along it (the space on its left), its length, the outline's edge it is on.
 * @typedef {{ start: V2, dir: V2, length: number, edge: number }} Upright */

export const EPS = 1e-9;
/** How near to a right angle two uprights lap: 1/50 degree, where the sheet's thickness hides it. */
const SQUARE = (0.02 * Math.PI) / 180;
/** How near a side is to square to the front to be made square, moved in to its nearer end: 1/4 degree, 1/8 in over 28 in. */
const NEARLY = (0.25 * Math.PI) / 180;

/** @param {V2} a @param {V2} b @returns {V2} */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** @param {V2} a @param {V2} b @param {number} k @returns {V2} */
export const along = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
/** @param {V2} a @param {V2} b */
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** @param {V2} a @param {V2} b */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** The left of a direction. @param {V2} d @returns {V2} */
export const left = (d) => [-d[1], d[0]];

/** @param {V2[]} p */
export const area = (p) => p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0) / 2;

/** Edge `i` of an outline as a line. @param {V2[]} p @param {number} i @returns {Line & { len: number }} */
export function edge(p, i) {
  const a = p[i];
  const v = sub(p[(i + 1) % p.length], a);
  const len = Math.hypot(v[0], v[1]);
  return { q: a, d: [v[0] / len, v[1] / len], len };
}

/** A line moved `k` to its left (into the space). @param {Line} l @param {number} k @returns {Line} */
export const inset = (l, k) => ({ q: along(l.q, left(l.d), k), d: l.d });

/** Where two lines cross; null when they run the same way. @param {Line} a @param {Line} b @returns {V2 | null} */
export function meet(a, b) {
  const den = cross(a.d, b.d);
  if (Math.abs(den) < 1e-9) return null;
  return along(a.q, a.d, cross(sub(b.q, a.q), b.d) / den);
}

/** Whether a point is in a convex outline that goes anticlockwise, or within `tol` of it. @param {V2[]} p @param {V2} x @param {number} [tol] */
export const inside = (p, x, tol = 1e-7) => p.every((a, i) => cross(edge(p, i).d, sub(x, a)) >= -tol);

/**
 * Why an outline is not one a cabinet can be made to, or "": three corners or more, anticlockwise, no corner turning back on
 * the space, its front along y = 0 and everything else behind it. @param {V2[]} p
 */
export function outlineProblem(p) {
  if (!(p.length >= 3 && p.length <= 12)) return "The space needs 3 to 12 corners.";
  if (p.some((a, i) => !(edge(p, i).len > 1e-4))) return "Two corners of the space are in one place.";
  if (Math.abs(p[0][1]) > 1e-7 || Math.abs(p[1][1]) > 1e-7 || !(p[1][0] > p[0][0])) return "The space does not start with its front.";
  if (p.slice(2).some((a) => !(a[1] > 1e-7))) return "The space runs in front of its own front.";
  let turned = 0;
  for (let i = 0; i < p.length; i++) {
    const t = Math.asin(Math.max(-1, Math.min(1, cross(edge(p, i).d, edge(p, (i + 1) % p.length).d))));
    const back = dot(edge(p, i).d, edge(p, (i + 1) % p.length).d) < 0;
    if (t < -1e-7) return "The space turns round a corner: fill it in two.";
    turned += back ? Math.PI - t : t;
  }
  return Math.abs(turned - 2 * Math.PI) > 1e-3 ? "The space crosses itself." : "";
}

/** @typedef {{ outline: V2[], width: number, gaps: number[], t: number }} Shape
 * `outline` the space (its front first), `width` the opening's from x = 0, `gaps[i]` what is left outside edge i (`gaps[0]`: a blind
 * end's), `t` the uprights' thickness. */

/** The edges with an upright, in order round the space from the front's right end to its left. A front that runs past the opening
 * has one there too. @param {Shape} o */
function walls(o) {
  const p = o.outline;
  const blind = { right: p[1][0] > o.width + 1e-6, left: p[0][0] < -1e-6 };
  const shut = { line: /** @type {Line} */ ({ q: [0, 0], d: [1, 0] }), gap: o.gaps[0], edge: 0 };
  /** A side a hair off square, square. @param {number} i @returns {Line} */
  const straight = (i) => {
    const e = edge(p, i);
    const ends = [p[i][0], p[(i + 1) % p.length][0]];
    if ((i !== 1 && i !== p.length - 1) || !(Math.abs(e.d[0]) < Math.sin(NEARLY))) return { q: e.q, d: e.d };
    return e.d[1] > 0 ? { q: [Math.min(...ends), 0], d: [0, 1] } : { q: [Math.max(...ends), 0], d: [0, -1] };
  };
  const list = p.slice(1).map((_, i) => ({ line: straight(i + 1), gap: o.gaps[i + 1], edge: i + 1 }));
  return { blind, list: [...(blind.right ? [shut] : []), ...list, ...(blind.left ? [shut] : [])] };
}

const FRONT = /** @type {Line} */ ({ q: [0, 0], d: [1, 0] });
const tight = () => {
  throw new Error("The space is too tight in a corner for uprights this thick: make it larger, or leave it open.");
};

/** The corners `k` inside each upright's outer face, from the front round to the front: one more than there are uprights. A blind
 * end's starts at its post. @param {Shape} o @param {number} k @param {{ left: number, right: number }} posts @returns {V2[]} */
export function corners(o, k, posts) {
  const { blind, list } = walls(o);
  const ls = list.map((w) => inset(w.line, w.gap + k));
  const out = [
    blind.right ? /** @type {V2} */ ([posts.right, o.gaps[0] + k]) : meet(FRONT, ls[0]),
    ...ls.slice(1).map((l, i) => meet(ls[i], l)),
    blind.left ? /** @type {V2} */ ([posts.left, o.gaps[0] + k]) : meet(ls[ls.length - 1], FRONT),
  ];
  // Each edge still runs the way it did: none has been squeezed out.
  if (out.some((x) => !x) || list.some((w, i) => !(dot(sub(/** @type {V2} */ (out[i + 1]), /** @type {V2} */ (out[i])), w.line.d) > 2 * o.t))) return tight();
  return /** @type {V2[]} */ (out);
}

/** Whether two directions are square to each other. @param {V2} a @param {V2} b */
const isSquare = (a, b) => Math.abs(dot(a, b)) < Math.sin(SQUARE);

/** Each upright as it is cut: square ends, at a square corner one over the other's end (a side that starts at the front, else the one
 * before it). @param {Shape} o @param {{ left: number, right: number }} posts @returns {Upright[]} */
export function uprightsOf(o, posts) {
  const { blind, list } = walls(o);
  const inner = corners(o, o.t, posts);
  const last = list.length - 1;
  return list.map((w, i) => {
    const d = w.line.d;
    let a = 0;
    let b = dot(sub(inner[i + 1], inner[i]), d);
    if (i < last && isSquare(d, list[i + 1].line.d) && (i === 0 || i + 1 < last)) b += o.t;
    if (i === last && i > 1 && isSquare(d, list[i - 1].line.d)) a -= o.t;
    // At the front, an upright that leans out stops where its outer corner would come through the front.
    const lean = (Math.max(0, d[0]) / Math.abs(d[1])) * o.t;
    if (i === 0 && !blind.right) a += lean;
    if (i === last && !blind.left) b -= lean;
    if (!(b - a > 2 * o.t)) return tight();
    return { start: along(along(inner[i], d, a), left(d), -o.t), dir: d, length: b - a, edge: w.edge };
  });
}

/** The smallest square-cornered piece that covers these places, one side along one of `dirs`: its longer side, then its shorter. @param {V2[]} p @param {V2[]} dirs @returns {V2} */
export function blankOf(p, dirs) {
  const wide = (/** @type {V2} */ a) => { const on = p.map((x) => dot(x, a)); return Math.max(...on) - Math.min(...on); };
  return dirs.map((d) => /** @type {V2} */ ([wide(d), wide(left(d))].sort((a, b) => b - a))).reduce((a, b) => (b[0] * b[1] < a[0] * a[1] - 1e-9 ? b : a));
}

/** An upright's outline on the floor. @param {Upright} u @param {number} t @returns {V2[]} */
export function footOf(u, t) {
  const far = along(u.start, u.dir, u.length);
  const n = left(u.dir);
  return [u.start, far, along(far, n, t), along(u.start, n, t)];
}

/** The part of a convex outline in front of `y`. @param {V2[]} p @param {number} y @returns {V2[]} */
function before(p, y) {
  /** @type {V2[]} */
  const out = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    if (a[1] <= y) out.push(a);
    if (a[1] <= y !== b[1] <= y) out.push([a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), y]);
  });
  return out;
}

/** How far the uprights reach into the opening from each end, in the first `depth` behind the front: a post stands clear of that.
 * @param {Shape} o @param {number} depth @returns {{ left: number, right: number }} x of each */
export function reach(o, depth) {
  const { blind, list } = walls(o);
  const us = uprightsOf(o, { left: 0, right: o.width });
  /** @param {number} i */
  const xs = (i) => before(footOf(us[i], o.t), depth).map((a) => a[0]);
  return { left: blind.left ? 0 : Math.max(...xs(list.length - 1)), right: blind.right ? o.width : Math.min(...xs(0)) };
}

/** Where each end's own limit crosses a line `y` behind the front (in front of it when less than 0): its edge less its gap. A blind end's is the
 * opening's. @param {Shape} o @param {number} y @returns {{ left: number, right: number }} */
export function mouth(o, y) {
  const { blind, list } = walls(o);
  const at = (/** @type {{ line: Line, gap: number }} */ w) => /** @type {V2} */ (meet({ q: [0, y], d: [1, 0] }, inset(w.line, w.gap)))[0];
  return { left: blind.left ? 0 : at(list[list.length - 1]), right: blind.right ? o.width : at(list[0]) };
}

/** Where each side's outer face is, when that side is square to the front and can carry a door itself; else null. @param {Shape} o */
export function squareSides(o) {
  const { blind, list } = walls(o);
  const at = (/** @type {{ line: Line, gap: number }} */ w) => (isSquare(w.line.d, [1, 0]) ? inset(w.line, w.gap).q[0] : null);
  return { left: blind.left ? null : at(list[list.length - 1]), right: blind.right ? null : at(list[0]) };
}

/**
 * The uprights and the decks' outline of a filler. Throws one line when the shape leaves no room.
 * @param {Shape & { tongue: number, notch: number, front: number, ledge?: number, clear: number, least: number, posts: { left: number, right: number, depth: number } }} o
 * `posts` the outer faces of the two posts the doors hang on, and how deep they are: one on a square side's outer face is that side.
 * `tongue` how far the decks run into their dados, `notch` where their tongues start behind the front, `front` how far back the decks'
 * own front edge is (its band), `ledge` how far back they start beside a post, when something stands in front of them there (else the notch), `clear` what is left between a deck and a post it passes, `least` the narrowest strip kept beside one.
 * @returns {{ uprights: Upright[], deck: V2[], own: { left: boolean, right: boolean } }} `own`: whether that end's post is the side
 */
export function layout(o) {
  const { t, posts } = o;
  const { blind, list } = walls(o);
  const uprights = uprightsOf(o, posts);
  const tips = corners(o, t - o.tongue, posts);
  const sq = squareSides(o);
  const own = { left: sq.left !== null && Math.abs(sq.left - posts.left) < 1e-6, right: sq.right !== null && Math.abs(sq.right - posts.right) < 1e-6 };

  // A post of its own stands inside the space, clear of every upright.
  for (const [mine, x0] of /** @type {[boolean, number][]} */ ([[own.left, posts.left], [own.right, posts.right - t]])) {
    if (mine) continue;
    const post = /** @type {V2[]} */ ([[x0, 0], [x0 + t, 0], [x0 + t, posts.depth], [x0, posts.depth]]);
    const clear = uprights.every((u) => apart(post, footOf(u, t))) && post.every((a) => list.every((w) => w.edge === 0 || cross(w.line.d, sub(a, w.line.q)) >= -1e-7));
    if (!clear) throw new Error("The space is too shallow behind its doors for the posts they hang on.");
  }

  // The decks: between the posts at the front, then out round the posts to the uprights' dados. Worked for the right end; the left is
  // its mirror.
  /** @param {V2[]} round the decks' limit in the dados, from that end round @param {boolean} side @param {boolean} shut @param {number} post its outer face
   * @returns {V2[]} from the front to where the edge joins `round` */
  const beside = (round, side, shut, post) => {
    const path = /** @type {V2[]} */ ([[post - t, o.front]]);
    const face = post - t + o.tongue;
    if (o.tongue > 0 && o.notch > o.front) path.push([post - t, o.notch], [face, o.notch]);
    if (side) return path;
    const behind = posts.depth + o.clear;
    const out = post + o.clear;
    path.push([face, behind]);
    const far = Math.max(...crossings(round, 1, behind));
    // A strip of deck beside the post is kept where it is wide enough to stand by itself.
    if (!(far - out >= o.least)) return [...path, [far, behind]];
    path.push([out, behind]);
    const low = Math.min(...crossings(round, 0, out));
    const ledge = Math.max(o.notch, o.ledge ?? 0);
    return shut || low >= ledge ? [...path, [out, low]] : [...path, [out, ledge], [Math.max(...crossings(round, 1, ledge)), ledge]];
  };
  const flip = (/** @type {V2} */ a) => /** @type {V2} */ ([-a[0], a[1]]);
  const r = beside(tips, own.right, blind.right, posts.right);
  const l = beside(tips.map(flip).reverse(), own.left, blind.left, -posts.left).map(flip).reverse();
  const deck = tidy([...r, ...between(tips, r[r.length - 1], l[0]), ...l]);
  return { uprights, deck, own };
}

/** Where an outline crosses a line square to axis `k` (0: x is `v`, and the crossings are y's). @param {V2[]} p @param {0 | 1} k @param {number} v @returns {number[]} */
function crossings(p, k, v) {
  return p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length];
    if (a[k] <= v === b[k] <= v) return [];
    return [a[1 - k] + ((v - a[k]) * (b[1 - k] - a[1 - k])) / (b[k] - a[k])];
  });
}

/** The corners of an outline passed on the way round it from one point on it to another. @param {V2[]} p @param {V2} a @param {V2} b @returns {V2[]} */
function between(p, a, b) {
  /** How far round each point is: the edge it is on, and how far along it. @param {V2} x */
  const at = (x) => {
    let best = 0;
    let off = Infinity;
    for (let i = 0; i < p.length; i++) {
      const e = edge(p, i);
      const k = Math.max(0, Math.min(e.len, dot(sub(x, e.q), e.d)));
      const d = Math.hypot(...sub(x, along(e.q, e.d, k)));
      if (d < off - EPS) [best, off] = [i + k / e.len, d];
    }
    return best;
  };
  const from = at(a);
  const to = at(b);
  const n = p.length;
  return Array.from({ length: n }, (_, i) => Math.floor(from) + 1 + i).filter((i) => i > from + EPS && i < (to > from ? to : to + n) - EPS).map((i) => p[i % n]);
}

/** How much of a deck's edge is in an upright's dado: what lies along the upright, `deep` behind its outer face. @param {V2[]} deck @param {Upright} u @param {number} deep */
export function seated(deck, u, deep) {
  const l = inset({ q: u.start, d: u.dir }, deep);
  const on = (/** @type {V2} */ x) => Math.abs(cross(l.d, sub(x, l.q))) < 1e-6;
  return deck.reduce((sum, a, i) => {
    const b = deck[(i + 1) % deck.length];
    return on(a) && on(b) ? sum + Math.abs(dot(sub(b, a), l.d)) : sum;
  }, 0);
}

/** Whether two convex outlines do not overlap (touching is apart). @param {V2[]} p @param {V2[]} q */
export function apart(p, q) {
  for (const s of [p, q])
    for (let i = 0; i < s.length; i++) {
      const n = left(edge(s, i).d);
      const a = p.map((x) => dot(x, n));
      const b = q.map((x) => dot(x, n));
      if (Math.max(...a) <= Math.min(...b) + 1e-7 || Math.max(...b) <= Math.min(...a) + 1e-7) return true;
    }
  return false;
}

/** An outline without corners in one place or along a straight edge. @param {V2[]} p @returns {V2[]} */
export function tidy(p) {
  const far = p.filter((a, i) => Math.hypot(...sub(a, p[(i + 1) % p.length])) > 1e-7);
  return far.filter((a, i) => {
    const b = far[(i + far.length - 1) % far.length];
    const c = far[(i + 1) % far.length];
    return Math.abs(cross(sub(a, b), sub(c, a))) > 1e-10;
  });
}

/** A flat part of any outline, `t` thick, from its own low corner: the mesh, its blank and where that corner is.
 * @param {string} name @param {V2[]} p anticlockwise @param {number} t @returns {{ mesh: import("./mesh.js").Mesh, blank: [number, number, number], at: V2 }} */
export function plate(name, p, t) {
  const lo = /** @type {V2} */ ([Math.min(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1]))]);
  const hi = [Math.max(...p.map((a) => a[0])), Math.max(...p.map((a) => a[1]))];
  const k = p.length;
  /** @param {number} z @returns {[number, number, number][]} */
  const ring = (z) => p.map(([x, y]) => [x - lo[0], y - lo[1], z]);
  /** @type {number[][][]} */
  const faces = [[Array.from({ length: k }, (_, i) => k - 1 - i)], [Array.from({ length: k }, (_, i) => k + i)]];
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    faces.push([[i, j, k + j, k + i]]);
  }
  return { mesh: { name, positions: [...ring(0), ...ring(t)], faces, merge_coplanar: false }, blank: [hi[0] - lo[0], hi[1] - lo[1], t], at: lo };
}
