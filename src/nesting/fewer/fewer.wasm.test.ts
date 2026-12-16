// @vitest-environment node
// "Try for fewer sheets" on a kitchen made by the Cabinet generator and nested by the real kernel.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, plan, PRESETS } from "../../../plugins/cabinet-generator/cabinet.js";
import { defaultShop } from "../../cam/store";
import { cncSettings } from "../../components/NestingSection";
import type { DocState, FaceInfo, Nesting, NestSettings, Placement, StockPiece, V3 } from "../../kernel/types";
import { shapesOf, unturned } from "../../progress/shape";
import { sheetC2d, sheetTime } from "../c2dJob";
import { newDoc, pkg } from "../cabinetNest.testkit";
import { cutProblems, nestProblems, routerShare, routerSheetProblems } from "../cnc";
import { nestingDxf } from "../dxf";
import { jobSheets } from "../jobsheet";
import { measureNest } from "../measure";
import { reasonText } from "../format";
import { sheetSetOps } from "../sheetset";
import { cncDxfOptions } from "../tool-layers";
import { canTryFewer, movable } from "./can";
import { whatIsWrong } from "./check";
import { straightCuts } from "./cuts";
import { fewerSheets } from "./fewer";

const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const IN = 0.0254;

/** Cabinets side by side in one document, on 4 x 4 plywood with CNC spacing; grain free (Project
 * setup's box), as the owner cuts, or with the sheets' grain along their length. */
async function kitchen(ids: string[], metric = false, extra: Partial<NestSettings> = {}, grain: "none" | "length" = "length") {
  const d = await newDoc();
  ids.forEach((id, i) => {
    const s = applyPreset(defaults(metric), id, metric);
    const p = plan(s, metric);
    expect(p.error, id).toBeNull();
    d.apply_named_batch(JSON.stringify({ name: "Generate cabinet", ops: [importOp(p.parts, [i * 2, 0, 0], `${s.name} ${i + 1}`, `${s.name} ${i + 1}`, Object.values(MATERIALS))] }));
  });
  const nest = () => JSON.parse(d.nest("{}")) as Nesting;
  d.apply_op(JSON.stringify(sheetSetOps(nest().library, 48 * IN, 48 * IN, metric).op));
  if (grain === "none") for (const stock of nest().library.stocks.filter((x) => x.kind === "sheet")) d.apply_op(JSON.stringify({ op: "define_stock", stock: { ...stock, grain }, replace: stock.name }));
  d.apply_op(JSON.stringify({ op: "set_nest_settings", settings: { ...nest().library.settings, ...cncSettings(metric), ...extra } }));
  const measure = (n: Nesting) =>
    measureNest(
      {
        faces: async (o: number) => JSON.parse(d.faces_json(o)) as FaceInfo[],
        outline: async (_k: string, owner: number, index: number) => JSON.parse(d.outline("face", owner, index)) as V3[][],
        cutList: async (o: unknown) => JSON.parse(d.cut_list(JSON.stringify(o))),
      },
      (JSON.parse(d.state_json()) as DocState).graph.objects,
      n,
    );
  return { n: nest(), measure };
}
const all = (PRESETS as { id: string }[]).map((p) => p.id);
const CUT = ["x", "y", "dx", "dy", "turned"];
/** A part without where it lies. */
const who = (q: Placement) => JSON.stringify(Object.entries(q).filter(([k]) => !CUT.includes(k)).sort());

