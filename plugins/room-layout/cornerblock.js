// @ts-check
// The corner upper's half of the Room panel: one cabinet across the corner of two walls, from what stops it on one to what stops it on the
// other. One flow (docs/ONE-FLOW.md): click the corner, press Make it. Its size comes from the room (cornerfit.js); what is cut, and where its
// door is, from the Cabinet generator (voidbox.js), asked once for each question. The door is swung here past what stands round it, and is made
// only as wide as opens: what is pressed is worked out again at the press, never taken from what was shown before. A corner upper is kept by the
// Cabinet generator with the void fillers (voidblock.js reads them); the room keeps its place. Unit-tested in src/plugins/room-cornerblock.test.ts.
import { clears, cornerAsk, cornerFit, cornerOf, doorThings, inItsPlace, inPlace, inTheSlide, isPlace, likeBeside, NARROWEST, pullLine, pullThings, sameCorner, step, supposed, swing, WIDEST, widestDoor, without } from "./cornerfit.js";
import { CABINETS } from "./fillrun.js";
import { cornerProblem, TOL, wallName } from "./room.js";
import { MAKE, OFFERS } from "./voidblock.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {import("./room.js").Finding} Finding */
/** @typedef {import("./voidspace.js").Filler} Filler */
/** @typedef {import("./cornerfit.js").Leaf} Leaf */
/** @typedef {import("./cornerfit.js").Swing} Swing */
/** @typedef {"shelf" | "turntable" | "tray" | "pullout"} Inside */
/** What the block is about. `hinge` null: the side that leaves the widest door. `typed`: its reach was typed, so a deeper side does not move it.
 * `wall`: opened from a wall's own controls, and drawn there. `inside`: what was picked for each level, the bottom's first; a level with nothing
 * picked is worked out (insideOf). `pull`: a pull-out under the door, how high its front is ("auto": worked out, pullLine), or null for none.
 * @typedef {{ c: Corner, hinge: "left" | "right" | null, edit: Filler | null, typed: boolean, wall: number | null, inside: (Inside | undefined)[], pull: number | "auto" | null }} Target */
/** What can be made: the question that makes it, its door and how that swings, or why nothing can; `reach` the one that would do, `open` open shelves would, `line` a pull-out's front this high.
 * `rounds` how wide a turntable each level takes (0: none), `trays` the inside of the tray it takes (null: none) and `noTray` why none does, `inside` what is made on each.
 * @typedef {{ ask: import("./cornerfit.js").CornerAsk & { instead: number[] }, rounds: number[], trays: ({ wide: number, deep: number } | null)[], noTray: string, inside: Inside[], pulled: Pulled | null, door: { wide: number, front: number, hinge: "left" | "right", swing: Swing, stops: Swing["hits"], snag: string } | null, goes: string, sheet: string, steps: string[], strips: { left: number, right: number } }} Plan */
/** A pull-out as the Cabinet generator says it: where its front goes, how big it is inside, and its levels. @typedef {{ x0: number, x1: number, out: number, wide: number, deep: number, levels: number, clear: number }} Pulled */
/** @typedef {Plan | { why: string, reach?: number, open?: true, line?: number }} Answer */

const IN = 0.0254;
const SHELVES = 6;
const OFF = "Enable Cabinet generator to make it.";
/** Tries at the strip that lets the door open. A shop that rounds its sizes, or laminated edges, cut a door a little off the width looked for. */
const TRIES = 5;
/** Where else the line over a pull-out is looked for when it cannot be where it is: so many steps of this much either way, nearest first. Starting values. */
const [LINES, LINE_STEP] = [18, 0.5 * IN];
/** The most spaces the Cabinet generator is asked about at once (its MOST_ASKED). */
const AT_ONCE = 6;

/** What goes on each level. Nothing picked: a turntable behind a door, where one fits, since the back of a deep corner is out of reach; a plain
 * shelf where none does, on open shelves, and on a level of a cabinet that stands, which had none. A tray is only where it was picked, and a
 * pull-out has the bottom level to itself.
 * @param {Target} t @param {number[]} rounds @param {Plan["trays"]} trays @returns {Inside[]} */
const insideOf = (t, rounds, trays) => rounds.map((wide, i) => {
  if (!i && t.pull !== null) return "pullout";
  const want = t.inside[i] ?? (t.edit || t.c.open ? "shelf" : "turntable");
  return (want === "turntable" && wide > 0) || (want === "tray" && trays[i]) ? want : "shelf";
});
/** A level's name. @param {number} i @param {boolean} over whether a pull-out is under it */
const levelName = (i, over) => (over && i === 1 ? "Over the pull-out" : i ? `Level ${i + 1}` : "Bottom level");

