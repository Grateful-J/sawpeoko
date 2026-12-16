import { describe, expect, it } from "vitest";
import { assembly, byLabel } from "./assembly";
import { assemblyPages, partCols, partRows } from "./assemblyPages";
import { checklistSections } from "./checklist";
import { factsOf } from "./facts";
import { nestPieces, partLabels } from "./nestmatch";
import { lKitchen, nestedKitchen } from "./sample.testkit";
import { lengths } from "./units";

const NOW = new Date(2026, 11, 3);

describe("the assembly sheet's Labels column", () => {
  it("is the last column of the parts table, labelled Labels", () => {
    const input = lKitchen();
    const cols = partCols(lengths(input), 400);
    expect(cols.map((c) => c.head)).toEqual(["", "Part", "Qty", `Cut size, T × W × L (in)`, "Material", "Labels"]);
  });

  it("without a nesting, every part's label is -, and the other cells are the parts table's as before", () => {
    const input = lKitchen();
    const L = lengths(input);
    for (const fact of factsOf(input).facts) {
      const a = assembly(fact);
      const rows = partRows(a, L);
      expect(rows.map((r) => r[5])).toEqual(a.parts.map(() => "-"));
      expect(rows.map((r) => r.slice(0, 5))).toEqual(a.parts.map((p, i) => [p.letter, p.copies.length > 1 || p.copies[0].name !== p.name ? `${p.name} (${p.copies.map((c) => c.name).join(", ")})` : p.name, String(p.copies.length), rows[i][3], p.material]));
    }
  });

  it("with a nesting, a part's label lists its copies' tags in copy order, as the checklist's rows do", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const L = lengths(input);
    const placed = nestPieces(input).byOwner;
    const sections = checklistSections(input, f, undefined, L);
    for (const fact of f.facts) {
      const a = assembly(fact);
      const labels = partLabels(a.parts, placed.get(fact.id) ?? []);
      const checklist = sections.find((s) => s.heading.startsWith(`${fact.title} — `))!.rows;
      const expected = a.parts.map((p) => p.copies.map((c) => checklist.find((r) => r.part === c.name && r.letter === p.letter)!.tag).join(", "));
      expect(labels).toEqual(expected);
      expect(partRows(a, L, labels).map((r) => r[5])).toEqual(expected);
    }
  });

  it("a part the nest does not place is -", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const blind = f.facts.find((x) => x.name === "Blind base 1")!;
    const without = { ...input, nesting: { ...input.nesting!, pieces: input.nesting!.pieces.map((p) => ({ ...p, placements: p.placements.filter((q) => q.name !== "Door") })) } };
    const labels = partLabels(assembly(blind).parts, nestPieces(without).byOwner.get(blind.id) ?? []);
    expect(labels[assembly(blind).parts.findIndex((p) => p.name === "Door")]).toBe("-");
  });

  it("the sheet pages with a nesting carry the labels as text", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const L = lengths(input);
    const placed = nestPieces(input).byOwner;
    const first = [...f.facts].sort(byLabel)[0];
    const a = assembly(first);
    const text = assemblyPages(a, "run A, Wall 1", "Kitchen", NOW, L, partLabels(a.parts, placed.get(first.id) ?? []))[0].shapes.filter((s) => s.k === "text").map((s) => (s.k === "text" ? s.s : ""));
    expect(text).toContain("Labels");
    expect(text).toContain("1a");
  });
});
