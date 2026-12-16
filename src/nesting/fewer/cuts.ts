// The straight cuts that free a sheet's parts, as the kernel finds them (`decompose` and `find_cut`
// in crates/kernel/src/nesting.rs), for a sheet whose parts were laid out again here. The kernel's
// own sheets are the test: the same parts give the same cuts, to the last bit.
import type { CutDir, NestCut, Placement } from "../../kernel/types";

const EPS = 1e-9;
type Spot = Pick<Placement, "x" | "y" | "dx" | "dy">;
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The first straight cut across `reg` that crosses no part: before the first part, between two,
 * or after the last; null when there is none. */
function findCut(reg: Region, parts: readonly Spot[], dir: CutDir, kerf: number): number | null {
  const rip = dir === "rip";
  const r0 = rip ? reg.y : reg.x;
  const r1 = rip ? reg.y + reg.h : reg.x + reg.w;
  const spans = parts.map((p): [number, number] => (rip ? [p.y, p.y + p.dy] : [p.x, p.x + p.dx])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lead = spans[0][0] - kerf;
  if (spans[0][0] > r0 + EPS && lead > r0 - EPS && lead < r1 - EPS) return lead;
  let hi = spans[0][1];
  for (const [lo, end] of spans.slice(1)) {
    // A gap wider than one kerf and narrower than two is cut against the far part, so the sliver
    // stays on the near side.
    if (lo >= hi + kerf - EPS && hi < r1 - EPS) return lo - kerf > hi + EPS && lo < hi + 2 * kerf - EPS ? lo - kerf : hi;
    hi = Math.max(hi, end);
  }
  return hi < r1 - EPS ? hi : null;
}

/** The cuts in order (after the trim cuts), numbered from `first`, and whether they free every part. */
export function straightCuts(usable: readonly [number, number, number, number], parts: readonly Spot[], kerf: number, first = 1): { cuts: NestCut[]; frees: boolean } {
  const cuts: NestCut[] = [];
  let frees = true;
  const stack: [Region, readonly Spot[]][] = [[{ x: usable[0], y: usable[1], w: usable[2] - usable[0], h: usable[3] - usable[1] }, parts]];
  while (stack.length) {
    const [reg, ps] = stack.pop()!;
    if (!ps.length) continue;
    const dirs: CutDir[] = reg.h > reg.w + EPS ? ["crosscut", "rip"] : ["rip", "crosscut"];
    let dir = dirs[0];
    let at = findCut(reg, ps, dir, kerf);
    if (at === null) {
      dir = dirs[1];
      at = findCut(reg, ps, dir, kerf);
    }
    if (at === null) {
      if (ps.length > 1 || ps.some((p) => p.x > reg.x + EPS || p.y > reg.y + EPS)) frees = false;
      continue;
    }
    const c = at;
    const rip = dir === "rip";
    const near = rip ? reg.y : reg.x;
    cuts.push({ n: first + cuts.length, dir, at: c, from: rip ? reg.x : reg.y, to: rip ? reg.x + reg.w : reg.y + reg.h, size: Math.max(c - near, 0), trim: false });
    const lo = rip ? { ...reg, h: Math.max(c - reg.y, 0) } : { ...reg, w: Math.max(c - reg.x, 0) };
    const hi = rip ? { ...reg, y: c + kerf, h: reg.y + reg.h - c - kerf } : { ...reg, x: c + kerf, w: reg.x + reg.w - c - kerf };
    const before = (p: Spot) => (rip ? p.y + p.dy : p.x + p.dx) <= c + EPS;
    stack.push([hi, ps.filter((p) => !before(p))], [lo, ps.filter(before)]);
  }
  return { cuts, frees };
}
