import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { kitchenPlan } from "../lib/kitchenPlan";
import { PlanStrip } from "./PlanStrip";

describe("the plan row", () => {
  it("shows each step, lights only the next one, and a click goes there", () => {
    const go = vi.fn();
    const steps = kitchenPlan({ setup: true, rooms: { g1: { walls: { pts: [[0, 0], [1, 0]] } } }, cabinets: { n2: {} }, nodes: [{ id: 1 }, { id: 2 }], sheets: null, log: null })!;
    render(<PlanStrip steps={steps} go={go} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["✓ Setup", "✓ Room", "✓ 1 cabinet", "Sheets", "Cut", "Plans"]);
    expect(buttons.filter((b) => b.getAttribute("aria-current") === "step").map((b) => b.textContent)).toEqual(["Sheets"]);
    fireEvent.click(buttons[3]);
    fireEvent.click(buttons[0]);
    expect(go.mock.calls).toEqual([["sheets"], ["setup"]]);
    for (const b of buttons) expect(b.title.length).toBeGreaterThan(10);
  });
});
