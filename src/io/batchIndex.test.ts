import { expect, it } from "vitest";
import type { Nesting } from "../kernel/types";
import { batchIndex } from "./batchIndex";
import type { JobFile } from "./jobFolder";

const id = "abcdef12-3444-4123-8333-abcdef123456";
const files: JobFile[] = [
  { kind: "sheet", name: "05 Base.c2d", bytes: new Uint8Array([0, 255]) },
  { kind: "runSheet", name: "", bytes: new Uint8Array() },
];
const layout = () => ({
  pieces: [
    { index: 5, kind: "sheet", stock: "Birch", placements: [{ tag: "3a", name: "Left", item: { node: 1 } }, { tag: "3b", name: "Right", item: { node: 2 } }] },
    { index: 6, kind: "sheet", stock: "Birch", saw: true, placements: [{ tag: "4", name: "Tall\nside", item: { node: 1 } }] },
    { index: 7, kind: "board", stock: "Oak", placements: [{ tag: "5a", name: "Slab", strip: { n: 1, of: 2 }, item: { object: 3 } }] },
  ],
  unplaced: [{ tag: "8" }],
}) as unknown as Nesting;
const tracked = new Map([[5, { file: files[0].name }]]);

it("separates same-name cabinets and keeps track saw pieces and strips off the CNC file list", () => {
  const [index, manifest] = batchIndex(id, "Kitchen", layout(), files, tracked, (item) =>
    "node" in item ? { id: item.node * 10, name: "Base" } : null);
  const text = new TextDecoder().decode(index.bytes);
  expect(text).toContain("Base [N10]\n[ ] S5  #3a  Left\n[ ] S6  #4  Tall side");
  expect(text).toContain("Base [N20]\n[ ] S5  #3b  Right");
  expect(text).toContain("Loose parts\n[ ] B7  #5a  Slab, strip 1 of 2");
  expect(text).toContain("1 unplaced");
  const data = JSON.parse(new TextDecoder().decode(manifest.bytes));
  expect(data.sheets).toMatchObject([
    { no: 5, path: "CNC/05 Base.c2d", parts: [{ tag: "3a", cabinet: { id: 10 } }, { tag: "3b", cabinet: { id: 20 } }] },
    { no: 6, method: "Track saw", path: null, sha256: null },
    { no: 7, method: "Hand", path: null, sha256: null },
  ]);
});

it("refuses an ambiguous tag, sheet number or file mapping", () => {
  const make = (n: Nesting, f = files) => batchIndex(id, "Kitchen", n, f, tracked, () => null);
  const n = layout();
  expect(() => make(n, files.slice(1))).toThrow(/match/);
  expect(() => make(n, [...files, files[0]])).toThrow(/match/);
  expect(() => make(n, [{ ...files[0], name: "06.c2d" }])).toThrow(/match/);
  n.pieces[0].placements[1].tag = "3a";
  expect(() => make(n)).toThrow(/match/);
  const m = layout();
  m.pieces[2].index = 6;
  expect(() => make(m)).toThrow(/match/);
});
