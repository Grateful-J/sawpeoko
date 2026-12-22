import { afterEach, expect, it, vi } from "vitest";
import type { NestPiece } from "../plans/nestmatch";
import type { ReviewInput } from "../review/packet";
import type { Finding } from "./review";
import { groupChecks, layoutNotes, readMarks, reviewScope } from "./reviewGroups";

const piece = (tag: string, id: number) => ({ p: { tag }, owner: { id, name: "Corner" } }) as NestPiece;
const finding = (tag: string, kind = "Manual fit") => ({ kind, item: "Shelf", text: "Verify", tag });
const warning = { kind: "Room", item: "warning", text: "Sill" };
const rows: Finding[] = [warning, { ...warning, item: "error" }, finding("a", "Joinery")];
const input = { title: "Room", nodes: [], roomStore: { sill: 1 }, nesting: { hash: "a" } } as unknown as ReviewInput;

afterEach(() => vi.unstubAllGlobals());

it("keeps each row under its actual owner, even with identical names", () => {
  const parts = [piece("a", 1), piece("b", 2), piece("c", 1)];
  const all = [finding("a"), finding("b"), finding("c"), finding("c", "Face mounting"), ...rows];
  const result = groupChecks(all, parts, "key");
  expect(result.map(g => g.rows.length)).toEqual([2, 1, 1, 1, 1, 1]);
  expect(result[0].rows).toEqual([all[0], all[2]]);
  expect(result.filter(g => g.mark).map(g => g.rows)).toEqual([[warning]]);
});

it("keeps missing, duplicate and ambiguous tags and error findings separate", () => {
  const all = ["a", "b", "b", "c", "d"].map(t => finding(t));
  const parts = [piece("a", 1), piece("b", 1), piece("b", 2), piece("c", 2)];
  expect(groupChecks(all, parts, "key")).toHaveLength(5);
  expect(groupChecks([finding("a", "Fit"), finding("b", "Fit")], [piece("a", 1), piece("b", 1)], "key")).toHaveLength(2);
});

it("starts over on a different layout, wall survey, room, cabinet position or finding", () => {
  const key = reviewScope(input, rows);
  for (const patch of [{ title: "Other" }, { nesting: { hash: "b" } }, { roomStore: { sill: 2 } }, { wallSurvey: {} }, { nodes: [{ id: 2 }] }]) {
    expect(reviewScope({ ...input, ...patch } as ReviewInput, rows)).not.toBe(key);
  }
  expect(reviewScope(input, rows.slice(1))).not.toBe(key);
});

it("remembers only explicit site marks and fails open for review if storage is unavailable", () => {
  const groups = groupChecks(rows, [], "key");
  const getItem = vi.fn(() => "true");
  vi.stubGlobal("localStorage", { getItem });
  expect(readMarks(groups).marks.size).toBe(0);
  getItem.mockReturnValue("reviewed");
  expect([...readMarks(groups).marks]).toEqual(["key.0"]);
  getItem.mockImplementation(() => { throw Error("blocked"); });
  expect(readMarks(groups)).toEqual({ marks: new Set(), temporary: true });
});

it("shows only bounded project notes on their original layout", () => {
  const record = { layout: "a", lines: ["Site check"] };
  expect(layoutNotes(record, "a")).toEqual(record.lines);
  expect(layoutNotes(record, "b")).toEqual([]);
  for (const lines of [[false], Array(33).fill("a"), ["a".repeat(361)], ["a\nforged"]])
    expect(layoutNotes({ ...record, lines }, "a")).toEqual([]);
});
