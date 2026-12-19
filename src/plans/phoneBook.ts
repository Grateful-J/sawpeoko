// The assembly on a phone (docs/HOME-ASSISTANT.md, packages/shop-server/parts.mjs): each cabinet's steps in words, with the
// nest labels of the pieces each step puts in, and the hardware guides, for a scanned part's card. Made from the same input
// and the same functions as Assembly sheets.pdf, so the phone and the paper say the same. Pure and read only.
import type { Piece } from "../fit/pieces";
import type { ReviewInput } from "../review/packet";
import { assembly, byLabel } from "./assembly";
import { idsOf } from "./assemblyPages";
import { factsOf } from "./facts";
import { guidesFor, type GuideId } from "./hardwareGuide";
import { matchPieces, nestPieces } from "./nestmatch";
import { takes } from "./stepPages";
import { buildSteps, type GuideRefs } from "./steps";
import { lengths } from "./units";

export interface PhoneStep {
  title: string;
  text: string;
  /** The nest labels of the pieces this step puts in. */
  tags: string[];
}
export interface PhoneCabinet {
  /** The cabinet's name as the nest gives it: the name a part's label carries. */
  cab: string;
  steps: PhoneStep[];
  guides: GuideId[];
}
export interface PhoneGuide {
  id: GuideId;
  title: string;
  what: string;
  tools: string[];
  screws: string[];
  steps: string[];
  right: string[];
  source: string;
}
export interface PhoneBook {
  cabinets: PhoneCabinet[];
  guides: PhoneGuide[];
}
/** What each nest label is in the book: its cabinet and the piece's name, to check the book against the labels printed. */
export type BookTags = Map<string, { cab: string; name: string }>;

/** The shop server's limits (parts.mjs): a line it would refuse is never sent. */
const SHORT = 200;
const LONG = 1200;
const MOST_TAGS = 200;
const MOST_STEPS = 200;
const MOST_CABINETS = 500;
const plain = (s: string, most: number) => {
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return t.length > most ? `${t.slice(0, most - 1)}…` : t;
};

/** Every cabinet's steps and the guides they need. A refused cabinet has no steps here, as it has none on paper. */
export function phoneBook(input: ReviewInput): { book: PhoneBook; tags: BookTags } {
  const L = lengths(input);
  const placed = nestPieces(input).byOwner;
  const cabinets = [...factsOf(input).facts].sort(byLabel).map((fact) => ({ fact, a: assembly(fact) }));
  const all = guidesFor(cabinets.map((c) => c.a), L);
  // A phone has no pages: a step names the guide, shown under the steps.
  const refs: GuideRefs = Object.fromEntries(all.map((g) => [g.id, `See "${g.title}" below`]));
  const tags: BookTags = new Map();
  const out: PhoneCabinet[] = [];
  for (const { fact, a } of cabinets) {
    if (a.error) continue;
    const mine = placed.get(fact.id) ?? [];
    const cab = plain(mine.find((q) => q.owner)?.owner?.name ?? fact.title, SHORT);
    const match = input.nesting ? matchPieces(a.parts, mine) : undefined;
    if (match && (match.leftover.length || match.copies.some(group => group.some(copy => !copy.length)))) continue;
    for (const q of mine) tags.set(q.p.tag, { cab, name: q.p.name });
    const pieces = match?.copies;
    const ids = idsOf(a.parts, pieces);
    const label = new Map(a.parts.flatMap((p, i) => p.copies.map((c, k) => [c.name, ids[i][k]] as const)));
    const tagsOf = new Map(a.parts.flatMap((p, i) => p.copies.map((c, k) => [c.name, (pieces?.[i]?.[k] ?? []).map((q) => q.p.tag)] as const)));
    const idOf = (p: Piece) => label.get(p.name) ?? p.letter;
    const steps = buildSteps(a, L, refs).steps.map((s): PhoneStep => {
      const ps = [...s.added, ...(s.each?.flat() ?? [])];
      const named = takes(s, idOf) ?? [...new Set(ps.map((p) => `${p.name} #${idOf(p)}`))].join(", ");
      const title = plain(s.title, SHORT) || "Step";
      return {
        title,
        // The box refuses an empty line, and a refusal would keep every part off the phones.
        text: plain([...s.text.map(t => t.replace(/By hand on this cabinet's first page/g, "By hand in Assembly sheets.pdf for this cabinet")), named && `Pieces: ${named}.`].filter(Boolean).join(" "), LONG) || title,
        tags: [...new Set(ps.flatMap((p) => tagsOf.get(p.name) ?? []))].slice(0, MOST_TAGS),
      };
    });
    out.push({ cab: cab || "Cabinet", steps: steps.slice(0, MOST_STEPS), guides: guidesFor([a], L).map((g) => g.id) });
  }
  const guides = all.map(({ id, title, what, tools, screws, steps, right, source }): PhoneGuide => ({
    id,
    title: plain(title, SHORT),
    what: plain(what, LONG),
    tools: tools.map((t) => plain(t, LONG)),
    screws: screws.map((t) => plain(t, LONG)),
    steps: steps.map((t) => plain(t, LONG)),
    right: right.map((t) => plain(t, LONG)),
    source: plain(source, LONG),
  }));
  return { book: { cabinets: out.slice(0, MOST_CABINETS), guides }, tags };
}
