// Laminate bought as sheets (plugins/cabinet-generator/laminate.js, docs/LAMINATE.md): what it takes off the wood, where the
// finished faces end up, and every piece to cut. The sizes are worked out again here from the typed ones, not with the
// builder's helpers: a typed size is the finished size, and each layer glued on comes off the wood.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, PRESETS, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { LAM_KEYS, pieceItem, readLaminate, readPiece, underFaces, withoutLaminate } from "../../plugins/cabinet-generator/laminate.js";
import { audit } from "../../plugins/cabinet-generator/mesh.js";
import { planCabinet, trimEnds } from "../../plugins/cabinet-generator/trim.js";

const IN = 0.0254;
const MM = 0.001;
const L = 0.9 * MM;
const T = 18.4 * MM;
const NAME = "Test blue";

/** The edges as strips of the sheet, both faces of the fronts. */
const SHEETS = { lamName: NAME, lamThick: L, lamEdges: true, lamFronts: true, band: true, bandCount: 1, bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandPremill: 0 } as const;
const base = { thickness: T, frontThickness: T };
const make = (preset: string, more: Partial<Sizes> = {}): Sizes => normalize({ ...applyPreset(defaults(false), preset as never, false), ...base, ...more }, false);

const part = (parts: Part[], name: string) => {
  const p = parts.find((x) => x.name === name);
  if (!p) throw new Error(`no ${name} among ${parts.map((x) => x.name).join(", ")}`);
  return p;
};
/** Where a part's finished box is: each copy's corner and size, its blank's corner moved out by `offset`. */
const finishedBox = (p: Part, k = 0) => {
  const off = p.offset ?? [0, 0, 0];
  const min = p.copies[k].at.map((v, i) => v - off[i]);
  return { min, max: min.map((v, i) => v + (p.finished ?? p.blank)[i]) };
};
/** Every piece on the shopping lists, one entry a kind and size, over all copies. */
const pieces = (parts: Part[]) => {
  const out = new Map<string, number>();
  for (const p of parts)
    for (const b of p.bom ?? []) {
      const r = readPiece(b.item);
      if (r) {
        const key = `${r.what} ${(r.along / MM).toFixed(1)} x ${(r.across / MM).toFixed(1)}${r.name === NAME ? "" : ` ${r.name}`}`;
        out.set(key, (out.get(key) ?? 0) + b.qty * p.copies.length);
      }
    }
  return out;
};
const mm = (m: number) => (Math.round((m / MM) * 10) / 10).toFixed(1);

describe("a cabinet with no sheet laminate", () => {
  it("is planned as before for every preset: no setting kept, no piece, no front thinned", () => {
    for (const { id: preset } of PRESETS) {
      const s = make(preset);
      expect(LAM_KEYS.some((k) => k in s), preset).toBe(false);
      const p = planCabinet(s, false);
      if (p.error) continue;
      expect(pieces(p.parts).size, preset).toBe(0);
      for (const x of p.parts) if (/door$|^Drawer front$/i.test(x.name)) expect(x.blank[1], `${preset} ${x.name}`).toBeCloseTo(T, 12);
    }
  });

  it("is the same to the byte once laminate was set and taken away again", () => {
    const s = make("wall", { endLeft: "laminate" });
    expect(JSON.stringify(withoutLaminate(normalize({ ...s, ...SHEETS, lamUnder: "same" }, false)))).toBe(JSON.stringify({ ...s, band: true, bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandCount: 1, bandPremill: 0 }));
  });
});

