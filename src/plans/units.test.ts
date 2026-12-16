import { describe, expect, it } from "vitest";
import { dateText, lengths, oneUnit } from "./units";

describe("lengths", () => {
  it("writes the document's units with the app's formatter, and exact where asked", () => {
    const L = lengths({ units: "frac-in" });
    expect(L.len(0.0254 * 23.25)).toBe("23 1/4");
    expect(L.len(0.0254 * (23 / 32))).toBe("~ 3/4");
    expect(L.exact(0.0254 * (23 / 32))).toBe("23/32");
    expect(L.short).toBe("in");
    expect(lengths({ units: "mm" }).len(0.6096)).toBe("609.6");
    expect(lengths({ units: "mm" }).unit).toBe("millimetres");
  });
  it("uses the app's own formatter when it passes one, and survives a unit it does not know", () => {
    expect(lengths({ units: "mm", format: (m) => `${m} m` }).len(2)).toBe("2 m");
    expect(lengths({ units: "cubits" }).len(0.0254)).toBe("1");
  });
  it("writes a date as year-month-day", () => {
    expect(dateText(new Date(2026, 0, 9))).toBe("2026-01-09");
  });
});

describe("the planner's text in one unit", () => {
  const said = "Blind panel: 203.2 mm (8.000 in) x 771.5 mm (30.375 in), 18.3 mm (0.719 in) thick, a 2.5 mm pilot hole, 3.4 mm (0.134 in) off";
  it("an inch document reads inches, to the 64th the planner rounded from, and a maker's millimetres stay", () => {
    expect(oneUnit(said, lengths({ units: "frac-in" }))).toBe("Blind panel: 8 in x 30 3/8 in, 23/32 in thick, a 2.5 mm pilot hole, 0.134 in off");
  });
  it("a millimetre document reads millimetres alone", () => {
    expect(oneUnit(said, lengths({ units: "mm" }))).toBe("Blind panel: 203.2 mm x 771.5 mm, 18.3 mm thick, a 2.5 mm pilot hole, 3.4 mm off");
  });
});
