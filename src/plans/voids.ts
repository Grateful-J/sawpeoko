// A void filler's sheet (plugins/cabinet-generator/voidbox.js): a base cabinet cut to the shape of a space. It has no square front view
// to be read from, so its page is the cabinet seen from above, its front at the bottom of the page, each piece with its label (its letter with
// no nesting), and the order it goes together in, one straight move a line. The parts, their places and the order are the plugin's own, planned again from
// what the document keeps.
import { goesLine, stepLines } from "../../plugins/cabinet-generator/voidbox.js";
import { blankOf, edge, type V2 } from "../../plugins/cabinet-generator/voidplan.js";
import { standing } from "../../plugins/cabinet-generator/voidkeep.js";
import type { ReviewInput } from "../review/packet";
import { hardware, type PlanSummary } from "../review/plansummary";
import { letterOf } from "./assembly";
import { cutSize, idsOf, partCols } from "./assemblyPages";
import type { NestPiece } from "./nestmatch";
import { BOTTOM, framed, TOP, WIDTH } from "./pageframe";
import { FAINT, GRAY, INK, line, MARGIN, text, wrap, type Page, type Shape } from "./shapes";
import { layoutTable, SIZE } from "./tables";
import type { Lengths } from "./units";

type Kept = ReturnType<typeof standing>[number];
export type VoidPart = Kept["plan"]["parts"][number] & { letter: string; nestBlank?: [number, number, number] };
export interface VoidFact {
  id: number;
  name: string;
  plan: Kept["plan"];
  parts: VoidPart[];
  /** How it goes into the kitchen, or "". */
  goes: string;
  hardware: PlanSummary["hardware"];
}

// The kernel sizes an angled deck along the edges of its convex hull (cutlist.rs box_across).
// The two post notches can hide a hull edge. Keep the original axes for the assembly picture.
function deckBlank(p: VoidPart): [number, number, number] {
  const points = footOf(p).sort(([x, y], [u, v]) => x - u || y - v);
  const half = (ps: V2[]) => {
    const chain: V2[] = [];
    for (const c of ps) {
      while (chain.length >= 2) {
        const a = chain[chain.length - 2], b = chain[chain.length - 1];
        if ((b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0])) break;
        chain.pop();
      }
      chain.push(c);
    }
    return chain.slice(0, -1);
  };
  const hull = [...half(points), ...half(points.reverse())];
  return [...blankOf(hull, hull.map((_, i) => edge(hull, i).d)), p.blank[2]];
}

function lettered(p: Kept["plan"]["parts"][number], i: number): VoidPart {
  const part: VoidPart = { ...p, letter: letterOf(i) };
  if (/^Void (bottom|top|shelf)$/.test(p.name)) part.nestBlank = deckBlank(part);
  return part;
}

