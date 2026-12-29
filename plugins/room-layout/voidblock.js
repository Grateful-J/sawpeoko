// @ts-check
// The Void tool's half of the Room panel: the space under the cursor, the block at the top of the panel once one is clicked (or a filler is
// selected), and the line for a filler its space has changed round. One flow (docs/ONE-FLOW.md): click the space, press Make it. The
// shapes are voidspace.js; what can be built in one is the Cabinet generator's answer, asked once for each question and never waited
// for. Nothing about fillers is kept here: the Cabinet generator keeps them and lists them, and only a model that has one is asked.
// Unit-tested in src/plugins/room-voidblock.test.ts.
import { CABINETS } from "./fillrun.js";
import { askFor, besideOf, fillerTops, hangs, refitOf, sameSpace, spacesAt } from "./voidspace.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */
/** @typedef {import("./room.js").V2} V2 */
/** @typedef {import("./voidspace.js").Space} Space */
/** @typedef {import("./voidspace.js").Filler} Filler */
/** What the Cabinet generator says of one space. @typedef {{ info: { doors: number, opening: number, deep: number, strips: { left: number, right: number } }, goes: string, sheet: string, steps: string[] } | { why: string }} Answer */
/** What the block is about: a space's fronts and the one picked, and what was chosen for it. `edit`: the filler it is, when one is selected.
 * @typedef {{ spaces: Space[], pick: number, edit: Filler | null, shelves: number, hinge: "left" | "right" | null, left: number | null, right: number | null }} Target */

export const OFFERS = "void-offers";
export const MAKE = "make-void";
export const LIST = "voids";
/** The most shelves offered (the Cabinet generator's own most). */
const SHELVES = 6;
const IN = 0.0254;
/** When the Cabinet generator did not answer about the fillers in the model, how long until it is asked again, each time: it may be starting, as
 * when a file opens with the app. After the last it is taken to be off, until something changes. Timing only: nothing is cut from it. */
export const ASK_AGAIN = [500, 1000, 2000, 4000, 8000];
const OFF = "Enable Cabinet generator to make it.";

/** What came back as a list of fillers, each checked: a plugin's answer is data. @param {unknown} a @returns {Filler[]} */
export function readFillers(a) {
  const num = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
  const point = (/** @type {unknown} */ v) => Array.isArray(v) && v.length === 2 && v.every(num);
  const leaf = (/** @type {any} */ l) => l && (l.hinge === "left" || l.hinge === "right") && [l.x0, l.x1, l.back, l.face, l.pull].every(num) && l.x1 > l.x0;
  /** What is on its levels, when it says so; anything else is another shape than is known here. @param {any} f */
  const levels = (f) => f.inside === undefined || (Array.isArray(f.inside) && f.inside.length === f.shelves + 1 && f.inside.every((/** @type {unknown} */ x, /** @type {number} */ i) => x === "shelf" || x === "turntable" || x === "tray" || (x === "pullout" && !i)));
  /** Where its trays, or its pull-out, go when they are out. @param {any} s */
  const slide = (s) => s === undefined || (s && [s.x0, s.x1, s.out].every(num) && s.x1 > s.x0 && s.out > 0);
  /** A pull-out says all of itself, or there is none. @param {any} f */
  const pull = (f) => (f.inside?.[0] === "pullout" ? num(f.pull) && f.pull > 0 && f.pull < f.tall && f.pulled !== undefined && slide(f.pulled) : f.pull === undefined && f.pulled === undefined);
  if (!Array.isArray(a)) return [];
  return a.filter((f) => f && typeof f === "object" && Number.isSafeInteger(f.id) && typeof f.name === "string" && Array.isArray(f.outline) && f.outline.length >= 3 && f.outline.every(point) &&
    Array.isArray(f.wall) && f.wall.length === f.outline.length && num(f.width) && point(f.at) && point(f.dir) && num(f.turn?.left) && num(f.turn?.right) && num(f.shelves) && levels(f) && num(f.height) && num(f.proud) && (f.bottom === undefined || (num(f.bottom) && num(f.tall) && typeof f.open === "boolean" && Array.isArray(f.leaves) && f.leaves.every(leaf) && slide(f.slide))) && pull(f))
    .map((f) => ({ ...f, by: typeof f.by === "string" ? f.by : "", hinge: f.hinge === "left" || f.hinge === "right" ? f.hinge : null, fillers: { left: num(f.fillers?.left) ? f.fillers.left : null, right: num(f.fillers?.right) ? f.fillers.right : null } }));
}

