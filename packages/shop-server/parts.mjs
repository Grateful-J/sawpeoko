// Part cards for phones (docs/HOME-ASSISTANT.md). The Mac sends a job's parts from Shop Mode in
// Home Assistant's sidebar; a phone that scans a label opens /P/<label code> and gets that part's
// card. What is sent is checked field by field and refused with one line; nothing else is kept.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { PANEL } from "./publicCards.mjs";
import { cardHtml, cabinetFor, CONDITIONS, PIC_H, PIC_W, SHAPE } from "./card.mjs";

export { cardHtml, missingHtml } from "./card.mjs";

/** @typedef {{ w: number; h: number; x: number; y: number; pw: number; ph: number }} SheetMap */
/** @typedef {{ scan: string; role: string; name: string; cab?: string; tag?: string; ref?: string; size?: string; stock?: string; face?: string; band?: string; grain?: string; rack?: string; bag?: string; state?: string; map?: SheetMap }} Part */
/** @typedef {[x: number, y: number, label: string]} Mark */
/** @typedef {{ title: string; text: string; tags: string[]; pic?: number; marks?: Mark[]; guides?: string[] }} Step */
/** @typedef {{ tags: string[]; name: string; pic: number; at: [number, number]; trim?: { pic: number; marks: Mark[]; says: string[] }; fit?: { pic: number; marks: Mark[]; says: string; guides: string[] }; how?: string[] }} Place */
/** @typedef {{ cab: string; steps: Step[]; guides: string[]; whole?: number; places?: Place[]; pics?: string[][] }} Cabinet */
/** @typedef {{ id: string; title: string; what: string; tools: string[]; screws: string[]; steps: string[]; right: string[]; source: string; drawing?: { pic: string[]; marks: Mark[]; key: string[]; wrong: number[] } }} Guide */
/** @typedef {{ cabinets: Cabinet[]; guides: Guide[] }} Book */
/** @typedef {{ job: string; phone: string; parts: Part[]; book?: Book }} Sent */
/** @typedef {{ state: string; note: string; at: string; version: string }} Report */
/** @typedef {{ panel?: string; sent: string; parts: Part[]; book?: Book; pictures?: string; reports?: Record<string, Report> }} Snapshot */
/** @typedef {Report & { scan:string; name:string; cab:string; ref:string; rack:string }} Entry */
/** @typedef {{ across:40|50; idFirst:boolean }} Layout */
/** @typedef {{ entries:Entry[]; layout?:Layout }} Archive */
/** @typedef {{ v: 1; phone: string | null; jobs: Record<string, Snapshot>; archive: Record<string, Archive> }} Kept */