/** @param {string[]} names */
const listed = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
/** How many pieces in its way are named, before "and 2 more". */
const NAMED = 3;

/** What is said of pieces left where a corner upper hangs. They are selected with one press only when just they would be: from outside a group a
 * piece in it selects the whole group, and Delete would take all of it. @param {string} name @param {import("./cornerfit.js").Piece[]} there @returns {Finding} */
function leftThere(name, there) {
  const [names, groups] = [[...new Set(there.map((p) => p.name))], [...new Set(there.flatMap((p) => p.inside ?? []))]];
  const one = names.length === 1;
  const it = one ? "it" : "them";
  const said = `${listed(names.length > NAMED ? [...names.slice(0, NAMED), `${names.length - NAMED} more`] : names)} ${one ? "stands" : "stand"} where ${name} hangs, and may still be cut.`;
  if (groups.length) return { tone: "warning", text: `${said} Delete or move ${it} in the Outliner, in ${listed(groups.map((g) => `"${g}"`))}.` };
  return { tone: "warning", text: `${said} Select ${it}, then delete or move ${it}.`, fix: { kind: "picks", what: it, picks: there.map(({ kind, id }) => ({ kind, id })) } };
}

/**
 * @param {{ ask: (plugin: string, request: string, data: unknown) => Promise<unknown>, notify: (text: string, kind?: "warning") => unknown, fmt: (m: number) => string,
 *   redraw: () => unknown, refresh: () => unknown, metric: () => boolean, now: () => { room: Room, cabs: Cab[], pieces?: import("./cornerfit.js").Piece[] }, uppers: () => { depth: number, height: number, bottom: number },
 *   after: (c: Corner) => Promise<unknown>, plan: (c: Corner) => unknown }} host
 * `now`: the room as last read, `pieces` what else is in the model; `uppers`: the project's wall cabinets; `after`: what the room does once one is made; `plan`: plan the corner only (the Diagonal and L-shaped editor)
 */
