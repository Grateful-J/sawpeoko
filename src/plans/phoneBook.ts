// The assembly on a phone (docs/HOME-ASSISTANT.md, packages/shop-server/parts.mjs): each cabinet's steps as pictures with a
// line of words, where each of its pieces ends up, the nest labels of the pieces each step puts in, and the hardware guides,
// for a scanned part's card. Made from the same input and the same functions as Assembly sheets.pdf, so the phone and the
// paper show the same. Pure and read only.
import { pieceBounds, piecesOf, type Piece } from "../fit/pieces";
import type { ReviewInput } from "../review/packet";
import { assembly, byLabel } from "./assembly";
import { labelOf } from "./assemblyPages";
import { edgeWork } from "./edgeWork";
import { factsOf } from "./facts";
import { guidesFor, type GuideId } from "./hardwareGuide";
import { matchPieces, nestPieces, stepTags } from "./nestmatch";
import { spotsOf, spotWords } from "./hardwareSpots";
import { fitPicture, guidePicture, placePictures, stepPicture, trimPicture, type Mark } from "./phonePictures";
import { buildSteps, type GuideRefs } from "./steps";
import { lengths } from "./units";
import { voidFacts } from "./voids";
import { voidPhone } from "./voidPhone";

export interface PhoneStep {
  title: string;
  text: string;
  /** The nest labels of the pieces this step puts in. */
  tags: string[];
  /** Its picture, by its place in the cabinet's `pics`, and the labels on it. */
  pic?: number;
  marks?: Mark[];
  /** The hardware guides that say how, for a step that fits hardware. */
  guides?: GuideId[];
}
/** One piece in the finished cabinet: its labels (a glue-up has one a strip), its own name ("Drawer 2 right"), and its
 * outline over the whole cabinet with the middle of it. */