/** A label's code, as tickets.ts makes it: SHOP- and a SHA-256 in upper-case hex. */
export const SCAN = /^SHOP-[0-9A-F]{64}$/;
/** The address phones open: scheme, host and port only, so the label's QR stays upper-case alphanumeric. */
export const PHONE = /^https?:\/\/[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;
/** Most parts in one send: a kitchen is a few hundred. */
export const MOST_PARTS = 5000;
/** Most jobs kept: the oldest go first. */
export const MOST_JOBS = 50;
/** Most cabinets in an assembly: a kitchen is a few dozen. */
export const MOST_CABINETS = 500;
/** Most steps in one cabinet's assembly. */
export const MOST_STEPS = 200;
/** Most labels on one step. */
export const MOST_TAGS = 200;
/** Most hardware guides in an assembly, and most a cabinet names. */
export const MOST_GUIDES = 40;
/** Most lines in one guide list (tools, screws, steps, right when). */
export const MOST_LINES = 40;
/** Most characters in a step's text or a guide's line. */
export const LONG = 1200;
/** Most pictures of one cabinet, most shapes in one, and most labels on one. */
export const MOST_PICS = 1000;
export const MOST_SHAPES = 4000;
export const MOST_MARKS = 60;
/** Most pieces of one cabinet with a place in it. */
export const MOST_PLACES = 1000;
const TEXT = ["role", "name", "cab", "tag", "ref", "size", "stock", "face", "band", "grain", "rack", "bag", "state"];
const MAP = ["w", "h", "x", "y", "pw", "ph"];
const BOOK = "The assembly sent is not a book of steps.";

/** What was sent cannot be kept: the message says what to change. */
export class Refusal extends Error {}
export class StoreUnavailable extends Error {}
/** Per-request limit, also used to bound a restored file before parsing. */
export const MOST_BYTES = 4 * 1024 * 1024;
const MAX_STORE = MOST_JOBS * (MOST_BYTES + 1024);

/** @param {string} line @returns {never} */
const refuse = (line) => {
  throw new Refusal(line);
};

/** @param {unknown} v @param {string} what @param {boolean} [needed] @returns {string | undefined} */
function text(v, what, needed = false) {
  if (v === undefined || v === null || v === "") return needed ? refuse(`A part has no ${what}.`) : undefined;
  // eslint-disable-next-line no-control-regex
  if (typeof v !== "string" || v.length > 200 || /[\u0000-\u001f\u007f]/.test(v)) return refuse(`A part's ${what} is not plain text of 200 characters or fewer.`);
  return v;
}

/** The assembly's short text: text()'s rules, worded for a step or guide. @param {unknown} v @param {string} what @returns {string} */
function plain(v, what) {
  // eslint-disable-next-line no-control-regex
  if (typeof v !== "string" || !v.length || v.length > 200 || /[\u0000-\u001f\u007f]/.test(v)) return refuse(`A ${what} is not plain text of 200 characters or fewer.`);
  return v;
}

/** A step's or guide's long text, up to LONG characters. @param {unknown} v @param {string} what @returns {string} */
function long(v, what) {
  // eslint-disable-next-line no-control-regex
  if (typeof v !== "string" || !v.length || v.length > LONG || /[\u0000-\u001f\u007f]/.test(v)) return refuse(`A ${what} is not plain text of ${LONG} characters or fewer.`);
  return v;
}

/** One guide list: each line long() checked. @param {unknown} v @param {string} what @returns {string[]} */
function lines(v, what) {
  if (!Array.isArray(v)) return refuse(`A hardware guide's ${what} is not a list.`);
  if (v.length > MOST_LINES) return refuse(`Too many lines in a hardware guide's ${what} (${MOST_LINES} at most).`);
  return v.map((x) => long(x, `line in a hardware guide's ${what}`));
}

/** @param {unknown} v @param {number} most @returns {v is number} */
const whole = (v, most) => Number.isSafeInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= most;

/** A list of labels. @param {unknown} v @param {string} what @param {string} one @returns {string[]} */
function tagsOf(v, what, one) {
  if (!Array.isArray(v)) return refuse(`A ${what}'s labels are not a list.`);
  if (v.length > MOST_TAGS) return refuse(`Too many labels on one ${what} (${MOST_TAGS} at most).`);
  return v.map((t) => typeof t === "string" && /^[A-Za-z0-9.+-]{1,24}$/.test(t) ? t : refuse(one));
}

/** The labels on a picture, each with its place. @param {unknown} v @returns {Mark[]} */
function marksOf(v) {
  if (!Array.isArray(v) || v.length > MOST_MARKS) return refuse(`A picture's labels are not a list of ${MOST_MARKS} at most.`);
  return v.map((m) => Array.isArray(m) && m.length === 3 && whole(m[0], PIC_W) && whole(m[1], PIC_H) ? [m[0], m[1], plain(m[2], "picture's label")] : refuse("A picture's label has no place on it."));
}

/** One cabinet's pictures, every shape an outline of numbers (card.mjs). @param {unknown} v @returns {string[][]} */
export function picturesOf(v) {
  if (!Array.isArray(v) || v.length > MOST_PICS) return refuse(`A cabinet's pictures are not a list of ${MOST_PICS} at most.`);
  return v.map((pic) => Array.isArray(pic) && pic.length <= MOST_SHAPES && pic.every((s) => typeof s === "string" && SHAPE.test(s)) ? pic : refuse("A picture in the assembly is not a drawing."));
}

/** A hardware guide's drawing, with what its numbers are. @param {unknown} v */
function drawingOf(v) {
  const d = /** @type {Record<string, unknown>} */ (v && typeof v === "object" ? v : {});
  const key = lines(d.key, "drawing");
  if (!Array.isArray(d.wrong) || !d.wrong.every((n) => whole(n, key.length) && n > 0)) return refuse("A hardware guide's drawing marks a number it does not have.");
  return { pic: picturesOf([d.pic])[0], marks: marksOf(d.marks), key, wrong: /** @type {number[]} */ (d.wrong) };
}

/**
 * The assembly sent with a job, checked: its cabinets with their steps, and the hardware guides they name.
 * @param {unknown} input
 * @returns {Book}
 */
export function bookable(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return refuse(BOOK);
  const o = /** @type {Record<string, unknown>} */ (input);
  if (!Array.isArray(o.cabinets) || !Array.isArray(o.guides)) return refuse(BOOK);
  const cabinetList = o.cabinets;
  const guideList = o.guides;
  if (cabinetList.length > MOST_CABINETS) return refuse(`Too many cabinets in the assembly (${MOST_CABINETS} at most).`);
  if (guideList.length > MOST_GUIDES) return refuse(`Too many hardware guides in the assembly (${MOST_GUIDES} at most).`);
  const ids = new Set();
  const guides = guideList.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return refuse("A hardware guide is not a guide.");
    const g = /** @type {Record<string, unknown>} */ (raw);
    const id = typeof g.id === "string" && /^[a-z]{1,16}$/.test(g.id) ? g.id : refuse("A hardware guide's id is not a short lower-case word (16 letters at most).");
    if (ids.has(id)) return refuse(`Two hardware guides have the id ${id}.`);
    ids.add(id);
    return /** @type {Guide} */ ({
      id,
      title: plain(g.title, "hardware guide's title"),
      what: long(g.what, "hardware guide's text"),
      tools: lines(g.tools, "tools"),
      screws: lines(g.screws, "screws"),
      steps: lines(g.steps, "steps"),
      right: lines(g.right, "right when list"),
      source: long(g.source, "hardware guide's source"),
      ...(g.drawing === undefined ? {} : { drawing: drawingOf(g.drawing) }),
    });
  });
  const cabinets = cabinetList.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return refuse("A cabinet in the assembly is not a cabinet.");
    const c = /** @type {Record<string, unknown>} */ (raw);
    const cab = plain(c.cab, "cabinet name");
    const stepList = c.steps;
    if (!Array.isArray(stepList)) return refuse("A cabinet's steps are not a list.");
    if (stepList.length > MOST_STEPS) return refuse(`Too many steps in one cabinet (${MOST_STEPS} at most).`);
    // The pictures are kept apart from the steps once sent (partsStore), so a kept book names ones it does not hold.
    const pics = c.pics === undefined ? undefined : picturesOf(c.pics);
    const picture = (/** @type {unknown} */ v) => whole(v, (pics?.length ?? MOST_PICS) - 1) ? v : refuse("The assembly names a picture that was not sent.");
    const named = (/** @type {unknown} */ v, /** @type {string} */ what) => Array.isArray(v) && v.length <= MOST_GUIDES && v.every((id) => ids.has(id)) ? v : refuse(`A ${what} names a hardware guide that was not sent.`);
    const steps = stepList.map((st) => {
      if (!st || typeof st !== "object" || Array.isArray(st)) return refuse("A step is not a step.");
      const s = /** @type {Record<string, unknown>} */ (st);
      const how = s.guides === undefined ? undefined : named(s.guides, "step");
      return /** @type {Step} */ ({
        title: plain(s.title, "step's title"),
        text: long(s.text, "step's text"),
        tags: tagsOf(s.tags, "step", "A step's label is not a label."),
        ...(s.pic === undefined ? {} : { pic: picture(s.pic) }),
        ...(s.marks === undefined ? {} : { marks: marksOf(s.marks) }),
        ...(how === undefined ? {} : { guides: how }),
      });
    });
    const placeList = c.places;
    if (placeList !== undefined && (!Array.isArray(placeList) || placeList.length > MOST_PLACES)) return refuse(`A cabinet's places are not a list of ${MOST_PLACES} at most.`);
    const places = placeList?.map((raw) => {
      const q = /** @type {Record<string, unknown>} */ (raw && typeof raw === "object" ? raw : {});
      const at = q.at;
      if (!Array.isArray(at) || at.length !== 2 || !whole(at[0], PIC_W) || !whole(at[1], PIC_H)) return refuse("A piece has no place in its cabinet's picture.");
      const f = /** @type {Record<string, unknown> | undefined} */ (q.fit && typeof q.fit === "object" ? q.fit : undefined);
      const t = /** @type {Record<string, unknown> | undefined} */ (q.trim && typeof q.trim === "object" ? q.trim : undefined);
      return /** @type {Place} */ ({
        tags: tagsOf(q.tags, "piece", "A piece's label is not a label."), name: plain(q.name, "piece's name"), pic: picture(q.pic), at: [at[0], at[1]],
        ...(t ? { trim: { pic: picture(t.pic), marks: marksOf(t.marks), says: Array.isArray(t.says) && t.says.length && t.says.length <= 5 ? t.says.map((x) => plain(x, "piece's edges")) : refuse("A piece's edges and faces are not named.") } } : {}),
        ...(f ? { fit: { pic: picture(f.pic), marks: marksOf(f.marks), says: plain(f.says, "piece's hardware"), guides: named(f.guides, "piece") } } : {}),
        ...(q.how === undefined ? {} : { how: named(q.how, "piece") }),
      });
    });
    const guideRefs = c.guides;
    if (!Array.isArray(guideRefs)) return refuse("A cabinet's hardware guides are not a list.");
    if (guideRefs.length > MOST_GUIDES) return refuse(`Too many hardware guides in one cabinet (${MOST_GUIDES} at most).`);
    const own = guideRefs.map((id) => typeof id === "string" && ids.has(id) ? id : refuse("A cabinet names a hardware guide that was not sent."));
    return /** @type {Cabinet} */ ({
      cab, steps, guides: own,
      ...(c.whole === undefined ? {} : { whole: picture(c.whole) }),
      ...(places ? { places } : {}),
      ...(pics ? { pics } : {}),
    });
  });
  return { cabinets, guides };
}

