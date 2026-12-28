// The dog bone corner: a scrap test for the open square a top leaves at the front of a blind dado.
// One corner is cut as the planner cuts it today, the other with an ear in the side's groove and a dog
// bone in the top's notch (boneCorner.testkit.ts). Each file is read back on its own and held to sizes
// typed here in millimetres from the inch fractions, never to the maker's own arithmetic.
// No cabinet is cut this way: this is for scrap, before any cabinet code.
//
// To write the files: BONE_CORNER=<an existing folder> npx vitest run src/fit/boneCorner.wasm.test.ts
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaults, normalize, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { decodeC2d, type C2dModel } from "../c2d/model";
import { pkg } from "../nesting/cabinetNest.testkit";
import { cutOut } from "../nesting/cutout.testkit";
import { TAB_LEAST } from "../nesting/tabs";
import { CORNERS, SIZE, cornerFile } from "./boneCorner.testkit";

const folder = process.env.BONE_CORNER;
const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL || folder ? describe : describe.skip;

type Pt = [number, number];
const IN = 25.4;
// What the two corners should measure, mm.
const STOP = IN / 2; // the groove stops 1/2 in from the front
const DEEP = IN / 4; // the groove, and the dado bit
const TONGUE = IN / 4 - 0.5; // 1/4 in less the 0.5 mm it stops short of the groove's floor
const NOW = (25 / 32) * IN; // today's notch: the stop, a 1/4 in bit and 1/32 in
const CLOSED = (17 / 32) * IN; // the proposal's: the stop and 1/32 in
const EAR = { long: (9 / 64) * IN, wide: (9 / 32) * IN }; // the 1/4 in bit's radius and 1/64 in; its width and 1/32 in
const WIDE = 8; // the widest outline bit a cabinet is drawn for: the 1/4 in that cuts it goes in with more room
const BONE = WIDE / 2 + IN / 64;
const SLIVER = IN / 16; // what shows past each wall of the notch is under this

const near = (a: number, b: number, tol = 0.002) => Math.abs(a - b) <= tol;
/** A shape's corners, each once, moved so its box starts at 0, 0. */
function corners(points: number[][]): { pts: Pt[]; w: number; h: number; x0: number; y0: number } {
  const all = points.map((p): Pt => [p[0], p[1]]);
  const pts = all.filter((p, i) => i === 0 || !(near(p[0], all[i - 1][0], 1e-6) && near(p[1], all[i - 1][1], 1e-6)));
  while (pts.length > 1 && near(pts[0][0], pts[pts.length - 1][0], 1e-6) && near(pts[0][1], pts[pts.length - 1][1], 1e-6)) pts.pop();
  const [x0, y0] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  return { pts: pts.map(([x, y]): Pt => [x - x0, y - y0]), w: Math.max(...pts.map((p) => p[0])) - x0, h: Math.max(...pts.map((p) => p[1])) - y0, x0, y0 };
}
/** Every way a `w` by `h` shape can lie on the sheet, turned or turned over. */
function ways(pts: Pt[], w: number, h: number): { pts: Pt[]; w: number; h: number }[] {
  const out: { pts: Pt[]; w: number; h: number }[] = [];
  for (const swap of [false, true]) for (const fx of [false, true]) for (const fy of [false, true]) {
    const [W, H] = swap ? [h, w] : [w, h];
    out.push({ w: W, h: H, pts: pts.map(([x, y]): Pt => { const [a, b] = swap ? [y, x] : [x, y]; return [fx ? W - a : a, fy ? H - b : b]; }) });
  }
  return out;
}
const has = (pts: Pt[], x: number, y: number) => pts.some((p) => near(p[0], x) && near(p[1], y));

