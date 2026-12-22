import { drillsInC2d, layerJob } from "../cam/layers";
import { COMPACT_ROUTER } from "../cam/data";
import { defaultBits } from "../cam/project";
import type { Tool } from "../cam/tools";
import type { Shop } from "../cam/store";
import type { Nesting } from "../kernel/types";
import type { NestProblem } from "./cnc";
import { pieceNumber, type Units } from "./format";
import { findPocketCutters } from "./gcode/tool-inventory";
import { jobSheet, outlineTooShallow, thinOutline, type LayerKind, type SheetBits } from "./jobsheet";
import type { MeasuredNest } from "./measure";

/** What CNC setup still has to be told about one bit, over every layer of every sheet it cuts. */
interface BitNeeds {
  name: string;
  own: boolean;
  /** The deepest cut its flutes do not reach (or are not known to), and the layer that asks for it. */
  reach: { depth: number; layer: string } | null;
  collet: boolean;
  /** The jobs it is set to that cut something here. */
  kinds: Set<LayerKind>;
  layers: Set<string>;
  sheets: Set<number>;
}

/** `stops`: a cut the feeds say never to make (an up-cut on a finished face) counts as wrong with its layer. Carbide Create files
 * are refused for one; the DXF carries no feeds and only prints it. */
type Options = { c2d?: boolean; profiles?: boolean; bits?: readonly SheetBits[] | null; stops?: boolean };

/** Whether CNC setup knows all it must about a bit before it cuts, and there is a collet for it. */
const ready = (t: Tool, shop: Shop) =>
  t.confirmedOwned === true && t.diameter !== null && t.cuttingLength !== null && t.shank !== null && (t.type !== "compression" || t.upcut !== null) && !!shop.collets?.some((s) => Math.abs(s - t.shank!) <= 1e-6);

/** The shop with one job's bit changed. */
export function withBit(shop: Shop, kind: string, id: string): Shop {
  if (kind === "profile") return { ...shop, profileTool: id };
  return kind in shop.jobs.tools ? { ...shop, jobs: { ...shop.jobs, tools: { ...shop.jobs.tools, [kind]: id } } } : shop;
}

/**
 * The bits to put in place of those not measured: for each job, one you have and have measured that cuts everything the job
 * has here, checked by running this check again with it set. Project setup's own choice for the job first, then the largest.
 * An outline bit no wider than the one set comes first: the parts are spaced for that one. Null when a job has none.
 */
function swaps(n: Nesting, m: MeasuredNest | null, shop: Shop, units: Units, options: Options, kinds: Iterable<LayerKind>): NonNullable<NestProblem["bits"]> | null {
  const start = defaultBits(shop.router === COMPACT_ROUTER.id ? "router" : "spindle");
  const have = shop.tools.filter((t) => ready(t, shop));
  const out: NonNullable<NestProblem["bits"]> = [];
  const failing = (x: Shop) => scan(n, m, x, units, { ...options, bits: null, stops: true }).failing;
  let now = shop;
  let left = failing(now);
  // Holes last: the dado bit cuts the wide ones (a hinge cup), so it is put right first, and is tried when no hole bit does.
  for (const asked of [...kinds].sort((a, b) => Number(a === "hole") - Number(b === "hole"))) {
    // The bit before it put this one right too (the dado bit cuts the outlines of a 1/4 in sheet).
    if (!left.has(asked)) continue;
    const was = asked === "profile" || asked === "cutout" ? (shop.tools.find((x) => x.id === shop.profileTool)?.diameter ?? Infinity) : Infinity;
    let put: { kind: LayerKind; bit: Tool } | null = null;
    for (const kind of asked === "hole" ? (["hole", "pocket"] as const) : [asked]) {
      const rank = (x: Tool) => (x.diameter! > was + 1e-9 ? 2 : 0) + (x.id === first(start, kind) ? 0 : 1);
      for (const x of [...have].sort((a, b) => rank(a) - rank(b) || b.diameter! - a.diameter!)) {
        // Too wide for a groove, a dado bit leaves it to the small pocket bit: that is another job gone wrong, not this one put right.
        // A wider outline bit does not fit between parts spaced for this one until they are spaced again, which is the next question
        // asked (Re-nest for my bit): until then it is judged on the sheets alone.
        if (kind === "profile" && x.diameter! > was + 1e-9) {
          if (!cutsOutlines(x, n, now)) continue;
          put = { kind, bit: x };
          left = new Set([...left].filter((k) => k !== "profile"));
          break;
        }
        const after = failing(withBit(now, kind, x.id));
        if (after.has(asked) || [...after].some((k) => !left.has(k))) continue;
        put = { kind, bit: x };
        left = after;
        break;
      }
      if (put) break;
    }
    if (!put) return null;
    now = withBit(now, put.kind, put.bit.id);
    out.push({ kind: put.kind, id: put.bit.id, name: put.bit.name });
  }
  return out;
}

