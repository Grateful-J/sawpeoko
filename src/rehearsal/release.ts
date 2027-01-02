// The same solids and measurements go to Check assembly and the files. For a
// recut, use this layout's measurements for the replacement, and restore only
// its absent neighbours for the assembly check. Never write those neighbours.
import type { Nesting } from "../kernel/types";
import type { NestProblem } from "../nesting/cnc";
import type { Measurer } from "../nesting/measure";
import type { ReviewInput } from "../review/packet";
import { review } from "./review";
import { measureJob, type MeasuredJob } from "./solids";

const blocking = new Set(["Attachment", "Inventory", "Joinery", "Fit", "Drilling", "Face mounting", "Order", "Layout", "Pull clearance"]);

export function constructionStops(input: ReviewInput, bases: unknown, m: MeasuredJob): NestProblem[] {
  if (!input.cutList) throw Error("Restore the cut list and try again.");
  const { findings } = review(input, bases, m);
  return findings.filter(f => blocking.has(f.kind)).map(f => ({
    kind: "assembly", tag: f.tag ?? "", name: f.item, text: f.text,
  }));
}

export async function prepareCabinets(k: Measurer, input: ReviewInput, bases: unknown, share: Nesting, saw?: Nesting, recut = false) {
  const whole = input.nesting;
  if (!whole || !input.objects) throw Error("Nest the complete job first.");
  const measure = (n: Nesting) => measureJob(k, input.objects!, n);
  const cuts = await measure(share);
  const sawn = saw ? await measure(saw) : null;
  const measured = [cuts, ...(sawn ? [sawn] : [])];
  const pieces = [...share.pieces, ...(saw?.pieces ?? [])];
  const tags = new Set(pieces.flatMap(s => s.placements.map(p => p.tag)));
  const rest = whole.pieces.filter(s => recut || s.kind === "board").map(s => ({ ...s, placements: s.placements.filter(q => !tags.has(q.tag)) })).filter(s => s.placements.length);
  if (rest.length) measured.push(await measure({ ...whole, pieces: rest }));
  const all = {
    solids: new Map(measured.flatMap(m => [...m.solids])),
    features: new Map(measured.flatMap(m => [...m.features])),
    axes: new Map(measured.flatMap(m => [...(m.axes ?? [])])),
    skipped: measured.flatMap(m => m.skipped),
    flipped: measured.flatMap(m => m.flipped),
  };
  const stops = constructionStops({ ...input, nesting: { ...whole, pieces: [...pieces, ...rest] } }, bases, all);
  return { cuts, saw: sawn ? { measured: sawn } : null, stops };
}
