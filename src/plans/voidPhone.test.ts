// A cabinet cut to a space on the phone (voidPhone.ts): its card after the ordinary cabinets, its steps in the sheet's words, its
// pictures, and where its nested pieces are. The fixture is the sheets' own (voids.test.ts), copied, not shared.
import { describe, expect, it } from "vitest";
import { stepGroups, stepLines } from "../../plugins/cabinet-generator/voidbox.js";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { packVoid, planMakeVoid } from "../../plugins/cabinet-generator/voidkeep.js";
import { askOf, bay, blind, corner, project, type Space } from "../plugins/void.testkit";
import type { Placement } from "../kernel/types";
import type { PacketNode, ReviewInput } from "../review/packet";
import { phoneBook } from "./phoneBook";
import { checklistSections } from "./checklist";
import { PIC_H, PIC_W } from "./phonePictures";
import { lKitchen, nestingOf, piece, placement } from "./sample.testkit";
import { lengths } from "./units";
import { voidFacts } from "./voids";

const AT = { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] as [number, number, number] };
/** The sample kitchen with two fillers in it, as the document holds them. */
function withFillers(spaces: Space[] = [bay, blind], extra: object = {}, stock: object = {}): ReviewInput {
  const input = lKitchen();
  const nodes: PacketNode[] = [...input.nodes];
  const voids: Record<string, unknown> = {};
  spaces.forEach((s, i) => {
    const p = planMakeVoid(askOf(s, extra), { draft: { ...defaults(false), ...stock }, project: project(), metric: false, others: [], fillers: [], taken: new Set() });
    const id = 500 + i * 50;
    const names = p.parts.flatMap((x) => x.copies.map((c) => c.name ?? x.name));
    const node = (n: number, name: string, parent: number | null): PacketNode => ({ id: n, kind: "instance", name, label: name, definition: n, parent, tag: null, visible: true, xform: AT });
    nodes.push(node(id, `Void filler ${i + 1}`, null), ...names.map((n, k) => node(id + 1 + k, n, id)));
    voids[`n${id}`] = { ...packVoid(p.ask, p.from, false), frame: p.frame, p: id + 1, n: names.length };
  });
  return { ...input, nodes, voidStore: voids };
}

const say = (L: ReturnType<typeof lengths>) => (m: number) => `${L.len(m)} ${L.short}`;
const SHAPE = /^[a-o]M[MLlhvz\d -]{3,8000}$/;

/** Every copy of every filler's parts on one sheet, each owned by its filler and labelled "<row><letter>" (a row is a part, counted
 * across the fillers). `skip`: the index of one copy to leave off the sheet. */
function nestVoids(base: ReviewInput, skip = -1): { input: ReviewInput; copies: { filler: string; part: string; name: string; tag: string }[] } {
  const objects: { id: number; parent: number | null }[] = [];
  const sheet: Placement[] = [];
  const copies: { filler: string; part: string; name: string; tag: string }[] = [];
  let id = 10000;
  let row = 0;
  let n = 0;
  for (const v of voidFacts(base)) {
    for (const part of v.parts) {
      row++;
      part.copies.forEach((c, j) => {
        const tag = `${row}${String.fromCharCode(97 + j)}`;
        const name = c.name ?? part.name;
        if (n++ !== skip) {
          objects.push({ id, parent: v.id });
          sheet.push(placement(tag, part.name, id, part.blank as [number, number, number], { row: row - 1, copy: j + 1 }));
          copies.push({ filler: v.name, part: part.name, name, tag });
        }
        id++;
      });
    }
  }
  return {
    input: { ...base, objects: [...(base.objects ?? []), ...objects], nesting: nestingOf([piece(1, "sheet", sheet)]) },
    copies,
  };
}

describe("a cabinet cut to a space on the phone", () => {
  const input = withFillers();
  const L = lengths(input);
  const voids = voidFacts(input);
  const ordinary = phoneBook(lKitchen()).book.cabinets;

  it("comes after the ordinary cabinets, one card per filler, each with steps and pictures", () => {
    const { book } = phoneBook(input);
    expect(book.cabinets.slice(0, ordinary.length)).toEqual(ordinary);
    const fillers = book.cabinets.slice(ordinary.length);
    expect(fillers.map((c) => c.cab)).toEqual(["Void filler 1", "Void filler 2"]);
    fillers.forEach((c, i) => {
      const groups = stepGroups(voids[i].plan.steps, voids[i].plan.info, say(L));
      expect(c.steps.length, c.cab).toBeGreaterThanOrEqual(3);
      expect(c.steps.length, c.cab).toBe(groups.length);
      for (const s of c.steps) {
        expect(s.title).not.toBe("");
        expect(s.text).not.toBe("");
        expect(Number.isInteger(s.pic) && s.pic! < c.pics!.length, `${c.cab}: ${s.title}`).toBe(true);
      }
      for (const pic of c.pics!) for (const shape of pic) expect(shape).toMatch(SHAPE);
      // A step that puts pieces in draws them in amber ("e" shapes).
      groups.forEach((g, n) => {
        if (g.pieces.length) expect(c.pics![c.steps[n].pic!].some((s) => s.startsWith("e")), `${c.cab}: ${c.steps[n].title}`).toBe(true);
      });
      // No nest, so no pieces are placed: no whole picture and no places.
      expect(c.whole).toBeUndefined();
      expect(c.places).toBeUndefined();
    });
  });

  it("says the sheet's words, line for line, with the sheet's step count", () => {
    const { book } = phoneBook(input);
    const fillers = book.cabinets.slice(ordinary.length);
    voids.forEach((v, i) => {
      expect(fillers[i].steps.map((s) => s.text).join(" ")).toBe(stepLines(v.plan.steps, v.plan.info, say(L)).join(" "));
    });
  });
});