describe("an upper laminated on its fronts, edges, left side and bottom", () => {
  const W = 24 * IN, H = 30 * IN, D = 12 * IN;
  const s = make("wall", { ...SHEETS, width: W, height: H, depth: D, endLeft: "laminate", lamUnder: "same", doors: "one", hingeSide: "left", shopStep: 0 });
  const p = planCabinet(s, false);
  const g = s.gap;
  // Worked out again: the box is narrower by the side's layer and shorter by the bottom's, and stands in from both.
  const boxW = W - L, boxH = H - L;

  it("plans, and every part is one closed solid", () => {
    expect(p.error).toBeNull();
    for (const x of p.parts) expect(audit(x.mesh).problems, x.name).toEqual([]);
  });

  it("fills the typed size to the edge, the laminate's layer left clear on the side and underneath", () => {
    const left = finishedBox(part(p.parts, "Left side"));
    const right = finishedBox(part(p.parts, "Right side"));
    expect(left.min[0]).toBeCloseTo(L, 9);
    expect(right.max[0]).toBeCloseTo(W, 9);
    for (const b of [left, right]) {
      expect(b.min[1]).toBeCloseTo(0, 9);
      expect(b.max[1]).toBeCloseTo(D, 9);
      expect(b.min[2]).toBeCloseTo(L, 9);
      expect(b.max[2]).toBeCloseTo(H, 9);
    }
  });

  it("cuts the door's wood two layers thinner, and two strips narrower and shorter", () => {
    const door = part(p.parts, "Door");
    const [fw, fh] = [boxW - g, boxH - g];
    expect(door.finished!.map(mm)).toEqual([fw, T + 2 * L, fh].map(mm));
    expect(door.blank.map(mm)).toEqual([fw - 2 * L, T, fh - 2 * L].map(mm));
    const box = finishedBox(door);
    expect(box.max[1]).toBeCloseTo(0, 9);
    expect(box.min[1]).toBeCloseTo(-(T + 2 * L), 9);
    expect(box.min[2] - L).toBeCloseTo(g / 2, 9);
  });

  it("bores each hinge cup so it is Blum's 13 mm deep from the laminate and as far from the finished edge as typed", () => {
    const door = part(p.parts, "Door");
    // The cup's rings are on the wood's back face and its floor: the floor is 13 mm from the finished back.
    const ys = [...new Set(door.mesh.positions.map((v) => Math.round(v[1] * 1e7) / 1e7))].sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(0, 7);
    expect(ys[ys.length - 1]).toBeCloseTo(T, 7);
    const floor = ys[1];
    expect(T + L - floor).toBeCloseTo(13 * MM, 7);
    // The cup's near edge is the boring distance from the finished edge, a strip less from the wood's.
    const near = Math.min(...door.mesh.positions.filter((v) => Math.abs(v[1] - floor) < 1e-7).map((v) => v[0]));
    expect(near + L).toBeCloseTo(s.cupDistance, 4);
    expect(p.rows.find((r) => r[1].startsWith("Hinge cup"))![3]).toBe("12.1 mm");
  });

  it("lists every piece: faces, strips, the side and the bottom, and no banding", () => {
    const [fw, fh] = [boxW - g, boxH - g];
    const got = pieces(p.parts);
    expect(got.get(`door face ${mm(fh)} x ${mm(fw)}`)).toBe(2);
    expect(got.get(`edge strip ${mm(fh)} x ${mm(T)}`)).toBe(2);
    expect(got.get(`edge strip ${mm(fw)} x ${mm(T)}`)).toBe(2);
    expect(got.get(`edge strip ${mm(boxH)} x ${mm(T)}`)).toBe(2);
    expect(got.get(`side ${mm(H)} x ${mm(D)}`)).toBe(1);
    expect(got.get(`underside ${mm(boxW)} x ${mm(D)}`)).toBe(1);
    expect([...got.keys()].filter((k) => !/^(door face|edge strip|side|underside) /.test(k))).toEqual([]);
    expect(p.parts.flatMap((x) => x.bom ?? []).filter((b) => b.unit === "m")).toEqual([]);
    // A strip for each front edge of the box and its shelves, and four a door.
    const shelves = p.parts.filter((x) => x.name === "Shelf").reduce((n, x) => n + x.copies.length, 0);
    expect([...got].filter(([k]) => k.startsWith("edge strip")).reduce((n, [, q]) => n + q, 0)).toBe(4 + 4 + shelves);
  });

  it("lays the door's plywood whichever way packs best, and its laminate with the doors' grain", () => {
    expect(part(p.parts, "Door").grain).toBe("none");
    const across = planCabinet({ ...s, grainDoors: "horizontal" }, false);
    expect([...pieces(across.parts).keys()].some((k) => k === `door face ${mm(boxW - g)} x ${mm(boxH - g)}`)).toBe(true);
  });

  it("says what to do by hand", () => {
    const text = p.rows.map((r) => r.join(" ")).join("\n");
    expect(text).toContain("Underside laminate");
    expect(text).toContain("A light under it is fixed to the laminate");
    expect(text).toContain("open every hinge cup and pull hole through the laminate");
    expect(text).toContain(`${(T / IN).toFixed(3)} in of wood finishes ${((T + 2 * L) / IN).toFixed(3)} in`);
    expect(text).not.toMatch(/edgebander runs|m of band/);
  });
});

