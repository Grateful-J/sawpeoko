// A bought trash pull-out (cabinet.js TRASH_KITS): the cabinet is a box with one full-height
// front; no drawer box, no runners, nothing drilled in the sides for it. The kit's least opening
// (frameless, inside the box) is refused short, by width, depth and height.
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan, TRASH_KITS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";

const IN = 0.0254;
// The 4VLWCSC cabinet as the preset made it before the preset moved to the 4WCSC: 15 in (400 mm), 23 1/4 in (590 mm) deep.
const kit = (over: Partial<Sizes> = {}, m = false): Sizes =>
  normalize({ ...applyPreset(defaults(m), "trash-kit", m), trashUnit: "rv-4vlwcsc", width: m ? 0.4 : 15 * IN, depth: m ? 0.59 : 23.25 * IN, ...over }, m);
const names = (s: Sizes, m = false) => plan(s, m).parts.flatMap((p) => p.copies.map((c) => c.name ?? p.name));

describe("Rev-A-Shelf 4VLWCSC-1550DM-1", () => {
  const K = TRASH_KITS["rv-4vlwcsc"];

  it("the sizes are the retailers' (11-3/4 x 21-3/4 x 24 in inside, frameless)", () => {
    expect(K.open).toEqual({ width: 11.75, depth: 21.75, height: 24 });
    expect(K.sku).toBe("4VLWCSC-1550DM-1");
  });

  it("a 15 in box builds: one front carrying the kit, no drawer box and no runner holes", () => {
    const s = kit();
    expect(s.width).toBeCloseTo(15 * IN, 12);
    const p = plan(s, false);
    expect(p.error).toBeNull();
    const n = names(s);
    expect(n).toContain("Drawer 1 front");
    expect(n.some((x) => /Drawer 1 (left|right|sub-front|back|bottom)/.test(x))).toBe(false);
    expect(p.runner).toBeNull();
    expect(p.rows.some((r) => /runner screw/i.test(r[1]))).toBe(false);
    const front = p.parts.find((x) => x.name === "Drawer front")!;
    expect(front.bom).toEqual(expect.arrayContaining([expect.objectContaining({ sku: K.sku, qty: 1 })]));
    expect(front.bom!.some((b) => /runner|locking/i.test(b.item))).toBe(false);
    // The front is the full height, as a built pull-out's.
    const built = plan(normalize({ ...s, trashUnit: "built" }, false), false);
    const bf = built.parts.find((x) => x.name === "Drawer front")!;
    expect(front.blank).toEqual(bf.blank);
  });

  it("refuses a box too narrow inside, and builds one just wide enough", () => {
    const t = (23 / 32) * IN;
    const at = (w: number) => plan(kit({ width: w }), false).error;
    expect(at(11.75 * IN + 2 * t)).toBeNull();
    expect(at(11.75 * IN + 2 * t - 0.001 * IN)).toMatch(/needs 298\.5 mm \(11\.750 in\) inside a frameless box; this one is 298\.4 mm/);
    expect(at(13 * IN)).toMatch(/at least 335 mm \(13\.188 in\) wide/);
  });

  it("refuses too little depth or height inside", () => {
    expect(plan(kit({ depth: 22 * IN }), false).error).toMatch(/of depth inside/);
    // 24 in inside: 34 1/2 tall less a 4 in kick and two 23/32 rails is 29.06; a 9 in kick leaves 24.06.
    expect(plan(kit({ toeKick: 9 * IN }), false).error).toBeNull();
    expect(plan(kit({ toeKick: 9.1 * IN }), false).error).toMatch(/of height inside/);
  });

  it("an opening wider than the 15 in it is listed for builds, with a Check row", () => {
    const p = plan(kit({ width: 18 * IN }), false);
    expect(p.error).toBeNull();
    expect(p.rows.some((r) => r[4] === "Check" && /listed for openings up to 15 in/.test(r[1]))).toBe(true);
    expect(plan(kit(), false).rows.some((r) => /listed for openings/.test(r[1]))).toBe(false);
  });

  it("metric: 590 deep is enough with an inset front", () => {
    expect(plan(kit({}, true), true).error).toBeNull();
    expect(plan(kit({ front: "inset" }, true), true).error).toBeNull();
    expect(plan(kit({ depth: 0.56 }, true), true).error).toMatch(/of depth inside/);
  });

  it("an old document with no trashUnit is a built pull-out", () => {
    const s = normalize({ ...defaults(false), layout: "trash" } as unknown as Record<string, unknown>, false);
    expect(s.trashUnit).toBe("built");
  });
});

