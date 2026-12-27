// Which bit cuts each sheet's outlines, and which bit each sheet starts with, so that cutting and
// changing bits take least over the whole job. Only when Project setup has the minutes a bit change
// takes. The choice is between bits `outlineBits` already allows on that sheet: nothing here makes a
// bit safe, it only picks among safe ones. Every way through the job is weighed, sheet by sheet in
// the order they are cut, keeping the best for each bit that can be left in the spindle.
import type { Nesting } from "../kernel/types";
import { birch214 } from "../cam/birch214";
import { changeMinutesOf } from "../cam/jobs";
import type { Shop } from "../cam/store";
import { sheetTime } from "./c2dJob";
import { nestingDxf } from "./dxf";
import type { Units } from "./format";
import { cutOrder, jobSheet, outlineBits, type SheetBits } from "./jobsheet";
import type { MeasuredNest } from "./measure";
import { finishOn } from "./sawFinish";
import { cncDxfOptions, labelJobSheet } from "./tool-layers";

export interface BitPlanInput {
  /** The router's sheets (`routerShare`) and the cuts measured on them. */
  n: Nesting;
  measured: MeasuredNest | null;
  shop: Shop;
  units: Units;
  /** How far past the sheet a through cut goes, mm (the file check's setting). */
  through: number;
  /** Parts held by tabs: a bit that cannot leave tabs thick enough in a sheet is not picked for it. */
  tabs?: boolean;
  /** The sheets' numbers (`StockPiece.index`) in the order they are cut. Absent: file order. */
  order?: readonly number[] | null;
}

export interface BitPlan {
  /** For each sheet of `n`, in its order. */
  bits: SheetBits[];
  /** Cutting minutes, and bit changes from the first sheet's first bit to the last sheet's last. */
  minutes: number;
  changes: number;
}

/** One way to cut a sheet: the outline bit, its cutting minutes, and for a bit already in (null:
 * none yet) the changes it takes and the bit it leaves in. */
interface Way {
  outline: string | null;
  minutes: number;
  rankMinutes?: number;
  from: (loaded: string | null) => { changes: number; leaves: string | null };
}

/** The sheets in cutting order, as indexes into `n.pieces`: those named, then any that were not. */
function sequence(n: Nesting, order?: readonly number[] | null): number[] {
  const at = new Map(n.pieces.map((p, i) => [p.index, i]));
  const named = [...new Set((order ?? []).map((k) => at.get(k)).filter((i): i is number => i !== undefined))];
  const has = new Set(named);
  return [...named, ...n.pieces.map((_, i) => i).filter((i) => !has.has(i))];
}

function waysOf(input: BitPlanInput, index: number): Way[] {
  const { n, measured, shop, units } = input;
  const ways: Way[] = [];
  let asSet: Way | null = null;
  for (const [k, tool] of outlineBits(shop, n.pieces[index]).entries()) {
    const js = jobSheet({ n, index, measured, shop, units, file: "", ownerOf: () => null, bits: { outline: tool.id, loaded: null, after: null } });
    const sheet = labelJobSheet(js, shop);
    const dxf = nestingDxf(n, "lwpolyline", measured?.features, { piece: index, overcut: true, ...cncDxfOptions(sheet) });
    // How the parts are held changes the time by a second a tab at most, the same for every bit.
    const time = sheetTime({ n, index, sheet, dxf, shop, options: { hold: input.tabs ? "tabs" : "other", through: input.through, chips: false } }, false);
    // The bit as set cannot be timed: the sheet keeps it, so its file is refused with the reason.
    // But when it only cannot leave thick enough tabs, the other bit may.
    if (!time.ok && k === 0) asSet = wayOf(null, 0, js.layers);
    if (asSet && !input.tabs) return [asSet];
    if (time.ok) {
      const way = wayOf(k ? tool.id : null, time.time.total, js.layers);
      // A slower outline alone must not trade out the #214, reorder other cuts or change the
      // bit carried to another sheet. Rank valid choices as before, report the actual minutes.
      if (birch214(shop, tool, "PROFILE_THRU", n.pieces[index], false)) {
        const original = { ...shop, jobs: { ...shop.jobs, birch214: false } };
        const prior = sheetTime({ n, index, sheet, dxf, shop: original, options: { hold: "tabs", through: input.through, chips: false } }, false);
        if (prior.ok) way.rankMinutes = prior.time.total;
      }
      ways.push(way);
    }
  }
  if (asSet && !ways.length) return [asSet];
  return ways.length ? ways : [{ outline: null, minutes: 0, from: (loaded) => ({ changes: 0, leaves: loaded }) }];
}

function wayOf(outline: string | null, minutes: number, layers: Parameters<typeof cutOrder>[0]): Way {
  const known = new Map<string | null, ReturnType<Way["from"]>>();
  return {
    outline,
    minutes,
    from: (loaded) => {
      const had = known.get(loaded);
      if (had) return had;
      const o = cutOrder(layers, false, loaded);
      const last = o.order.at(-1);
      const r = { changes: o.changes + (o.swap ? 1 : 0), leaves: last ? (last.tool?.id ?? `none:${last.layers[0]}`) : loaded };
      known.set(loaded, r);
      return r;
    },
  };
}

/** The bits for each sheet, or null when there is nothing to pick: no minutes typed, the cuts not
 * measured, or the outlines finished on the saw. */
export function planBits(input: BitPlanInput): BitPlan | null {
  const each = changeMinutesOf(input.shop.jobs.changeMinutes);
  const { n } = input;
  if (each === null || !input.measured || !n.pieces.length || finishOn(n)) return null;
  interface State { total: number; minutes: number; changes: number; picks: { way: Way; loaded: string | null; before: State["picks"] } | null }
  const seq = sequence(n, input.order);
  let states = new Map<string | null, State>([[null, { total: 0, minutes: 0, changes: 0, picks: null }]]);
  for (const i of seq) {
    const next = new Map<string | null, State>();
    const ways = waysOf(input, i);
    for (const [loaded, s] of states) {
      for (const way of ways) {
        const step = way.from(loaded);
        const minutes = s.minutes + way.minutes;
        const changes = s.changes + step.changes;
        const total = s.total + (way.rankMinutes ?? way.minutes) + each * step.changes;
        const had = next.get(step.leaves);
        // Even: the fewer changes, then the one found first (the bit as set).
        if (!had || total < had.total - 1e-6 || (total < had.total + 1e-6 && changes < had.changes)) next.set(step.leaves, { total, minutes, changes, picks: { way, loaded, before: s.picks } });
      }
    }
    states = next;
  }
  const best = [...states.values()].reduce((a, b) => (b.total < a.total - 1e-6 || (b.total < a.total + 1e-6 && b.changes < a.changes) ? b : a));
  const bits = new Array<SheetBits>(n.pieces.length);
  let p = best.picks;
  for (let k = seq.length - 1; k >= 0 && p; k--, p = p.before) bits[seq[k]] = { outline: p.way.outline, loaded: p.loaded, after: k > 0 ? n.pieces[seq[k - 1]].index : null };
  return { bits, minutes: best.minutes, changes: best.changes };
}
