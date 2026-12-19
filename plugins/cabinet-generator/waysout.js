/**
 * Ways out of a refusal: a cabinet that cannot be built, and the smallest changes that make it one that can, a button each.
 * Nothing here knows the rules. Each change is planned by the planner itself before it is offered, so a button never leads to
 * another refusal. A refused plan costs about 0.01 ms and a built one 1 to 2 ms (2026-12-16), so every setting below can be tried.
 * What is never offered: thinner or thicker sheets, another bit or fit, the drilling turned off, a weaker joint, no back.
 */
import { normalize, runnerLine } from "./cabinet.js";
import { planCabinet } from "./trim.js";

const IN = 0.0254;
const MM = 0.001;
/** Buttons at once: more is a menu. */
const MOST = 3;

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {(m: number) => string} Say */
/**
 * One setting: the values worth trying, nearest first, and what its button says.
 * `cost`: 1 is inside the cabinet, 2 shows, 3 is the cabinet's size. `word`: the planner's refusal names it. `only`: offered for no other.
 * @typedef {{ cost: 1 | 2 | 3, word: RegExp, only?: true, tries: (s: Sizes, metric: boolean) => Partial<Sizes>[], label: (to: Sizes, say: Say) => string }} Knob
 */

/** Round values of a length round `at`, nearest first (the larger of two as near), `at` itself left out. @param {number} at @param {number} step @param {number} far @param {number} least */
function around(at, step, far, least) {
  const out = [];
  for (let k = Math.max(1, Math.ceil((at - far) / step)); k * step <= at + far + 1e-9; k++) if (k * step >= least - 1e-9 && Math.abs(k * step - at) > 1e-9) out.push(k * step);
  return out.sort((a, b) => Math.abs(a - at) - Math.abs(b - at) || b - a);
}
/** Counts round `at`: fewer first, then more. @param {number} at @param {number} least @param {number} most */
const counts = (at, least, most) => [...Array.from({ length: Math.max(0, at - least) }, (_, i) => at - 1 - i), ...Array.from({ length: Math.max(0, most - at) }, (_, i) => at + 1 + i)];
/** A length of the cabinet, in kitchen steps: 1/2 in or 10 mm, up to 24 in (600 mm) away. @param {"width" | "height" | "depth"} key @returns {Knob["tries"]} */
const size = (key) => (s, metric) => around(s[key], metric ? 10 * MM : 0.5 * IN, metric ? 600 * MM : 24 * IN, metric ? 150 * MM : 6 * IN).map((v) => ({ [key]: v }));
/** A small length: sixteenths, thirty-seconds or half millimetres. @param {"dadoDepth" | "backGrooveDepth" | "backInset" | "gap" | "doorPullEnd"} key @param {number} inch @param {number} mm @param {number} far @returns {Knob["tries"]} */
const small = (key, inch, mm, far) => (s, metric) => around(s[key], metric ? mm * MM : inch * IN, far * IN, metric ? mm * MM : inch * IN).map((v) => ({ [key]: v }));
/** One other value, when it is not that already. @param {Partial<Sizes>} to @returns {Knob["tries"]} */
const other = (to) => (s) => (Object.entries(to).every(([k, v]) => /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (s))[k] === v) ? [] : [to]);

/** The first section whose door is shared with one that is not there. @param {Sizes} s */
const alone = (s) => [1, 2, 3, 4].find((n) => n <= s.sections && /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (s))[`sec${n}Front`] === "shared") ?? 0;
/** What a pan base and a spice rack are in sections, whatever was changed since (panbase.js, specialuppers.js). */
const RACK = /** @type {const} */ ({ layout: "sections", sections: 2, stack: "one", doors: "one", sec1In: "shelves", sec2In: "shelves" });
/** @type {Knob["tries"]} */
const panBack = (s) => {
  const front = s.sec1Front === "open" ? "open" : "door";
  return [{ ...RACK, top: "stretchers", front: "overlay", blind: "none", sec1Count: 0, sec2Count: 0, sec1Front: front, sec2Front: front === "door" ? "shared" : "open" }];
};
/** @type {Knob["tries"]} */
const spiceBack = (s) => [{ ...RACK, nailers: "both", base: "none", top: "full", sec1Front: s.spice === "door" ? "door" : "open", sec1Count: s.spice === "open" ? (s.spiceLevels ?? 1) - 1 : 0, sec2Front: "door" }];