/**
 * @param {{ ask: (plugin: string, request: string, data: unknown) => Promise<unknown>, notify: (text: string, kind?: "warning") => unknown, fmt: (m: number) => string, redraw: () => unknown, after?: () => Promise<unknown> }} host
 * `after`: what the room does once one is made (its countertop)
 */
export function createVoid(host) {
  /** @type {Filler[]} */
  let fillers = [];
  /** Fillers in the model nothing is known of: copied or changed by hand (how many), or all of them while the Cabinet generator is off. */
  let unknown = { count: 0, off: false };
  /** How often it has been asked in vain, and the next time it will be. @type {{ n: number, timer: ReturnType<typeof setTimeout> | null }} */
  const again = { n: 0, timer: null };
  /** @type {Target | null} */
  let target = null;
  /** The filler selected in the model when it was last looked at. @type {number | null} */
  let chosen = null;
  /** What each question was answered, by the question. @type {Map<string, Answer | null>} */
  const asked = new Map();
  /** The space under the cursor last, and the room it was read in. @type {{ at: Room, cabs: Cab[], space: Space | null, error: string, beside: ReturnType<typeof besideOf> } | null} */
  let under = null;

  /** The question for the front picked. @param {Target} t @param {number} [k] */
  const question = (t, k = t.pick) => askFor(t.spaces[k], { shelves: t.shelves, hinge: t.hinge, fillers: { left: t.left, right: t.right }, replace: t.edit?.id ?? null });
  const answer = () => (target ? asked.get(JSON.stringify(question(target))) : undefined);
  /** Ask what would be made, once for each question; the panel is drawn again when it comes. */
  function sync() {
    if (!target) return;
    const t = target;
    const q = question(t);
    const key = JSON.stringify(q);
    if (asked.has(key)) return;
    asked.set(key, null);
    void host.ask(CABINETS, OFFERS, { spaces: [q] }).then(
      (a) => void asked.set(key, Array.isArray(a) && a[0] && typeof a[0] === "object" ? /** @type {Answer} */ (a[0]) : { why: OFF }),
      () => void asked.delete(key),
    ).then(() => (target ? host.redraw() : undefined));
  }
  /** @param {Space[]} spaces @param {Filler | null} edit @param {number} [pick] */
  const open = (spaces, edit, pick = 0) => {
    target = { spaces, pick, edit, shelves: edit?.shelves ?? 1, hinge: edit?.hinge ?? null, left: edit?.fillers.left ?? null, right: edit?.fillers.right ?? null };
    sync();
  };
  /** The space a filler stands in now and every front it could have, its own first picked. @param {Room} room @param {Cab[]} cabs @param {Filler} f */
  const edit = (room, cabs, f) => {
    const r = refitOf(room, cabs, fillers, f);
    const own = r.fits || !r.space ? /** @type {Space} */ ({ outline: f.outline, wall: f.wall, front: { at: f.at, dir: f.dir, width: f.width }, turn: f.turn, by: f.by === "corner" || f.by === "end" ? f.by : "line", words: "As it is", ...(r.fits && r.top !== undefined ? { top: r.top } : {}) }) : r.space;
    const others = spacesAt(room, besideOf(room, cabs, fillers.filter((x) => x.id !== f.id)), center(own)).spaces.filter((s) => s.by !== own.by);
    open([own, ...others], f);
  };

  return {
    reset() {
      fillers = [];
      unknown = { count: 0, off: false };
      again.n = 0;
      target = under = chosen = null;
      asked.clear();
    },
    /** Read the fillers again: only a model that has one is asked about. @param {number[]} ids the nodes that are fillers by their parts */
    async read(ids) {
      const listed = ids.length ? await host.ask(CABINETS, LIST, null).catch(() => null) : [];
      fillers = readFillers(listed).filter((f) => ids.includes(f.id));
      unknown = { count: ids.length - fillers.length, off: listed === null };
      if (listed !== null) again.n = 0;
      else if (!again.timer && again.n < ASK_AGAIN.length) {
        again.timer = setTimeout(() => {
          again.timer = null;
          void host.redraw();
        }, ASK_AGAIN[again.n++]);
      }
      if (target?.edit && !fillers.some((f) => f.id === target?.edit?.id)) target = null;
    },
    /** The uppers across corners, hung on their walls: cornerblock.js holds them to their corners. `sure`: every filler in the model is known. */
    hung: () => fillers.filter(hangs),
    sure: () => !unknown.count,
    /** Every filler known, for what stands round the countertops' holes (topfill.js). */
    standing: () => fillers,
    close() {
      target = null;
    },
    /** Whether the block is about a space just clicked, not a filler that stands. */
    picked: () => !!target && !target.edit,
    /** What is selected now: a filler newly selected shows its block, and anything else puts a filler's block away. One that stays selected
     * leaves the block alone: another space may have been clicked since. @param {Room} room @param {Cab[]} cabs @param {number | null} id */
    selected(room, cabs, id) {
      const f = id === null ? undefined : fillers.find((x) => x.id === id && !hangs(x));
      const changed = (f?.id ?? null) !== chosen;
      chosen = f?.id ?? null;
      if (f) {
        if (changed || (target?.edit?.id === f.id && JSON.stringify(target.edit) !== JSON.stringify(f))) edit(room, cabs, f);
      } else if (target?.edit) target = null;
    },

    /** The space at a point on the floor. Worked out only when the cursor has left the last one. @param {Room} room @param {Cab[]} cabs @param {V2} p */
    hover(room, cabs, p) {
      const same = under && under.at === room && under.cabs === cabs;
      if (same && under?.space && inOutline(under.space.outline, p)) return under;
      const beside = same && under ? under.beside : besideOf(room, cabs, fillers);
      const { spaces, error } = spacesAt(room, beside, p);
      return (under = { at: room, cabs, beside, space: spaces[0] ?? null, error });
    },
    /** A click on the floor: the space there, for the block. Returns why not, or "". @param {Room} room @param {Cab[]} cabs @param {V2} p */
    click(room, cabs, p) {
      const { spaces, error } = spacesAt(room, besideOf(room, cabs, fillers), p);
      if (error) return error;
      open(spaces, null);
      return "";
    },
    /** The shape the block is about, to draw. @returns {Space | null} */
    shown: () => (target ? target.spaces[target.pick] : null),

    /** The fields for the top of the panel; none when no space is picked. */
    fields() {
      if (!target) return [];
      const t = target;
      const s = t.spaces[t.pick];
      const a = answer();
      const ok = a && "info" in a ? a : null;
      const note = (/** @type {string} */ id, /** @type {string} */ text, /** @type {"info" | "warning"} */ tone = "info") => ({ type: /** @type {const} */ ("note"), id, text, tone });
      const len = (/** @type {string} */ id, /** @type {string} */ label, /** @type {number} */ value) => ({ type: /** @type {const} */ ("number"), id, label, value, unit: /** @type {const} */ ("length"), min: 0 });
      return [
        note("voidHead", `${t.edit ? t.edit.name : "Void filler"} · ${host.fmt(s.front.width)} front, ${host.fmt(deepOf(s))} deep`),
        ...(t.spaces.length > 1 ? [{ type: /** @type {const} */ ("select"), id: "voidFront", label: "Front", value: `${t.pick}`, options: t.spaces.map((x, i) => ({ value: `${i}`, label: x.words })) }] : []),
        ...(a && "why" in a ? [note("voidWhy", a.why, "warning")] : []),
        ...(a === undefined ? [note("voidWhy", OFF, "warning")] : []),
        ...(ok ? [note("voidSays", [`${ok.info.doors} ${ok.info.doors === 1 ? "door" : "doors"}, ${host.fmt(ok.info.opening)} clear.`, ok.sheet ? `Cut from ${ok.sheet}.` : "", ok.goes].filter(Boolean).join(" "))] : []),
        { type: /** @type {const} */ ("select"), id: "voidShelves", label: "Shelves", value: `${t.shelves}`, options: Array.from({ length: SHELVES + 1 }, (_, i) => ({ value: `${i}`, label: `${i}` })) },
        ...(ok?.info.doors === 1 ? [{ type: /** @type {const} */ ("select"), id: "voidHinge", label: "Hinge side", value: t.hinge ?? "left", options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }] }] : []),
        ...(ok ? [len("voidLeft", "Filler, left", t.left ?? ok.info.strips.left), len("voidRight", "Filler, right", t.right ?? ok.info.strips.right)] : []),
        { type: /** @type {const} */ ("button"), id: "voidMake", label: t.edit ? "Update it" : "Make it", primary: true, disabled: !ok },
        ...(t.edit ? [] : [{ type: /** @type {const} */ ("button"), id: "voidCancel", label: "Cancel" }]),
        ...(ok ? [{ ...note("voidSteps", `Goes together in ${ok.steps.length} straight moves. The order is on its assembly sheet.`), more: ok.steps.map((l, i) => `${i + 1}. ${l}`).join("\n") }] : []),
      ];
    },
    /** A field of the block changed. @param {string} id @param {unknown} v @param {number | null} num */
    change(id, v, num) {
      if (!target) return;
      if (id === "voidFront" && target.spaces[Number(v)]) target = { ...target, pick: Number(v), left: null, right: null };
      else if (id === "voidShelves" && Number.isInteger(Number(v))) target = { ...target, shelves: Math.max(0, Math.min(SHELVES, Number(v))) };
      else if (id === "voidHinge") target = { ...target, hinge: v === "right" ? "right" : "left" };
      else if ((id === "voidLeft" || id === "voidRight") && num !== null && num >= 0 && num <= 12 * IN) target = { ...target, [id === "voidLeft" ? "left" : "right"]: num };
      sync();
    },
    /** A button of the block. @param {string} id */
    async press(id) {
      if (id === "voidCancel") {
        target = null;
        return host.redraw();
      }
      if (id !== "voidMake" || !target) return;
      const t = target;
      try {
        const made = /** @type {{ name?: unknown, goes?: unknown }} */ (await host.ask(CABINETS, MAKE, question(t)));
        // Selected by the Cabinet generator as it is made: the block comes back for it with the selection.
        target = null;
        under = null;
        // It stands: what the room does next cannot undo that, so its failing is not the filler's.
        await host.after?.().catch(() => {});
        const a = asked.get(JSON.stringify(question(t)));
        host.notify(`${t.edit ? "Updated" : "Made"} ${typeof made?.name === "string" ? made.name : "the void filler"}.${a && "goes" in a && a.goes ? ` ${a.goes}` : ""}`);
      } catch (e) {
        host.notify(e instanceof Error ? e.message : "The void filler could not be made.", "warning");
      }
      return host.redraw();
    },

    /** The countertops over the fillers, beside the room's own (`slabs`); none without one. @param {Room} room @param {{ poly: V2[], z0: number, z1: number }[]} slabs */
    tops: (room, slabs) => (fillers.length ? fillerTops(room, fillers, slabs) : []),
    /** The check's lines: a filler whose space has changed, with its button; one with no space left. @param {Room} room @param {Cab[]} cabs @returns {import("./room.js").Finding[]} */
    findings(room, cabs) {
      /** @type {import("./room.js").Finding[]} */
      const lost = !unknown.count ? [] : [{ tone: "warning", text: unknown.off ? "Enable Cabinet generator to check the void fillers against their spaces." :
        `${unknown.count === 1 ? "A void filler was" : `${unknown.count} void fillers were`} copied or changed by hand, so nothing checks ${unknown.count === 1 ? "its space. Delete it" : "their spaces. Delete them"}, then make ${unknown.count === 1 ? "it" : "them"} again with Void.` }];
      return [...lost, ...fillers.filter((f) => !hangs(f)).flatMap((f) => {
        const r = refitOf(room, cabs, fillers, f);
        if (r.fits) return [];
        const off = r.space && sameSpace(r.space, { ...f, front: { at: f.at, dir: f.dir, width: f.width } }) && r.space.top !== undefined ? f.height - r.space.top : 0;
        const what = off ? `is ${host.fmt(Math.abs(off))} ${off > 0 ? "taller" : "shorter"} than the cabinets beside it.` : "does not fit its space any more.";
        if (r.space) return [{ tone: /** @type {const} */ ("error"), text: `${f.name} ${what}`, fix: { kind: /** @type {const} */ ("void"), cab: f.id, what: f.name } }];
        return [{ tone: /** @type {const} */ ("error"), text: `${f.name}: ${r.why[0].toLowerCase()}${r.why.slice(1)}` }];
      })];
    },
    /** Make a filler again in its space as it is now, with what was chosen for it. @param {Room} room @param {Cab[]} cabs @param {number} id */
    async refit(room, cabs, id) {
      const f = fillers.find((x) => x.id === id);
      const r = f && refitOf(room, cabs, fillers, f);
      if (!f || !r || r.fits || !r.space) return host.redraw();
      open([r.space], f);
      return this.press("voidMake");
    },
  };
}

/** @param {Space} s */
const center = (s) => /** @type {V2} */ ([0, 1].map((k) => s.outline.reduce((t, p) => t + p[k], 0) / s.outline.length));
/** How deep a space is behind its front. @param {Space} s */
const deepOf = (s) => Math.max(...s.outline.map((p) => (p[0] - s.front.at[0]) * -s.front.dir[1] + (p[1] - s.front.at[1]) * s.front.dir[0]));
/** @param {V2[]} o @param {V2} p */
const inOutline = (o, p) => o.every((a, i) => { const b = o[(i + 1) % o.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; });