/**
 * What the app sent, checked: the job, the phone address and each part, with nothing else kept.
 * @param {unknown} input
 * @returns {Sent}
 */
export function sendable(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return refuse("Send a job's parts.");
  const o = /** @type {Record<string, unknown>} */ (input);
  if (o.v !== 1) return refuse("This box needs an update: run npm run ha:app again.");
  const job = typeof o.job === "string" && o.job.length >= 1 && o.job.length <= 200 ? o.job : refuse("The job has no name.");
  const phone = typeof o.phone === "string" && PHONE.test(o.phone) ? o.phone : refuse("Give the phone address as http://name:port, like http://homeassistant.local:8765.");
  if (!Array.isArray(o.parts) || !o.parts.length) return refuse("There are no parts to send.");
  if (o.parts.length > MOST_PARTS) return refuse(`${o.parts.length} parts: send one batch at a time (${MOST_PARTS} at most).`);
  const seen = new Set();
  const parts = o.parts.map((raw) => {
    if (!raw || typeof raw !== "object") return refuse("A part is not a part.");
    const p = /** @type {Record<string, unknown>} */ (raw);
    const scan = typeof p.scan === "string" && SCAN.test(p.scan) ? p.scan : refuse("Export the run with Save labels and sheet order to give each part a code.");
    if (seen.has(scan)) return refuse(`Two parts have the label code ${scan.slice(0, 13)}.`);
    seen.add(scan);
    /** @type {Record<string, unknown>} */
    const part = { scan };
    for (const k of TEXT) {
      const v = text(p[k], k, k === "role" || k === "name");
      if (v !== undefined) part[k] = v;
    }
    if (p.map !== undefined) {
      const m = /** @type {Record<string, unknown>} */ (p.map ?? {});
      const ok = MAP.every((k) => typeof m[k] === "number" && Number.isFinite(m[k]) && /** @type {number} */ (m[k]) >= 0) && /** @type {number} */ (m.w) > 0 && /** @type {number} */ (m.h) > 0;
      if (!ok) return refuse("A part's place on the sheet is not a set of sizes.");
      part.map = Object.fromEntries(MAP.map((k) => [k, m[k]]));
    }
    return /** @type {Part} */ (part);
  });
  const book = o.book === undefined ? undefined : bookable(o.book);
  return book ? { job, phone, parts, book } : { job, phone, parts };
}

