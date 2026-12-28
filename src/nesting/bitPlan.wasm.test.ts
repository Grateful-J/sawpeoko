// The bits picked with bit changes counted (bitPlan.ts), through the real kernel. Every answer is
// checked against a plain count: all the ways to cut the job are written out as files, the
// changes counted from the files' own steps, and the least total taken.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import type { Shop } from "../cam/store";
import { defaultShop } from "../cam/store";
import { planBits } from "./bitPlan";
import { sheetC2d, type C2dStep } from "./c2dJob";
import { cabinetNest, pkg } from "./cabinetNest.testkit";
import { nestingDxf } from "./dxf";
import { jobSheets, outlineBits, type SheetBits } from "./jobsheet";
import { runSheetText } from "./runsheet";
import { renestPatch } from "./spacingFix";
import { cncDxfOptions } from "./tool-layers";
import { cncToolProblems } from "./tool-preflight";

const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;
const E = "c3d-214-compression-8";
const Q = "sharpro-compression-14";

const shopWith = (changeMinutes: number | null): Shop => applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, changeMinutes, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });
type Nest = Awaited<ReturnType<typeof cabinetNest>>;

/** The files one set of bits gives, and their steps: every one must be written. */
function cut({ all, n, measured }: Nest, shop: Shop, bits: SheetBits[] | null) {
  const sheets = jobSheets(all, measured, shop, "sixteenth", "Kitchen", () => "Cabinet 1", undefined, bits);
  const made = n.pieces.map((_, index) => {
    const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: index, overcut: true, ...cncDxfOptions(sheets[index]) });
    const r = sheetC2d({ n, index, sheet: sheets[index], dxf, shop, options: { hold: "other", through: 0.5, chips: true } });
    if (!r.ok) throw new Error(r.why.join(" | "));
    return r.sheet;
  });
  return { sheets, made };
}
const outlineOf = (steps: C2dStep[]) => steps.find((s) => s.layer.startsWith("PROFILE_THRU"))!.bit;

/** Bit changes over the sheets in `seq`, each free to do its drills and pockets in the cheaper order:
 * counted from sets of bits, not with the app's cut order. */
function changesOf(seq: { early: Set<string>; outline: string }[]): number {
  let loaded: string | null = null;
  let k = 0;
  for (const s of seq) {
    const before = [...s.early].filter((b) => b !== s.outline);
    // Each other bit goes in once, then the outline bit; a bit already in saves one.
    const loads = before.length + 1;
    const saved = loaded !== null && (before.length ? before.includes(loaded) : loaded === s.outline) ? 1 : 0;
    k += loads - saved - (loaded === null ? 1 : 0);
    loaded = s.outline;
  }
  return k;
}