/** A microwave in the bottom section goes one up, its maker wants it higher off the floor, and what was there goes under it. Nor may it
 * be the top one, which takes the height that is left: a cabinet of two sections gets a third. @type {Knob["tries"]} */
const microUp = (s) =>
  s.sec1In !== "microwave" ? [] : [{ sec1In: s.sec2In, sec1Count: s.sec2Count, sec2In: "microwave", ...(s.sections < 3 ? { sections: 3, sec3In: s.sec2In, sec3Count: s.sec2Count, sec3Front: s.sec2Front } : {}) }];

/** @type {Knob[]} */
const KNOBS = [
  { cost: 1, word: /choose pan base again/i, only: true, tries: panBack, label: () => "Back to a pan base" },
  { cost: 1, word: /choose spice rack again/i, only: true, tries: spiceBack, label: () => "Back to a spice rack" },
  { cost: 1, word: /choose another hinge|different hinge|without a push adapter|one opener|tip-on/i, tries: other({ hingeClose: "soft" }), label: () => "Soft-close hinges" },
  { cost: 1, word: /dado depth|from the dados/i, tries: small("dadoDepth", 1 / 16, 1, 0.5), label: (s, say) => `Dados ${say(s.dadoDepth)} deep` },
  { cost: 1, word: /back groove/i, tries: small("backGrooveDepth", 1 / 16, 1, 0.5), label: (s, say) => `Back groove ${say(s.backGrooveDepth)} deep` },
  { cost: 1, word: /back inset/i, tries: small("backInset", 1 / 16, 1, 1), label: (s, say) => `Back ${say(s.backInset)} in from the rear` },
  { cost: 1, word: /dado ends/i, tries: other({ dadoEnd: "stopped" }), label: () => "Dados stopped short of the front" },
  { cost: 1, word: /blind dados/i, tries: other({ dados: true, fastener: "none" }), label: () => "Blind dados" },
  { cost: 1, word: /set back to|in a groove/i, tries: (s) => (s.back && s.backMount === "groove" ? [] : [{ back: true, backMount: "groove" }]), label: () => "Back in a groove" },
  { cost: 1, word: /wide back groove/i, tries: (s) => (s.wideGroove ? [{ wideGroove: undefined }] : []), label: () => "No wide back groove" },
  { cost: 1, word: /put a section under it/i, only: true, tries: microUp, label: () => "Microwave over a section" },
  { cost: 1, word: /nailer/i, tries: other({ nailers: "none" }), label: () => "No rear nailers" },
  { cost: 1, word: /stretcher/i, tries: other({ top: "stretchers" }), label: () => "Two stretchers for a top" },
  { cost: 1, word: /full (panel|top)/i, tries: other({ top: "full" }), label: () => "A full top" },
  { cost: 1, word: /boring distance/i, tries: (s) => [3, 4, 5, 6].map((k) => k * MM).filter((k) => Math.abs(k - s.cupDistance) > 1e-9).sort((a, b) => Math.abs(a - s.cupDistance) - Math.abs(b - s.cupDistance)).map((cupDistance) => ({ cupDistance })), label: (s) => `Hinge cups ${Math.round(s.cupDistance / MM)} mm from the edge` },
  { cost: 1, word: /hinge inset/i, tries: (s, metric) => around(s.hingeInset, metric ? 5 * MM : 0.25 * IN, 3 * IN, 2 * IN).map((hingeInset) => ({ hingeInset })), label: (s, say) => `Hinges ${say(s.hingeInset)} from the door's ends` },
  { cost: 1, word: /pre-?mill/i, tries: (s) => (s.bandPremill > 0 ? [{ bandPremill: 0 }] : []), label: () => "No pre-mill" },
  // The same kind of slide from Blum's other catalogue, at the length the cabinet takes: its own screw holes, and its own part to buy.
  { cost: 1, word: /takes drawer sides/i, tries: other({ catalog: "eu", runner: 0 }), label: (s) => `Use ${runnerLine(s).name} runners` },
  { cost: 2, word: /shel(f|ves)/i, tries: (s) => counts(s.shelves, 0, 6).map((shelves) => ({ shelves })), label: (s) => (s.shelves ? `${s.shelves} ${s.shelves === 1 ? "shelf" : "shelves"}` : "No shelves") },
  { cost: 2, word: /fewer drawers|drawers take/i, tries: (s) => counts(s.drawers, 1, 6).map((drawers) => ({ drawers })), label: (s) => `${s.drawers} ${s.drawers === 1 ? "drawer" : "drawers"}` },
  { cost: 2, word: /equal/i, tries: other({ drawerFronts: "equal" }), label: () => "Drawers all one height" },
  { cost: 2, word: /gap between fronts|reveal/i, tries: small("gap", 1 / 32, 0.5, 0.25), label: (s, say) => `${say(s.gap)} gaps between fronts` },
  { cost: 2, word: /single door/i, tries: other({ doors: "one" }), label: () => "A single door" },
  { cost: 2, word: /pair of doors|two doors/i, tries: other({ doors: "two" }), label: () => "A pair of doors" },
  { cost: 2, word: /grain/i, tries: other({ grainMatch: false }), label: () => "No grain matching" },
  // Stacked doors measure from opposite ends. Try the same starting increments
  // as the hinge offset, keeping the handle spacing and the door heights fixed.
  { cost: 2, word: /keep the pull holes at least .* from the door's (top|bottom) edge/i, only: true, tries: small("doorPullEnd", 0.25, 5, 3), label: (s, say) => `Door pulls ${say(s.doorPullEnd)} from the chosen end` },
  { cost: 2, word: /drawer pull/i, tries: other({ drawerPull: "center" }), label: () => "Drawer pulls in the middle" },
  { cost: 2, word: /one bin/i, tries: other({ trashBins: "one" }), label: () => "One bin" },
  { cost: 2, word: /side by side in a wider/i, tries: other({ trashBins: "side" }), label: () => "Two bins side by side" },
  { cost: 2, word: /farmhouse sink goes over/i, tries: other({ apron: "none" }), label: () => "No farmhouse sink" },
  { cost: 2, word: /undermount sink goes over/i, tries: other({ bowl: "none" }), label: () => "No undermount sink" },
  { cost: 2, word: /no door under it to share/i, tries: (s) => (alone(s) ? [{ [`sec${alone(s)}Front`]: "door" }] : []), label: () => "Its own door" },
  { cost: 2, word: /full[ -]overlay/i, tries: other({ front: "overlay" }), label: () => "Full overlay fronts" },
  { cost: 2, word: /blind corner to none|no blind corner/i, tries: (s) => (s.blind === "none" ? [] : [{ blind: "none" }]), label: () => "Not a blind corner" },
  { cost: 3, word: /wide|narrow|width/i, tries: size("width"), label: (s, say) => `Make it ${say(s.width)} wide` },
  { cost: 3, word: /tall|height|shorter/i, tries: size("height"), label: (s, say) => `Make it ${say(s.height)} tall` },
  { cost: 3, word: /deep(er)?\b|depth|shallow/i, tries: size("depth"), label: (s, say) => `Make it ${say(s.depth)} deep` },
];

/** @param {Sizes} a @param {Partial<Sizes>} to */
const holds = (a, to) => Object.entries(to).every(([k, v]) => {
  const x = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (a))[k];
  return typeof v === "number" ? typeof x === "number" && Math.abs(x - v) < 1e-9 : x === v;
});

