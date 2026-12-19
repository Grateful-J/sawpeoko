// Use the same cabinet, copy matching and steps as the assembly sheets. A name on a
// label alone is never enough to attach a plan. Keep the kit and rack list inside the signed-in project.
import { assemblyIndex } from "../lib/assembly";
import { assembly } from "../plans/assembly";
import { factsOf } from "../plans/facts";
import { matchPieces, nestPieces } from "../plans/nestmatch";
import { buildSteps } from "../plans/steps";
import { lengths } from "../plans/units";
import type { ReviewInput } from "../review/packet";
import type { Row } from "./bench";
import type { Status } from "./status";
import { ticketsOf } from "./tickets";
import type { BenchSource } from "./useCuts";

export type Review = () => Promise<ReviewInput | null>;
export type Guide = {
  pieces: string[];
  steps: { title: string; lines: string[] }[];
  checks: string[];
};
export async function instructions(review: Review, row: Row, source: BenchSource, status: Status): Promise<Guide | null> {
  const log = row.log;
  if (source.unplaced.length || status.stale.length || status.questions.length || log.interrupted ||
      row.problem || row.changed || row.parts.some(p => !p.label)) return null;
  const input = await review();
  if (!input?.nesting || input.nesting.unplaced.length || !input.cutList) return null;
  const owner = assemblyIndex(source.graph);
  const want = source.wants.find(w => w.cab === row.name);
  const id = want && owner(want.item)?.id;
  const fact = factsOf(input).facts.find(f => f.id === id);
  if (!fact) return null;
  const a = assembly(fact);
  const placed = nestPieces(input).byOwner.get(fact.id) ?? [];
  const tags = new Set(row.parts.map(p => p.tag));
  if (a.error || placed.length !== tags.size || placed.some(q => !tags.delete(q.p.tag))) return null;
  const matched = matchPieces(a.parts, placed);
  if (matched.leftover.length || matched.copies.some(group => group.some(p => !p.length))) return null;
  const build = buildSteps(a, lengths(input));
  if (build.error || !build.steps.length) return null;
  const tickets = ticketsOf(log.sheets);
  const pieces = row.parts.map(part => {
    const t = tickets.find(({ p, s }) => p.cab === row.name && !p.bad && p.tag === part.tag &&
      (s.kind === "sheet" ? "S" : "B") + s.no === part.label);
    const rack = t?.key && log.places?.[t.key];
    return [part.name, t?.ref, rack && "Rack " + rack].filter(Boolean).join(" · ");
  });
  return {
    pieces,
    steps: build.steps.map(s => ({
      title: s.stage + " · " + s.title,
      lines: s.square ? ["Diagonal · " + s.square.reads, ...s.text] : s.text,
    })),
    checks: a.hand.map(h => [h.kind, h.about, h.text].filter(Boolean).join(" · ")),
  };
}