run("bits picked with bit changes counted", () => {
  for (const id of ["base", "drawers", "sink"]) {
    it(`${id}: the least of every way to cut the job, in file order and backwards`, async () => {
      const nest = await cabinetNest(id, false, renestPatch(0.008, false, 0));
      const { n, measured } = nest;
      // Each sheet cut with the 8 mm and with the 1/4 in on its outlines, where both are safe.
      const widest = cut(nest, shopWith(null), null).made;
      const quarter = cut(nest, shopWith(null), n.pieces.map(() => ({ outline: Q, loaded: null, after: null }))).made;
      const ways = n.pieces.map((_, i) =>
        [widest[i], quarter[i]].map((m) => ({ minutes: m.time.total, outline: outlineOf(m.steps), early: new Set(m.steps.filter((s) => !s.layer.startsWith("PROFILE_THRU")).map((s) => s.bit)) })),
      );
      for (const each of [1, 2.5, 4, 8]) {
        for (const back of [false, true]) {
          const seq = n.pieces.map((_, i) => i);
          if (back) seq.reverse();
          let least = Infinity;
          for (let k = 0; k < 2 ** seq.length; k++) {
            const job = seq.map((i) => ways[i][(k >> i) & 1]);
            least = Math.min(least, job.reduce((t, w) => t + w.minutes, 0) + each * changesOf(job));
          }
          const shop = shopWith(each);
          const plan = planBits({ n, measured, shop, units: "sixteenth", through: 0.5, order: back ? seq.map((i) => n.pieces[i].index) : null })!;
          expect(plan.minutes + each * plan.changes, `${each} min, ${back ? "backwards" : "file order"}`).toBeCloseTo(least, 6);

          // The files it gives say the same, read step by step in cutting order.
          const { sheets, made } = cut(nest, shop, plan.bits);
          let loaded: string | null = null;
          let changes = 0;
          for (const [k, i] of seq.entries()) {
            const steps = made[i].steps;
            expect(sheets[i].keeps ?? null).toBe(loaded !== null && steps[0].bit === loaded ? n.pieces[seq[k - 1]].index : null);
            for (const s of steps) {
              if (loaded !== null && s.bit !== loaded) changes++;
              loaded = s.bit;
            }
            // Never the 8 mm where its up-cut part (9.525 mm, 1 allowed) reaches the top face.
            if (n.pieces[i].thickness * 1000 < 10.525) expect(outlineOf(steps)).toMatch(/1\/4 in compression/);
          }
          expect(changes).toBe(plan.changes);
          expect(made.reduce((t, m) => t + m.time.total, 0)).toBeCloseTo(plan.minutes, 6);
          expect(cncToolProblems(n, measured, shop, "sixteenth", { profiles: true, bits: plan.bits })).toEqual([]);
          // The run sheet says when the bit stays in.
          const i = sheets.findIndex((s) => s.keeps);
          if (i >= 0) expect(runSheetText({ piece: n.pieces[i], job: sheets[i], c2d: made[i] }, n, "sixteenth").join("\n")).toContain(`STILL IN after sheet #${sheets[i].keeps}: BIT`);
        }
      }
    }, 240000);
  }

  it("a change that takes no time to speak of gives the least cutting; a very long one, the fewest changes", async () => {
    const nest = await cabinetNest("drawers", false, renestPatch(0.008, false, 0));
    const at = (m: number) => planBits({ n: nest.n, measured: nest.measured, shop: shopWith(m), units: "sixteenth", through: 0.5 })!;
    // The quicker bit on each sheet. On a 12 mm one that is the 1/4 in: two passes too, at a faster feed.
    const quicker = cut(nest, shopWith(null), null).made.map((m, i) => Math.min(m.time.total, cut(nest, shopWith(null), nest.n.pieces.map(() => ({ outline: Q, loaded: null, after: null }))).made[i].time.total));
    expect(at(0.001).minutes).toBeCloseTo(quicker.reduce((t, m) => t + m, 0), 6);
    expect(at(60).changes).toBeLessThanOrEqual(at(4).changes);
    expect(at(4).changes).toBeLessThanOrEqual(at(0.001).changes);
    expect(at(60).minutes).toBeGreaterThanOrEqual(at(4).minutes);
  }, 240000);

  it("blank, not measured, or finished on the saw: nothing is picked", async () => {
    const nest = await cabinetNest("base", false, renestPatch(0.008, false, 0));
    const ask = { n: nest.n, units: "sixteenth" as const, through: 0.5 };
    expect(planBits({ ...ask, measured: nest.measured, shop: shopWith(null) })).toBeNull();
    expect(planBits({ ...ask, measured: null, shop: shopWith(4) })).toBeNull();
    const saw = await cabinetNest("base", false, { ...renestPatch(0.008, false, 0), finishSaw: true, scoreDepth: 0.0254 / 16 });
    expect(planBits({ ...ask, n: saw.n, measured: saw.measured, shop: shopWith(4) })).toBeNull();
    // A time that makes no sense is no time.
    for (const bad of [0, -4, NaN, 61]) expect(planBits({ ...ask, measured: nest.measured, shop: { ...shopWith(4), jobs: { ...shopWith(4).jobs, changeMinutes: bad } } })).toBeNull();
  }, 240000);

  it("a bit that cannot cut the sheet is never offered: too short, up-cut part not measured, or wider than the gap is for", () => {
    const shop = shopWith(4);
    const ids = (s: Shop, mm: number) => outlineBits(s, { thickness: mm / 1000 }).map((t) => t.id);
    expect(ids(shop, 12.7)).toEqual([E, Q]);
    expect(ids(shop, 6.4)).toEqual([Q]);
    // The 8 mm binds over 1/2 in, and is not offered to save a bit change there.
    for (const mm of [18.3, 19.1, 20.4]) expect(ids(shop, mm)).toEqual([Q]);
    const with14 = (patch: object): Shop => ({ ...shop, tools: shop.tools.map((t) => (t.id === Q ? { ...t, ...patch } : t)) });
    expect(ids(with14({ cuttingLength: 0.0127 }), 12.7)).toEqual([E]);
    expect(ids(with14({ cuttingLength: null }), 12.7)).toEqual([E]);
    expect(ids(with14({ upcut: null }), 12.7)).toEqual([E]);
    expect(ids(with14({ diameter: 0.0095 }), 12.7)).toEqual([E]);
    expect(ids(with14({ type: "upcut" }), 12.7)).toEqual([E]);
  });

  it("parts held by tabs: a sheet too thin for the 8 mm to leave any gets the 1/4 in, and only then", async () => {
    const nest = await cabinetNest("drawers", false, renestPatch(0.008, false, 0));
    const at = (mm: number) => ({ ...nest.n, pieces: nest.n.pieces.map((p) => (Math.abs(p.thickness - 0.01191) < 2e-4 ? { ...p, thickness: mm / 1000 } : p)) });
    const half = nest.n.pieces.findIndex((p) => Math.abs(p.thickness - 0.01191) < 2e-4);
    // An hour a change: the bits are never swapped to save cutting time.
    const pick = (mm: number, tabs: boolean) => planBits({ n: at(mm), measured: nest.measured, shop: shopWith(60), units: "sixteenth", through: 0.5, tabs })!.bits[half].outline;
    // The 8 mm's first pass goes 10.58 down: 0.92 mm of tab at 11.5, 1.42 at 12.
    expect(pick(11.5, true)).toBe(Q);
    expect([pick(11.5, false), pick(12, true)]).toEqual([pick(12, false), pick(12, false)]);
  }, 240000);
});