// Bench reports are independent of sheet confirmation and never enter the CNC plan.
const conditions = Object.keys(CONDITIONS);
/** @param {unknown} state @param {unknown} note */
function condition(state, note) {
  if (typeof state !== "string" || !conditions.includes(state)) refuse("Choose a listed part condition.");
  return { state: /** @type {string} */ (state), note: text(note, "note")?.trim() ?? "" };
}

/** @param {Report} r @returns {Report} */
function checkedReport(r) {
  if (typeof r.version !== "string" || !/^[a-f0-9-]{36}$/.test(r.version) ||
      typeof r.at !== "string" || new Date(r.at).toISOString() !== r.at) throw new Error();
  return { ...condition(r.state, r.note), at:r.at, version:r.version };
}

/** @param {Layout} v @returns {Layout} */
function layout(v) {
  if (!v || ![40,50].includes(v.across) || typeof v.idFirst !== "boolean") return refuse("Choose a white roll and layout.");
  return { across:v.across, idFirst:v.idFirst };
}

/** History is per job and outlives the rolling set of current cards.
 * @param {Kept["archive"]} raw @returns {Kept["archive"]} */
function restoreArchive(raw) {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error();
  return Object.fromEntries(Object.entries(raw).map(([job,a]) => {
    if (!job || job.length > 200 || !Array.isArray(a.entries)) throw new Error();
    const entries = a.entries.map(e => {
      if (typeof e.scan !== "string" || !SCAN.test(e.scan)) throw new Error();
      return { ...checkedReport(e), scan:e.scan, name:text(e.name,"name",true) ?? "",
        cab:text(e.cab,"cabinet") ?? "", ref:text(e.ref,"reference",true) ?? "", rack:text(e.rack,"rack") ?? "" };
    });
    return [job, { entries, layout:a.layout === undefined ? undefined : layout(a.layout) }];
  }));
}

