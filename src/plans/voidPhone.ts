// A cabinet cut to a space (a corner upper, a void filler) on a phone (packages/shop-server/parts.mjs): its steps in the sheet's own
// words, each with a picture of the pieces that step puts in, and where each piece is in the whole cabinet, seen from above with its
// front at the bottom, as its paper sheet (voids.ts) shows it. Pure and read only: the same planner, pieces and words as the sheets.
import { stepGroups } from "../../plugins/cabinet-generator/voidbox.js";
import { matchPieces, type NestPiece } from "./nestmatch";
import { footOf, type VoidFact } from "./voids";
import type { PhoneCabinet, PhonePlace, PhoneStep } from "./phoneBook";
import { pictureOf, type Mark } from "./phonePictures";
import type { RGB, Shape } from "./shapes";
import type { Lengths } from "./units";

/** The drawing's box, in the same units as phonePictures.ts (its own BOX), and the margin kept clear on every side. */
const BOX = { x: 0, y: 0, w: 340, h: 300 };
const CLEAR = 12;
/** The picture's whole steps to each unit (phonePictures.ts FINE). */
const FINE = 2;
/** The server's limits (parts.mjs): a line it would refuse is never sent. */
const SHORT = 200;
const LONG = 1200;
const MOST_TAGS = 200;
const MOST_STEPS = 200;
const MOST_MARKS = 60;
const MARK = 40;
/** A piece the step puts in is amber; one already in place is the face's own grey-white. */
const NEW: RGB = [255, 226, 170];
const THERE: RGB = [248, 248, 246];
/** The decks are drawn first, so the pieces that stand on them are seen over them. */
const DECK = /^Void (bottom|top|shelf)/;

const plain = (s: string, most: number) => {
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return t.length > most ? `${t.slice(0, most - 1)}…` : t;
};

/** A piece's name as a step's title says it: "Void back 3" is "Back 3", and several are "A, B and C". */
const titleOf = (names: string[]): string => {
  const words = [...new Set(names)].map((n) => {
    const bare = n.replace(/^Void /, "");
    return bare.charAt(0).toUpperCase() + bare.slice(1);
  });
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : (words[0] ?? "");
};

/** A cabinet cut to a space on the phone: null when its nested pieces do not match its parts (then it has no card, as an ordinary
 * cabinet has none). `mine`: the nest's pieces the cabinet owns; `nested`: whether the document has a nesting at all. */