describe("Rev-A-Shelf 4WCSC-1550DM-1", () => {
  const K = TRASH_KITS["rv-4wcsc"];
  // The owner's carcass sheet, as measured: 0.752 in.
  const t = 0.752 * IN;
  const slim = (over: Partial<Sizes> = {}) => normalize({ ...applyPreset(defaults(false), "trash", false), trashUnit: "rv-4wcsc", thickness: t, frontThickness: t, width: 13.5625 * IN, ...over }, false);

  it("the sizes are BeyondStyle's (12 x 22-1/8 x 23-5/8 in inside, face frame or frameless)", () => {
    expect(K.open).toEqual({ width: 12, depth: 22.125, height: 23.625 });
    expect(K.sku).toBe("4WCSC-1550DM-1");
    expect(K.widest).toBeNull();
  });

  it("13 1/2 in on 0.752 in sides is 11.996 in inside: refused, with the width that works", () => {
    // 13.5 - 2 x 0.752 = 11.996 < 12. Least: 12 + 1.504 = 13.504 in (343.0 mm).
    expect(plan(slim({ width: 13.5 * IN }), false).error).toMatch(/needs 304\.8 mm \(12\.000 in\) inside a frameless box; this one is 304\.7 mm \(11\.996 in\) inside\. Make the cabinet at least 343 mm \(13\.504 in\) wide/);
    expect(plan(slim({ width: 13.504 * IN }), false).error).toBeNull();
  });

  it("13 9/16 in by 23 1/4 in deep builds: one front carrying the kit, no runners, no widest-opening check", () => {
    const s = slim();
    const p = plan(s, false);
    expect(p.error).toBeNull();
    expect(p.runner).toBeNull();
    const front = p.parts.find((x) => x.name === "Drawer front")!;
    expect(front.bom).toEqual(expect.arrayContaining([expect.objectContaining({ sku: "4WCSC-1550DM-1", qty: 1 })]));
    expect(p.rows.some((r) => /listed for openings/.test(r[1]))).toBe(false);
    // Inside 13.5625 - 1.504 = 12.0585 in wide.
    expect(p.rows.find((r) => r[0] === "Trash pull-out")![1]).toMatch(/Needs 12 x 22\.125 x 23\.625 in inside .* this box is 306\.3 mm \(12\.059 in\) x/);
  });

  it("needs 22-1/8 in of depth and 23-5/8 in of height inside", () => {
    expect(plan(slim({ depth: 22.5 * IN }), false).error).toMatch(/needs 562 mm \(22\.125 in\) of depth inside/);
    // 34 1/2 tall less two 0.752 rails is 32.996; a 9.371 in kick leaves 23.625.
    expect(plan(slim({ toeKick: 9.37 * IN }), false).error).toBeNull();
    expect(plan(slim({ toeKick: 9.4 * IN }), false).error).toMatch(/of height inside/);
  });

  it("the slim preset is 13 3/4 x 24 in (350 x 610 mm), and builds with an overlay or an inset front", () => {
    const pre = (m: boolean, over: Partial<Sizes> = {}) => normalize({ ...applyPreset(defaults(m), "trash-kit", m), ...over }, m);
    const s = pre(false);
    expect(s.trashUnit).toBe("rv-4wcsc");
    expect(s.width).toBeCloseTo(13.75 * IN, 12);
    expect(s.depth).toBeCloseTo(24 * IN, 12);
    for (const m of [false, true]) {
      expect(plan(pre(m), m).error).toBeNull();
      expect(plan(pre(m, { front: "inset" }), m).error).toBeNull();
    }
    // On the owner's sheet: 13.75 - 1.504 = 12.246 in inside.
    expect(plan(pre(false, { thickness: t, frontThickness: t }), false).rows.find((r) => r[0] === "Trash pull-out")![1]).toMatch(/this box is 311 mm \(12\.246 in\) x/);
  });

  it("the 4VLWCSC cabinet already saved is the same with the 4WCSC beside it", () => {
    const old = normalize({ ...slim(), trashUnit: "rv-4vlwcsc", width: 15 * IN }, false);
    expect(old.trashUnit).toBe("rv-4vlwcsc");
    expect(plan(old, false).rows.find((r) => r[0] === "Trash pull-out")![1]).toMatch(/^Rev-A-Shelf 4VLWCSC-1550DM-1: .* Needs 11\.75 x 21\.75 x 24 in inside/);
  });
});

