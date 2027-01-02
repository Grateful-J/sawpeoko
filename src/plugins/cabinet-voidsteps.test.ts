// A cut-to-space cabinet's build order, a group of lines for each step with the pieces they are about (voidbox.js stepGroups):
// what a phone shows a step at a time. Flattened, the groups are the sheet's own lines (stepLines), line for line.
import { describe, expect, it } from "vitest";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { planVoid, readVoid, stepGroups, stepLines, type Inside } from "../../plugins/cabinet-generator/voidbox.js";
import { alcove, askOf, bay, blind, corner, IN, mirror, project, type Space } from "./void.testkit";

const say = (m: number) => `${(m / IN).toFixed(2)} in`;
const plan = (s: Space, inside?: Inside[], metric = false) => planVoid(readVoid(askOf(s, inside ? { inside } : {})), { draft: defaults(metric), project: project(), metric });
const SPACES: Record<string, Space> = { alcove, bay, blind, "blind, mirrored": mirror(blind), "bay, mirrored": mirror(bay), corner };
const level = (s: Space, bottom: Inside, rest: Inside): Inside[] => Array.from({ length: (s.shelves ?? 1) + 1 }, (_, i) => (i === 0 ? bottom : rest));

describe("the build order a step at a time", () => {
  it.each(Object.entries(SPACES))("%s: the groups are the sheet's lines, each with pieces the cabinet has", (_name, s) => {
    for (const p of [plan(s), plan(s, undefined, true)]) {
      const groups = stepGroups(p.steps, p.info, say);
      expect(groups.flatMap((g) => g.lines)).toEqual(stepLines(p.steps, p.info, say));
      const names = new Set(p.parts.flatMap((x) => x.copies.map((c) => c.name ?? x.name)));
      for (const g of groups) {
        expect(g.lines.length).toBeGreaterThan(0);
        for (const n of g.pieces) expect(names.has(n), n).toBe(true);
      }
    }
  });

  it("the first piece's screws are a step of their own, about that piece, before the first piece glued in after the box is closed", () => {
    const p = plan(alcove);
    const groups = stepGroups(p.steps, p.info, say);
    const laid = groups[0];
    expect(laid.lines[0]).toMatch(/^Lay .* down, its dados up/);
    const screw = groups.findIndex((g) => g.lines.length === 1 && /^Hold .* for CNC screw locations at each deck\.$/.test(g.lines[0]));
    expect(screw).toBeGreaterThan(0);
    expect(groups[screw].pieces).toEqual(laid.pieces);
    expect(groups.findIndex((g) => g.lines[0].startsWith("Glue the "))).toBe(screw + 1);
    expect(groups.slice(0, screw).some((g) => g.lines.some((l) => l.startsWith("Glue the ")))).toBe(false);
  });

  it("a step said in two lines (a turntable, a tray) keeps both, with its pieces", () => {
    const withTurntables = plan(corner, level(corner, "turntable", "turntable"));
    const turn = stepGroups(withTurntables.steps, withTurntables.info, say).find((g) => g.lines[0].startsWith("Hold the turntable"))!;
    expect(turn.lines).toHaveLength(2);
    expect(turn.pieces.every((n) => /^Void turntable/.test(n))).toBe(true);
    const letters = stepGroups(withTurntables.steps, withTurntables.info, say, () => "Q");
    expect(letters.flatMap((g) => g.lines)).toEqual(stepLines(withTurntables.steps, withTurntables.info, say, () => "Q"));
  });
});