/** The knobs a refusal names, what shows least first. @param {string} refusal */
const named = (refusal) => KNOBS.filter((k) => k.word.test(refusal)).sort((a, b) => a.cost - b.cost);

/**
 * One setting changed: the first value the cabinet can be built with, or else the first that gets past this refusal (`error`
 * is then the next one). Null when no value of it does either.
 * @param {Knob} knob @param {Sizes} s @param {string} refusal @param {boolean} metric @returns {{ sizes: Sizes, error: string | null } | null}
 */
function turn(knob, s, refusal, metric) {
  /** @type {{ sizes: Sizes, error: string } | null} */
  let past = null;
  // A shorter box cannot fit the specified runner. Its toe-kick error can
  // otherwise win the one follow-up slot before we reach a usable depth.
  const needsDepth = /runner needs .* inside the cabinet/i.test(refusal);
  for (const to of knob.tries(s, metric)) {
    if (needsDepth && to.depth !== undefined && to.depth < s.depth) continue;
    const sizes = normalize({ ...s, ...to }, metric);
    if (!holds(sizes, to)) continue;
    const error = planCabinet(sizes, metric).error;
    if (!error) return { sizes, error: null };
    if (!past && plain(error) !== plain(refusal)) past = { sizes, error };
  }
  return past;
}
/** A refusal without its numbers: the same refusal of another size is the same. @param {string} t */
const plain = (t) => t.replace(/[\d./]+/g, "#");

