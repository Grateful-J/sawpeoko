import { describe, expect, it } from "vitest";
import { assembly, byLabel } from "./assembly";
import { assemblyPages, partCols, partRows } from "./assemblyPages";
import { checklistSections, nestTags } from "./checklist";
import { factsOf } from "./facts";
import { nestedKitchen, lKitchen } from "./sample.testkit";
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
    const f = factsOf(input);
    const L = lengths(input);
    for (const fact of f.facts) {
      const a = assembly(fact);
      const rows = partRows(a, L);
      expect(rows.map((r) => r[5])).toEqual(a.parts.map(() => "-"));
      expect(rows.map((r) => r.slice(0, 5))).toEqual(a.parts.map((p) => [p.letter, p.copies.length > 1 || p.copies[0].name !== p.name ? `${p.name} (${p.copies.map((c) => c.name).join(", ")})` : p.name, String(p.copies.length), rows[a.parts.indexOf(p)][3], p.material]));
    }
  });

  it("with a nesting, a part's label lists the tags of its copies in the order of the parts table", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const L = lengths(input);
    const tags = nestTags(input);
    const sec = checklistSections(input, f, undefined, L);
    for (const fact of f.facts) {
      const a = assembly(fact);
      const rows = partRows(a, L, tags.get(fact.id));
      // The checklist's own rows for these copies: the same tags, copy by copy.
      const fromChecklist = sec.find((s) => s.heading.startsWith(`${fact.title} — `))!.rows;
      const expected = a.parts.map((p) => p.copies.map((c) => fromChecklist.find((r) => r.part === c.name && r.letter === p.letter)?.tag ?? "-").join(", "));
      expect(rows.map((r) => r[5])).toEqual(expected);
      expect(rows.some((r) => r[5] !== "-")).toBe(true);
    }
  });

  it("a copy the nest does not place is -", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const L = lengths(input);
    const pieces = input.nesting!.pieces.map((p) => ({ ...p, placements: p.placements.filter((q) => q.name !== "Door") }));
    const without = { ...input, nesting: { ...input.nesting!, pieces } };
    const a1 = f.facts.find((x) => x.name === "Blind base 1")!;
    const rows = partRows(assembly(a1), L, nestTags(without).get(a1.id));
    expect(rows.find((r) => r[1] === "Door")![5]).toBe("-");
  });

  it("the sheet pages with a nesting carry the labels as text", () => {
    const input = nestedKitchen();
    const f = factsOf(input);
    const L = lengths(input);
    const tags = nestTags(input);
    const a1 = [...f.facts].sort(byLabel)[0];
    const text = assemblyPages(assembly(a1), "run A, Wall 1", "Kitchen", NOW, L, tags.get(a1.id))[0].shapes.filter((s) => s.k === "text").map((s) => (s.k === "text" ? s.s : ""));
    expect(text).toContain("Labels");
    expect(text).toContain("1");
  });
});
