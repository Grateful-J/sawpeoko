import { expect, it } from "vitest";
import type { StockPiece } from "../kernel/types";
import type { Step } from "./review";
import { containsWords, navigation } from "./navigation";

const step: Step = { group: "Bases", title: "Side #12", tag: "12", cabinet: "A #23", cabinetId: 2, ids: [1], detail: [] };
const other = { ...step, tag: "34", cabinetId: 3 };
const board = (tag: string, index: number, saw = false) => ({ index, kind: "sheet", placements: [{ tag }], saw }) as StockPiece;
const first = board("12", 14, true),
  second = board("34", 21);
const f = { kind: "Fit", item: "A #23", text: "Check" };

it("links by stable cabinet and tag even when the router skips a sheet and names repeat", () => {
  const nav = navigation([step, other], [first, second], [second]);
  expect(nav.target({ ...f, cabinetId: 3 })).toBe(1);
  expect(nav.target({ ...f, tag: "12" })).toBe(0);
  expect(nav.target(f)).toBe(-1);
  expect(nav.sheet("12")).toBeUndefined();
  expect(nav.stock("12")).toBe("S14 · Saw");
  expect(nav.stock("34")).toBe("S21");
  expect(nav.sheet("34")).toEqual({ index: 0, number: 21, tag: "34" });
});
it("never links a missing, ambiguous or replaced part to a different sheet", () => {
  const nav = navigation([step], [first, board("12", 17), second], [board("34", 21)]);
  expect(nav.target({ ...f, tag: "12" })).toBe(-1);
  expect(nav.stock("12")).toBeUndefined();
  for (const tag of ["34", "12", "99"]) expect(nav.sheet(tag)).toBeUndefined();
  expect(navigation([other, other], [second], [second]).target({ ...f, tag: "34" })).toBe(-1);
});
it("finds checks and steps by multiple words in any order", () => {
  const label = "C1 · Drawer 2 sub-front #110b";
  expect(containsWords(label, "  #110B c1 ")).toBe(true);
  expect(containsWords(label, "c1 #110a")).toBe(false);
});