describe("the bottom", () => {
  it("takes another laminate, with its own thickness", () => {
    const s = make("wall", { ...SHEETS, lamUnder: "other", lamUnderName: "Oak", lamUnderThick: 0.7 * MM, shopStep: 0 });
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    expect(finishedBox(part(p.parts, "Left side")).min[2]).toBeCloseTo(0.7 * MM, 9);
    expect(pieces(p.parts).get(`underside ${mm(s.width)} x ${mm(s.depth)} Oak`)).toBe(1);
    expect([...pieces(p.parts).keys()].filter((k) => k.endsWith("Oak"))).toHaveLength(1);
  });
  it("is not laminated over a toe kick, which hides it", () => {
    const s = make("base", { ...SHEETS, lamUnder: "same" });
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    expect([...pieces(p.parts).keys()].some((k) => k.startsWith("underside"))).toBe(false);
    expect(finishedBox(part(p.parts, "Left side")).min[2]).toBe(0);
  });
  it("lifts the pulls with the box", () => {
    const on = make("wall", { ...SHEETS, doorPull: "vertical", doorLook: "bar", shopStep: 0 });
    const flat = planCabinet({ ...on, height: on.height - L }, false);
    const up = planCabinet({ ...on, lamUnder: "same" }, false);
    expect(up.grips!.length).toBeGreaterThan(0);
    up.grips!.forEach((q, i) => expect(q.z).toBeCloseTo(flat.grips![i].z + L, 9));
  });
});

describe("drawer faces", () => {
  it("are a layer thicker each side, their pull holes through the wood only", () => {
    const s = make("drawers", { ...SHEETS, drawerPull: "center", shopStep: 0 });
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    const fronts = p.parts.filter((x) => x.name === "Drawer front");
    expect(fronts.length).toBeGreaterThan(0);
    for (const f of fronts) {
      expect(f.blank[1]).toBeCloseTo(T, 9);
      expect(f.finished![1]).toBeCloseTo(T + 2 * L, 9);
      expect(audit(f.mesh).problems).toEqual([]);
      const b = finishedBox(f);
      expect(b.max[1]).toBeCloseTo(0, 9);
    }
    const n = fronts.reduce((k, f) => k + f.copies.length, 0);
    expect([...pieces(p.parts)].filter(([k]) => k.startsWith("drawer face")).reduce((k, [, q]) => k + q, 0)).toBe(2 * n);
    // Grain across: a face's length is its width.
    const f = fronts[0].finished!;
    expect(pieces(p.parts).has(`drawer face ${mm(f[0])} x ${mm(f[2])}`)).toBe(true);
  });
});

describe("what stands beside a cabinet", () => {
  it("an end panel is laminated on both faces and takes that much more of the row", () => {
    const s = make("base", { ...SHEETS, endLeft: "panel", endRight: "panel", endBand: "front", endStock: "carcass" });
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    const panel = finishedBox(part(p.parts, "Left end panel"));
    expect(panel.max[0]).toBeCloseTo(0, 9);
    expect(panel.min[0]).toBeCloseTo(-(T + 2 * L), 9);
    const right = finishedBox(part(p.parts, "Right end panel"));
    expect(right.min[0]).toBeCloseTo(s.width, 9);
    expect(trimEnds(s).left[0].width).toBeCloseTo(T + 2 * L, 12);
    // Its front flush with the doors, laminate and all.
    expect(panel.min[1]).toBeCloseTo(finishedBox(part(p.parts, p.parts.some((x) => x.name === "Door") ? "Door" : "Left door")).min[1], 9);
    expect([...pieces(p.parts)].filter(([k]) => k.startsWith("end panel face")).reduce((n, [, q]) => n + q, 0)).toBe(4);
  });
  it("a filler's and a skin's laminated face is where the bare one was", () => {
    const s = make("base", { ...SHEETS, endLeft: "filler", fillerLeft: 2 * IN, kickSkin: "carcass" });
    const p = planCabinet(s, false);
    expect(p.error).toBeNull();
    const filler = part(p.parts, "Left filler");
    expect(finishedBox(filler).min[1]).toBeCloseTo(0, 9);
    expect(filler.blank[1]).toBeCloseTo(T, 12);
    const skin = part(p.parts, "Toe kick skin");
    expect(finishedBox(skin).max[1]).toBeCloseTo(s.toeSetback, 9);
    expect(finishedBox(skin).min[1]).toBeCloseTo(s.toeSetback - T - L, 9);
    expect(pieces(p.parts).get(`filler face ${mm(s.height - s.toeKick)} x ${mm(2 * IN)}`)).toBe(1);
    expect(pieces(p.parts).get(`toe kick face ${mm(s.width + 2 * IN)} x ${mm(s.toeKick)}`)).toBe(1);
  });
  it("a bare toe kick is laminated, one behind a skin is not", () => {
    const count = (s: Sizes) => [...pieces(planCabinet(s, false).parts)].filter(([k]) => k.startsWith("toe kick face")).reduce((n, [, q]) => n + q, 0);
    expect(count(make("base", { ...SHEETS }))).toBe(1);
    expect(count(make("base", { ...SHEETS, kickSkin: "carcass" }))).toBe(1);
  });
});

