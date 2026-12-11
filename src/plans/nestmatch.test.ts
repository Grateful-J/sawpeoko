import { describe, expect, it } from "vitest";
import type { Placement, StockPiece } from "../kernel/types";
import { labelsOf, matchPieces, nestPieces, partLabels, type NestPiece } from "./nestmatch";
import type { ReviewInput } from "../review/packet";
import { placement } from "./sample.testkit";

/** A nest piece for a placement, on sheet S1 (the owner is not used by the matching). */
const piece = (p: Placement): NestPiece => ({ p, sheet: "S1", owner: null });
const copies = (n: number, names?: string[]) => Array.from({ length: n }, (_, i) => ({ name: names?.[i] }));
const at = (row: number, copy: number) => ({ row, copy });

describe("matchPieces: the kernel names a placement by its part", () => {
  it("four shelves 'Shelf 1'..'Shelf 4' take the one row's pieces 1..4: tags 28a..28d", () => {
    const parts = [{ name: "Shelf", copies: copies(4, ["Shelf 1", "Shelf 2", "Shelf 3", "Shelf 4"]) }];
    // The row's pieces in the nest's own order (not copy order), so the matching has to sort them.
    // Copy 4 first, then 3, 2, 1: the piece numbers say which copy each is.
    const placed = [4, 3, 2, 1].map((copy, i) => piece(placement(`28${"abcd"[copy - 1]}`, "Shelf", 900 + i, undefined, at(27, copy))));
    const { copies: got, leftover } = matchPieces(parts, placed);
    expect(leftover).toEqual([]);
    expect(got[0].map((pieces) => pieces.map((q) => q.p.tag))).toEqual([["28a"], ["28b"], ["28c"], ["28d"]]);
    expect(partLabels(parts, placed)).toEqual(["28a, 28b, 28c, 28d"]);
  });

  it("four 'Drawer side' parts each take their own row, in plan order, so their letters and tags stay apart", () => {
    // B: two copies (row 10), C: two copies (row 11), G: one copy (row 12), H: one copy (row 13).
    const parts = [
      { name: "Drawer side", copies: copies(2) },
      { name: "Drawer side", copies: copies(2) },
      { name: "Drawer side", copies: copies(1) },
      { name: "Drawer side", copies: copies(1) },
    ];
    const placed = [
      piece(placement("14a", "Drawer side", 1, undefined, at(13, 1))),
      piece(placement("11b", "Drawer side", 2, undefined, at(10, 2))),
      piece(placement("12b", "Drawer side", 3, undefined, at(11, 2))),
      piece(placement("13a", "Drawer side", 4, undefined, at(12, 1))),
      piece(placement("11a", "Drawer side", 5, undefined, at(10, 1))),
      piece(placement("12a", "Drawer side", 6, undefined, at(11, 1))),
    ];
    const { copies: got, leftover } = matchPieces(parts, placed);
    expect(leftover).toEqual([]);
    expect(got.map((part) => part.map((pieces) => pieces.map((q) => q.p.tag)))).toEqual([[["11a"], ["11b"]], [["12a"], ["12b"]], [["13a"]], [["14a"]]]);
    expect(partLabels(parts, placed)).toEqual(["11a, 11b", "12a, 12b", "13a", "14a"]);
  });

  it("a glue-up's strips are one copy: its tags list every strip in strip order", () => {
    const strip = (n: number) => ({ n, of: 2 });
    const parts = [{ name: "Top", copies: copies(1) }];
    const placed = [piece({ ...placement("12a2", "Top", 1, undefined, at(0, 1)), strip: strip(2) } as Placement), piece({ ...placement("12a", "Top", 2, undefined, at(0, 1)), strip: strip(1) } as Placement)];
    expect(partLabels(parts, placed)).toEqual(["12a, 12a2"]);
    expect(labelsOf(matchPieces(parts, placed).copies[0][0])).toBe("12a, 12a2");
  });

  it("a copy the nest does not place has no piece; a placement no part names is left over", () => {
    const parts = [{ name: "Side", copies: copies(2) }];
    const extra = piece(placement("9a", "Something else", 3, undefined, at(5, 1)));
    const placed = [piece(placement("7a", "Side", 1, undefined, at(0, 1))), extra];
    const m = matchPieces(parts, placed);
    expect(m.copies[0].map((pieces) => pieces.map((q) => q.p.tag))).toEqual([["7a"], []]);
    expect(m.leftover).toEqual([extra]);
    expect(partLabels(parts, placed)).toEqual(["7a"]);
    expect(partLabels([{ name: "Side", copies: copies(1) }], [])).toEqual(["-"]);
  });
});

describe("nestPieces: each placement with the owner the model says", () => {
  it("a placement whose solid no model object holds is an orphan", () => {
    const input = { nodes: [], objects: [], nesting: { pieces: [{ index: 1, kind: "board", placements: [placement("1a", "Loose", 77)] } as unknown as StockPiece] } } as unknown as ReviewInput;
    const { byOwner, orphans } = nestPieces(input);
    expect(byOwner.size).toBe(0);
    expect(orphans.map((q) => [q.p.tag, q.sheet])).toEqual([["1a", "B1"]]);
  });
});