/** Whether a bit with room round it cuts the outlines of every router sheet: past its up-cut part (or another of yours takes the
 * thin sheet, jobsheet.ts `outlineFor`), long enough, and no up-cut, which lifts a finished face. */
const cutsOutlines = (t: Tool, n: Nesting, shop: Shop) =>
  (t.type === "compression" || t.type === "downcut") &&
  n.pieces.every((p) => p.saw || (t.cuttingLength !== null && t.cuttingLength >= p.thickness + 0.0005 - 1e-9 && (!outlineTooShallow(t, p.thickness) || thinOutline(shop.tools, p.thickness, t) !== null)));

/** Project setup's own bit for a job. */
const first = (start: ReturnType<typeof defaultBits>, kind: LayerKind) => (kind === "cutout" ? start.profile : start[kind]);

/** One button for the bits `problems` can be put right with: what it says, and the bit for each job it sets. */
export function bitFixes(problems: readonly NestProblem[]): { names: string; jobs: string; set: { kind: string; id: string }[] }[] {
  const one = new Map<string, { name: string; kinds: Set<string> }>();
  for (const { bit } of problems) if (bit) one.set(bit.id, { name: bit.name, kinds: (one.get(bit.id)?.kinds ?? new Set()).add(bit.kind) });
  const say = (kinds: string[]) => [...new Set(kinds)].join(", ");
  const out = [...one].map(([id, b]) => ({ names: b.name, jobs: say([...b.kinds]), set: [...b.kinds].map((kind) => ({ kind, id })) }));
  // The bits in place of those not measured go in together: half of them would be refused again.
  const all = problems.flatMap((p) => p.bits ?? []);
  if (all.length) out.push({ names: [...new Set(all.map((b) => b.name))].join(" and "), jobs: say(all.map((b) => b.kind)), set: all.map(({ kind, id }) => ({ kind, id })) });
  return out;
}

/** The bits to put in place of those a Carbide Create file was refused for, as one line's button; none when no bit of yours will do. */
export function stoppedBits(n: Nesting, measured: MeasuredNest | null, shop: Shop, units: Units): Pick<NestProblem, "bits"> {
  const { failing } = scan(n, measured, shop, units, { profiles: true, stops: true, c2d: true });
  const bits = failing.size ? swaps(n, measured, shop, units, { profiles: true, c2d: true }, failing) : null;
  return bits?.length ? { bits } : {};
}