export interface PhonePlace {
  tags: string[];
  name: string;
  pic: number;
  at: [number, number];
  /** Its edge bands and laminate: the picture of the face to look at, its labels, and the work in words. */
  trim?: { pic: number; marks: Mark[]; says: string[] };
  /** The hardware that goes on it, where its holes are: the picture of that face, its labels, what it is and the guides. */
  fit?: { pic: number; marks: Mark[]; says: string; guides: GuideId[] };
  /** The guides for hardware that goes on it where nothing is drilled: the locking devices under a drawer's front. */
  how?: GuideId[];
}
export interface PhoneCabinet {
  /** The cabinet's name as the nest gives it: the name a part's label carries. */
  cab: string;
  steps: PhoneStep[];
  guides: GuideId[];
  /** The whole cabinet's picture, and where each piece is in it. */
  whole?: number;
  places?: PhonePlace[];
  /** The cabinet's pictures, each drawing once (phonePictures.ts). */
  pics?: string[][];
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
  /** Its drawing: numbered labels, what each is, and the numbers that show what not to do. */
  drawing?: { pic: string[]; marks: Mark[]; key: string[]; wrong: number[] };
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
const MARK = 40;
const plain = (s: string, most: number) => {
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return t.length > most ? `${t.slice(0, most - 1)}…` : t;
};

/** A step's words without the guides they name, and those guides. The paper's page is named as the paper. */
function wordsOf(said: string): { text: string; guides: GuideId[] } {
  const guides = [...new Set([...said.matchAll(/\[\[([a-z]+)\]\]/g)].map((m) => m[1] as GuideId))];
  const text = said
    .replace(/(:?) ?\[\[[a-z]+\]\](; \[\[[a-z]+\]\])*\.?/g, (_, colon: string) => (colon ? "." : ""))
    .replace(/By hand on this cabinet's first page/g, "By hand in Assembly sheets.pdf for this cabinet")
    .trim();
  return { text, guides };
}

/** Every cabinet's steps and the guides they need. A refused cabinet has no steps here, as it has none on paper. */
export function phoneBook(input: ReviewInput): { book: PhoneBook; tags: BookTags } {
  const L = lengths(input);
  const placed = nestPieces(input).byOwner;
  const cabinets = [...factsOf(input).facts].sort(byLabel).map((fact) => ({ fact, a: assembly(fact) }));
  const all = guidesFor(cabinets.map((c) => c.a), L);
  // A phone has no pages: a step names its guides by a token, taken out of the words again for the card to link.
  const refs: GuideRefs = Object.fromEntries(all.map((g) => [g.id, `[[${g.id}]]`]));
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
    const tagsOf = stepTags(a.parts, pieces);
    const idOf = labelOf(a.parts, pieces);
    const pics: string[][] = [];
    const seen = new Map<string, number>();
    /** The picture's place in `pics`; the same drawing is kept once. */
    const keep = (pic: string[]): number => {
      const key = pic.join("\n");
      const had = seen.get(key);
      if (had !== undefined) return had;
      seen.set(key, pics.length);
      return pics.push(pic) - 1;
    };
    const built = buildSteps(a, L, refs).steps;
    const steps = built.slice(0, MOST_STEPS).map((s): PhoneStep => {
      const title = plain(s.title, SHORT) || "Step";
      const said = wordsOf(s.text.join(" "));
      const { pic, marks } = stepPicture(s, idOf);
      return {
        title,
        // The box refuses an empty line, and a refusal would keep every part off the phones.
        text: plain(said.text, LONG) || title,
        tags: tagsOf(s).slice(0, MOST_TAGS),
        ...(pic.length ? { pic: keep(pic), ...(marks.length ? { marks: marks.map(([x, y, t]): Mark => [x, y, plain(t, MARK)]) } : {}) } : {}),
        ...(said.guides.length ? { guides: said.guides } : {}),
      };
    });
    const pieces3d = built.length ? piecesOf(fact.plan!.parts) : [];
    const whole = placePictures(pieces3d);
    const copyTags = new Map((pieces ?? []).flatMap((copies, i) => copies.map((qs, k) => [a.parts[i].copies[k].name, qs.map((q) => q.p.tag)] as const)));
    const guideIds = guidesFor([a], L).map((g) => g.id);
    const runner = fact.plan!.runner ? fact.plan!.runner.nl / 1000 : null;
    /** What goes on a piece: the face with the most of it, as a piece is laid down once. */
    const fitOf = (p: Piece): PhonePlace["fit"] => {
      const all = spotsOf(p, fact.sizes!, runner);
      const face = (x: (typeof all)[number]) => x.axis * 2 + (x.toward > 0 ? 1 : 0);
      const most = [...new Set(all.map(face))].sort((x, y) => all.filter((q) => face(q) === y).length - all.filter((q) => face(q) === x).length)[0];
      const spots = all.filter((x) => face(x) === most);
      const { pic, marks } = fitPicture(p, spots);
      return spots.length && pic.length ? { pic: keep(pic), marks, says: spotWords(spots), guides: guideIds.filter((id) => spots.some((x) => x.guide === id)) } : undefined;
    };
    const bounds = pieces3d.map(pieceBounds);
    const middle = [0, 1, 2].map((n) => (Math.min(...bounds.map((b) => b.lo[n])) + Math.max(...bounds.map((b) => b.hi[n]))) / 2);
    const trimOf = (p: Piece): PhonePlace["trim"] => {
      const part = fact.plan!.parts.find((x) => x.copies.some((c) => (c.name ?? x.name) === p.name));
      const work = part && edgeWork(p, part, fact.sizes!, middle);
      if (!work) return undefined;
      const { pic, marks } = trimPicture(p, work.trim);
      return pic.length ? { pic: keep(pic), marks, says: work.says } : undefined;
    };
    /** The two pieces a locking device lies against: the drawer's bottom, and its box's front. */
    const locked = (p: Piece) => guideIds.includes("locks") && /^(Drawer|Tray) \d+ (sub-front|bottom|front)$/i.test(p.name) &&
      !(/ front$/i.test(p.name) && pieces3d.some((q) => q.group === p.group && /sub-front$/i.test(q.name)));
    const places = pieces3d.flatMap((p): PhonePlace[] => {
      const its = copyTags.get(p.name) ?? [];
      const { pic, at } = whole.of(p);
      const fit = its.length ? fitOf(p) : undefined;
      const trim = its.length ? trimOf(p) : undefined;
      return its.length && pic.length ? [{ tags: its, name: plain(p.name, SHORT), pic: keep(pic), at, ...(trim ? { trim } : {}), ...(fit ? { fit } : {}), ...(locked(p) ? { how: ["locks" as const] } : {}) }] : [];
    });
    out.push({
      cab: cab || "Cabinet", steps, guides: guideIds,
      ...(places.length ? { whole: keep(whole.pic), places } : {}),
      ...(pics.length ? { pics } : {}),
    });
  }
  // Cabinets cut to a space (corner uppers, void fillers), after the others: seen from above, as their sheets show them.
  for (const v of voidFacts(input)) {
    const made = voidPhone(v, placed.get(v.id) ?? [], !!input.nesting, L);
    if (!made) continue;
    for (const [tag, what] of made.tags) tags.set(tag, what);
    out.push(made.cabinet);
  }
  const guides = all.map(({ id, title, what, tools, screws, steps, right, source, drawing }): PhoneGuide => ({
    id,
    title: plain(title, SHORT),
    what: plain(what, LONG),
    tools: tools.map((t) => plain(t, LONG)),
    screws: screws.map((t) => plain(t, LONG)),
    steps: steps.map((t) => plain(t, LONG)),
    right: right.map((t) => plain(t, LONG)),
    source: plain(source, LONG),
    ...(drawing ? { drawing: guidePicture(drawing) } : {}),
  }));
  return { book: { cabinets: out.slice(0, MOST_CABINETS), guides }, tags };
}
