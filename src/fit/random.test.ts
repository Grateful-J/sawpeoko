// Cabinets nobody thought of: the starting points with their settings changed at random, planned, and measured by the fit
// report from the finished shapes alone. The matrix (matrix.test.ts) has the cases someone listed; this has the ones between them.
// Every cabinet the planner builds must have each joint and gap as its settings say, nothing in anything else, every part able to go
// in, every drawer able to come out, and the size that was typed. The seeds are fixed, so a failure is the same one every time:
// FIT_FROM=1000 FIT_COUNT=9000 npx vitest run src/fit/random.test.ts measures more of them.
// (On 2026-12-16 the first 10,000: 1 flag, cabinet 8443, a fixed shelf right in front of the top nailer. Their dados meet, at one depth.)
import { describe, expect, it } from "vitest";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { pieceBounds, piecesOf } from "./pieces";
import { randomCabinet } from "./randomCabinet";
import { fitReport } from "./report";

const MM = 0.001;
const FROM = Number(process.env.FIT_FROM ?? 0);
const COUNT = Number(process.env.FIT_COUNT ?? 160);

describe("cabinets with settings changed at random", () => {
  it("are refused with a reason, or fit together exactly as their settings say", () => {
    const wrong: string[] = [];
    let built = 0;
    for (let i = FROM; i < FROM + COUNT; i++) {
      const { id, metric, s, changed } = randomCabinet(i);
      const planned = planCabinet(s, metric);
      const say = (text: string) => wrong.push(`cabinet ${i} (${id}): ${text} ${JSON.stringify(changed)}`);
      if (planned.error) {
        if (planned.error.length < 20) say(`refused with "${planned.error}"`);
        continue;
      }
      // A band over the mouths of shelf slots is cleared by hand with a flush-trim bit: the shop sheet says so, the shapes cannot.
      if (s.shelfType === "slots" && s.band) continue;
      built++;
      for (const x of fitReport(String(i), planned, s).rows) if (x.level === "error") say(x.text);
      // The size typed is the size it is: the box alone, without what is fixed to its ends.
      if (s.endLeft !== "none" || s.endRight !== "none") continue;
      const box = piecesOf(planned.parts).filter((p) => p.group === "box").map(pieceBounds);
      const size = [0, 1, 2].map((k) => Math.max(...box.map((b) => b.hi[k])) - Math.min(...box.map((b) => b.lo[k])));
      const typed = [s.width, s.depth, s.height];
      size.forEach((v, k) => {
        // A blind panel stands in front of the box, with the doors.
        if (k === 1 && s.blind !== "none") return;
        // Laminate under the box is part of the height typed; whole shop sizes are the size typed or up to one step under it.
        const under = k === 2 && s.base === "none" && s.lamUnder === "same" ? (s.lamThick ?? 0) : 0;
        const short = typed[k] - under - v;
        if (short < -1e-6 || short > (s.shopStep ?? 0) + 1e-6) say(`the ${["width", "depth", "height"][k]} typed is ${(typed[k] / MM).toFixed(3)} mm, the box is ${(v / MM).toFixed(3)} mm.`);
      });
    }
    expect(wrong.slice(0, 12)).toEqual([]);
    // Not a test of refusals: about half of them can be built.
    expect(built).toBeGreaterThan(COUNT * 0.35);
  }, 600_000);
});