export function createCorner(host) {
  /** @type {Target | null} */
  let target = null;
  /** The corner upper selected in the model when it was last looked at. @type {number | null} */
  let chosen = null;
  /** The levels last worked out: shown on while the next answer comes, so a choice does not go from under the pointer. @type {Pick<Plan, "rounds" | "trays" | "inside"> | null} */
  let levels = null;
  /** What each question came to; null while it is being worked out. @type {Map<string, Answer | null>} */
  const known = new Map();

  /** The numbers a corner upper starts from: the uppers already beside it, else the project's. @param {Pick<Corner, "wall" | "other" | "right">} at */
  const beside = (at) => likeBeside(host.now().room, host.now().cabs, at, host.uppers(), host.metric());
  /** Its reach as the room has it now. @param {Corner} c */
  const fitted = (c) => {
    const { room, cabs } = host.now();
    return cornerFit(without(room, c), cabs, c, host.metric());
  };
  /** What decides the answer, all of it: worked out again only when some of it has changed. @param {Target} t */
  const question = (t) => {
    const { room: whole, cabs } = host.now();
    const room = without(whole, t.c);
    const gone = inPlace(room, cabs, t.c);
    const instead = gone.map((c) => c.id);
    const problem = cornerProblem(room, t.c, cabs.filter((c) => !instead.includes(c.id)));
    const pull = t.pull === "auto" ? pullLine(room, cabs.filter((c) => !instead.includes(c.id)), t.c, host.metric()) : t.pull;
    const ask = problem ? null : cornerAsk(room, t.c, { hinge: t.hinge, replace: t.edit?.id ?? null, pull });
    const fit = fitted(t.c);
    return {
      problem, pull, ask: ask && { ...ask, instead }, inside: Array.from({ length: t.c.shelves + 1 }, (_, i) => t.inside[i] ?? null), things: ask ? doorThings(room, cabs, t.c, instead) : [], pulls: ask && !t.c.open ? pullThings(cabs, t.c, instead) : [],
      reach: fit?.reach ?? 0, least: t.c.depth + NARROWEST / Math.SQRT2, by: fit ? fit.sides.reduce((a, b) => (b.stop.at - b.stop.spare < a.stop.at - a.stop.spare ? b : a)).stop.name : "", gone,
    };
  };
  /** @typedef {ReturnType<typeof question>} Question */
  const keyOf = (/** @type {Question} */ q) => JSON.stringify([q.problem, q.ask, q.inside, q.things, q.pulls, q.reach]);

  /** @param {Question} q @param {Target} t @returns {Promise<Answer>} */
  async function solve(q, t) {
    const a = await shell(q, t);
    if ("why" in a) return q.pull && q.ask ? { ...a, ...(await lineFor(q.ask, q.pull)) } : a;
    if (a.inside.every((x) => x === "shelf" || x === "pullout")) return a;
    // Its door and strips are settled: the same cabinet, with what goes on its levels.
    const ask = { ...a.ask, inside: a.inside };
    const got = await host.ask(CABINETS, OFFERS, { spaces: [ask] });
    const x = /** @type {any} */ (Array.isArray(got) ? got[0] : null);
    return Array.isArray(x?.steps) ? { ...a, ask, steps: x.steps.map(String) } : { why: typeof x?.why === "string" ? x.why : OFF };
  }

  /** The height nearest a pull-out's front that can be made, when it is the height that cannot be. @param {NonNullable<Question["ask"]>} ask @param {number} pull @returns {Promise<{ line?: number }>} */
  async function lineFor(ask, pull) {
    const from = Math.min(pull, ask.hang.height);
    const near = Array.from({ length: LINES }, (_, k) => [from - (k + 1) * LINE_STEP, from + (k + 1) * LINE_STEP]).flat().filter((z) => z > 0 && z < ask.hang.height);
    let why = "";
    for (let k = -1; k < near.length; k += k < 0 ? 1 : AT_ONCE) {
      const some = k < 0 ? [pull] : near.slice(k, k + AT_ONCE);
      const got = await host.ask(CABINETS, OFFERS, { spaces: some.map((z) => ({ ...ask, hang: { ...ask.hang, pull: z } })) });
      const at = Array.isArray(got) ? some.findIndex((_, i) => /** @type {any} */ (got[i])?.info) : -1;
      // As it is it can be made: something else is in the way.
      if (at >= 0) return k < 0 ? {} : { line: some[at] };
      // The same line for every height: it is not the height.
      if (k < 0) why = /** @type {any} */ (got)?.[0]?.why;
      else if (Array.isArray(got) && got.every((x) => x?.why === why)) return {};
    }
    return {};
  }

  /** The cabinet before anything is put on its levels. @param {Question} q @param {Target} t @returns {Promise<Answer>} */
  async function shell(q, t) {
    const better = q.reach >= q.least && Math.abs(q.reach - t.c.reach) > TOL ? { reach: q.reach } : {};
    if (!q.ask) return { why: q.problem || "Choose a square inside corner with two connected walls.", ...better };
    if (!t.c.open && q.reach < q.least && t.c.reach < q.least) return { why: `There is ${host.fmt(q.reach)} to ${q.by}: one with a door needs ${host.fmt(q.least)}.`, open: true };
    const ask = q.ask;
    /** @param {Partial<import("./cornerfit.js").CornerAsk>} [over] */
    const offer = async (over = {}) => {
      const one = { ...ask, ...over };
      const a = await host.ask(CABINETS, OFFERS, { spaces: [one] });
      const x = /** @type {any} */ (Array.isArray(a) ? a[0] : null);
      if (typeof x?.why === "string") return { why: /** @type {string} */ (x.why) };
      const num = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
      if (!x?.info || !num(x.info.strips?.left) || !num(x.info.strips?.right) || !Array.isArray(x.steps) || !Array.isArray(x.leaves) || !Array.isArray(x.rounds) || !x.rounds.every(num)) return { why: OFF };
      return { ask: one, leaves: /** @type {Leaf[]} */ (x.leaves), strips: /** @type {{ left: number, right: number }} */ (x.info.strips), goes: `${x.goes ?? ""}`, sheet: `${x.sheet ?? ""}`, steps: /** @type {string[]} */ (x.steps.map(String)), rounds: /** @type {number[]} */ (x.rounds), ...traysOf(x, one.front), inside: /** @type {Inside[]} */ ([]), pulled: pulledOf(x) };
    };
    /** @param {any} x @returns {Pulled | null} */
    const pulledOf = ({ pulled: p }) => (p && [p.x0, p.x1, p.out, p.wide, p.deep, p.levels, p.clear].every((v) => typeof v === "number" && Number.isFinite(v)) ? p : null);
    /** The tray each level takes, when one slides out past what stands beside the front. @param {any} x @param {import("./cornerfit.js").CornerAsk["front"]} front */
    function traysOf(x, front) {
      const { trays, slide, noTray } = x;
      const num = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
      const good = Array.isArray(trays) && trays.length === x.rounds.length && trays.every((b) => b === null || (num(b?.wide) && num(b?.deep))) && slide && [slide.x0, slide.x1, slide.out].every(num);
      const met = good ? inTheSlide(slide, front, q.things) : "";
      return {
        trays: /** @type {Plan["trays"]} */ (good && !met ? trays : x.rounds.map(() => null)),
        noTray: met ? `One would meet ${met} on its way out.` : typeof noTray === "string" ? noTray : "",
      };
    }
    const whole = await offer();
    if ("why" in whole) return { why: `${whole.why}`, ...better };
    if (q.pull && !whole.pulled) return { why: OFF };
    const out = whole.pulled?.out ?? 0;
    const filled = (/** @type {Omit<Plan, "door">} */ a) => ({ ...a, inside: insideOf(t, a.rounds, a.trays) });
    if (t.c.open) return { ...filled(whole), door: null };
    // One door, as the whole front is for: a pair across a corner is two small ones.
    if (whole.leaves.length !== 1) return { why: `Its front is wider than one ${host.fmt(WIDEST)} door.`, ...better };
    const leaf = whole.leaves[0];
    const sides = /** @type {const} */ (["left", "right"]).filter((h) => !t.hinge || h === t.hinge);
    const doors = sides.flatMap((hinge) => widestDoor({ ...leaf, hinge }, ask.front, q.things, host.metric(), out) ?? []);
    const best = doors.sort((a, b) => a.strip - b.strip)[0];
    if (!best && out && sides.some((hinge) => widestDoor({ ...leaf, hinge }, ask.front, q.things, host.metric()))) {
      return { why: `No pull-out ${host.fmt(NARROWEST)} or wider comes out here: it meets ${inTheSlide({ x0: leaf.x0, x1: leaf.x1, out }, ask.front, q.things)}.`, ...better };
    }
    if (!best) {
      const met = swing({ ...leaf, hinge: sides[0] }, ask.front, q.things);
      return { why: `No door ${host.fmt(NARROWEST)} or wider opens here: it meets ${met.hits?.name ?? (met.near || "what is beside it")}.`, open: true, ...better };
    }
    const { hinge } = best.leaf;
    const wide = best.leaf.x1 - best.leaf.x0;
    // The strip goes at the free end, on what the planner already puts there.
    const end = hinge === "left" ? "right" : "left";
    let strip = whole.strips[end] + best.strip;
    /** The nearest one to it that opens. @type {{ off: number, plan: Plan } | null} */
    let near = null;
    for (let k = 0; k < TRIES; k++) {
      const a = await offer(best.strip > 0 ? { hinge, fillers: { ...ask.fillers, [end]: strip } } : { hinge });
      if ("why" in a) return { why: `${a.why}`, open: true, ...better };
      const real = a.leaves[0];
      if (a.leaves.length !== 1 || real.hinge !== hinge || real.x1 - real.x0 < NARROWEST - TOL) break;
      // The door as it will be cut, not the one that was looked for.
      const s = swing(real, ask.front, q.things);
      const off = real.x1 - real.x0 - wide;
      if (clears(s) && !(a.pulled && inTheSlide(a.pulled, ask.front, q.things)) && (!near || Math.abs(off) < Math.abs(near.off))) near = { off, plan: { ...filled(a), door: { wide: real.x1 - real.x0, front: leaf.x1 - leaf.x0, hinge, swing: s, stops: swing(real, ask.front, q.pulls).hits, snag: a.pulled ? inTheSlide(a.pulled, ask.front, q.pulls) : "" } } };
      if (best.strip <= 0 || (near && Math.abs(near.off) <= 1e-6)) break;
      // Narrower than looked for and still not clear: on by a step, never back to where it was.
      strip += off > 0 || near ? off : step(host.metric()) / 2;
    }
    if (near) return near.plan;
    return { why: "No door was found that is sure to open here.", open: true, ...better };
  }

  /** The question now, and what it came to; asked for when it is new. */
  function look() {
    if (!target) return null;
    const t = target;
    const q = question(t);
    const key = keyOf(q);
    if (!known.has(key)) {
      known.set(key, null);
      void solve(q, t).then((a) => void known.set(key, a), () => void known.set(key, { why: OFF })).then(() => (target ? host.redraw() : undefined));
    }
    return { q, a: known.get(key) ?? null };
  }

  /** @param {Corner} c @param {Partial<Target>} [more] */
  const open = (c, more = {}) => {
    target = { c, hinge: null, edit: null, typed: false, wall: null, inside: [], pull: null, ...more };
    levels = null;
    known.clear();
    look();
  };

  return {
    reset() {
      target = chosen = null;
      known.clear();
    },
    close() {
      target = null;
    },
    /** The corner the block is about, or null. */
    about: () => target && { ...target.c, from: target.wall, edit: target.edit?.id ?? null },
    /** Open the block at a corner, as big as fits it. Returns why not, or "". @param {Pick<Corner, "wall" | "other" | "right">} at @param {{ wall?: number | null, like?: Corner }} [o] `wall` opened from that wall's controls, `like` one planned there already */
    start(at, o = {}) {
      const { wrap: _w, turn: _t, cut: _c, ...like } = o.like ?? { ...at, ...beside(at), shelves: 2, open: false, reach: 0 };
      const c = /** @type {Corner} */ ({ ...like, ...at });
      const fit = fitted(c);
      if (!fit) return "Choose a square inside corner with two connected walls.";
      open({ ...c, reach: fit.reach, shelves: Math.min(SHELVES, c.shelves) }, { wall: o.wall ?? null });
      return "";
    },
    /** What is selected now: a corner upper newly selected shows its block, and anything else puts its block away.
     * @param {Filler[]} hung @param {number | null} id */
    selected(hung, id) {
      const f = id === null ? undefined : hung.find((x) => x.id === id);
      const changed = (f?.id ?? null) !== chosen;
      chosen = f?.id ?? null;
      if (f) {
        const c = cornerOf(host.now().room, f);
        if (c && (changed || (target?.edit?.id === f.id && JSON.stringify(target.edit) !== JSON.stringify(f)))) open(c, { edit: f, hinge: f.hinge, typed: true, inside: [...(f.inside ?? [])], pull: f.pull ?? null });
      } else if (target?.edit) target = null;
    },
    /** The shape it takes, to draw on the floor. */
    shown: () => (target ? cornerAsk(host.now().room, target.c)?.outline ?? null : null),
    /** The shape one would take in a corner, to draw under the cursor. @param {Pick<Corner, "wall" | "other" | "right">} at */
    preview(at) {
      const c = /** @type {Corner} */ ({ ...at, ...beside(at), shelves: 0, open: false, reach: 0 });
      const reach = fitted(c)?.reach ?? 0;
      return reach > c.depth ? cornerAsk(host.now().room, { ...c, reach })?.outline ?? null : null;
    },

    /** The block's fields; none when no corner is picked. @returns {import("sawhorse").Field[]} */
    fields() {
      const at = look();
      if (!target || !at) return [];
      const { c, edit, hinge } = target;
      const { q, a } = at;
      const ok = a && "ask" in a ? a : null;
      const why = a && "why" in a ? a : null;
      if (ok) levels = ok;
      const on = levels?.rounds.length === c.shelves + 1 ? levels : null;
      const say = host.fmt;
      const walls = `walls ${wallName(c.wall)} and ${wallName(c.other)}`;
      const note = (/** @type {string} */ id, /** @type {string} */ text, /** @type {string} */ more = "", /** @type {"info" | "warning"} */ tone = "info") => ({ type: /** @type {const} */ ("note"), id, text, tone, ...(more ? { more } : {}) });
      const button = (/** @type {string} */ id, /** @type {string} */ label, /** @type {object} */ more = {}) => ({ type: /** @type {const} */ ("button"), id, label, ...more });
      const len = (/** @type {string} */ id, /** @type {string} */ label, /** @type {number} */ value) => ({ type: /** @type {const} */ ("number"), id, label, value, unit: /** @type {const} */ ("length"), min: 0 });
      const pick = (/** @type {string} */ id, /** @type {string} */ label, /** @type {string} */ value, /** @type {[string, string][]} */ options) => ({ type: /** @type {const} */ ("select"), id, label, value, options: options.map(([v, l]) => ({ value: v, label: l })) });
      const spare = ok?.door?.swing;
      const eighth = (/** @type {number} */ v) => say(Math.floor(v / (step(host.metric()) / 2) + 1e-6) * (step(host.metric()) / 2));
      /** What a level can hold. @param {number} wide @param {Plan["trays"][number]} tray @returns {[string, string][]} */
      const onLevel = (wide, tray) => [
        ...(wide > 0 ? [/** @type {[string, string]} */ (["turntable", `Turntable, ${say(wide)}`])] : []),
        ...(tray ? [/** @type {[string, string]} */ (["tray", `Slide-out tray, ${eighth(tray.wide)} x ${eighth(tray.deep)}`])] : []),
        ["shelf", wide > 0 || tray ? "Plain shelf" : "Plain shelf, too tight for more"],
      ];
      /** @param {Plan} a @returns {string[]} */
      const trayWords = (a) => [a.inside.includes("tray") ? "A tray is a low drawer box. Its runners are on two strips that keep it clear of the open hinge." : "", a.noTray ? `No level takes a slide-out tray: ${a.noTray}` : ""].filter(Boolean);
      const strip = ok?.door ? ok.door.front - ok.door.wide : 0;
      const pulled = ok?.pulled ?? null;
      const under = target.pull !== null;
      const names = q.gone.map((x) => x.name.split(" · ")[0]);
      return [
        note("cornerHead", `${edit ? edit.name : "Corner upper"} · ${say(c.reach)} along ${walls}`),
        pick("cornerFront", "Front", c.open ? "open" : under ? "pull" : "door", [["door", "One wide door"], ["pull", "Pull-out below, door above"], ["open", "Open shelves"], ...(edit ? [] : [/** @type {[string, string]} */ (["plan", "Plan only, no parts"])])]),
        ...(why ? [note("cornerWhy", why.why, "", "warning")] : []),
        ...(why?.reach ? [button("cornerReachFix", `Reach ${say(why.reach)}`, { primary: true })] : []),
        ...(why?.line ? [button("cornerLineFix", `Make the pull-out ${say(why.line)} high`, { primary: true })] : []),
        ...(why && under && why.why !== OFF ? [button("cornerDoorFix", "One wide door instead")] : []),
        ...(why?.open && !c.open ? [button("cornerOpenFix", "Open shelves instead")] : []),
        ...(ok?.door ? [note("cornerSays", `${say(ok.door.wide)} door, hinged on the ${ok.door.hinge}${pulled ? `, over a pull-out ${eighth(pulled.wide)} x ${eighth(pulled.deep)} inside` : ""}. ${spare && Number.isFinite(spare.gap) ? `It opens past ${spare.near} with ${say(spare.gap)} to spare.` : "Nothing is in its way."}`,
          [pulled ? `The pull-out has ${pulled.levels === 2 ? `two open levels, each ${eighth(pulled.clear)} high` : `one level, ${eighth(pulled.clear)} high`}, and comes straight out past what is beside it. Its runners are on two strips against the posts.` : "",
            strip > TOL ? `The front is ${say(ok.door.front)}. The ${say(strip)} left is a strip at the free end: without it the ${pulled ? "door or the pull-out" : "door"} would meet ${spare?.near || "what is beside it"}.` : "",
            "The door is swung to 110 degrees with its pull on, and keeps 1/4 in from an appliance. Hang a scrap door on the real hinge before you cut it.", ok.inside.includes("turntable") ? "Each turntable is as wide as turns without touching a post or a hinge, and still lifts out through the door." : "", ...trayWords(ok), ok.sheet ? `Cut from ${ok.sheet}.` : ""].filter(Boolean).join(" "))] : []),
        ...(ok?.door?.stops ? [note("cornerStops", `It stops at ${Math.round(ok.door.stops.degrees)} degrees on ${ok.door.stops.name}. Hinge that door on the corner side.${ok.door.stops.degrees < 90 && ok.inside.includes("tray") ? " Its trays need it open to 90." : ""}`, "", "warning")] : []),
        ...(ok?.door?.snag ? [note("cornerSnag", `The pull-out meets ${ok.door.snag} on its way out. Hinge that door on the corner side.`, "", "warning")] : []),
        ...(ok && !ok.door ? [note("cornerSays", `Open shelves across the corner.${ok.sheet ? ` Cut from ${ok.sheet}.` : ""}`, trayWords(ok).join(" "))] : []),
        ...(supposed(host.now().room, c) ? [note("cornerSupposed", "No microwave is drawn over the range, so room is kept for one 30 in wide. Draw yours in Appliances.")] : []),
        len("cornerReach", "Along each wall", c.reach), len("cornerDepth", "Side depth", c.depth), len("cornerHeight", "Height", c.height), len("cornerBottom", "Bottom above floor", c.bottom),
        ...(under ? [len("cornerPull", "Pull-out's front, high", q.pull ?? 0)] : []),
        // The shelf over a pull-out is the floor behind the door.
        pick("cornerShelves", under ? "Shelves behind the door" : "Shelves", `${c.shelves}`, Array.from({ length: SHELVES + 1 }, (_, i) => /** @type {[string, string]} */ ([`${i}`, `${under ? i - 1 : i}`])).slice(under ? 1 : 0)),
        ...(on?.rounds ?? []).flatMap((wide, i) => (under && !i ? [] : [pick(`cornerLevel_${i}`, levelName(i, under), on?.inside[i] ?? "shelf", onLevel(wide, on?.trays[i] ?? null))])),
        ...(c.open ? [] : [pick("cornerHinge", "Hinge side", hinge ?? "auto", [["auto", "Widest door"], ["left", "Left"], ["right", "Right"]])]),
        button("cornerMake", edit ? "Update it" : names.length ? `Make it in place of ${listed(names)}` : "Make it", { primary: true, disabled: !ok }),
        ...(edit ? [] : [button("cornerCancel", "Cancel")]),
        ...(ok ? [note("cornerSteps", `Goes together in ${ok.steps.length} steps. Both its backs screw to the studs.`, ok.steps.map((l, i) => `${i + 1}. ${l}`).join("\n"))] : []),
      ];
    },

    /** A field of the block changed. @param {string} id @param {unknown} v @param {number | null} num */
    change(id, v, num) {
      if (!target) return undefined;
      const t = target;
      const set = (/** @type {Partial<Corner>} */ over) => {
        const c = { ...t.c, ...over };
        // Its sides deeper or its height moved: as big as fits again, unless its reach was typed.
        target = { ...t, c: { ...c, reach: t.typed || "reach" in over ? c.reach : fitted(c)?.reach ?? c.reach } };
      };
      if (id === "cornerFront" && v === "plan") {
        target = null;
        return host.plan(t.c);
      }
      if (id === "cornerFront") {
        set({ open: v === "open", ...(v === "pull" ? { shelves: Math.max(1, t.c.shelves) } : {}) });
        target = { ...target, pull: v === "pull" ? t.pull ?? "auto" : null, inside: t.inside.map((x) => (x === "pullout" ? undefined : x)) };
        if (levels) levels = { ...levels, inside: insideOf(target, levels.rounds, levels.trays) };
      }
      else if (id === "cornerShelves" && Number.isInteger(Number(v))) set({ shelves: Math.max(t.pull === null ? 0 : 1, Math.min(SHELVES, Number(v))) });
      else if (id.startsWith("cornerLevel_")) {
        const inside = [...t.inside];
        inside[Number(id.slice(12))] = v === "turntable" || v === "tray" ? v : "shelf";
        target = { ...t, inside };
        if (levels) levels = { ...levels, inside: insideOf(target, levels.rounds, levels.trays) };
      } else if (id === "cornerHinge") target = { ...t, hinge: v === "left" || v === "right" ? v : null };
      else if (num !== null && num > 0 && num <= 120 * IN) {
        if (id === "cornerReach") {
          set({ reach: num });
          target.typed = true;
        } else if (id === "cornerDepth") set({ depth: num });
        else if (id === "cornerHeight") set({ height: num });
        else if (id === "cornerBottom") set({ bottom: num });
        else if (id === "cornerPull" && t.pull !== null) target = { ...t, pull: num };
      }
      look();
      return undefined;
    },

    /** A button of the block. @param {string} id */
    async press(id) {
      if (!target) return undefined;
      const t = target;
      if (id === "cornerCancel") {
        target = null;
        return host.redraw();
      }
      if (id === "cornerOpenFix") this.change("cornerFront", "open", null);
      if (id === "cornerDoorFix") this.change("cornerFront", "door", null);
      if (id === "cornerLineFix") {
        const a = look()?.a;
        if (a && "why" in a && a.line) this.change("cornerPull", null, a.line);
      }
      if (id === "cornerReachFix") {
        target = { ...t, typed: false, c: { ...t.c, reach: fitted(t.c)?.reach ?? t.c.reach } };
      }
      if (id !== "cornerMake") {
        look();
        return host.redraw();
      }
      try {
        // As the room is now, not as it was when the block was drawn.
        const a = await solve(question(t), t);
        if ("why" in a) throw new Error(a.why);
        const made = /** @type {{ name?: unknown }} */ (await host.ask(CABINETS, MAKE, a.ask));
        target = null;
        // It stands: what the room does next cannot undo that, so its failing is not the cabinet's.
        await host.after(t.c).catch(() => {});
        host.notify(`${t.edit ? "Updated" : "Made"} ${typeof made?.name === "string" ? made.name : "the corner upper"}.`);
      } catch (e) {
        host.notify(e instanceof Error ? e.message : "The corner upper could not be made.", "warning");
      }
      return host.refresh();
    },

    /** The check's lines: a corner upper whose door no longer opens, one in no corner, and the room's places that are not where they hang.
     * @param {Filler[]} hung @param {boolean} sure every one in the model is known @returns {Finding[]} */
    findings(hung, sure) {
      const { room, cabs, pieces = [] } = host.now();
      /** @type {Finding[]} */
      const out = [];
      const at = hung.map((f) => ({ f, c: cornerOf(room, f) }));
      for (const { f, c } of at) {
        if (!c) {
          out.push({ tone: "error", text: `${f.name} is in no corner of the room any more. Delete it, then make it again with Void.` });
          continue;
        }
        const there = inItsPlace(f, pieces);
        if (there.length) out.push(leftThere(f.name, there));
        const ask = f.slide || f.pulled || (!f.open && f.leaves?.length) ? cornerAsk(room, c) : null;
        if (!ask) continue;
        const things = doorThings(room, cabs, c);
        const met = f.slide ? inTheSlide(f.slide, ask.front, things) : "";
        if (met) out.push({ tone: "error", text: `${f.name}: its trays cannot slide out past ${met}. Select it and choose a turntable or a plain shelf there.` });
        const jam = f.pulled ? inTheSlide(f.pulled, ask.front, things) : "";
        const snag = f.pulled && !jam ? pullThings(cabs, c).find((x) => inTheSlide(/** @type {NonNullable<Filler["pulled"]>} */ (f.pulled), ask.front, [x])) : null;
        if (snag) out.push({ tone: "error", text: `${f.name}: its pull-out meets ${snag.name} on its way out. Hinge that door on the corner side.`, fix: { kind: "hinge", cab: snag.cab, what: snag.name.replace(/'s pull$/, "") } });
        const bad = (f.leaves ?? []).map((l) => swing(l, ask.front, things)).find((s) => !clears(s));
        const stops = bad ? null : (f.leaves ?? []).map((l) => swing(l, ask.front, pullThings(cabs, c)).hits).find(Boolean);
        // Short of square the shelves behind it cannot be reached: that is a fault, not a thing to know.
        if (stops) out.push({ tone: stops.degrees < 90 ? "error" : "warning", text: `${f.name}: its door stops at ${Math.round(stops.degrees)} degrees on ${stops.name}. Hinge that door on the corner side.`, ...(stops.cab === undefined ? {} : { fix: { kind: "hinge", cab: stops.cab, what: stops.name.replace(/'s pull$/, "") } }) });
        if (jam && !bad) out.push({ tone: "error", text: `${f.name}: its pull-out meets ${jam} on its way out.`, fix: { kind: "corner", cab: f.id, what: f.name } });
        if (bad) out.push({ tone: "error", text: `${f.name}: its door ${bad.hits ? `meets ${bad.hits.name} at ${Math.round(bad.hits.degrees)} degrees` : `passes ${bad.near} by only ${host.fmt(bad.gap)}`}.`, fix: { kind: "corner", cab: f.id, what: f.name } });
      }
      if (sure) {
        const places = (room.corners ?? []).filter((c) => c.cut);
        const stand = at.flatMap((x) => x.c ?? []);
        const gone = places.find((p) => !stand.some((c) => sameCorner(p, c)));
        const off = stand.find((c) => !places.some((p) => isPlace(p, c)));
        if (gone) out.push({ tone: "info", text: `Room is kept in the corner of walls ${wallName(gone.wall)} and ${wallName(gone.other)} for an upper that is gone.`, fix: { kind: "corners", what: "Free the corner" } });
        else if (off) out.push({ tone: "warning", text: `The uppers beside the corner of walls ${wallName(off.wall)} and ${wallName(off.other)} do not keep clear of ${at.find((x) => x.c === off)?.f.name}.`, fix: { kind: "corners", what: "Keep its place" } });
      }
      return out;
    },
    /** Make a corner upper's door fit what stands beside it now. @param {Filler[]} hung @param {number} id */
    async refit(hung, id) {
      const f = hung.find((x) => x.id === id);
      const c = f && cornerOf(host.now().room, f);
      if (!f || !c) return host.refresh();
      open(c, { edit: f, typed: true, inside: [...(f.inside ?? [])], pull: f.pull ?? null });
      return this.press("cornerMake");
    },
  };
}
