// Each number here is worked out by hand from the places, not read back from the code.
import { describe, expect, it } from "vitest";
import { START, moved, spots, type Design, type Spot } from "./bench";
import { CABLES, SPINDLE_LEFT, reaches, squareWay, straightWay, type Reach } from "./cables";

const one = (d: Design, id: Reach["id"]) => reaches(d).find((r) => r.id === id)!;
const put = (estop: Spot, d = START): Design => ({ ...d, gear: { ...d.gear, estop } });
const open: Design = { ...START, bays: { ...START.bays, left: { kind: "open", count: 0, topFront: 0 }, middle: { kind: "open", count: 0, topFront: 0 } } };

describe("a cable's way", () => {
  const wall = { x0: 2, x1: 4, y0: -10, y1: 3 };
  it("goes straight when nothing is in the way, and round the corner when something is", () => {
    expect(straightWay({ x: 0, y: 0 }, { x: 3, y: 4 }, [])!.far).toBeCloseTo(5, 9);
    // Over (2, 3) and (4, 3): sqrt(4 + 9) + 2 + sqrt(4 + 9).
    expect(straightWay({ x: 0, y: 0 }, { x: 6, y: 0 }, [wall])!.far).toBeCloseTo(2 * Math.sqrt(13) + 2, 9);
    expect(squareWay({ x: 0, y: 0 }, { x: 6, y: 0 }, [wall])!.far).toBeCloseTo(6 + 3 + 3, 9);
  });
  it("may run along a cabinet, never through it", () => {
    expect(straightWay({ x: 0, y: 3 }, { x: 6, y: 3 }, [wall])!.far).toBeCloseTo(6, 9);
    expect(straightWay({ x: 0, y: 2.9 }, { x: 6, y: 2.9 }, [wall])!.far).toBeGreaterThan(6);
  });
});

describe("the cables in the box", () => {
  it("leave 5 ft of the spindle's 6 m at the back left", () => {
    // 236.2 in, less 144 in the chains, 25.6 at the spindle and 5.9 between the chains.
    expect(SPINDLE_LEFT).toBeCloseTo(236.22 - 144 - 25.59 - 5.91, 1);
  });

  it("all reach with the spindle box at the north west and the controller at the north east", () => {
    expect(START.gear.vfd.x).toBeLessThan(20);
    expect(START.gear.vfd.y).toBeGreaterThan(44);
    expect(START.gear.controller.x).toBeGreaterThan(44);
    expect(START.gear.controller.y).toBeGreaterThan(44);
    for (const id of ["estop", "spindle", "vfd", "motors", "switches"] as const) expect(one(START, id).state, id).toBe("square");
    // Control cable: 49 across, 1.5 back, 5 up, and 4 in at each plug.
    expect(one(START, "vfd").square).toBeCloseTo(49 + 1.5 + 5 + 8, 6);
  });

  it("do not let the E-stop go to the south west corner", () => {
    const d = moved(START, "estop", { x: 5, y: 6 }), r = one(d, "estop");
    expect(r.have).toBe(78);
    expect(r.state).toBe("short");
    // Even with no cabinet in the way it is 52 across and 52 1/2 back: 74 in, and 8 of slack.
    expect(one(moved(open, "estop", { x: 5, y: 6 }), "estop").straight).toBeGreaterThan(Math.hypot(52, 52.5) + 8 - 0.01);
    expect(one(moved(open, "estop", { x: 5, y: 6 }), "estop").state).toBe("short");
  });

  it("reach the E-stop's two places on the right along the frame, and the others only cutting across", () => {
    const state = Object.fromEntries(spots(START).map((s) => [s.id, one(put(s.at), "estop").state]));
    expect(state).toEqual({ right: "square", rail: "square", middle: "straight", left: "straight" });
  });

  it("do not reach a spindle box at the front: an owner of a 66 in table found the same", () => {
    expect(one(moved(open, "vfd", { x: 8, y: 6 }), "spindle").state).toBe("short");
  });

  it("do not reach when the spindle box and the controller change corners", () => {
    const d = moved(moved(START, "vfd", { x: 57, y: 57 }), "controller", { x: 8, y: 58.5 });
    for (const id of ["spindle", "motors", "switches"] as const) expect(one(d, id).state, id).toBe("short");
  });

  it("go by the owner's own tape when there is one", () => {
    const d = moved(START, "estop", { x: 5, y: 6 });
    expect(one({ ...d, cables: { ...d.cables, estop: 240 } }, "estop")).toMatchObject({ have: 240, typed: true, state: "square" });
    expect(one({ ...START, cables: { ...START.cables, estop: 40 } }, "estop").state).toBe("short");
  });

  it("ask for a length nobody has published, and never guess it", () => {
    for (const id of ["vfdPower", "power", "probe"] as const) {
      expect(CABLES[id].long).toBeNull();
      expect(one(START, id).state).toBe("unknown");
    }
  });

  it("count the climb to a laptop on an arm", () => {
    expect(one(START, "usb").state).toBe("short");
    // The laptop down on the table: 16 in less to climb.
    expect(one({ ...START, facts: { ...START.facts, laptop: 0 } }, "usb").state).not.toBe("short");
  });
});
