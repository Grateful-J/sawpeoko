import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProjectRoomCheck from "./ProjectRoomCheck";

afterEach(() => cleanup());

describe("ProjectRoomCheck", () => {
  it("says the room is unavailable when the model has no room to check", () => {
    render(<ProjectRoomCheck data={{ nodes: [], rooms: null, project: null, raw: null, save: () => {} }} metric={false} rounding="sixteenth" />);
    expect(screen.getByText("Room unavailable. Verify the wall measurements.")).toBeTruthy();
  });
});