/** @param {Kept} k @param {string} job @returns {Archive} */
const archiveFor = (k, job) => Object.hasOwn(k.archive,job) ? k.archive[job] : {entries:[]};

/** @param {Snapshot} saved @param {Part[]} parts */
function restoreReports(saved, parts) {
  if (saved.reports === undefined) return {};
  if (!saved.reports || typeof saved.reports !== "object" || Array.isArray(saved.reports)) throw new Error();
  const scans = new Set(parts.map(p => p.scan));
  /** @type {Record<string, Report>} */
  const reports = {};
  for (const [scan, r] of Object.entries(saved.reports)) {
    if (!scans.has(scan)) throw new Error();
    reports[scan] = checkedReport(r);
  }
  return reports;
}

const squeeze = promisify(gzip);
const unsqueeze = promisify(gunzip);
/** The name a job's pictures are kept under: what is in them, so the same ones are kept once. */
const PICTURES = /^[a-f0-9]{64}$/;

/**
 * A job's pictures, each in a file of its own beside parts.json (pictures/<what is in it>.json.gz): parts.json is written
 * whole on every status tap, and the pictures are many times its size. A lost or damaged file costs only the pictures: the
 * card then has the steps in words.
 * @param {string} dir
 */
function pictureFiles(dir) {
  const folder = join(dir, "pictures");
  /** The last one opened: the next scan is most likely of the same job. @type {{ id: string; all: Promise<string[][][] | null> } | undefined} */
  let last;
  return {
    /** Keeps them, by cabinet; undefined when there are none. @param {string[][][]} all @returns {Promise<string | undefined>} */
    async keep(all) {
      if (!all.some((pics) => pics.length)) return undefined;
      const text = JSON.stringify(all);
      const id = createHash("sha256").update(text).digest("hex");
      const file = join(folder, id + ".json.gz");
      if (await stat(file).catch(() => null)) return id;
      await mkdir(folder, { recursive: true });
      await writeFile(file + ".tmp", await squeeze(text), { mode: 0o600, flush: true });
      await rename(file + ".tmp", file);
      return id;
    },
    /** @param {string} id @param {number} cabinet @returns {Promise<string[][] | undefined>} */
    async of(id, cabinet) {
      if (last?.id !== id) {
        const read = async () => JSON.parse((await unsqueeze(await readFile(join(folder, id + ".json.gz")), { maxOutputLength: MOST_BYTES })).toString("utf8")).map(picturesOf);
        last = { id, all: read().catch((e) => (console.error(`Sawpeoko: a job's pictures could not be read: ${e instanceof Error ? e.message : e}`), null)) };
      }
      const all = await last.all;
      // Read again next time: a restored backup can bring it back.
      if (!all) last = undefined;
      return all?.[cabinet];
    },
    /** Removes what no kept job uses. @param {Set<string>} used */
    async prune(used) {
      for (const name of await readdir(folder).catch(() => [])) {
        if (!used.has(name.replace(/\.json\.gz$/, ""))) await rm(join(folder, name), { force: true }).catch(() => undefined);
      }
    },
  };
}

