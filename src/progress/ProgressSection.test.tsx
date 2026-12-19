import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressSection, type ProgressProps } from "./ProgressSection";
import { markCut, type CutLog } from "./record";
import type { Shape } from "./shape";
import { statusOf, type Want } from "./status";

const NOW = new Date("2026-12-15T12:00:00Z");
const shelf = (w: number): Shape => ({ s: [1800, w, 70000], h: [[1000, 1000, 500, 1200]] });
const want = (cab: string, n: number, w = 55000): Want => ({ item: { node: n }, tag: String(n), name: "Shelf", cab, material: "Birch", shape: shelf(w) });
const log: CutLog = {
  v: 1, id: "k", rev: 1, at: NOW.toISOString(), top: 2, first: [],
  sheets: ["A1", "A2"].map((cab, i) => ({ no: i + 1, kind: "sheet" as const, stock: "4 x 4", material: "Birch", size: [1800, 121920, 121920] as [number, number, number], file: `0${i + 1}.c2d`, min: 20, parts: [{ id: `${i + 1}:${i + 1}`, tag: String(i + 1), name: "Shelf", cab, material: "Birch", at: [0, 0, 70000, 55000] as [number, number, number, number], shape: shelf(55000) }] })),
};
function show(l: CutLog | null, wants: Want[], more: Partial<ProgressProps> = {}) {
  const p: ProgressProps = { log: l, dirty: false, onSave: vi.fn(), status: l && statusOf(l, wants), unplaced: 0, busy: false, problem: null, units: "sixteenth", startBlocked: null, onStart: vi.fn(), onCut: vi.fn(), onBad: vi.fn(), onAccept: vi.fn(), onFirst: vi.fn(), onUndo: null, onLayout: vi.fn(), offers: [], onBringBack: vi.fn(), ...more };
  render(<ProgressSection {...p} />);
  return p;
}

afterEach(cleanup);

describe("Progress", () => {
  it("offers a project save even while progress cannot be checked", () => {
    const p = show(log, [], { dirty: true, status: null, problem: "Layout unavailable" });
    expect(screen.getByRole("alert").textContent).toContain("Layout unavailable");
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save project" }));
    expect(p.onSave).toHaveBeenCalledOnce();
  });
  it("shows the next sheet with its file, and marks it cut", () => {
    const p = show(log, [want("A1", 1), want("A2", 2)]);
    expect(screen.getByTestId("cuts-sum").textContent).toContain("0 of 2 parts cut");
    const next = screen.getByTestId("cuts-next");
    expect(next.textContent).toContain("01.c2d");
    expect(next.textContent).toContain("finishes A1");
    fireEvent.click(within(next).getByRole("button", { name: "It is cut" }));
    expect(p.onCut).toHaveBeenCalledWith(1, true);
  });
  it("lets the operator match the run sheet by filename and mark a different sheet", () => {
    const p = show(log, [want("A1", 1), want("A2", 2)]);
    const panel = screen.getByTestId("progress");
    expect(panel.textContent).toContain("Run sheet.txt");
    const other = panel.querySelector<HTMLElement>('[data-sheet="2"]')!;
    expect(other.textContent).toContain("02.c2d");
    fireEvent.click(within(other).getByText("It is cut"));
    expect(p.onCut).toHaveBeenCalledWith(2, true);
  });
  it("does not promise a run sheet for a tracked layout without files", () => {
    show({ ...log, sheets: log.sheets.map((s) => ({ ...s, file: undefined })) }, [want("A1", 1), want("A2", 2)]);
    expect(screen.getByTestId("progress").textContent).not.toContain("Run sheet.txt");
  });
  it("does not announce completion while parts fit no stock", () => {
    const both = markCut(markCut(log, 1, true, NOW), 2, true, NOW);
    show(both, [want("A1", 1), want("A2", 2)], { unplaced: 1 });
    expect(screen.queryByText("Every part is cut.")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("1 part");
  });
  it("says which saved sheet not to cut once the model has changed", () => {
    show(log, [want("A1", 1, 54000), want("A2", 2)]);
    expect(screen.getByTestId("cuts-stale").textContent).toContain("Do not cut sheet 1.");
    expect(screen.getByTestId("cuts-next").textContent).toContain("sheet 2");
  });
  it("offers to trim a part that is too wide now, drawn with the strip to saw off", () => {
    const p = show(markCut(log, 1, true, NOW), [want("A1", 1, 54683), want("A2", 2, 54000)]);
    const q = screen.getByTestId("cut-question");
    expect(q.textContent).toContain("1/8 in narrower now");
    expect(within(q).getByRole("img", { hidden: true }).querySelector(".keep")!.getAttribute("height")).toBe("54683");
    fireEvent.click(within(q).getByRole("button", { name: "I trimmed it" }));
    expect(p.onAccept).toHaveBeenCalledWith([{ q: expect.objectContaining({ part: expect.objectContaining({ id: "1:1" }) }), want: expect.objectContaining({ tag: "1" }) }], "trimmed");
  });
  it("does not offer to trim a part that has to be wider; a new one is cut unless told otherwise", () => {
    show(markCut(log, 1, true, NOW), [want("A1", 1, 56000), want("A2", 2, 54000)]);
    expect(screen.queryByRole("button", { name: "I trimmed it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use it as it is" })).toBeTruthy();
    expect(screen.getByTestId("cuts-recut").textContent).toContain("2 parts on no sheet yet");
  });
  it("offers a part that fits another cabinet to it", () => {
    const p = show(markCut(log, 1, true, NOW), [want("A1", 1, 56000), want("A2", 2)]);
    fireEvent.click(screen.getByRole("button", { name: "Use it for A2 Shelf" }));
    expect(p.onAccept).toHaveBeenCalledWith([{ q: expect.anything(), want: expect.objectContaining({ cab: "A2" }) }], "moved");
  });
  it("has one answer for parts whose sheet only changed its name", () => {
    const both = markCut(markCut(log, 1, true, NOW), 2, true, NOW);
    const p = show(both, [want("A1", 1), want("A2", 2)].map((w) => ({ ...w, material: "Birch, prefinished" })));
    fireEvent.click(screen.getByRole("button", { name: "It is the same sheet, keep them all" }));
    expect(p.onAccept).toHaveBeenCalledWith([expect.objectContaining({ want: expect.objectContaining({ tag: "1" }) }), expect.objectContaining({ want: expect.objectContaining({ tag: "2" }) })], "kept");
  });
  it("starts from a saved plan, and says so before there is one", () => {
    const p = show(null, []);
    expect(screen.getByTestId("progress").textContent).toContain("Save the Carbide Create files");
    fireEvent.click(screen.getByRole("button", { name: /Track this layout/ }));
    expect(p.onStart).toHaveBeenCalled();
  });
});