run("a kitchen on fewer sheets", () => {
  let n: Nesting;
  let got: Nesting;
  let measure: Awaited<ReturnType<typeof kitchen>>["measure"];
  beforeAll(async () => {
    ({ n, measure } = await kitchen([...all, ...all], false, { share: true }, "none"));
    got = fewerSheets(n);
  }, 60_000);

  it("takes fewer CNC sheets, and says how many the usual layout takes", () => {
    expect(canTryFewer(n)).toBe(true);
    expect(got.totals.sheets).toBeLessThan(n.totals.sheets);
    expect(got.fewer!.was).toBe(n.totals.sheets);
    expect(got.fewer!.least).toBeLessThanOrEqual(got.totals.sheets);
  });

  it("has the same parts, every one once, its own size, inside the margin and a full gap from the rest", () => {
    // Worked out here from the numbers on the sheets alone, not with the check the app runs.
    expect(got.pieces.flatMap((p) => p.placements).map(who).sort()).toEqual(n.pieces.flatMap((p) => p.placements).map(who).sort());
    expect(got.unplaced).toEqual(n.unplaced);
    for (const p of got.pieces.filter((x) => x.kind === "sheet")) {
      const mm = (v: number) => Math.round(v * 1e6) / 1e3;
      for (const [i, q] of p.placements.entries()) {
        expect([mm(q.dx), mm(q.dy)].sort()).toEqual([mm(q.size[1]), mm(q.size[2])].sort());
        expect(mm(Math.min(q.x, q.y, p.length - q.x - q.dx, p.width - q.y - q.dy))).toBeGreaterThanOrEqual(12.7);
        for (const o of p.placements.slice(i + 1)) {
          const gap = Math.max(o.x - q.x - q.dx, q.x - o.x - o.dx, o.y - q.y - q.dy, q.y - o.y - o.dy);
          expect(mm(gap)).toBeGreaterThanOrEqual(mm(n.settings.kerf));
        }
      }
    }
  });

  it("adds up: the same wood on less sheet", () => {
    const sum = (x: Nesting, f: (p: StockPiece) => number) => x.pieces.reduce((s, p) => s + f(p), 0);
    expect(got.totals.parts_area).toBeCloseTo(n.totals.parts_area, 9);
    expect(got.totals.stock_area).toBeCloseTo(sum(got, (p) => p.length * p.width), 9);
    expect(got.totals.efficiency).toBeCloseTo(sum(got, (p) => p.placements.reduce((s, q) => s + q.dx * q.dy, 0)) / sum(got, (p) => p.length * p.width), 9);
    expect(got.pieces.map((p) => p.index)).toEqual(got.pieces.map((_, i) => i + 1));
    for (const [i, g] of got.totals.groups.entries()) {
      const own = got.pieces.filter((p) => p.group === i);
      expect([g.count, own.map((p) => p.seq), [...new Set(own.map((p) => p.count))]]).toEqual([own.length, own.map((_, k) => k + 1), [own.length]]);
      expect(g.parts).toBe(n.totals.groups[i].parts);
    }
    for (const p of got.pieces) expect(p.waste_area).toBeCloseTo(p.stock_area - p.parts_area, 12);
    expect(got.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(got.hash).not.toBe(n.hash);
  });

  it("cuts every part the same: its holes, dados and outline", async () => {
    const [a, b] = [unturned(n), unturned(got)];
    expect([...shapesOf(b, await measure(b))].sort()).toEqual([...shapesOf(a, await measure(a))].sort());
  }, 60_000);

  it("passes the checks a file goes through, and its Carbide Create files are made", async () => {
    const r = routerShare(got);
    const m = await measure(r);
    expect(m.skipped).toEqual([]);
    expect([...nestProblems(got, "sixteenth", reasonText), ...routerSheetProblems(got, "sixteenth"), ...cutProblems(r, m, "sixteenth")]).toEqual([...nestProblems(n, "sixteenth", reasonText), ...routerSheetProblems(n, "sixteenth")]);
    const usual = routerShare(n);
    const before = await measure(usual);
    const shop = { ...defaultShop(), profileTool: "seed-downcut" };
    const options = { hold: "tabs", through: 0.5, chips: true } as const;
    /** Every sheet's Carbide Create file: what refused it, and the minutes it cuts in all. */
    const job = (whole: Nesting, share: Nesting, at: typeof m) => {
      const sheets = jobSheets(whole, at, shop, "sixteenth", "Kitchen", () => "Cabinet 1");
      const why: string[] = [];
      let minutes = 0;
      share.pieces.forEach((_, index) => {
        const input = { n: share, index, sheet: sheets[index], dxf: nestingDxf(share, "lwpolyline", at.features, { piece: index, overcut: true, ...cncDxfOptions(sheets[index]) }), shop, options };
        const res = sheetC2d(input);
        if (!res.ok) why.push(...res.why);
        const time = sheetTime(input);
        if (time.ok) minutes += time.time.total;
      });
      return { why, minutes };
    };
    const { why, minutes } = job(got, r, m);
    expect(why).toEqual([]);
    // No more machine time: the same cuts, give or take the moves between parts.
    const was = job(n, usual, before);
    expect(was.why).toEqual([]);
    expect(was.minutes).toBeGreaterThan(100);
    expect(minutes / was.minutes).toBeLessThan(1.005);
  }, 60_000);

  it("is the same every time", () => {
    expect(fewerSheets(n)).toEqual(got);
  });

  it("is turned down when it is wrong", () => {
    const old = n.pieces.filter((p) => p.group === got.pieces.find(movable)!.group && movable(p));
    const next = got.pieces.filter((p) => p.group === old[0].group && movable(p));
    expect(whatIsWrong(old, next)).toBeNull();
    const bad = (f: (p: StockPiece[]) => void) => {
      const copy = structuredClone(next);
      f(copy);
      return whatIsWrong(old, copy);
    };
    const two = next.findIndex((p) => p.placements.length > 1);
    expect(bad((p) => void p[0].placements.pop())).toMatch(/is missing$/);
    expect(bad((p) => void p[1].placements.unshift(p[0].placements[0]))).toMatch(/is there twice|too close/);
    expect(bad((p) => void p.push({ ...p[0], placements: [p[0].placements[0]] }))).toMatch(/is there twice/);
    expect(bad((p) => void (p[0].placements[0].x = 0.01))).toMatch(/over the sheet's margin/);
    expect(bad((p) => void (p[0].placements[0].dx += 0.001))).toMatch(/not its own size/);
    expect(bad((p) => void (p[0].placements[0].size = [0.018, 0.1, 0.1]))).toMatch(/changed size/);
    expect(bad((p) => void Object.assign(p[two].placements[1], { x: p[two].placements[0].x, y: p[two].placements[0].y }))).toMatch(/too close|margin/);
    // A tenth of a millimetre under the gap is under the gap.
    expect(bad((p) => {
      for (const s of p)
        for (const a of s.placements)
          for (const b of s.placements)
            if (Math.abs(b.x - a.x - a.dx - s.kerf) < 1e-9 && b.y < a.y + a.dy && a.y < b.y + b.dy) return void (b.x -= 1e-4);
    })).toMatch(/too close/);
    expect(bad((p) => {
      const q = p.flatMap((s) => s.placements)[0];
      for (const s of p) s.grain = "length";
      q.grain = "length";
      q.turned = !q.turned;
      [q.dx, q.dy] = [q.dy, q.dx];
    })).toMatch(/across its grain/);
    expect(bad((p) => void (p[0].kerf = 0.001))).toMatch(/another sheet/);
    expect(bad((p) => void (p[0].placements[0].x = NaN))).not.toBeNull();
  });
});

run("what it leaves alone", () => {
  it("is every nesting it cannot better: the same sheets to the last number", async () => {
    for (const id of all) {
      const { n } = await kitchen([id]);
      const { fewer, ...got } = fewerSheets(n);
      expect(fewer!.was).toBe(n.totals.sheets);
      if (fewer!.least !== undefined) expect(fewer!.least).toBeLessThanOrEqual(got.totals.sheets);
      if (got.totals.sheets === n.totals.sheets) expect(got).toEqual(n);
    }
  }, 60_000);

  it("is boards, the track saw's sheets, matched fronts, and every other layout", async () => {
    const { n } = await kitchen([...all, ...all], false, { share: true }, "none");
    // Two parts of the first sheet kept together: that sheet stays as it is.
    const kept = structuredClone(n);
    const first = kept.pieces.findIndex((p) => movable(p) && p.placements.length > 1);
    for (const [k, q] of kept.pieces[first].placements.slice(0, 2).entries()) q.together = { key: "doors", index: k, n: k + 1, of: 2, stack: "along" };
    const got = fewerSheets(kept);
    const same = got.pieces.find((p) => p.placements.some((q) => q.together))!;
    expect([same.placements, same.cuts]).toEqual([kept.pieces[first].placements, kept.pieces[first].cuts]);
    const still = (x: Nesting) => x.pieces.filter((p) => p.kind === "board" || p.saw).map(({ index: _i, ...p }) => p);
    expect(still(got)).toEqual(still(kept));
    for (const settings of [{ finishSaw: true }, { blank: { axis: "length", size: 24 * IN } }] as unknown as Partial<NestSettings>[]) {
      const other = { ...n, settings: { ...n.settings, ...settings } };
      expect(canTryFewer(other)).toBe(false);
      expect(fewerSheets(other)).toEqual({ ...other, fewer: { was: n.totals.sheets } });
    }
    expect(canTryFewer({ ...n, algorithm: "guillotine" })).toBe(false);
  }, 60_000);
});

run("the cuts that free a sheet's parts", () => {
  it("are the kernel's, on every sheet it lays out, straight cuts or not", async () => {
    let sheets = 0;
    let loose = 0;
    for (const metric of [false, true])
      for (const algorithm of ["maxrects", "guillotine"] as const) {
        const { n } = await kitchen(all, metric, { algorithm, share: true }, metric ? "length" : "none");
        for (const p of n.pieces.filter((x) => x.kind === "sheet" && x.placements.every((q) => !q.together))) {
          const trims = p.cuts.filter((c) => c.trim).length;
          const { cuts, frees } = straightCuts(p.usable, p.placements, p.kerf, trims + 1);
          expect([cuts, frees]).toEqual([p.cuts.slice(trims), p.guillotine]);
          sheets++;
          if (!frees) loose++;
        }
      }
    expect(sheets).toBeGreaterThan(100);
    expect(loose).toBeGreaterThan(0);
  }, 120_000);
});