/** The file's three parts: the top (across, then front to back, its left corner today's) and the two sides' grooves (front at 0, the side's top end at 0). */
function read(m: C2dModel, thick: number) {
  const L = SIZE.between * IN + 2 * TONGUE;
  const profiles = m.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU")).map((s) => corners(s.points));
  const pockets = m.shapes.filter((s) => s.layerName.startsWith("POCKET_"));
  expect(profiles.length).toBe(3);
  expect(pockets.length).toBe(2);
  expect(m.shapes.filter((s) => !/^(STOCK|PROFILE_THRU|POCKET_)/.test(s.layerName))).toEqual([]);
  const tops = profiles.filter((p) => p.pts.length > 4);
  expect(tops.length).toBe(1);
  const top = ways(tops[0].pts, tops[0].w, tops[0].h).filter((v) => near(v.w, L) && near(v.h, SIZE.deep * IN) && has(v.pts, TONGUE, NOW) && has(v.pts, 0, NOW) && has(v.pts, TONGUE, 0));
  expect(top.length, "the top, its left corner as cut today").toBeGreaterThan(0);
  const sides = profiles.filter((p) => p.pts.length === 4).map((side) => {
    const mine = pockets.map((s) => s.points.map((p): Pt => [p[0] - side.x0, p[1] - side.y0])).filter((pts) => pts.some(([x, y]) => x > 1 && x < side.w - 1 && y > 1 && y < side.h - 1));
    expect(mine.length, "one groove in each side").toBe(1);
    const groove = corners(mine[0]);
    const placed = groove.pts.map(([x, y]): Pt => [x + groove.x0, y + groove.y0]);
    // Front at 0: the groove runs out of the back and of the side's top end, and of nothing else.
    const lie = ways(placed, side.w, side.h).filter((v) => near(v.w, SIZE.deep * IN) && near(v.h, SIZE.tall * IN) && Math.max(...v.pts.map((p) => p[0])) > v.w && Math.min(...v.pts.map((p) => p[1])) < 0 && Math.min(...v.pts.map((p) => p[0])) > 0);
    expect(lie.length, "the groove runs out of the back and the top end only").toBe(1);
    return lie[0].pts;
  });
  expect(sides.length).toBe(2);
  const plainSide = sides.filter((g) => g.length === 4);
  const earSide = sides.filter((g) => g.length === 6);
  expect([plainSide.length, earSide.length]).toEqual([1, 1]);
  return { L, top: top[0].pts, plain: plainSide[0], eared: earSide[0], low: thick * IN + (0.015 * IN) / 2 };
}

