import { describe, expect, it } from "vitest";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { readPdf } from "../cutlist/pdf";
import { base, kitchen, room12x10, run } from "../review/kitchen.testkit";
import type { ReviewInput } from "../review/packet";
import { assembly } from "./assembly";
import { partLetters } from "./assembly";
import { checklistPages, checklistSections, ordinal } from "./checklist";
import { factsOf } from "./facts";
import { pagesToPdf } from "./pdf";
import type { Page, Shape } from "./shapes";
import { lKitchen } from "./sample.testkit";
import { installPlan } from "./walls";

/** A placement of one copy of a part, for a nesting fixture (the fields the checklist reads). */
const placement = (tag: string, name: string, object: number, size: [number, number, number] = [0.019, 0.1, 0.5]) =>
  ({ row: 0, copy: 0, tag, name, item: { object }, x: 0, y: 0, dx: 0, dy: 0, turned: false, grain: "length", size }) as unknown as Placement;
const piece = (index: number, kind: "sheet" | "board", placements: Placement[]) => ({ index, seq: index, count: 1, group: 0, stock: "4 x 4 sheet", kind, material: "Birch", placements }) as unknown as StockPiece;
const nestingOf = (pieces: StockPiece[]) => ({ pieces, unplaced: [], totals: { sheets: 0, boards: 0, parts_in: 0, placed: 0, unplaced: 0, parts_area: 0, stock_area: 0, efficiency: 0, groups: [], by_nominal: [] } }) as unknown as Nesting;
const frameNode = { id: 50, kind: "group" as const, name: "Base frame 1", label: "Base frame 1", definition: null, parent: null, tag: null, visible: true, xform: IDENTITY };

/** The L kitchen with every copy of every cabinet's plan placed (two sheets and a board), a base frame with two
 * sides, and one solid nobody holds (other parts). */
function nestedKitchen(): ReviewInput {
  const input = lKitchen();
  const f = factsOf(input);
  const objects: { id: number; parent: number | null }[] = [];
  const sheet: Placement[] = [];
  const board: Placement[] = [];
  let tag = 0;
  let id = 10000;
  for (const fact of f.facts)
    for (const part of fact.plan && !fact.plan.error ? fact.plan.parts : [])
      for (const c of part.copies) {
        objects.push({ id: id, parent: fact.id });
        tag++;
        (tag % 2 ? sheet : board).push(placement(String(tag), c.name ?? part.name, id, part.blank));
        id++;
      }
  objects.push({ id: 20000, parent: 50 }, { id: 20001, parent: 50 }, { id: 30000, parent: null });
  const frame = [placement("F1", "Frame side", 20000), placement("F2", "Frame side", 20001)];
  const nesting = nestingOf([piece(1, "sheet", sheet), piece(2, "board", board), piece(3, "board", [...frame, placement("X1", "Loose strip", 30000, [0.019, 0.05, 0.3])])]);
  return { ...input, nodes: [...input.nodes, frameNode], objects, nesting };
}