describe("a cabinet cut to a space with its pieces nested", () => {
  const base = withFillers();
  const L = lengths(base);
  const { input, copies } = nestVoids(base);
  const voids = voidFacts(input);
  const { book, tags } = phoneBook(input);

  it("has one card per filler and no ordinary cabinet (their pieces are not nested, as phoneBook's guard expects)", () => {
    expect(book.cabinets.map((c) => c.cab)).toEqual(["Void filler 1", "Void filler 2"]);
  });

  it("each card has its whole picture, every piece in a place inside the box, and each piece's label in its step", () => {
    voids.forEach((v, i) => {
      const c = book.cabinets[i];
      const mine = copies.filter((k) => k.filler === v.name);
      expect(mine.length).toBeGreaterThan(0);
      expect(Number.isInteger(c.whole) && c.whole! < c.pics!.length, c.cab).toBe(true);
      const placed = c.places!;
      const onPlaces = placed.flatMap((p) => p.tags);
      for (const k of mine) expect(onPlaces, `${c.cab}: ${k.name} ${k.tag}`).toContain(k.tag);
      for (const p of placed) {
        expect(Number.isInteger(p.pic) && p.pic < c.pics!.length, `${c.cab}: ${p.name}`).toBe(true);
        const [x, y] = p.at;
        expect(Number.isInteger(x) && Number.isInteger(y), p.name).toBe(true);
        expect(x >= 0 && x <= 2 * 340 && y >= 0 && y <= 2 * 300, p.name).toBe(true);
        expect(x <= PIC_W && y <= PIC_H, p.name).toBe(true);
      }
      const groups = stepGroups(v.plan.steps, v.plan.info, say(L));
      expect(c.steps.length).toBe(groups.length);
      groups.forEach((g, n) => {
        for (const k of mine) if (g.pieces.includes(k.name)) expect(c.steps[n].tags, `${c.cab}: ${c.steps[n].title}`).toContain(k.tag);
      });
      const inSteps = new Set(groups.flatMap((g) => g.pieces));
      const unnamed = mine.filter((k) => !inSteps.has(k.name)).map((k) => k.name);
      // Computed for the report, not asserted: the pieces that no step names.
      console.info(`UNNAMED ${c.cab}: ${JSON.stringify(unnamed)}`);
    });
  });

  it("maps every label of a filler's pieces to that filler's card and its own part's name", () => {
    for (const k of copies) expect(tags.get(k.tag), k.tag).toEqual({ cab: k.filler, name: k.part });
  });

  it("has no card for a filler with a copy that is not on the sheet, as a cabinet with an unmatched piece has none", () => {
    const { input: short } = nestVoids(base, 0);
    expect(phoneBook(short).book.cabinets.map((c) => c.cab)).toEqual(["Void filler 2"]);
  });
});

describe("a corner upper with three turntables", () => {
  const base = withFillers([corner], { inside: ["turntable", "turntable", "turntable"] });
  const { input, copies } = nestVoids(base);
  const decks = copies.filter(c => /^Void (bottom|top|shelf)/.test(c.part));

  it("shows every deck and turntable label without stacking labels at the same point", () => {
    const [card] = phoneBook(input).book.cabinets;
    for (const group of [decks, copies.filter(c => c.part === "Void turntable")]) {
      const step = card.steps.find(s => s.tags.includes(group[0].tag))!;
      expect(step.tags).toEqual(group.map(c => c.tag));
      for (const tag of step.tags) expect(step.text).toContain(`(${tag})`);
      const marks = step.marks ?? [];
      expect(marks.flatMap(m => m[2].split(", "))).toEqual(step.tags);
      expect(new Set(marks.map(([x, y]) => [x, y].join())).size).toBe(marks.length);
    }
  });

  it("keeps the phone card and one checklist row per piece when the nest turns the decks 45 degrees", () => {
    const rotated = structuredClone(input);
    const sheet = rotated.nesting!.pieces[0].placements;
    // An independent projection of the deck corners onto the two walls.
    const v = voidFacts(base)[0];
    const pts = v.parts.find(p => p.name === "Void bottom")!.mesh.positions;
    const spans = [1, -1].map(sign => {
      const axis = pts.map(([x, y]) => (x + sign * y) / Math.SQRT2);
      return Math.max(...axis) - Math.min(...axis);
    });
    const placed = sheet.filter(p => decks.some(d => d.tag === p.tag));
    expect(placed).toHaveLength(4);
    for (const p of placed) p.size = [p.size[2], spans[0], spans[1]];
    const rows = checklistSections(rotated).find(s => s.heading.startsWith(v.name))!.rows;
    expect(rows).toHaveLength(copies.length);
    for (const d of decks) expect(rows.find(r => r.part === d.name)?.tag).toBe(d.tag);
    expect(phoneBook(rotated).tags.size).toBe(copies.length);
    placed[0].size[1] += 0.002;
    expect(phoneBook(rotated).book.cabinets).toHaveLength(0);
  });
});
