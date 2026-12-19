import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { START, moved, type Design } from "./bench";
import { TableDialog } from "./TableDialog";

afterEach(cleanup);
const open = (more: Partial<Parameters<typeof TableDialog>[0]> = {}) => {
  const onSave = vi.fn<(d: Design) => void>();
  const onPut = vi.fn(more.onPut ?? (async (_d: Design, _r: unknown, _wish: Design): Promise<string | null> => null));
  const p = { saved: null, sheets: {}, stock: "", onClose: vi.fn(), ...more, onSave, onPut };
  const view = render(<TableDialog {...p} />);
  return { ...p, ...view };
};
const row = (id: string) => document.querySelector<HTMLElement>(`[data-cable="${id}"]`)!;
const gear = (id: string) => document.querySelector<SVGGElement>(`[data-gear="${id}"]`)!;
const put = () => screen.getByRole<HTMLButtonElement>("button", { name: "Put it in the model" });

describe("the Kreg table planner", () => {
  it("starts on a table that works, the spindle box back left and the controller back right", () => {
    open();
    expect(screen.getByTestId("kreg-verdict").textContent).toContain("This works.");
    expect(gear("vfd").getAttribute("aria-label")).toContain("Spindle box (VFD), its middle 8 in from the left, 57 in back");
    expect(gear("controller").getAttribute("aria-label")).toContain("57 in from the left, 58 1/2 in back");
    expect(put().disabled).toBe(false);
  });

  it("says the E-stop's cable is too short at the front left, and will not put that in the model", () => {
    const p = open({ saved: moved(START, "estop", { x: 5, y: 6 }) });
    expect(screen.getByTestId("kreg-verdict").textContent).toContain("E-stop cable will not reach");
    expect(row("estop").dataset.state).toBe("short");
    expect(put().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Right side, behind the leg/ }));
    expect(row("estop").dataset.state).toBe("square");
    fireEvent.click(put());
    expect(p.onPut).toHaveBeenCalledOnce();
  });

  it("moves a box with the arrow keys, 4 in with Shift, and keeps the design when it closes", () => {
    const p = open();
    fireEvent.keyDown(gear("vfd"), { key: "ArrowRight" });
    fireEvent.keyDown(gear("vfd"), { key: "ArrowDown", shiftKey: true });
    expect(gear("vfd").getAttribute("aria-label")).toContain("8 1/2 in from the left, 53 in back");
    p.unmount();
    expect(p.onSave.mock.lastCall![0].gear.vfd).toEqual({ x: 8.5, y: 53 });
  });

  it("saves nothing when nothing was changed", () => {
    const p = open({ saved: START });
    p.unmount();
    expect(p.onSave).not.toHaveBeenCalled();
  });

  it("takes a cable the owner measured, and gives the shipped length back when it is cleared", () => {
    open({ saved: moved(START, "estop", { x: 5, y: 6 }) });
    const yours = within(row("estop")).getByRole("textbox");
    fireEvent.change(yours, { target: { value: "20 ft" } });
    fireEvent.blur(yours);
    expect(row("estop").dataset.state).toBe("square");
    fireEvent.change(within(row("estop")).getByRole("textbox"), { target: { value: "" } });
    fireEvent.blur(within(row("estop")).getByRole("textbox"));
    expect(row("estop").dataset.state).toBe("short");
  });

  it("gives back a size it cannot read, and says why", () => {
    open();
    const rail = screen.getByRole<HTMLInputElement>("textbox", { name: "Kreg rail, top to bottom, inches" });
    fireEvent.change(rail, { target: { value: "lots" } });
    fireEvent.blur(rail);
    expect(rail.value).toBe("2.92");
    expect(screen.getByText("Type inches, like 4 3/4")).toBeTruthy();
    fireEvent.change(rail, { target: { value: "2 7/8" } });
    fireEvent.blur(rail);
    expect(rail.value).toBe("2.875");
  });

  it("starts from Project setup's sheets, and offers them to an older design", () => {
    const p = open({ sheets: { box: 0.705 } });
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "3/4 in ply, inches" }).value).toBe("0.705");
    p.unmount();
    open({ saved: START, sheets: { box: 0.705 } });
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "3/4 in ply, inches" }).value).toBe("0.72");
    fireEvent.click(screen.getByRole("button", { name: /Use Project setup's sheets/ }));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "3/4 in ply, inches" }).value).toBe("0.705");
  });

  it("opens a design from the planner page, and refuses any other file", async () => {
    open();
    const give = (text: string) => fireEvent.change(screen.getByTestId("kreg-file"), { target: { files: [new File([text], "my table.json")] } });
    give("not json");
    await waitFor(() => expect(screen.getByText("my table.json is not a Kreg table design.")).toBeTruthy());
    give(JSON.stringify({ version: 2, estop: "stay", facts: { rail: 3 }, bays: {} }));
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Kreg rail, top to bottom, inches" }).value).toBe("3"));
  });

  it("puts in the drawers that fit, and keeps the ones that were asked for", () => {
    const p = open();
    fireEvent.click(screen.getByRole("button", { name: /Middle bay, where it is now/ }));
    expect(screen.getByText(/the middle bay's fronts are all alike, to fit/)).toBeTruthy();
    fireEvent.click(put());
    const [d, , wish] = p.onPut.mock.lastCall!;
    expect(d.bays.middle.topFront).toBe(0);
    expect(wish.bays.middle).toEqual(START.bays.middle);
  });

  it("stays open and says why when the model refuses it", async () => {
    open({ onPut: vi.fn(async () => "The model refused it.") });
    fireEvent.click(put());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("The model refused it."));
    expect(put().disabled).toBe(false);
  });
});

it("rechecks table measurements after taking project stock or changing the rail", () => {
  open({ saved: { ...START, taped: true }, sheets: { box: 0.705 } });
  const measured = screen.getByRole<HTMLInputElement>("checkbox", { name: "I measured these" });
  expect(measured.checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Use Project setup's sheets/ }));
  expect(measured.checked).toBe(false);
  fireEvent.click(measured);
  const rail = screen.getByRole("textbox", { name: "Kreg rail, top to bottom, inches" });
  fireEvent.change(rail, { target: { value: "3" } });
  fireEvent.blur(rail);
  expect(measured.checked).toBe(false);
});