export function voidPhone(v: VoidFact, mine: NestPiece[], nested: boolean, L: Lengths): { cabinet: PhoneCabinet; tags: [string, { cab: string; name: string }][] } | null {
  const match = nested ? matchPieces(v.parts, mine) : undefined;
  if (match && (match.leftover.length || match.copies.some((g) => g.some((c) => !c.length)))) return null;
  const cab = plain(mine.find((q) => q.owner)?.owner?.name ?? v.name, SHORT) || "Cabinet";
  // Every copy of every part, with its outline on the floor (metres, the front at the least y).
  const feet = v.parts.flatMap((p, i) => p.copies.map((c, k) => ({ i, k, name: c.name ?? p.name, deck: DECK.test(p.name), foot: footOf(p, k) })));
  const all = feet.flatMap((f) => f.foot);
  if (!feet.length || !all.length) return null;
  const [x0, x1] = [Math.min(...all.map((a) => a[0])), Math.max(...all.map((a) => a[0]))];
  const [y0, y1] = [Math.min(...all.map((a) => a[1])), Math.max(...all.map((a) => a[1]))];
  if (!(x1 - x0 > 0 && y1 - y0 > 0)) return null;
  // One scale for both axes, centred, the front at the bottom.
  const scale = Math.min((BOX.w - 2 * CLEAR) / (x1 - x0), (BOX.h - 2 * CLEAR) / (y1 - y0));
  const left = (BOX.w - (x1 - x0) * scale) / 2;
  const top = (BOX.h - (y1 - y0) * scale) / 2;
  const at = ([x, y]: [number, number]): [number, number] => [left + (x - x0) * scale, top + (y1 - y) * scale];
  const mean = (ps: [number, number][]): [number, number] => [ps.reduce((t, a) => t + a[0], 0) / ps.length, ps.reduce((t, a) => t + a[1], 0) / ps.length];
  const shape = (f: (typeof feet)[number], fill: RGB, tag: "there" | "new"): Shape => ({ k: "poly", rings: [f.foot.map(at)], fill, tag });
  // Decks first, then every other piece, each in the parts' own order.
  const drawn = [...feet.filter((f) => f.deck), ...feet.filter((f) => !f.deck)];
  const whole = pictureOf(drawn.map((f) => shape(f, THERE, "there")));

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
  const labelsOf = (f: (typeof feet)[number]): string[] => (match?.copies[f.i][f.k] ?? []).map((q) => q.p.tag);

  const say = (m: number) => `${L.len(m)} ${L.short}`;
  const byName = new Map(feet.map(f => [f.name, labelsOf(f).join(", ")]));
  const groups = stepGroups(v.plan.steps, v.plan.info, say, name => byName.get(name) ?? "").slice(0, MOST_STEPS);
  const steps = groups.map((g, idx): PhoneStep => {
    const n = idx + 1;
    const title = plain(titleOf(g.pieces), SHORT) || `Step ${n}`;
    const about = new Set(g.pieces);
    // Draw this step last so the higher decks or a disc do not hide it.
    const pic = pictureOf([
      ...drawn.filter(f => !about.has(f.name)).map(f => shape(f, THERE, "there")),
      ...drawn.filter(f => about.has(f.name)).map(f => shape(f, NEW, "new")),
    ]);
    const labels: Mark[] = feet
      .filter((f) => about.has(f.name))
      .flatMap((f): Mark[] => {
        const [mx, my] = mean(f.foot.map(at));
        const label = plain(labelsOf(f)[0] ?? v.parts[f.i].letter, MARK);
        return label ? [[Math.round(FINE * mx), Math.round(FINE * my), label]] : [];
      })
      .slice(0, MOST_MARKS);
    // Stacked pieces share a footprint. Group nearby marks within the minimum 44 × 40
    // label box in card.mjs. Its renderer highlights comma-separated tags individually.
    const marks: Mark[] = [];
    for (const [x, y, label] of labels) {
      const same = marks.find(([u, v]) => Math.abs(x - u) < 44 && Math.abs(y - v) < 40);
      if (!same) marks.push([x, y, label]);
      else if (!same[2].split(", ").includes(label)) same[2] += ", " + label;
    }
    const tags = [...new Set(feet.filter((f) => about.has(f.name)).flatMap(labelsOf))].slice(0, MOST_TAGS);
    return {
      title,
      // The box refuses an empty line, and a refusal would keep every part off the phones.
      text: plain(g.lines.join(" "), LONG) || title,
      tags,
      ...(pic.length ? { pic: keep(pic), ...(marks.length && marks.every(m => m[2].length <= MARK) ? { marks } : {}) } : {}),
    };
  });

  // Each piece with a nest label, alone in the whole cabinet, lettered by its own tags.
  const places = feet.flatMap((f): PhonePlace[] => {
    const tags = labelsOf(f);
    if (!tags.length) return [];
    const pic = pictureOf([shape(f, NEW, "new")]);
    if (!pic.length) return [];
    const [mx, my] = mean(f.foot.map(at));
    return [{ tags, name: plain(f.name, SHORT) || "Piece", pic: keep(pic), at: [Math.round(FINE * mx), Math.round(FINE * my)] }];
  });

  return {
    cabinet: {
      cab, steps, guides: [],
      ...(places.length && whole.length ? { whole: keep(whole), places } : {}),
      ...(pics.length ? { pics } : {}),
    },
    tags: mine.map((q): [string, { cab: string; name: string }] => [q.p.tag, { cab, name: q.p.name }]),
  };
}
