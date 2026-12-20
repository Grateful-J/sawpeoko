// The hardware guide's drawings: each stays on its box (with room for labels), and every text is at least MIN_PT.
import { describe, expect, it } from "vitest";
import type { DrawingId } from "./hardwareGuide";
import { guideDrawing, type Box } from "./guideDrawings";
import { MIN_PT, type Shape } from "./shapes";

const BOX: Box = { x: 466, y: 80, w: 290, h: 452 };
const PAD = 60;
const IDS: DrawingId[] = ["locks", "faces", "hooks"];

const points = (s: Shape): [number, number][] => {
  if (s.k === "line") return [[s.x1, s.y1], [s.x2, s.y2]];
  if (s.k === "poly") return s.rings.flat();
  if (s.k === "text") return [[s.x, s.y]];
  return [];
};

describe.each(IDS)("guide drawing %s", (id) => {
  const shapes = guideDrawing(id, BOX);

  it("has at least 5 shapes", () => {
    expect(shapes.length).toBeGreaterThanOrEqual(5);
  });

  it("keeps every point inside the box padded by 60 points", () => {
    const minX = BOX.x - PAD;
    const maxX = BOX.x + BOX.w + PAD;
    const minY = BOX.y - PAD;
    const maxY = BOX.y + BOX.h + PAD;
    for (const s of shapes) {
      for (const [x, y] of points(s)) {
        expect(x).toBeGreaterThanOrEqual(minX);
        expect(x).toBeLessThanOrEqual(maxX);
        expect(y).toBeGreaterThanOrEqual(minY);
        expect(y).toBeLessThanOrEqual(maxY);
      }
    }
  });

  it("gives every text a size of at least MIN_PT", () => {
    for (const s of shapes) if (s.k === "text") expect(s.size).toBeGreaterThanOrEqual(MIN_PT);
  });
});

describe.each(IDS)("guide drawing %s for a phone", (id) => {
  const all = (shapes: Shape[]) => shapes.flatMap((s) => (s.k === "text" ? [s] : []));
  const bare = guideDrawing(id, BOX, true);

  it("has the paper's callouts and every line of its key, without the frame and heading", () => {
    const paper = all(guideDrawing(id, BOX)).map((s) => s.s);
    const numbers = all(bare).filter((s) => /^id:\d+$/.test(s.tag ?? "")).map((s) => s.s);
    const key = all(bare).filter((s) => s.tag?.startsWith("key:")).map((s) => s.s);
    expect(numbers.length).toBeGreaterThanOrEqual(4);
    expect(key.length).toBe(numbers.length);
    for (const n of numbers) expect(paper).toContain(n);
    key.forEach((say, i) => expect(paper.join(" ")).toContain(`${i + 1} ${say.split(" ").slice(0, 3).join(" ")}`));
  });

  it("says how every shape is drawn, and stays in the box", () => {
    for (const s of bare) {
      expect(s.tag).toMatch(/^(wood|wood-dark|fit|gap|ink|diagonal|id:.+|key:(yes|no))$/);
      if (!s.tag!.startsWith("key:")) for (const [x, y] of points(s)) expect(x >= BOX.x && x <= BOX.x + BOX.w && y >= BOX.y && y <= BOX.y + BOX.h).toBe(true);
    }
  });
});

describe("guideDrawing locks", () => {
  it("says, in red, never to drive a screw up into the bottom", () => {
    const red = guideDrawing("locks", BOX).flatMap((s) => (s.k === "text" && s.rgb?.[0] === 190 ? [s.s] : []));
    expect(red.join(" ")).toContain("never a screw up into the bottom");
  });

  it("numbers its callouts 1 to 6 and keys each one under the picture", () => {
    const texts = guideDrawing("locks", BOX).flatMap((s) => (s.k === "text" ? [s.s] : []));
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(texts).toContain(String(n));
      expect(texts.some((t) => t.startsWith(`${n} `))).toBe(true);
    }
  });
});

it("shows the screw path through the two parts without prescribing hole positions", () => {
  const labels = guideDrawing("faces", BOX).flatMap(s => s.k === "text" ? [s.s] : []).join(" ");
  expect(labels).toContain("Side view");
  expect(labels).toContain("box front");
  expect(labels).toContain("finished face");
  expect(labels).not.toMatch(/each end|12 in|1 1\/2 in/);
});