/** The fillers in the model, by name. */
export function voidFacts(input: Pick<ReviewInput, "voidStore" | "nodes">): VoidFact[] {
  if (!input.voidStore) return [];
  return standing(input.voidStore, input.nodes)
    .map(({ id, name, plan }) => ({ id, name, plan, parts: plan.parts.map(lettered), goes: goesLine(plan.info.goes), hardware: hardware(plan.parts) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id - b.id);
}

type P2 = [number, number];
/** A round shelf on a deck (turntable.js TURNTABLE). */
const TURNS = /^Void turntable/;
/** A slide-out tray's box, a pull-out's but for its front (pullout.js), and the strips either runs on (voidtray.js). */
const TRAY = /^Tray /;
const PULL = /^Drawer (?!front$)/;
const PULL_FRONT = /^Drawer front$/;
const STRIP = /^Runner strip$/;
/** A copy's outline on the floor, in the filler's axes (metres). A deck's and a turntable's is its own shape, every other piece's its blank. */
export function footOf(p: VoidPart, k = 0): P2[] {
  const c = p.copies[k];
  const deck = /^Void (bottom|top|shelf)/.test(p.name) || TURNS.test(p.name);
  const own: P2[] = deck ? p.mesh.positions.slice(0, p.mesh.positions.length / 2).map((v): P2 => [v[0], v[1]]) : [[0, 0], [p.blank[0], 0], [p.blank[0], p.blank[1]], [0, p.blank[1]]];
  const t = c.turn ?? [[1, 0], [0, 1]];
  return own.map(([x, y]) => [t[0][0] * x + t[0][1] * y + c.at[0], t[1][0] * x + t[1][1] * y + c.at[1]]);
}

/** The middle of an outline's floor. */
function middleOf(p: P2[]): P2 {
  const k = p.map((a, i) => { const b = p[(i + 1) % p.length]; return a[0] * b[1] - b[0] * a[1]; });
  const six = 3 * k.reduce((t, v) => t + v, 0);
  return [0, 1].map((j) => p.reduce((t, a, i) => t + (a[j] + p[(i + 1) % p.length][j]) * k[i], 0) / six) as P2;
}

const LEFT_W = 300;
const RIGHT_X = MARGIN + LEFT_W + 20;
const RIGHT_W = WIDTH - LEFT_W - 20;
const LEAD = SIZE + 2;

/** The view from above in a box: the bottom's outline and every standing piece, each with its letter. */
export function topView(v: VoidFact, box: { x: number; y: number; w: number; h: number }, ids: string[][] = idsOf(v.parts)): Shape[] {
  const standingParts = v.parts.filter((p) => ![/^Void (top|shelf)/, TURNS, TRAY, PULL, STRIP].some((re) => re.test(p.name)));
  const feet = standingParts.flatMap((p) => p.copies.map((_, k) => ({ p, id: ids[v.parts.indexOf(p)][k], foot: footOf(p, k) })));
  const all = feet.flatMap((f) => f.foot);
  const [x0, x1] = [Math.min(...all.map((a) => a[0])), Math.max(...all.map((a) => a[0]))];
  const [y0, y1] = [Math.min(...all.map((a) => a[1])), Math.max(...all.map((a) => a[1]))];
  const scale = Math.min((box.w - 24) / (x1 - x0), (box.h - 24) / (y1 - y0));
  const left = box.x + (box.w - (x1 - x0) * scale) / 2;
  const top = box.y + (box.h - (y1 - y0) * scale) / 2;
  /** The front (the least y) at the bottom of the page. */
  const at = ([x, y]: P2): P2 => [left + (x - x0) * scale, top + (y1 - y) * scale];
  const out: Shape[] = [];
  const ring = (foot: P2[], width: number, rgb = INK, dash?: [number, number]) =>
    foot.forEach((a, i) => { const [p, q] = [at(a), at(foot[(i + 1) % foot.length])]; out.push(line(p[0], p[1], q[0], q[1], { width, rgb, ...(dash ? { dash } : {}) })); });
  const middle: P2 = [(x0 + x1) / 2, (y0 + y1) / 2];
  // Turntables stand one over another: one faint circle, under every letter.
  const round = v.parts.filter((p) => TURNS.test(p.name));
  for (const p of round) ring(footOf(p), 0.7, FAINT);
  // So do trays, over a pull-out when there is one: the lowest one's box as one faint rectangle between its two strips.
  const lowest = v.parts.some((p) => PULL.test(p.name)) ? /^Pull-out / : /^Tray 1 /;
  const tray = v.parts.filter((p) => TRAY.test(p.name) || PULL.test(p.name)).flatMap((p) => p.copies.flatMap((c, k) => (lowest.test(c.name ?? p.name) ? footOf(p, k) : [])));
  if (tray.length) {
    const [a0, a1, b0, b1] = [Math.min(...tray.map((a) => a[0])), Math.max(...tray.map((a) => a[0])), Math.min(...tray.map((a) => a[1])), Math.max(...tray.map((a) => a[1]))];
    ring([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], 0.7, FAINT);
  }
  for (const p of v.parts.filter((q) => STRIP.test(q.name))) p.copies.forEach((c, k) => {
    if (!lowest.test(c.name ?? p.name)) return;
    const foot = footOf(p, k);
    ring(foot, 0.7, FAINT);
    // Beside it, toward the middle, near its front: the post's own letter is at its middle.
    const [cx, cy] = middleOf(foot);
    const [px, py] = at([cx, cy - p.blank[1] / 3]);
    out.push(text(px + (cx < middle[0] ? 12 : -12), py + 3, ids[v.parts.indexOf(p)][k], { size: 9, bold: true, align: "center", tag: `letter ${p.name}` }));
  });
  // A pull-out's front is right under the door: the two are one line from above, lettered together.
  const under = feet.find((f) => PULL_FRONT.test(f.p.name));
  for (const { p, id, foot } of feet) {
    if (p === under?.p) continue;
    const deck = p.name === "Void bottom";
    const kick = p.name === "Toe kick";
    ring(foot, deck ? 0.5 : 0.9, deck ? GRAY : kick ? FAINT : INK, deck || kick ? [3, 2] : undefined);
    const c = deck ? middleOf(foot) : ([0, 1].map((k) => foot.reduce((t, a) => t + a[k], 0) / foot.length) as P2);
    // A standing piece is thinner than its letter: the letter goes beside it, toward the middle; a front's, below it.
    const front = c[1] < 0;
    const l = Math.hypot(middle[0] - c[0], middle[1] - c[1]) || 1;
    const [px, py] = at(c);
    const [dx, dy] = deck ? [0, 0] : front ? [0, 12] : [((middle[0] - c[0]) / l) * 12, (-(middle[1] - c[1]) / l) * 12];
    out.push(text(px + dx, py + dy + 3, under && /door$/i.test(p.name) ? `${id} over ${under.id}` : id, { size: 9, bold: true, align: "center", tag: `letter ${p.name}`, ...(deck ? { rgb: GRAY } : {}) }));
  }
  // Every turntable's letter in front of its middle, clear of the bottom's.
  for (const p of round) {
    const foot = footOf(p);
    const [cx, cy] = middleOf(foot);
    const [px, py] = at([cx, cy - p.blank[1] / 4]);
    out.push(text(px, py + 3, [...new Set(ids[v.parts.indexOf(p)])].join(", "), { size: 9, bold: true, align: "center", tag: `letter ${p.name}` }));
  }
  return out;
}

/** What the view from above says under it. */
function captionOf(parts: VoidPart[]): string {
  const [turns, trays, pull] = [TURNS, TRAY, PULL].map((re) => parts.some((p) => re.test(p.name)));
  const box = pull ? (trays ? "pull-out, tray over it" : "pull-out") : "tray";
  const what = turns && (trays || pull) ? `Circle: turntable. Rectangle: ${box}.` : turns ? "The circle is a turntable." : pull ? `The rectangle is a ${box}.` : trays ? "The rectangle is a slide-out tray." : "Top and shelves are the same shape as the bottom.";
  return `From above, its front at the bottom. ${what}`;
}

/** Every page of one filler's sheet. `pieces`: the nest's pieces for each copy of each part; none when there is no nesting. */
export function voidPages(v: VoidFact, title: string, now: Date, L: Lengths, pieces?: NestPiece[][][]): Page[] {
  const { info, sizes, steps } = v.plan;
  const ids = idsOf(v.parts, pieces);
  const letters = new Map(v.parts.flatMap((p, i) => p.copies.map((c, k) => [c.name ?? p.name, ids[i][k]])));
  const up = v.plan.hung === undefined ? "" : ` Its bottom hangs ${L.len(v.plan.hung)} above the floor.`;
  const sub = `Cut to its space: ${L.len(info.opening)} clear between its posts, ${L.len(info.deep)} deep, ${L.len(sizes.height)} high.${up} ${v.goes}`.trim();
  const first = framed(title, v.name, sub, now);
  const pages = [first];
  const say = (m: number) => `${L.len(m)} ${L.short}`;
  let lines = stepLines(steps, info, say, (n) => letters.get(n) ?? "").map((l, i) => ({ n: `${i + 1}`, l }));
  let parts = v.parts.map((p, i) => [[...new Set(ids[i])].join(", "), p.copies.length > 1 || (p.copies[0].name ?? p.name) !== p.name ? `${p.name} (${p.copies.map((c) => c.name ?? p.name).join(", ")})` : p.name, `${p.copies.length}`, cutSize(p.nestBlank && pieces?.[i][0]?.[0] ? pieces[i][0][0].p.size : p.blank, L), p.material]);
  let hw = v.hardware.map((h) => [h.item, h.sku ?? "", h.unit === "each" ? `${h.qty}` : `${h.qty} ${h.unit}`]);
  first.shapes.push(...topView(v, { x: MARGIN, y: TOP, w: LEFT_W, h: 250 }, ids));
  first.shapes.push(text(MARGIN + LEFT_W / 2, TOP + 262, captionOf(v.parts), { size: SIZE, align: "center", rgb: GRAY }));
  /** The build order from (x, y) down, as far as `maxY`. */
  const order = (p: Page, x: number, w: number, y0: number, maxY: number) => {
    if (!lines.length) return;
    let y = y0;
    p.shapes.push(text(x, y + 8, "Build order", { size: 9, bold: true }));
    y += 16;
    while (lines.length) {
      const wrapped = wrap(lines[0].l, SIZE + 0.5, w - 18);
      if (y + wrapped.length * (LEAD + 0.5) > maxY) return;
      p.shapes.push(text(x, y + SIZE, lines[0].n, { size: SIZE + 0.5, bold: true, rgb: GRAY }));
      wrapped.forEach((l, i) => p.shapes.push(text(x + 18, y + SIZE + i * (LEAD + 0.5), l, { size: SIZE + 0.5 })));
      y += wrapped.length * (LEAD + 0.5) + 3;
      lines = lines.slice(1);
    }
  };
  /** The parts, then the hardware, from (x, y) down. */
  const tables = (p: Page, x: number, w: number, y0: number) => {
    let y = y0;
    if (parts.length) {
      const t = layoutTable(partCols(L, w, !!pieces), parts, x, y, BOTTOM - y, p !== first);
      p.shapes.push(...t.shapes);
      parts = t.rest;
      y += t.height + 8;
    }
    if (!parts.length && hw.length) {
      const t = layoutTable([{ head: "Hardware", w: w - 100 }, { head: "Part no.", w: 70 }, { head: "Qty", w: 30, align: "right" }], hw, x, y, BOTTOM - y, false);
      p.shapes.push(...t.shapes);
      hw = t.rest;
    }
  };
  order(first, MARGIN, LEFT_W, TOP + 276, BOTTOM);
  tables(first, RIGHT_X, RIGHT_W, TOP);
  for (let guard = 0; (lines.length || parts.length || hw.length) && guard < 20; guard++) {
    const p = framed(title, `${v.name} (continued)`, sub, now);
    pages.push(p);
    order(p, MARGIN, LEFT_W, TOP, BOTTOM);
    tables(p, RIGHT_X, RIGHT_W, TOP);
  }
  return pages;
}