// The numbers here are typed from the makers' sheets, in mm, not taken from the planner:
// Rev-A-Shelf 4WCSC-1550DM-1_CUST sheet 1 (282.8 across; 30 a pair; 492 first to last; the front's
// 72.4 up and 228.6 more, 318.5 to 379.4 apart) and Blum's 569R sheet (37 from the front, then 30, 432, 30).
describe("the 4WCSC's screw marks", () => {
  const BACK = [37, 37 + 30, 37 + 30 + 432, 37 + 30 + 432 + 30];
  const ACROSS = 282.8;
  const UP = [72.4, 72.4 + 228.6];
  const sized = (over: Partial<Sizes> = {}, m = false) => normalize({ ...applyPreset(defaults(m), "trash-kit", m), hingeMarks: true, ...over }, m);
  type P = ReturnType<typeof plan>;
  const part = (p: P, name: string) => p.parts.find((x) => x.name === name)!;
  /** Round holes with their mouths in one face of a part: where in the cabinet, and how wide and deep, in mm. */
  const holes = (x: P["parts"][number], axis: 1 | 2) => {
    const k = axis === 1 ? 2 : 1;
    const { positions: v, faces } = x.mesh;
    const mouth = x.blank[axis];
    const out: { x: number; k: number; dia: number; deep: number }[] = [];
    const mid = (n: number[]) => (Math.min(...n) + Math.max(...n)) / 2;
    for (const f of faces) for (const ring of f.slice(1)) {
      const pts = ring.map((i) => v[i]);
      if (!pts.every((q) => Math.abs(q[axis] - mouth) < 1e-7)) continue;
      const xs = pts.map((q) => q[0]), ks = pts.map((q) => q[k]);
      const at = [mid(xs), mid(ks)];
      const r = (Math.max(...xs) - Math.min(...xs)) / 2;
      const under = v.filter((q) => Math.hypot(q[0] - at[0], q[k] - at[1]) < r + 1e-6).map((q) => mouth - q[axis]);
      out.push({ x: (at[0] + x.copies[0].at[0]) * 1000, k: (at[1] + x.copies[0].at[k]) * 1000, dia: r * 2000, deep: Math.max(...under) * 1000 });
    }
    return out.sort((a, b) => a.x - b.x || a.k - b.k);
  };

  for (const m of [false, true]) it(`Value Line requires a separate fit check, ${m ? "metric" : "inch"}`, () => {
    const plain = applyPreset(sized({}, m), "trash-value", m);
    expect(plain.trashUnit).toBe("rv-4vlwcsc");
    expect(holes(part(plan(plain, m), "Bottom"), 2)).toHaveLength(0);
    const s = normalize({ ...plain, hingeMarks: false, valueLineMarks: "checked" }, m);
    const p = plan(s, m);
    expect(p.error).toBeNull();
    const bottom = holes(part(p, "Bottom"), 2);
    const front = holes(part(p, "Drawer front"), 1).filter(h => h.deep < 3);
    expect(bottom).toHaveLength(4);
    expect(front).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      const sign = i < 2 ? -1 : 1;
      expect(bottom[i].x).toBeCloseTo(500 * s.width + sign * 85.52, 4);
      expect(bottom[i].k).toBeCloseTo(i % 2 ? 507.98 : 43.74, 4);
      expect(front[i].x).toBeCloseTo(500 * s.width + sign * 155, 4);
      expect(front[i].k).toBeCloseTo((s.toeKick + s.thickness) * 1000 + (i % 2 ? 233.88 : 81.88), 4);
      for (const h of [front[i], bottom[i]]) {
        expect(h.dia).toBeCloseTo(4, 4);
        expect(h.deep).toBeCloseTo(2, 4);
      }
    }
    expect(applyPreset(s, "trash-value", m).valueLineMarks).toBeUndefined();
    expect(normalize({ ...s, trashUnit: "rv-4wcsc" }, m).valueLineMarks).toBeUndefined();
    for (const over of [{ hardware: false }, { front: "inset" }, { valueLineMarks: "review" }, { valueLineMarks: "yes" }]) {
      const bad = plan(normalize({ ...s, ...over } as Record<string, unknown>, m), m);
      expect(bad.error).toMatch(/Value Line/);
      expect(bad.parts).toHaveLength(0);
    }
  });

  for (const m of [false, true]) it(`eight in the bottom's inside face, where the makers draw them, ${m ? "metric" : "inch"}`, () => {
    const s = sized({}, m);
    const p = plan(s, m);
    expect(p.error).toBeNull();
    const got = holes(part(p, "Bottom"), 2);
    expect(got).toHaveLength(8);
    const mid = (s.width * 1000) / 2;
    const want = [-1, 1].flatMap((side) => BACK.map((y) => [mid + (side * ACROSS) / 2, y]));
    got.forEach((h, i) => {
      expect(h.x).toBeCloseTo(want[i][0], 3);
      expect(h.k).toBeCloseTo(want[i][1], 3);
      expect(h.dia).toBeGreaterThan(3.9);
      expect(h.dia).toBeLessThan(4.01);
      expect(h.deep).toBeCloseTo(2, 3);
    });
    const row = p.rows.find((r) => r[0] === "Bottom" && /pull-out's frame/.test(r[1]))!;
    expect(row[1]).toMatch(/8 marks: 282\.8 mm apart side to side, centred; 37, 67, 499 and 529 mm from the front edge, inside face/);
    expect(row.slice(2)).toEqual(["4 mm", "2 mm", "CNC"]);
    expect(p.rows.find((r) => r[0] === "Trash pull-out")![1]).toMatch(/Its screws are marked$/);
  });

  for (const m of [false, true]) it(`four in the back of the front, in reach of its sliding brackets, ${m ? "metric" : "inch"}`, () => {
    const s = sized({ drawerPull: "none" }, m);
    const p = plan(s, m);
    const front = part(p, "Drawer front");
    const got = holes(front, 1);
    expect(got).toHaveLength(4);
    const floor = (part(p, "Bottom").copies[0].at[2] + s.thickness) * 1000;
    expect(got.map((h) => Math.round((h.k - floor) * 1000) / 1000)).toEqual([...UP, ...UP].map((u) => Math.round(u * 1000) / 1000));
    const apart = got[2].x - got[0].x;
    expect(apart).toBeGreaterThanOrEqual(318.5);
    expect(apart).toBeLessThanOrEqual(379.4);
    expect((got[0].x + got[2].x) / 2).toBeCloseTo((s.width * 1000) / 2, 3);
    // A bracket ends 9.65 mm past its screw on the drawing: it does not show past the front.
    expect(got[0].x - front.copies[0].at[0] * 1000).toBeGreaterThanOrEqual(9.65);
    for (const h of got) expect(h.deep).toBeCloseTo(2, 3);
  });

  it("a wide front puts them in the middle of the brackets' reach", () => {
    const got = holes(part(plan(sized({ width: 18 * IN, drawerPull: "none" }), false), "Drawer front"), 1);
    expect(got[2].x - got[0].x).toBeCloseTo(348, 3);
  });

  it("without them it is what it was, and with them only those two parts and their rows differ", () => {
    for (const m of [false, true]) {
      const { hingeMarks: _, ...plain } = sized({}, m);
      const off = plan(normalize(plain, m), m);
      expect(plan(sized({ hingeMarks: false }, m), m)).toEqual(off);
      expect(off.rows.find((r) => r[0] === "Trash pull-out")![1]).toMatch(/Nothing drilled for it$/);
      const on = plan(sized({}, m), m);
      const rest = (p: P) => p.parts.filter((x) => x.name !== "Bottom" && x.name !== "Drawer front");
      expect(rest(on)).toEqual(rest(off));
      expect(on.parts.map((x) => [x.name, x.blank, x.copies, x.bom])).toEqual(off.parts.map((x) => [x.name, x.blank, x.copies, x.bom]));
    }
    // The Value Line's drawing was not read: it has none, asked for or not.
    const { hingeMarks: _, ...v } = kit({ hingeMarks: true });
    expect(plan(kit({ hingeMarks: true }), false).parts).toEqual(plan(normalize(v, false), false).parts);
  });

  it("is not cut where no sheet says, and the list says why: an inset front, laminate glued on after, a front too narrow", () => {
    const said = (p: P) => p.rows.filter((r) => r[4] === "Check" && /not marked/.test(r[1])).map((r) => r[1]);
    const inset = plan(sized({ front: "inset", drawerPull: "none" }), false);
    expect(inset.error).toBeNull();
    expect(holes(part(inset, "Bottom"), 2)).toEqual([]);
    expect(holes(part(inset, "Drawer front"), 1)).toEqual([]);
    expect(said(inset)).toEqual([expect.stringMatching(/not one set in\. Use the template in its box/)]);
    const lam = plan(sized({ drawerPull: "none", lamName: "Laminate", lamThick: 1e-3, lamFronts: true, lamEdges: true, band: true, bandCount: 1, band1Size: "custom", band1Thick: 1e-3, band1Name: "Laminate", bandPremill: 0 } as Partial<Sizes>), false);
    expect(lam.error).toBeNull();
    expect(holes(part(lam, "Bottom"), 2)).toHaveLength(8);
    expect(holes(part(lam, "Drawer front"), 1)).toEqual([]);
    expect(said(lam)).toEqual([expect.stringContaining("Project setup > Stock")]);
    // Thin sides: 13.42 in outside is 12.02 inside, and its front is under 318.5 + 2 x 10 mm.
    const thin = plan(sized({ width: 13.42 * IN, thickness: 0.7 * IN, drawerPull: "none" }), false);
    expect(thin.error).toBeNull();
    expect(holes(part(thin, "Bottom"), 2)).toHaveLength(8);
    expect(holes(part(thin, "Drawer front"), 1)).toEqual([]);
    expect(said(thin)).toEqual([expect.stringMatching(/too narrow for them, 318\.5 mm apart at the least/)]);
    expect(plan(sized({ hardware: false }), false).rows.some((r) => /Trash pull-out's (frame|brackets)/.test(r[1]))).toBe(false);
  });

  it("refuses a pull hole on a bracket's mark", () => {
    const s = sized({ drawerPull: "none" });
    const p = plan(s, false);
    const front = part(p, "Drawer front");
    const mark = holes(front, 1)[1];
    const down = front.copies[0].at[2] + front.blank[2] - mark.k / 1000;
    const spacing = holes(front, 1)[3].x / 1000 - mark.x / 1000;
    expect(plan(sized({ drawerPull: "top", drawerPullFromTop: down, pullSpacing: spacing }), false).error).toMatch(/bracket screw's mark runs into a pull hole\. Move the pull\./);
  });
});

describe("the kit on a project sheet", () => {
  it("cuts its front from the sheet the cabinet names, or the doors' own", () => {
    const front = (over: Partial<Sizes>) => plan(kit(over), false).parts.find((p) => p.name === "Drawer front")!.material;
    expect(front({})).toBe("Drawer front plywood");
    expect(front({ stock: "Laminated birch" })).toBe("Drawer front plywood · Laminated birch");
    expect(front({ stock: "Baltic birch", doorStock: "Laminated birch" })).toBe("Drawer front plywood · Laminated birch");
  });
});