describe("what cannot be built", () => {
  it("is refused in one line", () => {
    // The doors from a sheet of their own, 14 mm: 12.1 mm of cup leaves 1.9 mm.
    const thin = make("wall", { ...SHEETS, doorThickness: 14 * MM });
    expect(planCabinet(thin, false).error).toContain("hinge cup");
    // 15.1 mm of wood under 0.9 mm: the cup is 12.1 mm into it and keeps 3 mm. Bare, the same wood is too thin.
    const just = { doorThickness: 15.2 * MM } as const;
    expect(planCabinet(make("wall", { ...SHEETS, ...just }), false).error).toBeNull();
    expect(planCabinet(make("wall", just), false).error).toContain("hinge cup");
    expect(planCabinet(make("wall", { ...SHEETS, bandPremill: 1 * MM }), false).error).toContain("pre-mill to 0");
    expect(planCabinet({ ...make("wall", SHEETS), lamThick: 9 * MM }, false).error).toContain("measure the sheet");
  });
  it("a blind hole that would end in the laminate", () => {
    expect(() => underFaces("Door", [0.4, 0.02, 0.6], [], [{ axis: 1, at: 0.02, inward: -1, center: [0.1, 0.1], radius: 0.002, depth: 0.9 * MM }], 1, L)).toThrow("ends in its laminate");
  });
});

describe("a door's weight", () => {
  it("counts the laminate, which can ask for one more hinge", () => {
    // 600 kg/m3 of plywood and 1350 of laminate (the least density the makers give), against Blum's 6.8 kg for two hinges.
    const kg = (w: number, h: number, lam: number) => w * h * (T * 600 + 2 * lam * 1350) + 0.3;
    const size = { width: 23 * IN, height: 34 * IN, doors: "one", shopStep: 0 } as const;
    const hinges = (s: Sizes) => planCabinet(s, false).rows.filter((r) => r[1].startsWith("Hinge cup")).length;
    const g = defaults(false).gap;
    expect(kg(size.width - g, size.height - g, 0)).toBeLessThan(6.8);
    expect(kg(size.width - g, size.height - g, L)).toBeGreaterThan(6.8);
    expect(hinges(make("wall", size))).toBe(2);
    expect(hinges(make("wall", { ...size, ...SHEETS }))).toBe(3);
  });
});

describe("what is kept", () => {
  it("comes back from the document as it was, and stores nothing when there is none", () => {
    const s = make("wall", { ...SHEETS, lamUnder: "other", lamUnderName: "Oak", lamUnderThick: 0.7 * MM });
    expect(unpack(pack(s, false), false)).toEqual(s);
    expect(JSON.stringify(pack(make("wall"), false))).not.toContain("lam");
  });
  it("drops what is not a laminate", () => {
    expect(readLaminate({ lamName: "x", lamThick: 5 })).toEqual({});
    expect(readLaminate({ lamName: "a\u0000b", lamThick: L })).toEqual({});
    expect(readLaminate({ lamName: " x", lamThick: L })).toEqual({});
    expect(readLaminate({ lamThick: L, lamFronts: true })).toEqual({});
    expect(readLaminate({ lamName: "x", lamThick: L, lamEdges: "yes", lamUnder: "other" })).toEqual({ lamName: "x", lamThick: L });
  });
  it("a piece's text reads back as the piece, whatever the name", () => {
    for (const name of ["Test blue", "A, 3 mm: side 1 x 2 mm", "27112 · Shibori", "x".repeat(30)]) {
      const b = pieceItem({ name, thickness: L }, "door face", 0.7652, 0.6064, 2);
      expect(b.item.length).toBeLessThanOrEqual(128);
      const r = readPiece(b.item)!;
      expect(r.name).toBe(name);
      expect([r.thickness, r.along, r.across].map((v) => v / MM)).toEqual([0.9, 765.2, 606.4].map((v) => expect.closeTo(v, 6)));
    }
    for (const no of ["Edge banding, 0.9 mm, Test blue", "Laminate, x, 0.9 mm: side 0 x 5 mm", "Laminate flooring", null, 7]) expect(readPiece(no)).toBeNull();
  });
});
