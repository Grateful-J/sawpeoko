import { describe, expect, it } from "vitest";
import { assembly, byLabel } from "./assembly";
import { assemblyPages, idsOf, partCols, partRows } from "./assemblyPages";
import { checklistPages, checklistSections } from "./checklist";
import { factsOf } from "./facts";
import { matchPieces, nestPieces } from "./nestmatch";
import { lKitchen, nestedKitchen } from "./sample.testkit";
import type { Page, Shape } from "./shapes";
import { lengths } from "./units";

const NOW = new Date(2026, 11, 3);
const words = (pages: Page[]) => pages.flatMap((p) => p.shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text").map((s) => s.s));

describe("one name for a part on every paper: its nest label, the number on its sticker", () => {
  const input = nestedKitchen();
  const f = factsOf(input);
  const L = lengths(input);
  const placed = nestPieces(input).byOwner;
  const piecesOf = (id: number, a: ReturnType<typeof assembly>, by = placed) => matchPieces(a.parts, by.get(id) ?? []).copies;

  it("is the parts table's first column; with no nesting the front view's letter is", () => {
    const rest = ["Part", "Qty", "Cut size, T × W × L (in)", "Material"];
    expect(partCols(L, 400, true).map((c) => c.head)).toEqual(["Label", ...rest]);
    expect(partCols(L, 400).map((c) => c.head)).toEqual(["", ...rest]);
    expect(partCols(L, 400, true).reduce((n, c) => n + c.w, 0)).toBe(400);
  });

  it("without a nesting, every part goes by its letter", () => {
    const plain = lKitchen();
    for (const fact of factsOf(plain).facts) {
      const a = assembly(fact);
      const rows = partRows(a, L);
      expect(rows).toEqual(a.parts.map((p, i) => [p.letter, p.copies.length > 1 || p.copies[0].name !== p.name ? `${p.name} (${p.copies.map((c) => c.name).join(", ")})` : p.name, String(p.copies.length), rows[i][3], p.material]));
    }
  });

  it("with a nesting, a part's labels are its copies' tags in copy order, as the checklist's rows have them", () => {
    const sections = checklistSections(input, f, undefined, L);
    for (const fact of f.facts) {
      const a = assembly(fact);
      const checklist = sections.find((s) => s.heading.startsWith(`${fact.title} — `))!.rows;
      const tag = (p: (typeof a.parts)[number], name: string) => { const t = checklist.find((r) => r.part === name && r.letter === p.letter)!.tag; return t === "-" ? p.letter : t; };
      const want = a.parts.map((p) => p.copies.map((c) => tag(p, c.name)));
      const ids = idsOf(a.parts, piecesOf(fact.id, a));
      expect(ids).toEqual(want);
      expect(partRows(a, L, ids).map((r) => r[0])).toEqual(want.map((t) => [...new Set(t)].join(", ")));
    }
  });

  it("a part the nest does not place keeps its letter: there is no sticker to match", () => {
    const blind = f.facts.find((x) => x.name === "Blind base 1")!;
    const without = { ...input, nesting: { ...input.nesting!, pieces: input.nesting!.pieces.map((p) => ({ ...p, placements: p.placements.filter((q) => q.name !== "Door") })) } };
    const a = assembly(blind);
    const at = a.parts.findIndex((p) => p.name === "Door");
    expect(idsOf(a.parts, piecesOf(blind.id, a, nestPieces(without).byOwner))[at]).toEqual([a.parts[at].letter]);
  });

  it("the front view, the parts table and the steps all say the label, and no letter is left beside it", () => {
    for (const fact of [...f.facts].sort(byLabel)) {
      const a = assembly(fact);
      const pieces = piecesOf(fact.id, a);
      const ids = idsOf(a.parts, pieces).flat();
      const pages = assemblyPages(a, "run A, Wall 1", "Kitchen", NOW, L, pieces);
      const said = words(pages);
      expect(said).toContain("Label");
      const badges = pages.slice(1).flatMap((p) => p.shapes).flatMap((s) => (s.tag?.startsWith("id:") ? [s.tag.slice(3)] : []));
      expect(badges.length).toBeGreaterThan(3);
      const whole = /^(Drawer|Tray|Bin)/;
      for (const b of badges) expect(ids.includes(b) || whole.test(b), b).toBe(true);
      for (const p of a.parts) if (!ids.includes(p.letter)) expect(said, p.name).not.toContain(p.letter);
    }
  });

  it("the checklist drops its letters once there are labels", () => {
    expect(words(checklistPages(input))).not.toContain("Letter");
    expect(words(checklistPages(lKitchen()))).toContain("Letter");
  });
});