/**
 * The parts sent to this box, kept in `dir`/parts.json, written whole and renamed into place.
 * @param {string} dir
 * @param {Awaited<ReturnType<typeof import("./publicCards.mjs").prepareCards>>} [cards]
 * @param {number} [most] the most the store may hold, in bytes (the tests give a small one)
 */
export function partsStore(dir, cards, most = MAX_STORE) {
  const file = join(dir, "parts.json");
  const pictures = pictureFiles(dir);
  /** @type {Promise<Kept> | undefined} */
  let snapshot;
  /** @type {Map<string, Part & { sent: string; job: string; book?: Book; pictures?: string; report?: Report }>} */
  let index = new Map();
  let queue = Promise.resolve();
  /** An old file can have one printed label in several jobs. Hide it until resolved.
   * @param {Kept} k */
  const reindex = (k) => {
    index = new Map();
    const seen = new Set();
    for (const [job, { sent, parts, book, pictures: kept, reports }] of Object.entries(k.jobs)) for (const p of parts) {
      if (seen.has(p.scan)) index.delete(p.scan);
      else index.set(p.scan, { ...p, job, sent, report: reports?.[p.scan], ...(book ? { book } : {}), ...(kept ? { pictures: kept } : {}) });
      seen.add(p.scan);
    }
  };
  /** @returns {Promise<Kept>} */
  const restore = async () => {
    try {
      const info = await stat(file).catch(e => {
        if (e.code === "ENOENT") return null;
        throw e;
      });
      if (!info) return { v: 1, phone: null, jobs: {}, archive: {} };
      if (!info.isFile() || info.size > MAX_STORE) throw new Error();
      const raw = JSON.parse(await readFile(file, "utf8"));
      if (raw?.v !== 1 || !raw.jobs || typeof raw.jobs !== "object" || Array.isArray(raw.jobs) ||
          Object.keys(raw.jobs).length > MOST_JOBS ||
          (raw.phone === null ? Object.keys(raw.jobs).length > 0 : typeof raw.phone !== "string" || !PHONE.test(raw.phone))) throw new Error();
      const jobs = /** @type {Kept["jobs"]} */ (Object.create(null));
      for (const [job, j] of Object.entries(raw.jobs)) {
        const { parts, sent, book, pictures: kept } = /** @type {{parts: unknown, sent: unknown, book?: unknown, pictures?: unknown}} */ (j);
        if (typeof sent !== "string" || new Date(sent).toISOString() !== sent) throw new Error();
        if (kept !== undefined && (typeof kept !== "string" || !PICTURES.test(kept))) throw new Error();
        const checked = sendable({ v: 1, job, phone: raw.phone, parts }).parts;
        const reports = restoreReports(/** @type {Snapshot} */ (j), checked);
        const panel = typeof j.panel === "string" && PANEL.test(j.panel) ? j.panel : undefined;
        jobs[job] = { sent, panel, parts: checked, reports, ...(book === undefined ? {} : { book: bookable(book) }), ...(kept === undefined ? {} : { pictures: kept }) };
      }
      const k = /** @type {Kept} */ ({ v: 1, phone: raw.phone, jobs, archive: restoreArchive(raw.archive) });
      reindex(k);
      return k;
    } catch {
      throw new StoreUnavailable("Cannot read saved cards. Restore parts.json from backup and restart Sawpeoko.");
    }
  };
  /** Publish only this part's rendered read-only view. Never serialize a job, book or private report.
   * @param {Snapshot} saved @param {string} scan */
  async function publish(saved, scan) {
    const part = index.get(scan);
    if (!part || !saved.panel || !cards) return;
    const cab = part.pictures && cabinetFor(part);
    const pics = part.pictures && cab ? await pictures.of(part.pictures, part.book?.cabinets.indexOf(cab) ?? -1) : undefined;
    const report = part.report && { ...part.report, note:"" };
    const html = cardHtml({ ...part, report, pics });
    await cards.write(scan, saved.panel, html);
  }
  // Share the first read, including failure. Only a successful rename replaces the snapshot.
  const load = () => snapshot ??= restore();
  /** The store as it is written; one too big to keep is refused here, before anything is changed. @param {Kept} next */
  function written(next) {
    const data = JSON.stringify(next);
    if (Buffer.byteLength(data) > most) refuse("The card store is full. Send fewer parts.");
    return data;
  }
  /** @param {Kept} next @param {string} [data] `written(next)`, when the caller has it already */
  async function save(next, data = written(next)) {
    await mkdir(dir, { recursive: true });
    await writeFile(file + ".tmp", data, { mode: 0o600, flush: true });
    await rename(file + ".tmp", file);
    snapshot = Promise.resolve(next);
    reindex(next);
  }
  return {
    /** @returns {Promise<{ phone: string | null; parts: number }>} */
    async shop() {
      const k = await load();
      return { phone: k.phone, parts: index.size };
    },
    /** A label's part, with the pictures of its cabinet when its card shows one. @param {string} scan
     * @returns {Promise<(Part & { sent: string; job: string; book?: Book; pictures?: string; report?: Report; pics?: string[][] }) | null>} */
    async find(scan) {
      await load();
      const p = index.get(scan);
      const cab = p?.pictures ? cabinetFor(p) : undefined;
      if (!p?.pictures || !cab) return p ?? null;
      const pics = await pictures.of(p.pictures, p.book?.cabinets.indexOf(cab) ?? -1);
      return pics ? { ...p, pics } : p;
    },
    /** @param {string} job @param {number} [before] */
    async history(job, before) {
      const {entries} = archiveFor(await load(),job);
      const end = Math.min(before ?? entries.length, entries.length);
      const start = Math.max(0, end - 50);
      return { entries: entries.slice(start,end).reverse(), before:start };
    },
    /** @param {string} job */
    async label(job) {
      return archiveFor(await load(),job).layout ?? null;
    },
    /** @param {string} job @param {Layout} input */
    saveLabel(job, input) {
      const run = queue.then(async () => {
        if (!job || job.length > 200) return refuse("Choose a job.");
        const k = await load();
        const saved = { ...archiveFor(k,job), layout:layout(input) };
        await save({ ...k, archive: { ...k.archive, [job]:saved } });
        return saved.layout;
      });
      queue = run.then(() => undefined, () => undefined);
      return run;
    },
    /** @param {string} job */
    async reports(job) {
      const jobs = (await load()).jobs;
      return Object.hasOwn(jobs, job) ? jobs[job].reports ?? {} : null;
    },
    /**
     * Serialize with sends. An older open card must never replace a newer report.
     * @param {string} job @param {string} scan @param {string} sent @param {string} version
     * @param {unknown} state @param {unknown} note
     */
    report(job, scan, sent, version, state, note) {
      const run = queue.then(async () => {
        const k = await load();
        const p = index.get(scan);
        if (!p || p.job !== job || p.sent !== sent || (p.report?.version ?? "") !== version ||
            !["Planned", "Confirmed"].includes(p.state ?? "")) {
          return refuse("Card changed or held. Scan again and check the piece.");
        }
        const saved = k.jobs[job];
        const report = { ...condition(state, note), version: randomUUID(), at: new Date().toISOString() };
        const reports = { ...saved.reports, [scan]: report };
        const previous = archiveFor(k,job);
        const entry = { ...report, scan, name:p.name, cab:p.cab ?? "", ref:p.ref || p.role, rack:p.rack ?? "" };
        const archive = { ...k.archive, [job]: { ...previous, entries:[...previous.entries,entry] } };
        await save({ ...k, archive, jobs: { ...k.jobs, [job]: { ...saved, reports } } });
        await publish(saved, scan);
      });
      queue = run.catch(() => undefined);
      return run;
    },
    /**
     * Keeps a job's parts in place of what was sent for it before. Sends wait their turn.
     * @param {unknown} input
     * @param {Date} [now]
     * @param {string} [panel]
     * @returns {Promise<number>} the parts kept for the job
     */
    send(input, now = new Date(), panel) {
      const s = sendable(input);
      const run = queue.then(async () => {
        const k = await load();
        const incoming = new Set(s.parts.map(p => p.scan));
        for (const [job, kept] of Object.entries(k.jobs)) {
          if (job !== s.job && kept.parts.some(p => incoming.has(p.scan)))
            refuse("A label belongs to another job. Remove the duplicate from one job before sending.");
        }
        // Only the same physical scan can carry a report to the next snapshot.
        const reports = Object.fromEntries(Object.entries(k.jobs[s.job]?.reports ?? {}).filter(([scan]) => incoming.has(scan)));
        for (const entry of archiveFor(k,s.job).entries) {
          if (incoming.has(entry.scan)) reports[entry.scan] = checkedReport(entry);
        }
        // The pictures first: parts.json never names a file that is not there.
        const kept = s.book && await pictures.keep(s.book.cabinets.map((c) => c.pics ?? []));
        const book = s.book && { ...s.book, cabinets: s.book.cabinets.map(({ pics: _, ...c }) => c) };
        /** @type {Kept["jobs"]} */
        const jobs = { ...k.jobs, [s.job]: { panel, sent: now.toISOString(), parts: s.parts, reports, ...(book ? { book } : {}), ...(kept ? { pictures: kept } : {}) } };
        const order = Object.keys(jobs).sort((a, b) => jobs[b].sent.localeCompare(jobs[a].sent));
        for (const old of order.slice(MOST_JOBS)) delete jobs[old];
        /** @type {Kept} */
        const next = { ...k, phone: s.phone, jobs };
        if (panel && (!cards || !PANEL.test(panel))) return refuse("Home Assistant cannot publish cards. Check the Sawpeoko app log.");
        // Refused before anything is removed: a send too big to keep leaves the cards people already scan. The cards go before
        // the store is written, as before: a disk error then leaves a store that still lists them, and sending again puts them back.
        const data = written(next);
        if (cards) for (const [job, old] of Object.entries(k.jobs)) {
          if (!old.panel || (job !== s.job && Object.hasOwn(jobs,job))) continue;
          for (const part of old.parts) if (!panel || !incoming.has(part.scan)) await cards.remove(part.scan);
        }
        await save(next, data);
        if (panel) for (const scan of incoming) await publish(jobs[s.job], scan);
        await pictures.prune(new Set(Object.values(jobs).flatMap((j) => j.pictures ?? [])));
        return s.parts.length;
      });
      queue = run.then(() => undefined, () => undefined);
      return run;
    },
  };
}
