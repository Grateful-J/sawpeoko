// Test helper: cuts a written Carbide Create file's outlines on a grid and says what is still in one
// piece, to check the holding tabs a second way. It reads only the file (never tabs.ts or its
// numbers): the bit follows each outline half its width outside, down through the sheet except
// where the file says a tab is. Not imported by the app.
import { decodeC2d, type C2dModel, type C2dShape } from "../c2d/model";

type P2 = [number, number];
export interface Cutout {
  /** For each outline, in the file's order: it is still joined to the sheet's corner. */
  joined: boolean[];
  /** For each outline: squares more than `G` inside it that some other outline's cut took away. */
  eaten: number[];
}

/** The grid's square, mm. */
const G = 1;

const inside = (p: P2, ring: P2[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** The shape's corners: its closing points (the same place again) dropped. */
const ringOf = (s: C2dShape): P2[] => (s.points as P2[]).filter((p, i, all) => i === 0 || (Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-6 && Math.hypot(p[0] - all[0][0], p[1] - all[0][1]) > 1e-6));

/** Where the bit's middle is when it is all the way down, every quarter millimetre. `narrow`: the
 * file's tab width is how far the bit travels lifted, not the wood it leaves (the worse reading). */
function lowered(ring: P2[], tabs: P2[], bit: number, width: number, narrow: boolean): P2[] {
  const area = ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0);
  const pts = area < 0 ? [...ring].reverse() : ring;
  const lift = width / 2 + (narrow ? 0 : bit / 2);
  const out: P2[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t: P2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const n: P2 = [t[1], -t[0]];
    const here = tabs.map((p) => ({ s: (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1], off: Math.abs((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]) })).filter((p) => p.off < 0.02 && p.s > -0.02 && p.s < len + 0.02);
    for (let s = 0; s <= len; s += 0.25) if (!here.some((h) => Math.abs(h.s - s) < lift)) out.push([a[0] + t[0] * s + (n[0] * bit) / 2, a[1] + t[1] * s + (n[1] * bit) / 2]);
    // Round the corner at b, when the part turns left there (an outside corner).
    const c = pts[(i + 2) % pts.length];
    const u: P2 = [c[0] - b[0], c[1] - b[1]];
    if (t[0] * u[1] - t[1] * u[0] > 0) for (let k = 0; k <= 40; k++) {
      const at = Math.atan2(n[1], n[0]) + (k / 40) * Math.atan2(t[0] * u[1] - t[1] * u[0], t[0] * u[0] + t[1] * u[1]);
      out.push([b[0] + (Math.cos(at) * bit) / 2, b[1] + (Math.sin(at) * bit) / 2]);
    }
  });
  return out;
}

/** Cut the outlines. `without`: leave out these tabs, as [outline, tab] (a tab that let go, or never was). */
export function cutOut(file: Uint8Array | C2dModel, o: { narrow?: boolean; without?: [number, number][] } = {}): Cutout {
  const m = file instanceof Uint8Array ? decodeC2d(file) : file;
  const key = m.layers.find((l) => l.name.startsWith("PROFILE_THRU"))!.key;
  const tp = m.toolpaths.find((t) => t.enabled && t.layers.includes(key))!;
  const parts = m.shapes.filter((s) => s.layer === key);
  const rings = parts.map(ringOf);
  const [nx, ny] = [Math.ceil(m.width! / G), Math.ceil(m.height! / G)];
  const by = new Int16Array(nx * ny).fill(-1);
  const r = tp.toolDiameter / 2;
  // What is left of the sheet at its bottom face: nothing where the bit is down, all the rest.
  const through = tp.depth! > m.thickness!;
  const wood = tp.tabHeight! - (tp.depth! - m.thickness!);
  parts.forEach((s, i) => {
    const tabs = tp.ignoreTabs || wood <= 0 ? [] : (s.tabsAt ?? []).filter((p, k): p is P2 => !!p && !o.without?.some(([a, b]) => a === i && b === k));
    if (!through) return;
    for (const [x, y] of lowered(rings[i], tabs, tp.toolDiameter, tp.tabWidth!, !!o.narrow))
      for (let gy = Math.max(0, Math.floor((y - r) / G)); gy <= Math.min(ny - 1, Math.floor((y + r) / G)); gy++)
        for (let gx = Math.max(0, Math.floor((x - r) / G)); gx <= Math.min(nx - 1, Math.floor((x + r) / G)); gx++)
          if (Math.hypot((gx + 0.5) * G - x, (gy + 0.5) * G - y) < r) by[gy * nx + gx] = i;
  });
  const found = new Uint8Array(nx * ny);
  const todo = [0];
  found[0] = 1;
  while (todo.length) {
    const c = todo.pop()!;
    const x = c % nx;
    for (const n of [x > 0 ? c - 1 : -1, x < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (n >= 0 && n < nx * ny && !found[n] && by[n] === -1) {
      found[n] = 1;
      todo.push(n);
    }
  }
  const eaten = rings.map((ring, i) => {
    let k = 0;
    const [xs, ys] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
    for (let gy = Math.ceil(Math.min(...ys) / G) + 1; gy < Math.floor(Math.max(...ys) / G) - 1; gy++)
      for (let gx = Math.ceil(Math.min(...xs) / G) + 1; gx < Math.floor(Math.max(...xs) / G) - 1; gx++) {
        const cut = by[gy * nx + gx];
        if (cut !== -1 && cut !== i && inside([(gx + 0.5) * G, (gy + 0.5) * G], ring)) k++;
      }
    return k;
  });
  // A point well inside each part: half way between its first edge's middle and what is across from it.
  const joined = rings.map((ring) => {
    for (let gy = 0; gy < ny; gy += 5) for (let gx = 0; gx < nx; gx += 5) if (inside([(gx + 0.5) * G, (gy + 0.5) * G], ring) && by[gy * nx + gx] === -1) return found[gy * nx + gx] === 1;
    return false;
  });
  return { joined, eaten };
}
