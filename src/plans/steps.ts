// How one cabinet goes together, as steps: which pieces go in, which are there already, the way the new ones move, and a
// line or two to read. The stages are the sources' (docs/research/assembly-order-sources.md): the box, dry and then glued;
// each drawer box; the hardware; drawers in; doors on. The order of the pieces inside a stage is worked out from their
// shapes (src/fit/order.ts): each has a straight way in past the ones already there. Pure: it reads the plan and changes nothing.
import type { Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { buildOrder, waysOut, type Way } from "../fit/order";
import { piecesOf, pieceBounds, type Piece } from "../fit/pieces";
import type { Assembly } from "./assembly";
import type { GuideId } from "./hardwareGuide";
import { spotsOf, type Spot } from "./hardwareSpots";
import { handWords } from "./handWords";
import { squareText, type Lengths } from "./units";

export interface BuildStep {
  stage: string;
  title: string;
  text: string[];
  /** The pieces that go in at this step, and those already there. */
  added: Piece[];
  there: Piece[];
  /** The way out of where they end up: they come in against it. Null: nothing moves. */
  way: Way | null;
  /** Drawn on its left side, as it is glued up on the bench; else standing. */
  lying: boolean;
  /** For drawers built alike, drawn once: each new piece's twin in every one of them, in their order. */
  each?: Piece[][];
  /** What goes in whole (drawers): one mark each in place of one on every piece. */
  whole?: { piece: Piece; mark: string }[];
  /** The hardware that is screwed on at this step, where its drilled holes are; none where nothing is drilled. */
  fit?: Spot[];
  /** A check of the box's two diagonals: its width, its height and what both read. */
  square?: { width: number; height: number; reads: string };
}

/** From above with the left side down on the bench, then from the front, the back, the top, below, and from the left. */
const LYING: Way[] = [
  { axis: 0, sign: 1 },
  { axis: 1, sign: -1 },
  { axis: 1, sign: 1 },
  { axis: 2, sign: 1 },
  { axis: 2, sign: -1 },
  { axis: 0, sign: -1 },
];

const FRONT: Way = { axis: 1, sign: -1 };
const LEFT = /^left side$/i;
const RIGHT = /^right side$/i;
/** A piece's name inside its own box: a tall cabinet in stacked boxes has a "Box 1 left side" and a "Box 2 left side". */
const boxName = (p: Piece) => cap(p.name.replace(/^Box \d+ /, ""));
/** "Front stretcher" and "Rear stretcher", "Shelf 1" and "Shelf 2": the word they share, "" for a part with no such twin. */
const twin = (name: string) =>
  name
    .replace(/\b(front|rear|left|right|top|bottom)\b|\d+|,/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const plural = (w: string) => (/(s|x|ch|sh)$/.test(w) ? `${w}es` : /shelf$/.test(w) ? w.replace(/shelf$/, "shelves") : `${w}s`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The title of a step's pieces: "Bottom", "Front and rear stretchers", "Left sink posts", "Shelves". */
function titleOf(names: string[]): string {
  if (names.length === 1) return names[0];
  const w = plural(twin(names[0]));
  const at = [...new Set(names.map((n) => /^(front|rear|left|right|top|bottom) /i.exec(n)?.[1].toLowerCase() ?? ""))];
  return cap(at.includes("") || at.length > 2 ? w : `${at.join(" and ")} ${w}`);
}

/** A run of pieces that go in the same way and are twins is one step. */
function grouped(order: { piece: Piece; way: Way | null }[], name = (p: Piece) => p.name): { pieces: Piece[]; way: Way | null }[] {
  const out: { pieces: Piece[]; way: Way | null }[] = [];
  for (const { piece, way } of order) {
    const last = out[out.length - 1];
    const w = twin(name(piece));
    if (last && w && twin(name(last.pieces[0])) === w && last.way && way && last.way.axis === way.axis && last.way.sign === way.sign) last.pieces.push(piece);
    else out.push({ pieces: [piece], way });
  }
  return out;
}

/** Nearer than this and two pieces hold each other up. For the order on paper, not a cut number. */
const TOUCH = 1e-3;
export const touches = (a: Piece, b: Piece): boolean => {
  const [p, q] = [pieceBounds(a), pieceBounds(b)];
  return [0, 1, 2].every((k) => p.lo[k] <= q.hi[k] + TOUCH && q.lo[k] <= p.hi[k] + TOUCH);
};

/** The order of some pieces round a first one, each with the way it comes in: from above with the first one down on the bench when it can.
 * A piece with nothing there yet to hold it waits until there is, and one that is fixed to the right side ("Right sink post 1")
 * waits for that side; so does a blind corner's front, which would shut a shelf out. All as long as each still has a straight way in by then. */
function ordered(pieces: Piece[], base: Piece, ways?: Way[]): { piece: Piece; way: Way | null }[] | null {
  const o = buildOrder(pieces, base, ways);
  if (o.locked.length) return null;
  const by = new Map(pieces.map((p) => [p.name, p]));
  const side = pieces.find((p) => RIGHT.test(boxName(p)));
  const place = (wait: boolean) => {
    const there = [base];
    const out: { piece: Piece; way: Way | null }[] = [{ piece: base, way: null }];
    let left = o.steps.map((s) => ({ piece: by.get(s.piece)!, from: s.from }));
    while (left.length) {
      const ready = (p: Piece) => {
        const own = side && p !== side && /^(right|blind) /i.exec(boxName(p))?.[1].toLowerCase();
        return own ? there.includes(side) && (own === "blind" || touches(p, side)) : there.some((t) => touches(p, t));
      };
      const next = wait ? left.find((s) => ready(s.piece)) : left[0];
      if (!next) return null;
      const way = waysOut(next.piece, there, LYING)[0] ?? (wait ? null : next.from);
      if (!way) return null;
      out.push({ piece: next.piece, way });
      there.push(next.piece);
      left = left.filter((s) => s !== next);
    }
    return out;
  };
  return place(true) ?? place(false);
}

/** What goes between the two sides and is held by them: said once for the whole box. */
const held = (s: Sizes) => (s.dados ? "in its dados" : s.fastener === "dowels" ? "on its dowels" : s.fastener === "confirmat" ? "on its screw holes" : "to its line");

function boxText(p: Piece[], s: Sizes, closed: boolean, rows: readonly (readonly unknown[])[]): string[] {
  const one = p.length === 1;
  const n = boxName(p[0]);
  if (n === "Back") return [s.backMount === "groove" ? "Slide it into its grooves." : "Lay it on the back edges."];
  if (/^toe kick$/i.test(n)) return ["Under the bottom, between the sides."];
  if (/nailer/i.test(n)) return [closed ? "Behind the back, from the rear." : `Stand ${one ? "it" : "them"} ${one ? held(s) : held(s).replace("its", "their")}.`];
  // Fixed by hand: the cabinet's own by-hand note, in a line or two (handWords).
  if (/^(microwave|blind|left sink|right sink|toe kick skin$)/i.test(n)) return handWords(n, rows) ?? ["See By hand on this cabinet's first page."];
  return closed ? ["Straight in from the front."] : [`Stand ${one ? "it" : "them"} ${one ? held(s) : held(s).replace("its", "their")}.`];
}

/** A drawer's or tray's piece without its number: "Left side", "Sub-front". */
const short = (p: Piece) => cap(p.name.replace(/^(Drawer|Tray) \d+ /, "")).replace(/^(Left|Right)$/, "$1 side");
/** Two drawers with the same parts are built the same way, whatever their sizes. */
const signature = (g: Piece[]) => g.map(short).sort().join("|");

export interface Steps {
  steps: BuildStep[];
  /** Why there are none: the plan is refused, or its pieces have no straight way in (then nobody is told one). */
  error: string | null;
}

/** Where each hardware guide starts in the document ("Hardware guide, page 3"): a step that fits that hardware says it. */
export type GuideRefs = Partial<Record<GuideId, string>>;

/** The steps of a planned cabinet. With `guide`, the steps that fit hardware name its page in the hardware guide. */
export function buildSteps(a: Assembly, L: Lengths, guide: GuideRefs = {}): Steps {
  const s = a.fact.sizes;
  if (a.error || !s || !a.fact.plan) return { steps: [], error: a.error ?? "No settings were kept for this cabinet." };
  const all = piecesOf(a.fact.plan.parts);
  const of = (g: (p: Piece) => boolean) => all.filter(g);
  // Doors inside a sections cabinet are named by section ("Left door 1"), and their pieces are with the box.
  const door = (p: Piece) => /(^| )door( \d+)?$/i.test(p.name);
  const pins = (p: Piece) => /^shelf/i.test(p.name) && s.shelfType === "adjustable";
  const ends = of((p) => p.group === "ends");
  const doors = of(door);
  const shelves = of((p) => p.group === "box" && pins(p));
  const box = of((p) => p.group === "box" && !door(p) && !pins(p));
  // One box, or a stack of them ("Box 1 ...", "Box 2 ..."), from the floor up. What is named for none (a toe kick) is the box's it stands in.
  const numbers = [...new Set(box.flatMap((p) => /^Box (\d+) /.exec(p.name)?.[1] ?? []))].sort((p, q) => Number(p) - Number(q));
  const stack = (numbers.length ? numbers : [""]).map((n) => ({ n, pieces: box.filter((p) => !n || p.name.startsWith(`Box ${n} `)), order: null as ReturnType<typeof ordered> }));
  for (const p of numbers.length ? box.filter((q) => !/^Box \d+ /.test(q.name)) : []) (stack.find((b) => b.pieces.some((q) => touches(p, q))) ?? stack[0]).pieces.push(p);
  for (const b of stack) {
    const base = b.pieces.find((p) => LEFT.test(boxName(p)));
    if (!base) return { steps: [], error: "This cabinet has no left side to start from." };
    b.order = ordered(b.pieces, base);
    if (!b.order) return { steps: [], error: "These parts have no straight way in, one after another: read the fit report." };
  }
  // A loose shelf goes in after the box is done, but not where a piece of the front is in its way for good (a blind stile): then before it.
  const shut = new Map(shelves.filter((p) => !waysOut(p, box, [FRONT]).length).map((p) => [p, stack.flatMap((b) => b.order!).find((o) => !waysOut(p, [o.piece], [FRONT]).length)?.piece.name.toLowerCase() ?? "front"]));
  /** " Hardware guide, page 3." after a step's line, when the document has that guide; else nothing. */
  const see = (...ids: GuideId[]) => {
    const at = [...new Set(ids.flatMap((id) => guide[id] ?? []))];
    return at.length ? ` ${at.join("; ")}.` : "";
  };
  const PINS = (n: number) => `${n > 1 ? "Four pins each, then lay them on." : "Four pins, then lay it on."}${see("pins")}`;
  const steps: BuildStep[] = [];
  const there: Piece[] = [];
  const add = (stage: string, title: string, text: string[], added: Piece[], way: Way | null, lying: boolean, on: Piece[] = there) => {
    steps.push({ stage, title, text, added, there: [...on], way, lying });
    on.push(...added);
  };

  // 1. The box, or each box and then the stack.
  const screwsOnly = s.fastener === "confirmat" && !s.dados;
  const dado = s.dados || s.fastener !== "none" ? (s.dados ? ", dados up" : ", holes up") : ", inside up";
  for (const b of stack) {
    const BOX = b.n ? `Box ${b.n} of ${stack.length}` : "The box";
    const on: Piece[] = b.n ? [] : there;
    let closed = false;
    grouped(b.order!, boxName).forEach((g, i) => {
      const names = g.pieces.map(boxName);
      const put = (text: string[], lying: boolean) => add(BOX, titleOf(names), text, g.pieces, g.way, lying, on);
      if (i === 0) {
        const lay = `Lay it on the bench${dado}.`;
        return put(screwsOnly ? [lay] : ["Dry-fit the box first. Leave the glue aside.", lay], true);
      }
      if (!names.some((n) => RIGHT.test(n))) return put(boxText(g.pieces, s, closed, a.fact.plan!.rows), !closed);
      put(["Lower it over all the ends at once.", "Then stand the box up."], true);
      closed = true;
      // While the glue still lets it move: before the pieces that only screw on. A stacked box is as high as its own sides.
      const side = pieceBounds(b.pieces.find((p) => LEFT.test(boxName(p)))!);
      const height = b.n ? side.hi[2] - side.lo[2] : a.height;
      const square = { width: a.width, height, reads: squareText({ diagonal: Math.hypot(a.width, height) }, L) };
      steps.push({ stage: BOX, title: "Check it is square", text: ["Corner to corner across the back: both the same, within 1/32 in (1 mm).", screwsOnly ? "Then drive the screws." : "Take it apart. Reassemble with glue and check again."], added: [], there: [...on], way: null, lying: false, square });
      const now = [...shut.keys()].filter((p) => pieceBounds(p).lo[2] > side.lo[2] && pieceBounds(p).hi[2] < side.hi[2]);
      if (now.length) add(BOX, now.length > 1 ? "Shelves in" : "Shelf in", [PINS(now.length), `Now: ${now.length > 1 ? "they do" : "it does"} not fit past the ${shut.get(now[0])} later.`], now, FRONT, false, on);
    });
    // The next box goes on the ones already standing.
    if (b.n && b !== stack[0]) {
      add("Stack them", `Box ${b.n} on box ${stack[stack.indexOf(b) - 1].n}`, ["Faces flush. Fasten it through the two panels that meet: see By hand on this cabinet's first page."], on, { axis: 2, sign: 1 }, false);
      steps[steps.length - 1].whole = [{ piece: b.pieces[0], mark: `Box ${b.n}` }];
    } else if (b.n) there.push(...on);
  }

  // 2. Drawers and trays: those built of the same parts are one set of steps. A strip that packs a tray's runner out is the
  // cabinet side's, and what has no box of its own (a kit's front) is not built here.
  const strip = (p: Piece) => / strip$/i.test(p.name);
  const sliders = [...new Set(all.filter((p) => /^(drawer|tray)-/.test(p.group)).map((p) => p.group))].map((id) => of((p) => p.group === id && !strip(p)));
  const kinds = new Map<string, Piece[][]>();
  for (const g of sliders) if (g.some((p) => short(p) === "Left side")) kinds.set(signature(g), [...(kinds.get(signature(g)) ?? []), g]);
  const whatOf = (g: Piece[]) => /^(Drawer|Tray) \d+/.exec(g[0].name)![0];
  for (const same of kinds.values()) {
    const first = same[0];
    const stage = same.length === 1 ? whatOf(first) : `${whatOf(first).replace(" ", "s ")}${same.slice(1, -1).map((g) => `, ${whatOf(g).split(" ")[1]}`).join("")} and ${whatOf(same[same.length - 1]).split(" ")[1]}`;
    const applied = first.filter((p) => short(p) === "Front" && first.some((q) => short(q) === "Sub-front"));
    const boxed = first.filter((p) => !applied.includes(p));
    const o = ordered(boxed, boxed.find((p) => short(p) === "Left side")!, LYING);
    if (!o) return { steps: [], error: `${whatOf(first)} has no straight way in for its parts: read the fit report.` };
    const here: Piece[] = [];
    const put = (title: string, text: string, g: { pieces: Piece[]; way: Way | null }, lying: boolean) => {
      // The others' pieces of the same name, so each step names the piece of every drawer.
      const each = same.length > 1 ? { each: g.pieces.map((p) => same.map((d) => d.find((q) => short(q) === short(p))!)) } : {};
      steps.push({ stage, title, text: [text], added: g.pieces, there: [...here], way: g.way, lying, ...each });
      here.push(...g.pieces);
    };
    grouped(o, short).forEach((g, i) => {
      const name = short(g.pieces[0]);
      put(titleOf(g.pieces.map(short)), i === 0 ? "Lay it on the bench, grooves up." : name === "Right side" ? "Lower it over the ends. Check it is square before the glue sets." : name === "Bottom" ? "Into its groove." : name === "Bin frame" ? "Its tongue goes through the slot in the back." : "Stand it in place.", g, true);
    });
    if (applied.length) put("Front", `Last, onto the sub-front.${see("faces")}`, { pieces: applied, way: FRONT }, false);
  }

  // 3. The hardware, then what slides in, the loose shelves, and the doors over them all.
  const OUT = "Fit it out";
  const count = (re: RegExp) => a.hardware.filter((h) => re.test(h.item)).reduce((n, h) => n + h.qty, 0);
  const BY_HAND = "See By hand on this cabinet's first page.";
  const boxes = sliders.filter((g) => g.some((p) => short(p) === "Left side"));
  const kits = sliders.filter((g) => !boxes.includes(g));
  const strips = all.filter(strip);
  for (const g of byWords(strips, a.fact.plan!.rows)) add(OUT, titleOf(g.pieces.map((p) => p.name.replace(/^Tray \d+ (left|right) /i, "Runner "))), g.words ?? [BY_HAND], g.pieces, FRONT, false);
  const plates = count(/mounting plate/i);
  // Drilled unless the hardware list says otherwise: the runner screws "for a pair of runners" (holes off, or inset fronts),
  // a plate "fixing to suit the holes you drill" or "for an inset door".
  const runnersBored = !a.hardware.some((h) => /Runner screws for a pair of runners/.test(h.item));
  const platesBored = !a.hardware.some((h) => /mounting plate/i.test(h.item) && /fixing to suit the holes you drill|for an inset door/i.test(h.item));
  const where = (bored: boolean) => (bored ? ", in the holes already drilled" : ": no holes are drilled for them");
  const bits = [
    ...(boxes.length ? [`Runners to the ${strips.length ? "strips after attachment is resolved" : "sides"}${where(runnersBored)}.${see("runners")}`] : []),
    ...(plates ? [`${plates} hinge plates${where(platesBored)}. The hinges into the doors.${see("plates", "cups")}`] : []),
    ...(boxes.length && a.hand.some((r) => /locking device/i.test(r.text))
      ? [`Locking devices under each ${boxes.some((g) => whatOf(g).startsWith("Drawer")) ? "drawer" : "tray"}'s front: ${guide.locks ? `${guide.locks}.` : "see By hand on this cabinet's first page."}`]
      : []),
  ];
  if (bits.length) {
    add(OUT, "Screw the hardware on", bits, [], null, false);
    const fit = there.flatMap((p) => spotsOf(p, s, a.fact.plan!.runner ? a.fact.plan!.runner.nl / 1000 : null)).filter((x) => x.kind === "plate" || x.kind === "runner");
    if (fit.length) steps[steps.length - 1].fit = fit;
  }
  const whole = (gs: Piece[][]) => gs.map((g) => ({ piece: g.find((p) => /^(Front|Sub-front)$/.test(short(p))) ?? g[0], mark: whatOf(g) }));
  const slide = (gs: Piece[][], text: string) => {
    if (!gs.length) return;
    add(OUT, `${whatOf(gs[0]).split(" ")[0]}${gs.length > 1 ? "s" : ""} in`, [text], gs.flat(), FRONT, false);
    steps[steps.length - 1].whole = whole(gs);
  };
  slide(boxes.filter((g) => whatOf(g).startsWith("Drawer")), `Pull the runners right out, set the drawer on them, push it closed. The locking devices catch on their own.${see("drawers")}`);
  slide(boxes.filter((g) => whatOf(g).startsWith("Tray")), `Pull the runners right out, set the tray on them, push it closed. The locking devices catch on their own.${see("drawers")}`);
  slide(kits, a.fact.sizes?.layout === "trash" ? `Use the exact pull-out kit template. Verify any starter marks against the frame and front brackets before drilling.${see("trash")}` : BY_HAND);
  const later = shelves.filter((p) => !shut.has(p));
  if (later.length) add(OUT, later.length > 1 ? "Shelves in" : "Shelf in", [PINS(later.length)], later, FRONT, false);
  if (doors.length) add(OUT, doors.length > 1 ? "Doors on" : "Door on", [`Clip the hinges to their plates.${see("doors")}`], doors, FRONT, false);
  // A filler is screwed on from inside, through the holes in the side when they are drilled: its own step, with the words.
  const fillerEnds = ends.filter((p) => /filler$/i.test(p.name));
  const otherEnds = ends.filter((p) => !fillerEnds.includes(p));
  if (fillerEnds.length) add(OUT, titleOf(fillerEnds.map((p) => p.name)), s.fillerHoles && s.hardware
    // A hole bit with flutes shorter than the side is thick bores them part way (the job sheet says so): the last of it is a hand drill's.
    ? ["Clamp it flush with the carcass front. Screw it on from inside, through the holes in the side.", "A hole that stops short of the outside: drill it through first, 5 mm."]
    : ["Clamp it flush with the carcass front. Screw it on from inside, through the side."], fillerEnds, outward(fillerEnds, all), false);
  for (const g of byWords(otherEnds, a.fact.plan!.rows, (p) => JSON.stringify(outward([p], all)))) add(OUT, titleOf(g.pieces.map((p) => p.name)), g.words ?? [BY_HAND], g.pieces, outward(g.pieces, all), false);
  return { steps, error: null };
}

/** Pieces in one step each: the pieces whose words (handWords) and `extra` are the same, in order of first appearance. A piece
 * with no words here is one step of its own kind, its step saying the By hand list. */
function byWords(ps: Piece[], rows: readonly (readonly unknown[])[], extra: (p: Piece) => string = () => ""): { pieces: Piece[]; words: string[] | null }[] {
  const out: { key: string; pieces: Piece[]; words: string[] | null }[] = [];
  for (const p of ps) {
    const words = handWords(p.name, rows);
    const key = `${words ? words.join("\n") : "\0"}\u0001${extra(p)}`;
    const g = out.find((x) => x.key === key);
    if (g) g.pieces.push(p);
    else out.push({ key, pieces: [p], words });
  }
  return out;
}

/** The way an end panel or a filler stands off the cabinet. */
function outward(ends: Piece[], all: Piece[]): Way {
  const rest = all.filter((p) => !ends.includes(p)).map(pieceBounds);
  const b = pieceBounds(ends[0]);
  return (b.lo[0] + b.hi[0]) / 2 < (Math.min(...rest.map((r) => r.lo[0])) + Math.max(...rest.map((r) => r.hi[0]))) / 2 ? { axis: 0, sign: -1 } : { axis: 0, sign: 1 };
}
