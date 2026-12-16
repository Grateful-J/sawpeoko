// The appliance messages write a length as the document does (lengths.js), and say what room is left with the appliance being
// changed where it stands: a run with a range on it was said to "fit a range" in the range's own place.
import { afterEach, describe, expect, it } from "vitest";
import { addAppliance, applianceSection, applianceState } from "../../plugins/room-layout/appliances.js";
import { lookError, lookFor } from "../../plugins/room-layout/fridge.js";
import { fmtIn, sizeIn, speakLengths } from "../../plugins/room-layout/lengths.js";
import { emptyRoom, type Room, type Run, type V2 } from "../../plugins/room-layout/room.js";

const IN = 0.0254;
const decimal = (m: number) => `${Math.round((m / IN) * 16) / 16} in`;
const mm = (m: number) => `${Math.round(m * 1000)} mm`;

/** A base run `length` long on a wall of its own. */
function base(length: number): Room {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [200 * IN, 0], [200 * IN, 120 * IN], [0, 120 * IN]] as V2[];
  r.walls.closed = true;
  const run: Run = { id: "A", wall: 0, from: 20 * IN, to: (20 + length) * IN, kind: "base", depth: 24 * IN, height: 34.5 * IN, bottom: 0 };
  return { ...r, runs: [run] };
}
const added = (room: Room, kind: "range" | "dishwasher") => {
  const x = addAppliance(room, [], kind, "A");
  if ("error" in x) throw new Error(x.error);
  return x.room;
};
const note = (room: Room) => applianceSection(room, true).find((c: { id: string }) => c.id === "appGap") as { text: string; tone: string } | undefined;

afterEach(() => {
  speakLengths(decimal, () => false);
  applianceState.run = "";
  applianceState.edit = 0;
});

describe("lengths in the appliance messages", () => {
  it("until told, inches to a sixteenth: 23 15/16 in is not 24", () => {
    expect(fmtIn((23 + 15 / 16) * IN)).toBe("23.9375 in");
    expect(sizeIn(1.2345 * IN)).toBe("1.235 in");
  });
  it("then the document's own way, in every message, and millimetres in a metric one", () => {
    speakLengths(mm, () => true);
    expect(sizeIn(0.10004)).toBe("100 mm");
    const x = addAppliance(base(20), [], "range", "A");
    expect("error" in x && x.error).toBe("Run A's widest gap is 508 mm; a range with its sides needs 762 mm: move a cabinet, or add it on another run.");
    applianceState.kind = "range";
    applianceState.run = "A";
    expect(note(base(20))?.text).toBe("Gap 508 mm: too narrow, needs 762 mm.");
    const fridge = { id: 1, kind: "refrigerator" as const, name: "Refrigerator", run: "A", at: 0, width: 0.9, height: 1.8, depth: 0.8, bottom: 0, clear: { left: 0, right: 0, above: 0 }, counter: "break" as const, opens: 0 };
    expect(lookError(fridge as never, { ...lookFor(fridge as never), door: 1 })).toMatch(/ mm\.$/);
  });
});

describe("the gap for one more appliance", () => {
  it("a 40 in run with a range in it: another kind is judged by what is left, and the range's own gap is not spoken of", () => {
    const room = added(base(40), "range");
    applianceState.edit = room.appliances![0].id;
    applianceState.run = "A";
    applianceState.kind = "dishwasher";
    expect(note(room)).toMatchObject({ tone: "warning", text: expect.stringContaining("too narrow") });
    applianceState.kind = "range";
    expect(note(room)).toBeUndefined();
    // Nothing being changed: a second range is told there is no room.
    applianceState.edit = 0;
    expect(note(room)).toMatchObject({ tone: "warning" });
  });
});
