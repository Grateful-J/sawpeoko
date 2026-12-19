// A cabinet nobody thought of: a starting point with some of its settings changed at random, the same one for a seed every time.
// For the tests (random.test.ts measures what is built of them); no part of the app reads it.
import { applyPreset, defaults, normalize, PRESETS, shopStepStart, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";

const IN = 0.0254, MM = 0.001;
/** mulberry32: the same numbers for a seed on every computer. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A starting point with some of its settings changed, as the panel would keep them. */
export function randomCabinet(seed: number): { id: string; metric: boolean; s: Sizes; changed: Record<string, unknown> } {
  const r = rng(seed * 7919 + 13);
  const pick = <T,>(...xs: T[]) => xs[Math.floor(r() * xs.length)];
  const some = (p: number) => r() < p;
  const metric = some(0.3);
  const u = metric ? MM : IN;
  const step = (lo: number, hi: number, by: number) => (lo + Math.round((r() * (hi - lo)) / by) * by) * u;
  const id = pick(...PRESETS).id;
  const c: Record<string, unknown> = {};
  const set = (p: number, k: string, v: () => unknown) => { if (some(p)) c[k] = v(); };
  const w = metric ? [300, 1100, 1] : [9, 42, 1 / 16];
  set(0.7, "width", () => step(w[0], w[1], w[2]));
  set(0.4, "height", () => { const h = applyPreset(defaults(metric), id, metric).height / u; return step(h * 0.75, h * 1.12, metric ? 1 : 1 / 16); });
  set(0.4, "depth", () => (metric ? step(280, 650, 1) : step(11, 26, 1 / 16)));
  const t = pick(0.703, 0.709, 0.71875, 0.72, 0.75, 0.765, 0.78) * IN;
  if (some(0.7)) { c.thickness = t; c.frontThickness = some(0.8) ? t : pick(0.7, 0.75, 0.78) * IN; }
  set(0.2, "doorThickness", () => pick(0.72, 0.75, 0.78, 0.8) * IN);
  set(0.6, "drawerThickness", () => pick(0.473, 0.48, 0.5, 0.52, 0.5625, 0.61) * IN);
  set(0.6, "backThickness", () => pick(0.2, 0.205, 0.21, 0.22, 0.236, 0.25) * IN);
  set(0.3, "shelves", () => pick(0, 1, 2, 3, 4, 5));
  set(0.2, "shelfType", () => pick("fixed", "adjustable", "slots"));
  set(0.3, "drawers", () => pick(1, 2, 3, 4, 5));
  set(0.2, "drawerFronts", () => pick("equal", "graduated"));
  set(0.1, "top", () => pick("full", "stretchers"));
  set(0.3, "base", () => pick("toekick", "none"));
  set(0.15, "back", () => false);
  set(0.2, "backMount", () => pick("groove", "butt"));
  set(0.2, "backInset", () => pick(0.25, 0.5, 0.75, 1) * IN);
  set(0.2, "backGrooveDepth", () => pick(0.25, 0.3125, 0.375) * IN);
  set(0.2, "front", () => pick("overlay", "inset"));
  set(0.3, "gap", () => pick(1 / 16, 3 / 32, 1 / 8, 5 / 32) * IN);
  set(0.1, "dados", () => false);
  set(0.2, "dadoDepth", () => pick(3 / 16, 1 / 4, 5 / 16, 3 / 8) * IN);
  set(0.15, "dadoEnd", () => pick("stopped", "through"));
  set(0.2, "fit", () => pick(0.1, 0.2, 0.3, 0.38) * MM);
  set(0.15, "bit", () => pick(0.125, 0.25) * IN);
  set(0.2, "fastener", () => pick("none", "dowels", "confirmat"));
  set(0.2, "lineBoring", () => pick("shelves", "full"));
  set(0.2, "slides", () => pick("tandem", "movento"));
  set(0.2, "catalog", () => pick("us", "eu"));
  set(0.15, "hardware", () => false);
  set(0.2, "drawerPull", () => pick("center", "top", "notch", "none"));
  set(0.2, "doorPull", () => pick("vertical", "horizontal", "none"));
  set(0.2, "doors", () => pick("auto", "one", "two"));
  set(0.2, "hingeSide", () => "right");
  set(0.2, "nailers", () => pick("none", "top", "both"));
  set(0.1, "blind", () => pick("left", "right"));
  set(0.1, "endLeft", () => pick("filler", "scribe", "panel", "laminate"));
  set(0.1, "endRight", () => pick("filler", "scribe", "panel", "laminate"));
  set(0.15, "kickSkin", () => pick("carcass", "doors"));
  set(0.15, "grainMatch", () => true);
  set(0.3, "band", () => true);
  if (c.band) {
    set(0.5, "band1Size", () => pick("0.018in", "1", "2", "3"));
    // A pre-mill takes off more than a 0.018 in band puts on, so the blank is over the finished size until it is milled.
    if (c.band1Size !== "0.018in") set(0.2, "bandPremill", () => 0.5 * MM);
  }
  if (some(0.25)) Object.assign(c, { lamName: "Blue", lamThick: pick(0.8, 1.016, 0.9) * MM, lamEdges: true, ...(some(0.8) ? { lamFronts: true } : {}), ...(some(0.5) ? { lamUnder: "same" } : {}), band: true, bandCount: 1, band1Size: "custom", bandFronts: "1", bandCarcass: "1", bandShelves: "1", bandPremill: 0 });
  if (c.lamThick) c.band1Thick = c.lamThick;
  if (some(0.4)) c.shopStep = shopStepStart(metric);
  const base = applyPreset(defaults(metric), id, metric);
  return { id, metric, changed: c, s: normalize({ ...base, ...c } as never, metric) as Sizes };
}