/** The layers each bit is asked to cut, what is not known of the bit, and what is wrong with a layer. */
function scan(n: Nesting, measured: MeasuredNest | null, shop: Shop, units: Units, options: Options): { bits: Map<string, BitNeeds>; out: NestProblem[]; failing: Set<LayerKind>; reserve: boolean } {
  const out: NestProblem[] = [];
  const bits = new Map<string, BitNeeds>();
  const failing = new Set<LayerKind>();
  for (const [index, piece] of n.pieces.entries()) {
    if (piece.saw) continue;
    const js = jobSheet({ n, index, measured, shop, units, file: "", ownerOf: () => null, bits: options.bits?.[index] });
    for (const layer of js.layers) {
      if (!layer.cut || (options.profiles === false && layer.kind === "profile")) continue;
      const reasons: string[] = [];
      const tool = layer.tool;
      if (n.settings.blank && piece.kind==="sheet" && !(tool?.diameter && tool.diameter<=n.settings.blank.bit+1e-9))
        return { bits: new Map(), out: [{kind:"sheetcheck",tag:pieceNumber(piece),name:layer.name,text:"Check this cutter and reapply Project setup to reserve room for all bits."}], failing: new Set(layer.kind ? [layer.kind] : []), reserve: true };
      const width = layer.narrowest?.width ?? Math.max(piece.length, piece.width) + 1;
      const job = layerJob(layer.name);
      const depth = job?.depth ?? piece.thickness + 0.0005;
      // planCut drills these straight down. Require the actual bore, not merely its
      // rounded layer name (a 3.175 mm pilot is named D3.18MM). DXF still pockets.
      const drill = !!options.c2d && layer.kind === "hole" && !layer.flip && !!job?.hole &&
        !!layer.narrowest && !layer.narrowest.approx && !!tool?.diameter &&
        Math.abs(tool.diameter - width) <= 1e-9 && drillsInC2d(tool.diameter * 1000, job.hole.diameter * 1000);
      if (!tool) reasons.push("no bit chosen: choose a bit in CNC setup");
      else {
        const own = tool.confirmedOwned !== true;
        const short = tool.cuttingLength == null || tool.cuttingLength < depth - 1e-9;
        const collet = tool.shank == null || !shop.collets?.length || !shop.collets.some((s) => Number.isFinite(s) && tool.shank != null && Math.abs(s - tool.shank) <= 1e-6);
        if (own || short || collet) {
          const b = bits.get(tool.id) ?? { name: tool.name, own: false, reach: null, collet: false, kinds: new Set<LayerKind>(), layers: new Set<string>(), sheets: new Set<number>() };
          b.own ||= own;
          b.collet ||= collet;
          if (short && (!b.reach || depth > b.reach.depth)) b.reach = { depth, layer: layer.name };
          b.layers.add(layer.name);
          if (layer.kind) {
            b.kinds.add(layer.kind);
            failing.add(layer.kind);
          }
          b.sheets.add(index);
          bits.set(tool.id, b);
        }
        if (!drill && layer.fits !== true) reasons.push(tool.diameter == null ? `${tool.name}'s diameter is unknown` : `${tool.name} does not fit`);
        const match = findPocketCutters({ width, depth, drill }, [{ ...tool, confirmedOwned: true }], shop.collets ?? null);
        // The matcher also rejects malformed dimensions and collet lists.
        if (!match.found && !reasons.length && !own && !short && !collet) reasons.push("its size or the collet sizes are incomplete");
      }
      if (options.stops) reasons.push(...layer.warnings.filter((w) => w.level === "stop" && w.id !== "rpm-range" && !(drill && w.id === "hole-size")).map((w) => w.text));
      if (layer.narrowest?.approx) reasons.push("width is approximate: check it in CAM");
      if (!reasons.length) continue;
      if (layer.kind) failing.add(layer.kind);
      const fix = layer.suggested && layer.suggested !== tool && layer.kind ? layer.suggested : null;
      const text = `${reasons.join("; ")}.${fix ? ` Try ${fix.name}.` : !tool || layer.fits === false ? " No bit in your library fits." : ""}`;
      out.push({ kind: "toolfit", tag: pieceNumber(piece), name: layer.name, text, ...(fix && layer.kind ? { bit: { kind: layer.kind, id: fix.id, name: fix.name } } : {}) });
    }
  }
  return { bits, out, failing, reserve: false };
}

/**
 * Checks the same per-layer assignments as the job sheet; never silently substitutes a bit.
 * What a bit lacks in CNC setup (ownership, cutting length, shank and collet) is said once for the
 * bit, with the deepest cut it must reach, not once for every layer of every sheet it cuts. What
 * is wrong with one layer (no bit, a bit that does not fit) is said for that layer.
 */
export function cncToolProblems(n: Nesting, measured: MeasuredNest | null, shop: Shop, units: Units, options: Omit<Options, "stops"> = {}): NestProblem[] {
  const { bits, out, reserve } = scan(n, measured, shop, units, options);
  if (reserve) return out;
  // One line a bit, first: what to tick and type for it in CNC setup > Bits.
  const perBit: NestProblem[] = [...bits.values()].map((b) => {
    const reasons = [
      b.own ? `confirm you own ${b.name}` : "",
      b.reach ? `needs a cutting length of ${Number((b.reach.depth * 1000).toFixed(3))} mm or more (${b.reach.layer})` : "",
      b.collet ? "confirm its shank and collet" : "",
    ].filter(Boolean);
    // The bits you have and have measured that do its jobs, as one button.
    const instead = swaps(n, measured, shop, units, options, b.kinds);
    return { kind: "toolfit", tag: "", name: b.name, text: `${reasons.join("; ")}.`, ...(instead?.length ? { bits: instead } : {}), detail: `In CNC setup > Bits. It cuts ${[...b.layers].join(", ")} on ${b.sheets.size} ${b.sheets.size === 1 ? "sheet" : "sheets"}.` };
  });
  return [...perBit, ...out];
}
