import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IN, kitchen, room12x10 } from "../review/kitchen.testkit";
import WallSurvey from "./WallSurvey";

describe("the wall measurements, studs", () => {
  it("takes a stud by its two edges and does not save until the second edge is in", () => {
    const room = room12x10();
    room.walls.height = 96 * IN;
    const input = kitchen(room, []);
    const save = vi.fn();
    render(<WallSurvey data={{ nodes: input.nodes, definitions: input.definitions, rooms: input.roomStore, project: {}, raw: null, save }} units="in" back={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "+ Stud" }));
    expect(screen.queryByLabelText("Width")).toBeNull();
    expect(screen.queryByLabelText("Across to")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Enter a name and all required dimensions");
    fireEvent.blur(screen.getByLabelText("First edge"), { target: { value: "42" } });
    expect(screen.getByRole("alert").textContent).toContain("Enter a name and all required dimensions");
    fireEvent.blur(screen.getByLabelText("Second edge"), { target: { value: "42" } });
    expect(screen.getByRole("alert").textContent).toContain("Enter a name and all required dimensions");
    expect((screen.getByRole("button", { name: "Update measurements" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.blur(screen.getByLabelText("Second edge"), { target: { value: "43.5" } });
    expect(screen.getByText("Center · 42.75 in from left · 1.5 in wide")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Update measurements" }));
    expect(save).toHaveBeenCalledTimes(1);
    const [stored] = save.mock.calls[0][0].features;
    expect(stored).toMatchObject({ kind: "stud", wall: 0, height: 0, y: 0, up: 0, across: -1, right: false, ceiling: false, movable: false });
    expect(stored.x).toBeCloseTo(42 * IN);
    expect(stored.width).toBeCloseTo(1.5 * IN);
  });
});
