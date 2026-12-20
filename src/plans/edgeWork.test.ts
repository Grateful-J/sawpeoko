// The edge bands and laminate a card shows on a piece, against what the planner lists for the same part.
import { describe, expect, it } from "vitest";
import { normalize, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { readPiece } from "../../plugins/cabinet-generator/laminate.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { piecesOf, type Piece } from "../fit/pieces";
import { cases } from "../plugins/verify-cases.testkit";
import { base, drawers, wallCab } from "../review/kitchen.testkit";
import { edgeWork } from "./edgeWork";
import { PIC_H, PIC_W, trimPicture } from "./phonePictures";

/** Strips on every edge, a layer on each face of the fronts, and a laminated left side (src/fit/laminate.test.ts). */
const SHEETS = { lamName: "Test blue", lamThick: 0.0009, lamEdges: true, lamFronts: true, lamUnder: "same", band: true, bandCount: 1, bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandPremill: 0, endLeft: "laminate" } as const;
const MIDDLE = [0.3, 0.3, 0.4];
const partOf = (parts: Part[], p: Piece) => parts.find((x) => x.copies.some((c) => (c.name ?? x.name) === p.name))!;
const works = (s: Sizes, metric = false) => {
  const planned = planCabinet(s, metric);
  if (planned.error) return [];
  const parts = planned.parts as Part[];
  return piecesOf(parts).map((p) => ({ p, part: partOf(parts, p), work: edgeWork(p, partOf(parts, p), s, MIDDLE) }));
};
const says = (s: Sizes) => Object.fromEntries(works(s).flatMap(({ p, work }) => (work ? [[p.name, work.says.join(". ")]] : [])));

describe("edgeWork", () => {
  it("is nothing on a cabinet with bare edges and faces", () => {
    expect(says(normalize({ ...base() }, false))).toEqual({});
  });

  it("names the banded edges", () => {
    expect(says(normalize({ ...base(), band: true }, false))).toEqual({
      Door: "Edge band on all 4 edges", "Left side": "Edge band on the front edge", "Right side": "Edge band on the front edge",
      "Front stretcher": "Edge band on the front edge", Bottom: "Edge band on the front edge", "Shelf 1": "Edge band on the front edge",
    });
  });

  it("says strips and laid faces for laminate, and a side's face only after assembly", () => {
    const said = says(normalize({ ...drawers(), ...SHEETS } as never, false) as Sizes);
    expect(said["Drawer 1 front"]).toBe("Laminate strip on all 4 edges. Laminate on both faces");
    expect(said["Left side"]).toBe("Laminate strip on the front edge. After assembly: laminate the outer face");
    expect(said["Right side"]).toBe("Laminate strip on the front edge");
    expect(said["Toe kick"]).toBe("Laminate on its face");
    expect(said["Drawer 1 left"]).toBeUndefined();
  });

  it("looks at the outer face of a side laminated by hand, with no sheets", () => {
    const of = Object.fromEntries(works(normalize({ ...base(), endLeft: "laminate", endRight: "laminate", endLaminate: 0.0009 }, false)).map(({ p, work }) => [p.name, work]));
    expect(of["Left side"]).toEqual({ trim: { axis: 0, toward: -1, bands: [], faced: true }, says: ["After assembly: laminate the outer face"] });
    expect(of["Right side"]?.trim.toward).toBe(1);
    expect(of.Door).toBeUndefined();
  });

  it("draws a laminated side's whole outer face: as much wood as the side has, with no corner left out", () => {
    const { p, work } = works(normalize({ ...wallCab(), endLeft: "laminate", endLaminate: 0.0009 }, false)).find((x) => x.p.name === "Left side")!;
    const sheet = trimPicture(p, work!.trim).pic.filter((x) => x[0] === "o");
    const area = sheet.reduce((sum, x) => {
      let at = [0, 0];
      const [from, ...rest] = [...x.matchAll(/-?\d+/g)].map((m) => Number(m[0])).reduce<number[][]>((out, n, i) => (i % 2 ? (out[out.length - 1].push(n), out) : [...out, [n]]), []);
      const ring = [from, ...rest].map(([dx, dy]) => (at = [at[0] + dx, at[1] + dy]));
      return sum + Math.abs(ring.reduce((n, q, i) => { const r = ring[(i + 1) % ring.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
    }, 0);
    const all = sheet.flatMap((x) => { let at = [0, 0]; return [...x.matchAll(/(-?\d+) ?(-?\d+)/g)].map((m) => (at = [at[0] + Number(m[1]), at[1] + Number(m[2])])); });
    const [w, h] = [0, 1].map((k) => Math.max(...all.map((q) => q[k])) - Math.min(...all.map((q) => q[k])));
    expect(area / (w * h)).toBeGreaterThan(0.99);
  });

  it("leaves nothing the planner lists for a part unsaid, and draws every band, for every case", () => {
    let seen = 0;
    for (const c of cases) for (const over of [{}, { band: true }, SHEETS]) {
      const s = normalize({ ...c.s, ...over } as never, c.metric) as Sizes;
      for (const { p, part, work } of works(s, c.metric)) {
        const listed = (part.bom ?? []).filter((b) => b.unit === "m" || readPiece(b.item));
        const name = `${c.id} ${JSON.stringify(over).slice(0, 20)} ${p.name}`;
        if (listed.length) expect(work, name).toBeDefined();
        if (!work) { expect(p.solids.length, name).toBe(1); continue; }
        seen++;
        const { pic, marks } = trimPicture(p, work.trim);
        expect(pic.filter((x) => x[0] === "g").length, name).toBe(part.bands?.length ?? 0);
        expect(pic.some((x) => x[0] === "o"), name).toBe(work.trim.faced);
        for (const x of pic) expect(x).toMatch(/^[a-o]M[MLlhvz\d -]{3,8000}$/);
        expect(marks.length, name).toBe(1);
        for (const [x, y] of marks) expect(x >= 0 && x <= PIC_W && y >= 0 && y <= PIC_H, name).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(500);
  }, 60000);
});