/**
 * The smallest changes that make a refused cabinet one that can be built, best first, three at most; none for one that can be
 * built as it is. The settings the refusal names are tried first, one at a time. When each of those only meets the next
 * refusal, that one's settings are changed too, up to three in one button. The others are tried last.
 * @param {Sizes} s @param {boolean} metric @param {Say} say @returns {{ label: string, sizes: Sizes }[]}
 */
export function waysOut(s, metric, say) {
  const refusal = planCabinet(s, metric).error;
  if (!refusal) return [];
  /** @type {{ label: string, sizes: Sizes }[]} */
  const out = [];
  /** Past this refusal and at another. @type {{ knobs: Knob[], sizes: Sizes, error: string }[]} */
  let more = [];
  const first = named(refusal);
  for (const knob of first) {
    const x = turn(knob, s, refusal, metric);
    if (x && x.error === null) out.push({ label: knob.label(x.sizes, say), sizes: x.sizes });
    else if (x && x.error !== null) more.push({ knobs: [knob], sizes: x.sizes, error: x.error });
  }
  for (let round = 2; !out.length && more.length && round <= MOST; round++) {
    const next = /** @type {typeof more} */ ([]);
    for (const m of more) {
      for (const knob of named(m.error)) {
        if (m.knobs.includes(knob)) continue;
        const x = turn(knob, m.sizes, m.error, metric);
        if (!x) continue;
        const knobs = [...m.knobs, knob];
        if (x.error !== null) next.push({ knobs, sizes: x.sizes, error: x.error });
        else if (!out.length) out.push({ label: knobs.map((k, i) => (i ? lower(k.label(x.sizes, say)) : k.label(x.sizes, say))).join(", "), sizes: x.sizes });
      }
    }
    more = next.slice(0, 6);
  }
  if (!out.length) {
    for (const knob of KNOBS) {
      if (knob.only || first.includes(knob) || out.length === MOST) continue;
      const x = turn(knob, s, refusal, metric);
      if (x && x.error === null) out.push({ label: knob.label(x.sizes, say), sizes: x.sizes });
    }
  }
  return out.slice(0, MOST);
}
/** @param {string} t */
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);

/** A trash pull-out as it starts: with the bins set, or, when those cannot be built in this cabinet, with one bin, or two side by side.
 * As it is when none can: the refusal says why. @param {Sizes} s @param {boolean} metric @returns {Sizes} */
export function binsThatFit(s, metric) {
  if (s.layout !== "trash" || !planCabinet(s, metric).error) return s;
  for (const trashBins of /** @type {const} */ (["one", "side"])) {
    const to = normalize({ ...s, trashBins }, metric);
    if (!planCabinet(to, metric).error) return { ...s, trashBins };
  }
  return s;
}