run("the dog bone corner's scrap files", () => {
  it("today's corner here is the planner's own", () => {
    const s = defaults(false);
    expect([s.dadoStop, s.dadoDepth, s.bit, s.fit].map((v) => v * 1000)).toEqual([STOP, DEEP, DEEP, 0.015 * IN].map((v) => expect.closeTo(v, 9)));
    const made = plan(normalize({ ...s } as Record<string, unknown>, false), false);
    const topPart = made.parts.find((p) => p.name === "Top")!;
    const at = topPart.mesh.positions.map((p) => [p[0] * 1000, p[1] * 1000]);
    // The tongue: how far the notch goes in from the end. The notch: how far back the end starts.
    expect(Math.min(...at.filter((p) => p[1] < 1e-6).map((p) => p[0]))).toBeCloseTo(TONGUE, 6);
    expect(Math.min(...at.filter((p) => p[0] < 1e-6).map((p) => p[1]))).toBeCloseTo(NOW, 6);
  });

  for (const sheet of CORNERS) {
    it(`${sheet.file}: cuts to size, held by tabs, nothing to leave`, async () => {
      const { made } = await cornerFile(sheet);
      const m = decodeC2d(made.file);
      expect(m.unreadable).toEqual([]);
      expect(made.check.problems).toEqual([]);
      // 8 in across the machine's X, 14 in along its Y.
      expect([m.width, m.height].map((x) => Math.round(x! * 10) / 10)).toEqual([...sheet.scrap].sort((a, b) => a - b).map((x) => Math.round(x * 254) / 10));
      expect(m.thickness).toBeCloseTo(sheet.thick * IN, 3);
      expect(m.toolpaths.length).toBe(2);
      for (const t of m.toolpaths) {
        expect(t.enabled && !t.groupOff, t.name).toBe(true);
        expect(t.stockToLeave, `${t.name}: stock to leave`).toBe(0);
        expect(t.rpm, t.name).toBe(18000);
        expect(t.depth!, t.name).toBeLessThanOrEqual(m.thickness! + 0.5 + 0.001);
      }
      const [groove, outline] = m.toolpaths;
      expect(groove.type).toBe("pocket_toolpath");
      expect(groove.depth!).toBeCloseTo(DEEP, 3);
      expect(groove.toolName).toMatch(/1\/4 in compression/);
      expect(groove.toolDiameter).toBeCloseTo(DEEP, 3);
      expect(outline.depth!).toBeCloseTo(m.thickness! + 0.5, 3);
      expect(outline.toolName).toMatch(/1\/4 in compression/);
      expect(outline.toolDiameter).toBeCloseTo(IN / 4, 3);
      const [from, to] = sheet.fits.map((x) => x * IN);
      expect(outline.depth! - to).toBeGreaterThan(0.1);
      expect(outline.tabHeight! - (outline.depth! - from)).toBeGreaterThanOrEqual(TAB_LEAST);
      const cut = cutOut(m);
      expect(cut.joined.every(Boolean), "every part held").toBe(true);
      expect(cut.eaten.every((k) => k === 0), "no cut in a neighbour").toBe(true);
      expect(cutOut(m, { narrow: true }).joined.every(Boolean), "held on the narrow reading of a tab").toBe(true);
      if (folder) writeFileSync(path.join(folder, `${sheet.file}.c2d`), made.file);
    }, 60_000);

    it(`${sheet.file}: the left side's groove is today's, the right side's has an ear the 1/4 in bit goes into`, async () => {
      const { made } = await cornerFile(sheet);
      const m = decodeC2d(made.file);
      const { plain, eared, low } = read(m, sheet.thick);
      const bit = m.toolpaths[0].toolDiameter;
      // Today's: a rectangle from the stop, as wide as the top is thick and half the fit.
      expect(Math.min(...plain.map((p) => p[0]))).toBeCloseTo(STOP, 3);
      expect(Math.max(...plain.map((p) => p[1]))).toBeCloseTo(low, 3);
      // The proposal's: the same groove, and an ear from the stop toward the front along the groove's lower wall.
      expect(has(eared, STOP, low - EAR.wide), "the groove's own end is still at the stop").toBe(true);
      expect(Math.max(...eared.map((p) => p[1]))).toBeCloseTo(low, 3);
      const front = Math.min(...eared.map((p) => p[0]));
      expect(front).toBeCloseTo(STOP - EAR.long, 3);
      const end = eared.filter((p) => near(p[0], front)).map((p) => p[1]).sort((a, b) => a - b);
      expect(end.length).toBe(2);
      expect(end[1]).toBeCloseTo(low, 3);
      expect(end[1] - end[0]).toBeCloseTo(EAR.wide, 3);
      // The bit goes in, with room; its round end then lies wholly in front of the stop, so the corner behind it is clear.
      expect(EAR.wide - bit).toBeGreaterThan(0.75);
      expect(EAR.long).toBeGreaterThan(bit / 2 + 0.35);
      // What is left of the 1/2 in of wood in front of the groove, at the ear.
      expect(front).toBeGreaterThan(9);
    }, 60_000);

    it(`${sheet.file}: the top's right corner comes up to the stop, on a dog bone an 8 mm bit goes into`, async () => {
      const { made } = await cornerFile(sheet);
      const m = decodeC2d(made.file);
      const { top, L } = read(m, sheet.thick);
      expect(m.toolpaths[1].toolDiameter).toBeLessThanOrEqual(WIDE);
      const wall = L - TONGUE;
      // The notch's inside corner is a point of the outline, 1/32 in behind the groove's stop.
      expect(has(top, wall, CLOSED), "the corner itself").toBe(true);
      expect(CLOSED - STOP).toBeCloseTo(IN / 32, 6);
      // Every point that is not on a straight side is on one circle through that corner, its middle in the notch.
      const c: Pt = [wall + BONE * Math.SQRT1_2, CLOSED - BONE * Math.SQRT1_2];
      const straight = (p: Pt) => [0, TONGUE, wall, L].some((x) => near(p[0], x)) && [0, NOW, CLOSED, SIZE.deep * IN].some((y) => near(p[1], y));
      const round = top.filter((p) => !straight(p) || (near(p[0], wall) && near(p[1], CLOSED)));
      expect(round.length).toBeGreaterThanOrEqual(15);
      for (const p of top.filter((q) => !straight(q))) expect(Math.hypot(p[0] - c[0], p[1] - c[1]), `${p}`).toBeCloseTo(BONE, 2);
      expect(Math.hypot(wall - c[0], CLOSED - c[1])).toBeCloseTo(BONE, 6);
      // As drawn in straight runs, an 8 mm bit still goes in: no run comes nearer the middle than its radius and 0.3 mm.
      const on = top.map((p, i) => [p, top[(i + 1) % top.length]] as [Pt, Pt]).filter(([a, b]) => near(Math.hypot(a[0] - c[0], a[1] - c[1]), BONE, 0.01) && near(Math.hypot(b[0] - c[0], b[1] - c[1]), BONE, 0.01));
      expect(on.length).toBeGreaterThanOrEqual(14);
      for (const [a, b] of on) expect(Math.hypot((a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1])).toBeGreaterThan(WIDE / 2 + 0.3);
      // What shows: a sliver past the shoulder into the top, and one into the front of the tongue.
      const intoTop = wall - Math.min(...round.map((p) => p[0]));
      const intoTongue = Math.max(...round.map((p) => p[1])) - CLOSED;
      expect(intoTop).toBeCloseTo(BONE * (1 - Math.SQRT1_2), 2);
      expect(intoTop).toBeLessThan(SLIVER);
      expect(intoTongue).toBeLessThan(SLIVER);
      // The left corner is untouched: square, at today's length.
      expect(has(top, TONGUE, NOW) && has(top, 0, NOW) && has(top, TONGUE, 0)).toBe(true);
    }, 60_000);

    it(`${sheet.file}: the ear and the dog bone add under five seconds to the corner`, async () => {
      const [as, both] = [await cornerFile(sheet, false), await cornerFile(sheet)];
      const more = (both.made.time.total - as.made.time.total) * 60;
      expect(more).toBeLessThan(5);
      expect(both.made.steps.length).toBe(as.made.steps.length);
    }, 60_000);
  }
});
