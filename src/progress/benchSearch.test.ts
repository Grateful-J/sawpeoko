import { expect, it } from "vitest";
import type { Row } from "./bench";
import { benchIndex } from "./benchSearch";

function row(name: string, tag: string, label?: string) {
  return { name, parts: [{ tag, label }], hardwareText: "runner 123", saved: { note: "Rack B" } } as Row;
}

const ladder = row("Base frame C1 to C2", "110", "B3");
const cab = row("C1 · Drawer", "110a", "S27");
const missing = row("C10 · Drawer", "11");
const find = benchIndex([ladder, cab, missing]);

it("ranks the cabinet before the ladder without confusing C1 and C10", () => {
  expect(find("c1").map((h) => h.row)).toEqual([cab, ladder]);
  for (const q of ["", "Rack b", "123", "Frame", "Drawer"]) expect(find(q).length).toBe(q === "Frame" ? 1 : q === "Drawer" ? 2 : 3);
});

it("requires the complete tag and any specified sheet or board", () => {
  for (const q of ["#110A", "s27 #110a", " S27#110a "]) expect(find(q)).toEqual([{ row: cab, part: cab.parts[0] }]);
  expect(find("B3 #110")).toEqual([{ row: ladder, part: ladder.parts[0] }]);
  for (const q of ["#1", "#110aa", "S2 #110a", "B27 #110a", "S3 #110", "S1 #11"]) expect(find(q)).toEqual([]);
  expect(find("#11")[0].part?.label).toBeUndefined();
});

it("does not select a piece when the tag is ambiguous", () => {
  const ambiguous = benchIndex([cab, row("Other", "110A", "S8")]);
  expect(ambiguous("#110a")).toEqual([]);
  expect(ambiguous("S27 #110a")).toEqual([]);
});
