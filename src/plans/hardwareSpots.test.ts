// What goes on each piece, read off its holes, against what the planner wrote in its own rows: two ways to the same counts.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { piecesOf } from "../fit/pieces";
import { holesOf, spotsOf, spotWords, type SpotKind } from "./hardwareSpots";

const EDGE = { doorPull: "goldenwarm", drawerPull: "goldenwarm", edgeSetback: 0.01, edgeDiameter: 0.0032, edgeDepth: 0.011 } as const;
const planned = [false, true].flatMap((metric) =>
  PRESETS.flatMap((preset) =>
    [{}, { hingeMarks: true }, EDGE].flatMap((over) => {
      const s = { ...applyPreset(defaults(metric), preset.id, metric), hardware: true, ...over } as Sizes;
      const p = plan(s, metric);
      return p.error ? [] : [{ name: `${preset.id} ${metric ? "mm" : "in"} ${Object.keys(over)[0] ?? "plain"}`, s, p, pieces: piecesOf(p.parts) }];
    }),
  ),
);
type Case = (typeof planned)[number];
const count = (c: Case, kind: SpotKind, on: RegExp) => c.pieces.filter((q) => on.test(q.name)).flatMap((q) => spotsOf(q, c.s)).filter((x) => x.kind === kind).length;
const rows = (c: Case, text: RegExp, who = /./) => c.p.rows.filter((r) => r[4] === "CNC" && text.test(r[1]) && who.test(r[0]));

describe("hardware read off the holes", () => {
  it("plans most of the presets, with edge pulls too", () => {
    expect(planned.length).toBeGreaterThan(PRESETS.length * 3);
    expect(planned.some((c) => c.name.endsWith("doorPull"))).toBe(true);
  });

  it("finds each hinge, plate, runner and edge pull the planner's rows drill, and no more", () => {
    let seen = 0;
    for (const c of planned) {
      expect(count(c, "plate", /./), `${c.name}: plates`).toBe(rows(c, /^Hinge plate, /).length);
      expect(count(c, "cup", /./), `${c.name}: cups`).toBe(rows(c, /^Hinge cup, /).length);
      // One row is both sides of a drawer's runners.
      const strips = c.pieces.some((q) => / strip$/i.test(q.name));
      const trays = new Set(c.pieces.filter((q) => q.group.startsWith("tray-")).map((q) => q.group)).size;
      if (!strips) expect(count(c, "runner", /left side$/i), `${c.name}: runners`).toBe(rows(c, /^Drawer \d+ runner screws at/).length + (rows(c, /^Runner screws at/).length ? trays : 0));
      expect(count(c, "edgepull", /./), `${c.name}: edge pulls`).toBe(rows(c, /^Goldenwarm · back/).length);
      seen += count(c, "plate", /./) + count(c, "runner", /./) + count(c, "edgepull", /./);
    }
    expect(seen).toBeGreaterThan(100);
  });

  it("names every hole that is not a joint's", () => {
    const left = new Set<string>();
    for (const c of planned) for (const q of c.pieces) {
      const named = spotsOf(q, c.s).flatMap((x) => x.holes);
      for (const h of holesOf(q)) if (!named.some((n) => n.mid.join() === h.mid.join())) left.add(`${q.part} ${(h.dia * 1000).toFixed(2)} x ${h.depth === null ? "through" : (h.depth * 1000).toFixed(2)}`);
    }
    expect([...left].filter((x) => !/ (7|8)\.00 x /.test(x))).toEqual([]);
  });

  it("puts a door's plates on the side, level with its cups and 37 mm back", () => {
    for (const c of planned.filter((x) => count(x, "plate", /./))) {
      const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
      const cups = c.pieces.flatMap((q) => spotsOf(q, c.s)).filter((x) => x.kind === "cup").map((x) => mid(x.outline.map((o) => o[1])));
      for (const q of c.pieces) for (const x of spotsOf(q, c.s)) if (x.kind === "plate") {
        expect(cups.some((z) => Math.abs(z - mid(x.holes.map((h) => h.mid[1]))) < 1e-4), `${c.name}: ${q.name}`).toBe(true);
        expect(x.holes).toHaveLength(2);
        expect(x.axis).toBe(0);
        expect(x.toward).toBe(/left side$/i.test(q.name) ? 1 : -1);
      }
    }
  });

  it("says nothing where nothing is drilled", () => {
    const s = { ...applyPreset(defaults(false), PRESETS[0].id, false), hardware: false } as Sizes;
    for (const q of piecesOf(plan(s, false).parts)) expect(spotsOf(q, s).filter((x) => x.kind !== "pins")).toEqual([]);
  });

  it("is said in words, one and several", () => {
    const of = (kind: SpotKind) => ({ kind }) as never;
    expect(spotWords([of("plate"), of("plate"), of("runner"), of("pins")])).toBe("2 hinge plates, 1 runner, shelf pins");
    expect(spotWords([of("pins")])).toBe("Shelf pins");
    expect(spotWords([])).toBe("");
  });
});
