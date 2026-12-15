// The VFD spindle: the speeds it runs, and what is refused.
import { describe, expect, it } from "vitest";
import { VFD_RPM } from "./data";
import { applyToShop, defaultBits, defaultSetup, setupProblem, type ProjectSetup } from "./project";
import { feedsForLayer, spindleOf, toolById } from "./shop";
import { CUSTOM_MACHINE, CUSTOM_ROUTER, defaultShop } from "./store";

const setup = (patch: Partial<ProjectSetup>): ProjectSetup => ({ ...defaultSetup(), thickness: { carcass: 0.0191, box: null, back: null }, head: "spindle", ...defaultBits("router"), ...patch });
const shop = (rpm: number | null) => applyToShop(defaultShop(), setup({ spindleRpm: rpm }));
const stops = (rpm: number | null) => feedsForLayer(toolById(shop(rpm), "sharpro-compression-14")!, "laminate-bb", "PROFILE_THRU", { thickness: 0.0191 }, shop(rpm))!.warnings.filter((w) => w.level === "stop").map((w) => w.text);

describe("the spindle's speed", () => {
  it("is 8,000 to 24,000 RPM, from Carbide's guide", () => {
    expect([VFD_RPM.low.value, VFD_RPM.high.value, VFD_RPM.low.src]).toEqual([8000, 24000, "c3d-vfd"]);
  });
  it("a speed it cannot run is a Stop, and the two ends are fine", () => {
    for (const ok of [8000, 18000, 24000]) expect(stops(ok), `${ok}`).toEqual([]);
    for (const bad of [500, 7999, 24001, 30000]) expect(stops(bad), `${bad}`).toEqual([`The spindle runs 8,000 to 24,000 RPM, not ${bad.toLocaleString("en-US")}. Review the speed in CNC setup > Machine.`]);
  });
  it("Project setup does not take one either", () => {
    const tools = shop(18000).tools;
    expect(setupProblem(setup({ spindleRpm: 18000 }), tools)).toBeNull();
    for (const bad of [500, 30000]) expect(setupProblem(setup({ spindleRpm: bad }), tools)).toBe("The spindle runs 8,000 to 24,000 RPM.");
    expect(setupProblem(setup({ spindleRpm: null }), tools)).toBe("Review the spindle speed under Router.");
    // The Compact Router has a dial: an RPM left over from the spindle is not its.
    expect(setupProblem(setup({ head: "router", spindleRpm: 30000 }), tools)).toBeNull();
  });
  it("a machine of your own runs what you type", () => {
    const own = { ...defaultShop(), machine: CUSTOM_MACHINE, router: CUSTOM_ROUTER, rpm: 30000 };
    expect(spindleOf(own)).toEqual({ router: null, table: null, rpm: 30000 });
  });
});