const texts = (pages: Page[]) => pages.flatMap((p) => p.shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text").map((s) => s.s));
const pdfText = (pages: Page[]) => readPdf(pagesToPdf("Kitchen", pages)).text.flat().join(" ");

describe("the order of the sections", () => {
  const input = nestedKitchen();
  const f = factsOf(input);
  const plan = installPlan(input, f);
  const sections = checklistSections(input, f, plan);

  it("base frames first, then the cabinets wall by wall, left to right, then other parts", () => {
    expect(sections.map((s) => s.heading)).toEqual([
      "Base frame 1 — put in first",
      "A1 · Blind base 1 — Wall 1, run A, 1st from the left, 0 in from the wall's left end",
      "C1 · Wall 5 — Wall 1, run C, 1st from the left, 0 in from the wall's left end",
      "C2 · Wall 6 — Wall 1, run C, 2nd from the left, 30 in from the wall's left end",
      "A2 · Base 2 — Wall 1, run A, 2nd from the left, 42 in from the wall's left end",
      "A3 · Drawer base 3 — Wall 1, run A, 3rd from the left, 66 in from the wall's left end",
      "B1 · Corner base 4 — Wall 2, run B, 1st from the left, 69 3/4 in from the wall's left end",
      "Other parts — not in a cabinet or a base frame",
    ]);
  });

  it("the cabinet sections follow the install plan's walls and their cabinets' left edges", () => {
    const cabs = plan.walls.flatMap((w) => [...w.cabinets].sort((a, b) => a.x0 - b.x0)).map((c) => c.fact.title);
    expect(sections.slice(1, -1).map((s) => s.heading.split(" — ")[0])).toEqual(cabs);
  });

  it("puts a cabinet on no run last, with the header that says to put it on a run", () => {
    const rm = room12x10();
    const A = run("A", 0, 0, 120);
    rm.runs = [A];
    const loose = kitchen(rm, [{ sizes: base({ name: "Base 1" }), run: A, t: 0 }, { sizes: base({ name: "Base 9" }), run: A, t: 0, world: { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [3, 3, 0] } }]);
    const s = checklistSections(loose);
    expect(s.map((x) => x.heading)).toEqual(["A1 · Base 1 — Wall 1, run A, 1st from the left, 24 in from the wall's left end", "Base 9 — on no run: put it on a run to place it"]);
    expect(s[1].rows.length).toBeGreaterThan(0);
  });
});

describe("the rows", () => {
  const input = nestedKitchen();
  const f = factsOf(input);
  const sections = checklistSections(input, f);

  it("one row per copy: a cabinet's rows are its planner's copies, and the sheet and label come from the nest", () => {
    for (const fact of f.facts) {
      const sec = sections.find((s) => s.heading.startsWith(`${fact.title} — `))!;
      const copies = (fact.plan?.parts ?? []).reduce((n, p) => n + p.copies.length, 0);
      expect(sec.rows).toHaveLength(copies);
      expect(sec.rows.every((r) => r.tag !== "-" && /^[SB]\d+$/.test(r.sheet))).toBe(true);
    }
  });

  it("the letters are the assembly sheet's, copy for copy", () => {
    for (const fact of f.facts) {
      const parts = assembly(fact).parts;
      const sec = sections.find((s) => s.heading.startsWith(`${fact.title} — `))!;
      const want = parts.flatMap((p) => p.copies.map((c) => `${p.letter} ${c.name}`));
      expect(sec.rows.map((r) => `${r.letter} ${r.part}`).sort()).toEqual([...want].sort());
    }
  });

  it("partLetters is the sheet's letter for every part whose name is its own", () => {
    for (const fact of f.facts) {
      const parts = assembly(fact).parts;
      const m = partLetters(fact);
      for (const p of parts.filter((x) => parts.filter((y) => y.name === x.name).length === 1)) expect(m.get(p.name)).toBe(p.letter);
    }
  });

  it("the base frame's rows are its placements; the other part's has no letter", () => {
    expect(sections[0].rows.map((r) => [r.tag, r.part, r.sheet, r.letter])).toEqual([
      ["F1", "Frame side", "B3", "-"],
      ["F2", "Frame side", "B3", "-"],
    ]);
    expect(sections.at(-1)!.heading).toBe("Other parts — not in a cabinet or a base frame");
    expect(sections.at(-1)!.rows.map((r) => [r.tag, r.part, r.letter])).toEqual([["X1", "Loose strip", "-"]]);
  });

  it("a copy the nest has not placed keeps its row, labelled -", () => {
    const pieces = input.nesting!.pieces.map((p) => ({ ...p, placements: p.placements.filter((q) => q.name !== "Door") }));
    const s = checklistSections({ ...input, nesting: nestingOf(pieces) }, f);
    const a1 = s.find((x) => x.heading.startsWith("A1 · "))!;
    const doors = a1.rows.filter((r) => r.part === "Door");
    expect(doors).toHaveLength(1);
    expect(doors[0]).toMatchObject({ tag: "-", sheet: "-" });
  });

  it("with no nesting, every label and sheet reads -, and page 1 says to nest first", () => {
    const plain = lKitchen();
    const s = checklistSections(plain);
    expect(s.flatMap((x) => x.rows).every((r) => r.tag === "-" && r.sheet === "-")).toBe(true);
    const pages = checklistPages(plain);
    const all = pdfText(pages);
    expect(all).toContain("Nest the parts first to get their labels and sheets.");
    expect(all).not.toContain("S = sheet, B = board, as numbered in the nesting");
  });
});

describe("the page", () => {
  const input = nestedKitchen();
  const pages = checklistPages(input);

  it("page 1 has the count and the key; a row is a tick box and the cells", () => {
    const t = texts([pages[0]]);
    expect(t).toContain("80 pieces: tick each as it comes off the machine or the saw.");
    expect(t).toContain("S = sheet, B = board, as numbered in the nesting");
    expect(t).toContain("Base frame 1 — put in first");
    const boxes = pages.flatMap((p) => p.shapes.filter((s) => s.k === "rect"));
    expect(boxes).toHaveLength(80);
  });

  it("every page's title reads the document and Parts checklist", () => {
    for (const p of pages) expect(texts([p])).toContain("Kitchen · Parts checklist");
  });

  it("every section header is followed on its page by the table's head, never left alone at a page's foot", () => {
    for (const p of pages) {
      const shapes = p.shapes.filter((s): s is Extract<typeof s, { k: "text" }> => s.k === "text");
      shapes.forEach((s, i) => {
        if (s.size !== 9 || !s.bold || /^\d/.test(s.s)) return;
        expect([shapes[i + 1]?.s, shapes[i + 2]?.s]).toEqual(["", "Label"]);
      });
    }
  });
});

describe("a long section", () => {
  it("continues on the next page with its header repeated and (continued)", () => {
    const objects = Array.from({ length: 150 }, (_, i) => ({ id: 20000 + i, parent: 50 }));
    const frame = Array.from({ length: 150 }, (_, i) => placement(`F${i + 1}`, "Frame side", 20000 + i));
    // No cabinets in the model: the frame's 150 sides are the whole checklist.
    const input = { ...lKitchen(), nodes: [frameNode], objects, nesting: nestingOf([piece(1, "board", frame)]) } as ReviewInput;
    expect(factsOf(input).facts).toEqual([]);
    const pages = checklistPages(input);
    expect(pages.length).toBeGreaterThan(2);
    expect(texts([pages[1]])).toContain("Base frame 1 — put in first (continued)");
    expect(texts([pages[1]])).toContain("Label");
    expect(texts([pages[0]]).join(" ")).not.toContain("(continued)");
  });
});

describe("ordinal", () => {
  it("reads 1st, 2nd, 3rd, 4th, and the teens as th", () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 14, 21, 22, 23, 101, 111, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "10th", "11th", "12th", "13th", "14th", "21st", "22nd", "23rd", "101st", "111th", "112th"]);
  });
});

describe("an empty document", () => {
  it("says there is nothing to tick", () => {
    const pages = checklistPages(kitchen(room12x10(), []));
    expect(pages).toHaveLength(1);
    expect(texts(pages)).toContain("There are no cabinets and no nested parts in this document, so there is nothing to tick.");
  });
});
