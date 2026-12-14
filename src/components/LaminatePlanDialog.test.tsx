import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pieceItem } from "../../plugins/cabinet-generator/laminate.js";
import { bookshelf, row } from "../cutlist/fixture";
import type { LaminateStock } from "../cutlist/laminate";
import { defaultShopPrefs } from "../cutlist/shopping";
import type { CutList } from "../kernel/types";
import { LaminatePlanDialog } from "./LaminatePlanDialog";
import { ShoppingSection } from "./ShoppingSection";

afterEach(cleanup);
const IN = 0.0254;
const BLUE = { name: "Test blue", thickness: 0.0009 };
const stock: LaminateStock = { name: "Test blue", width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, kerf: 0.125 * IN };
const list: CutList = { ...bookshelf(), rows: [row("Door", 5, [18, 595, 1509], { sheet: true, bom: [pieceItem(BLUE, "door face", 59.4375 * IN, 23.4375 * IN, 2)] })] };
const open = (more: Partial<Parameters<typeof LaminatePlanDialog>[0]> = {}) => {
  const onSave = vi.fn<(pdf: Uint8Array) => void>();
  const p = { list, stock, countLeftOut: true, ownerOf: () => null, title: "Kitchen", units: "sixteenth" as const, metric: false, blocked: null, onClose: vi.fn(), ...more, onSave };
  render(<LaminatePlanDialog {...p} />);
  return p;
};

describe("the laminate cut plan", () => {
  it("draws every sheet, lists every size, and saves a PDF", () => {
    const p = open();
    expect(screen.getByRole("heading", { name: "Test blue, 0.9 mm: 3 sheets, 4 x 10 ft" })).toBeTruthy();
    const drawings = screen.getAllByRole("img");
    expect(drawings.map((d) => d.querySelectorAll(".part").length)).toEqual([4, 4, 2]);
    expect(screen.getByRole("row", { name: /^1 door face 59 15\/16 in x 23 15\/16 in 59 7\/16 in x 23 7\/16 in 10/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save as PDF" }));
    expect(new TextDecoder("latin1").decode(p.onSave.mock.calls[0][0].slice(0, 8))).toBe("%PDF-1.4");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(p.onClose).toHaveBeenCalled();
  });

  it("saves nothing while the model is ahead of it, or with nothing to cut", () => {
    open({ blocked: "The model has changed." });
    expect((screen.getByRole("button", { name: "Save as PDF" }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    open({ list: bookshelf() });
    expect(screen.getByText("No part takes laminate from sheets.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save as PDF" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the shopping list's laminate", () => {
  const show = (l: CutList, laminate: LaminateStock | null) => {
    const onLaminatePlan = vi.fn();
    render(<ShoppingSection list={l} nesting={null} prefs={defaultShopPrefs("USD")} onPrefs={vi.fn()} laminate={{ laminate, metric: false }} onLaminatePlan={onLaminatePlan} />);
    return onLaminatePlan;
  };
  it("is a count of sheets with its spares and a button to the plan", () => {
    const plan = show(list, stock);
    const cat = document.querySelector('[data-category="laminate"]')!;
    expect(cat.querySelector('[data-testid="shop-qty"]')!.textContent).toBe("Needs 3 sheets · buy 4 sheets (10% over; 3 sheets without)");
    // Its pieces are pieces, not sheets.
    expect(cat.textContent).toContain("Pieces: 10 × door face");
    fireEvent.click(screen.getByRole("button", { name: "Laminate cut plan" }));
    expect(plan).toHaveBeenCalled();
  });
  it("is not there without laminate, and says why when it cannot be counted", () => {
    show(bookshelf(), stock);
    expect(document.querySelector('[data-category="laminate"]')).toBeNull();
    cleanup();
    show(list, null);
    expect(screen.getByTestId("shop-laminate-problem").textContent).toMatch(/its sheets are not known/);
    expect(screen.queryByRole("button", { name: "Laminate cut plan" })).toBeNull();
  });
});
