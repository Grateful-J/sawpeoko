import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bookshelf, row } from "../cutlist/fixture";
import { defaultShopPrefs, withCount, type ShopPrefs } from "../cutlist/shopping";
import { readShopPrefs } from "../cutlist/shop-store";
import type { CutList } from "../kernel/types";
import ProjectHardware from "./ProjectHardware";

afterEach(cleanup);

const runner = "sku|563H5330B|pair";
const kit = "sku|4VLWCSC-1550DM-1|each";
const list = (): CutList => ({
  ...bookshelf(),
  rows: [
    row("Drawer", 20, [1, 2, 3], { bom: [
      { item: "Runner", sku: "563H5330B", qty: 1, unit: "pair" },
      { item: "Template", qty: 1, unit: "each", once: true },
      { item: "Band", qty: 2, unit: "m" },
    ] }),
    row("Front", 1, [1, 2, 3], { bom: [
      { item: "Value Line", sku: "4VLWCSC-1550DM-1", qty: 1, unit: "each" },
      { item: "Slim", sku: "4WCSC-1550DM-1", qty: 1, unit: "each" },
    ] }),
    row("Door", 32, [1, 2, 3], { included: false, bom: [{ item: "Pull (10-pack)", qty: 1, unit: "each" }] }),
  ],
});
const kernel = { cutList: vi.fn(async () => list()) };
function View({ initial = defaultShopPrefs(), save = (_p: ShopPrefs) => true }) {
  const [prefs, set] = useState<ShopPrefs>(initial);
  return <ProjectHardware revision={1} prefs={prefs} save={next => { set(next); return save(next); }} kernel={kernel} rounding="sixteenth" />;
}

describe("Project hardware", () => {
  it("compares full design needs by exact model and unit, rounding packs after subtracting inventory", async () => {
    render(<View initial={{ ...defaultShopPrefs(), packs: { [runner]: 5 } }} />);
    await screen.findByText("34 pieces + 20 pairs");
    expect(kernel.cutList).toHaveBeenCalledWith({ rounding: "sixteenth", visible_only: false });
    expect(screen.getByText("33 pieces + 2 pairs")).toBeTruthy();
    expect(screen.getByText("Buy 1 pack of 5 (5 pairs)")).toBeTruthy();
    expect(screen.getByText("4 × 10-pack")).toBeTruthy();
    expect(screen.queryByText("Template")).toBeNull();
    expect(screen.queryByText("Band")).toBeNull();
    fireEvent.click(screen.getByText("To buy · 3"));
    expect(screen.queryByText("4VLWCSC-1550DM-1")).toBeNull();
    expect(screen.getByText("4WCSC-1550DM-1")).toBeTruthy();
    expect(screen.getByText("No model number")).toBeTruthy();
  });

  it("keeps the counts on the device, verifies even zero, and clears a check on a count change", async () => {
    const save = vi.fn((_p: ShopPrefs) => true);
    render(<View initial={{ ...defaultShopPrefs(), onHand: {}, countLeftOut: false }} save={save} />);
    fireEvent.click(await screen.findByText("Use order (1)"));
    expect(save.mock.lastCall![0].onHand).toEqual({ [kit]: 1 });
    expect(screen.queryByText("Pull (10-pack)")).toBeNull();
    expect(screen.getByText(/excluded cut list rows omitted/)).toBeTruthy();
    const check = screen.getByLabelText("Confirm model and count · 563H5330B");
    fireEvent.click(check);
    expect(readShopPrefs(save.mock.lastCall![0], null).verified).toEqual({ [runner]: 0 });
    const input = screen.getByLabelText("On hand · 563H5330B");
    for (const value of ["1.5", "-1", "1e3", "99999999", "3a"]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
      expect(screen.getByRole("alert").textContent).toMatch(/whole units/);
    }
    expect(save).toHaveBeenCalledTimes(2);
    fireEvent.change(input, { target: { value: "21" } });
    fireEvent.blur(input);
    expect(screen.getByText("1 pair spare")).toBeTruthy();
    expect((check as HTMLInputElement).checked).toBe(false);
    fireEvent.click(check);
    const saved = readShopPrefs(save.mock.lastCall![0], null);
    expect(saved.verified).toEqual({ [runner]: 21 });
    expect(withCount(saved, runner, 20).verified).toEqual({});
    expect(readShopPrefs({ ...saved, onHand: { [runner]: 1.5 } }, null).verified).toBeUndefined();
    fireEvent.click(screen.getByText("Unchecked · 2"));
    expect(screen.queryByText("563H5330B")).toBeNull();
  });

  it("flags zero through two spares in their original units without adding purchases", async () => {
    const prefs = { ...defaultShopPrefs(), onHand: { [runner]: 22, [kit]: 1 } };
    render(<View initial={prefs} />);
    fireEvent.click(await screen.findByText("Low spares · 2"));
    expect(screen.getByText("2 pairs spare")).toBeTruthy();
    expect(screen.getByText("Check kit model")).toBeTruthy();
    expect(screen.queryByText("4WCSC-1550DM-1")).toBeNull();
    const field = screen.getByLabelText("On hand · 563H5330B");
    fireEvent.change(field, { target: { value: "23" } });
    fireEvent.blur(field);
    expect(screen.getByText("Low spares · 1")).toBeTruthy();
    expect(screen.queryByText("563H5330B")).toBeNull();
    fireEvent.click(screen.getByText("To buy · 2"));
    expect(screen.queryByText("4VLWCSC-1550DM-1")).toBeNull();
  });

  it("warns about storage failure and distinguishes optional extra stock from a shortage", async () => {
    const prefs = defaultShopPrefs();
    render(<View initial={{ ...prefs, overage: { ...prefs.overage, hardware: 10 } }} save={() => false} />);
    const line = (await screen.findByText("4VLWCSC-1550DM-1")).closest("li")!;
    expect(within(line).getByText("Check kit model")).toBeTruthy();
    expect(within(line).queryByText(/Enough|Buy 1/)).toBeNull();
    fireEvent.click(within(line).getByRole("checkbox"));
    expect(within(line).getByText("Enough")).toBeTruthy();
    expect(within(line).getByText("Buy 1 incl. extra")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Storage unavailable");
  });

  it("refuses partial lists, retries, and does not keep old counts when the design changes", async () => {
    const cutList = vi.fn().mockResolvedValueOnce({ ...list(), visible_only: true }).mockResolvedValueOnce(list()).mockResolvedValueOnce(bookshelf());
    const props = { prefs: defaultShopPrefs(), kernel: { cutList }, save: vi.fn(), rounding: "sixteenth" as const };
    const view = render(<ProjectHardware {...props} revision={1} />);
    fireEvent.click(await screen.findByText("Retry"));
    await screen.findByText("1 piece + 18 pairs");
    view.rerender(<ProjectHardware {...props} revision={2} />);
    await screen.findByText(/No hardware listed/);
    expect(screen.queryByText("563H5330B")).toBeNull();
  });
});
