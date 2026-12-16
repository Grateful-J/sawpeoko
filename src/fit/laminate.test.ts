// The fit report over the whole matrix with laminate from sheets: strips on every edge, a layer on each face of the fronts, a
// laminated left side, and a laminated bottom where nothing is under it. The layers are solids here, so a door that reached its
// neighbour once laminated, or a joint whose dado moved with a layer, is an error row.
import { describe, expect, it } from "vitest";
import { normalize, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { cases } from "../plugins/verify-cases.testkit";
import { pieceBounds, piecesOf } from "./pieces";
import { fitReport } from "./report";

const L = 0.0009;
const SHEETS = { lamName: "Test blue", lamThick: L, lamEdges: true, lamFronts: true, lamUnder: "same", band: true, bandCount: 1, bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandPremill: 0, endLeft: "laminate" } as const;

const refused: string[] = [];
let built = 0;

describe("the fit report of every case, laminated", () => {
  it.each(cases.map((c) => c.id))("%s", (id) => {
    const c = cases.find((x) => x.id === id)!;
    const s = normalize({ ...c.s, ...SHEETS } as never, c.metric) as Sizes;
    const planned = planCabinet(s, c.metric);
    const r = fitReport(id, planned, s);
    if (r.error) {
      refused.push(`${id}: ${r.error}`);
      return;
    }
    built++;
    expect(r.rows.filter((x) => x.level === "error").map((x) => `${x.id} ${x.a} / ${x.b}: ${x.text}`)).toEqual([]);
    expect(r.order.locked).toEqual([]);
    // Each piece's solids fill its finished size, and nothing more.
    for (const p of piecesOf(planned.parts as Part[])) {
      const { lo, hi } = pieceBounds(p);
      for (const k of [0, 1, 2] as const) expect(hi[k] - lo[k], `${id} ${p.name} axis ${k}`).toBeCloseTo(p.finished[k], 9);
    }
  }, 120000);

  it("builds nearly all of them, and says why it does not build the rest", () => {
    expect(built).toBeGreaterThan(60);
    expect(refused).toMatchInlineSnapshot(`
      [
        "preset farmhouse (inch): This sink needs a base cabinet at least 914.4 mm (36.000 in) wide; this one is 913.5 mm (35.965 in).",
        "inch through dados: Through dados run out of the sides' front edge, where Band 1 (0.9 mm) would cover them: choose Dado ends > Stopped, or set Edge banding for the carcass to None.",
        "metric through dados, fixed shelves 2: Through dados run out of the sides' front edge, where Band 1 (0.9 mm) would cover them: choose Dado ends > Stopped, or set Edge banding for the carcass to None.",
      ]
    `);
  });
});

describe("a laminated front's faces, as solids", () => {
  it("is the door's wood with a layer in front and one behind, over the strips on its edges", () => {
    const s = normalize({ ...cases.find((c) => c.id === "preset wall (inch)")!.s, ...SHEETS } as never, false) as Sizes;
    const door = piecesOf(planCabinet(s, false).parts as Part[]).find((p) => /door$/i.test(p.name))!;
    const faces = door.solids.filter((x) => / laminate \d$/.test(x.name));
    const bands = door.solids.filter((x) => / band /.test(x.name));
    expect(faces).toHaveLength(2);
    expect(bands).toHaveLength(4);
    expect(door.finished[1] - door.blank[1]).toBeCloseTo(2 * L, 12);
    for (const f of faces) {
      const b = pieceBounds({ ...door, solids: [f] });
      expect(b.hi[1] - b.lo[1]).toBeCloseTo(L, 12);
      expect(b.hi[0] - b.lo[0]).toBeCloseTo(door.finished[0], 12);
    }
    for (const x of bands) {
      const b = pieceBounds({ ...door, solids: [x] });
      expect(b.hi[1] - b.lo[1], "a strip is as wide as the wood").toBeCloseTo(door.blank[1], 12);
    }
  });
});
