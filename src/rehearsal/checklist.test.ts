import { expect, it } from "vitest";
import { readPdf } from "../cutlist/pdf";
import type { StockPiece } from "../kernel/types";
import { checklist } from "./checklist";
import { navigation } from "./navigation";
import type { Finding } from "./review";

const job = { title: "Kitchen", now: new Date("2026-12-19T10:00:00Z"), layout: "Layout  abc123", total: 1, filter: "" };
const item = { kind: "Fit", item: "Left side #9", text: "Check pilot depth.", tag: "9" };
const stock = { kind: "sheet", index: 17, placements: [{ tag: "9" }] } as StockPiece;
const nav = navigation([{ tag: "9", title: "Side", group: "Bases", detail: [], ids: [1] }], [stock], [stock]);
const group = (rows: Finding[]) => new Map([["Fit", rows]]);

it("uses the assembly's displayed step and actual sheet on the full print", () => {
  const { text } = readPdf(checklist(job, group([item]), nav));
  expect(text).toHaveLength(1);
  expect(text[0]).toEqual(
    expect.arrayContaining(["Kitchen", "WHOLE JOB    /    1 of 1 items", "S17   /   Step 1", item.item, item.text, "Layout  abc123", "2026-12-19 10:00 UTC"]),
  );
});
it("repeats scope and common instructions on every page, without duplicating or losing parts", () => {
  const rows = Array.from({ length: 103 }, (_, i) => ({ ...item, item: "Side " + i }));
  const { pages, text } = readPdf(checklist({ ...job, total: 119, filter: "side" }, group(rows), nav));
  expect(pages).toBeGreaterThan(3);
  for (const page of text) {
    expect(page).toContain("FILTERED    /    103 of 119 items");
    expect(page).toContain("16 left off this print    /    Filter    side");
    expect(page.filter((line) => line === item.text)).toHaveLength(1);
    expect(page.some((line) => line.startsWith("Side "))).toBe(true);
  }
  expect(text.flat().filter((line) => line.startsWith("Side "))).toEqual(rows.map((r) => r.item));
});
it("keeps long labels and individual warnings and avoids ambiguous references", () => {
  const a = { ...item, item: "B".repeat(250) + "#9" };
  const b = { ...item, text: "Check opposite face." };
  const dup = navigation([], [stock, stock], [stock]);
  const { text } = readPdf(checklist({ ...job, total: 2 }, group([a, b]), dup));
  const all = text.flat().join("");
  expect(all).toContain(a.item);
  expect(all).toContain(a.text);
  expect(all).toContain(b.text);
  expect(all).not.toContain("S17");
});
it("refuses a blank print or a finding that would run off the page", () => {
  expect(() => checklist(job, group([]), nav)).toThrow("show all");
  expect(() => checklist(job, group([{ ...item, text: "a ".repeat(4500) }]), nav)).toThrow("too long");
});
