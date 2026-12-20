// Part cards for phones (docs/HOME-ASSISTANT.md). The Mac sends a job's parts from Shop Mode in
// Home Assistant's sidebar; a phone that scans a label opens /P/<label code> and gets that part's
// card. What is sent is checked field by field and refused with one line; nothing else is kept.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** @typedef {{ w: number; h: number; x: number; y: number; pw: number; ph: number }} SheetMap */
/** @typedef {{ scan: string; role: string; name: string; cab?: string; tag?: string; ref?: string; size?: string; stock?: string; face?: string; band?: string; grain?: string; rack?: string; bag?: string; state?: string; map?: SheetMap }} Part */
/** @typedef {{ title: string; text: string; tags: string[] }} Step */
/** @typedef {{ cab: string; steps: Step[]; guides: string[] }} Cabinet */
/** @typedef {{ id: string; title: string; what: string; tools: string[]; screws: string[]; steps: string[]; right: string[]; source: string }} Guide */
/** @typedef {{ cabinets: Cabinet[]; guides: Guide[] }} Book */
/** @typedef {{ job: string; phone: string; parts: Part[]; book?: Book }} Sent */
/** @typedef {{ state: string; note: string; at: string; version: string }} Report */
/** @typedef {{ sent: string; parts: Part[]; book?: Book; reports?: Record<string, Report> }} Snapshot */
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
    });
  });
  const cabinets = cabinetList.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return refuse("A cabinet in the assembly is not a cabinet.");
    const c = /** @type {Record<string, unknown>} */ (raw);
    const cab = plain(c.cab, "cabinet name");
    const stepList = c.steps;
    if (!Array.isArray(stepList)) return refuse("A cabinet's steps are not a list.");
    if (stepList.length > MOST_STEPS) return refuse(`Too many steps in one cabinet (${MOST_STEPS} at most).`);
    const steps = stepList.map((st) => {
      if (!st || typeof st !== "object" || Array.isArray(st)) return refuse("A step is not a step.");
      const s = /** @type {Record<string, unknown>} */ (st);
      const tagList = s.tags;
      if (!Array.isArray(tagList)) return refuse("A step's labels are not a list.");
      if (tagList.length > MOST_TAGS) return refuse(`Too many labels on one step (${MOST_TAGS} at most).`);
      return /** @type {Step} */ ({
        title: plain(s.title, "step's title"),
        text: long(s.text, "step's text"),
        tags: tagList.map((t) => typeof t === "string" && /^[A-Za-z0-9.+-]{1,24}$/.test(t) ? t : refuse("A step's label is not a label.")),
      });
    });
    const guideRefs = c.guides;
    if (!Array.isArray(guideRefs)) return refuse("A cabinet's hardware guides are not a list.");
    if (guideRefs.length > MOST_GUIDES) return refuse(`Too many hardware guides in one cabinet (${MOST_GUIDES} at most).`);
    const named = guideRefs.map((id) => typeof id === "string" && ids.has(id) ? id : refuse("A cabinet names a hardware guide that was not sent."));
    return /** @type {Cabinet} */ ({ cab, steps, guides: named });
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
const conditions = ["Open", "Complete", "Broken", "Needs re-pass"];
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

/**
 * The parts sent to this box, kept in `dir`/parts.json, written whole and renamed into place.
 * @param {string} dir
 */
export function partsStore(dir) {
  const file = join(dir, "parts.json");
  /** @type {Promise<Kept> | undefined} */
  let snapshot;
  /** @type {Map<string, Part & { sent: string; job: string; book?: Book; report?: Report }>} */
  let index = new Map();
  let queue = Promise.resolve();
  /** An old file can have one printed label in several jobs. Hide it until resolved.
   * @param {Kept} k */
  const reindex = (k) => {
    index = new Map();
    const seen = new Set();
    for (const [job, { sent, parts, book, reports }] of Object.entries(k.jobs)) for (const p of parts) {
      if (seen.has(p.scan)) index.delete(p.scan);
      else index.set(p.scan, { ...p, job, sent, report: reports?.[p.scan], ...(book ? { book } : {}) });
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
        const { parts, sent, book } = /** @type {{parts: unknown, sent: unknown, book?: unknown}} */ (j);
        if (typeof sent !== "string" || new Date(sent).toISOString() !== sent) throw new Error();
        const checked = sendable({ v: 1, job, phone: raw.phone, parts }).parts;
        const reports = restoreReports(/** @type {Snapshot} */ (j), checked);
        jobs[job] = { sent, parts: checked, reports, ...(book === undefined ? {} : { book: bookable(book) }) };
      }
      const k = /** @type {Kept} */ ({ v: 1, phone: raw.phone, jobs, archive: restoreArchive(raw.archive) });
      reindex(k);
      return k;
    } catch {
      throw new StoreUnavailable("Cannot read saved cards. Restore parts.json from backup and restart Sawpeoko.");
    }
  };
  // Share the first read, including failure. Only a successful rename replaces the snapshot.
  const load = () => snapshot ??= restore();
  /** @param {Kept} next */
  async function save(next) {
    const data = JSON.stringify(next);
    if (Buffer.byteLength(data) > MAX_STORE) refuse("The card store is full. Send fewer parts.");
    await mkdir(dir, { recursive: true });
    await writeFile(file + ".tmp", data, { mode: 0o600 });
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
    /** @param {string} scan */
    async find(scan) {
      await load();
      return index.get(scan) ?? null;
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
      });
      queue = run.catch(() => undefined);
      return run;
    },
    /**
     * Keeps a job's parts in place of what was sent for it before. Sends wait their turn.
     * @param {unknown} input
     * @param {Date} [now]
     * @returns {Promise<number>} the parts kept for the job
     */
    send(input, now = new Date()) {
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
        const jobs = { ...k.jobs, [s.job]: { sent: now.toISOString(), parts: s.parts, reports, ...(s.book ? { book: s.book } : {}) } };
        const order = Object.keys(jobs).sort((a, b) => jobs[b].sent.localeCompare(jobs[a].sent));
        for (const old of order.slice(MOST_JOBS)) delete jobs[old];
        /** @type {Kept} */
        const next = { ...k, phone: s.phone, jobs };
        await save(next);
        return s.parts.length;
      });
      queue = run.then(() => undefined, () => undefined);
      return run;
    },
  };
}

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `body{margin:0;font:17px/1.4 system-ui,sans-serif;background:#f4f1ea;color:#1d1d1b}
main{max-width:34rem;margin:0 auto;padding:1rem;overflow-wrap:anywhere}
.stamp{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;margin-bottom:.6rem;font-size:.83rem;color:#4f4d47}
.stamp strong{font-size:1rem;color:#183b3d}
.hold{margin:0 0 .8rem;background:#882f18;color:white;font-weight:700;padding:.65rem;border-radius:.4rem}
nav{display:flex;gap:.45rem;flex-wrap:wrap;margin:.7rem 0 1rem}
nav a,.back{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:.3rem .75rem;background:#10575a;color:white;border-radius:.4rem;font-weight:650;text-decoration:none}
a:focus-visible,summary:focus-visible{outline:3px solid #724310;outline-offset:2px}
:target{scroll-margin-top:.8rem}
.ref{margin:.3rem 0;color:#184949;font-weight:650}
footer{margin-top:1.2rem;border-top:1px solid #aaa;padding:.8rem 0}
footer small{display:block;margin:.7rem 0}
.where{display:inline-block;font-size:1rem;font-weight:700;background:#19383d;color:#fff;padding:.6rem .8rem;border-radius:.4rem;margin:0 0 .8rem}
.where.none{background:transparent;color:#5b574f;padding:0;font-weight:400}
h1{font-size:clamp(1.3rem,7.5vw,2.1rem);margin:.2rem 0 0;letter-spacing:.02em}
h2{font-size:1.3rem;margin:0 0 .8rem;font-weight:600}
dl{display:grid;grid-template-columns:minmax(0,36%) minmax(0,1fr);gap:.3rem .9rem;margin:0 0 1rem}
dt{color:#5b574f}dd{margin:0;font-weight:600}
svg{width:100%;max-width:20rem;display:block}
small{color:#5b574f}
.sec{font-size:1.2rem;margin:1.4rem 0 .5rem;border-top:2px solid #1d1d1b;padding-top:.6rem}
ol.steps{padding-left:1.4rem}
ol.steps li{margin:0 0 .6rem}
li.this{background:#ffe8b0;border-radius:.3rem;padding:.3rem .4rem}
.mark{font-weight:700;color:#8a5a00}
details{margin:0 0 .6rem;background:#fff;border-radius:.4rem;padding:.4rem .6rem}
summary{font-weight:600;cursor:pointer;padding:.5rem 0}
form{background:white;padding:.85rem;border:1px solid #d7d4cc;border-radius:.55rem;margin:.6rem 0 1rem}
form label,form small{display:block}
form input,form select,form button{box-sizing:border-box;width:100%;min-height:46px;font:inherit;color:inherit;background:white;border:1px solid #8d908b;padding:.4rem;border-radius:.4rem;margin:.2rem 0 .6rem}
form button{background:#10575a;color:white;font-weight:650;border:0;margin-bottom:.3rem}
.condition{background:#d8ece6;padding:.6rem;border-radius:.4rem}
header,.identity{display:flex;justify-content:space-between;gap:.4rem;align-items:center;flex-wrap:wrap}
header{margin:-1rem -1rem .7rem;padding:.85rem 1rem;background:#173d3e;color:white}
header span{font-size:.86rem}
.identity h2,.identity .where{margin:0;color:#10575a;font-size:.9rem;font-weight:700}
.identity h2{text-transform:uppercase;letter-spacing:.06em}
.identity .where{background:#dfede7;padding:.3rem .55rem}
.identity .none{background:none}
h1{color:#182d2d;line-height:1.12;letter-spacing:-.03em}
.ref{font-size:.92rem;margin:.35rem 0 .8rem}
details{border:1px solid #d3ddd6;border-radius:.7rem}
summary{color:#10575a}
details p{margin:.3rem 0 .6rem}
#report{padding:.8rem 0 0;border:0;border-top:1px solid #d3ddd6;background:none;border-radius:0}
#report label{font-size:.95rem;font-weight:600}
#report input,#report select{font-size:1.05rem;font-weight:400}
#report button{background:#173d3e}
#report small{margin-bottom:.6rem}
h3{font-size:1rem;margin:.6rem 0 .2rem}`;

/** @param {string} title @param {string} body */
const page = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main id="card">${body}</main></body></html>`;

/** @param {Part} p */
const heldForReview = (p) => !!p.state && !["Planned", "Confirmed"].includes(p.state);

/**
 * The cabinet a part's card shows: require one unambiguous cabinet and no contradictory label.
 * @param {Part & { book?: Book }} p
 * @returns {Cabinet | undefined}
 */
function cabinetFor(p) {
  const book = p.book;
  if (!book || heldForReview(p)) return undefined;
  const named = book.cabinets.filter(c => c.cab === p.cab);
  if (named.length !== 1) return undefined;
  const tag = p.tag;
  if (tag && book.cabinets.some(c => c !== named[0] && c.steps.some(s => s.tags.includes(tag)))) return undefined;
  return named[0];
}

/** @param {string} name @param {string[]} items @param {"ul" | "ol"} list */
const listHtml = (name, items, list) => items.length ? `<h3>${name}</h3><${list}>${items.map(x => `<li>${esc(x)}</li>`).join("")}</${list}>` : "";

/** @param {Guide} g */
const guideHtml = (g) => `<details><summary>${esc(g.title)}</summary><p>${esc(g.what)}</p>` +
  listHtml("Tools", g.tools, "ul") + listHtml("Screws", g.screws, "ul") + listHtml("Steps", g.steps, "ol") + listHtml("Right when", g.right, "ul") +
  `<p><small>Who says so: ${esc(g.source)}</small></p></details>`;

/**
 * A cabinet's steps, with the step(s) that use this part marked, then its hardware guides.
 * @param {Book} book @param {Cabinet} cab @param {string | undefined} tag
 */
function assemblyHtml(book, cab, tag) {
  const links = [];
  /** @type {string[]} */
  const matches = [];
  const steps = cab.steps.map((s, index) => {
    const here = tag !== undefined && s.tags.includes(tag);
    const head = `<b>${esc(s.title)}</b> ${esc(s.text)}`;
    if (!here) return `<li>${head}</li>`;
    const id = links.length ? "step-" + (index + 1) : "this";
    matches.push(`<details class="instruction"${links.length ? "" : " open"}><summary>Step ${index + 1} · ${esc(s.title)}</summary><p>${esc(s.text)}</p></details>`);
    links.push(`<a href="#${id}">Step ${index + 1}</a>`);
    return `<li class="this" id="${id}">${head}<br><span class="mark">This part goes in here.</span></li>`;
  });
  const overview = links.length ? "" : "<p>Cabinet overview only. Match this piece to the assembly sheet.</p>";
  if (!links.length) links.push('<a href="#assembly">Cabinet steps</a>');
  const found = cab.guides.flatMap(id => book.guides.filter(g => g.id === id));
  if (found.length) links.push('<a href="#hardware">Hardware</a>');
  const hardware = found.length ? `<h2 class="sec" id="hardware">Hardware</h2>${found.map(guideHtml).join("")}` : "";
  return {
    instructions: matches.join(""),
    links: overview + `<nav aria-label="On this card">${links.join("")}</nav>`,
    body: `<h2 class="sec" id="assembly">Assembly · ${esc(cab.cab)}</h2><ol class="steps">${steps.join("")}</ol>${hardware}`,
  };
}

/**
 * A part's card: where it is first, then what it is.
 * @param {Part & { sent: string; book?: Book; report?: Report }} p
 * @param {string} [mode]
 * @param {string} [panelForm]
 */
export function cardHtml(p, mode = "", panelForm = "") {
  const rows = /** @type {[string, string | undefined][]} */ ([
    ["Part ID", p.role],
    ["Size", p.size],
    ["Stock", p.stock],
    ["Face up", p.face],
    ["Band", p.band],
    ["Grain on sheet", p.grain],
    ["Hardware bag", p.bag],
  ]).filter(([, v]) => v);
  const report = p.report;
  const problem = report?.state === "Broken" || report?.state === "Needs re-pass";
  const held = heldForReview(p) || problem;
  const editable = mode === "edit" && ["Planned","Confirmed"].includes(p.state ?? "");
  const result = report ? `<p class="condition"><b>Bench · ${esc(report.state)}</b> · ${esc(report.at.slice(0,16).replace("T"," "))} UTC</p>` : "";
  const form = mode === "pair" ? `<form method="post"><label>Pair for this job<input name="code" type="text" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required autocomplete="one-time-code" placeholder="8-digit sidebar code"></label><button>Pair phone</button></form>`
    : editable ? `<form method="post" id="report">
      ${panelForm ? '<input type="hidden" name="form" value="' + esc(panelForm) + '">' : ""}
      <input type="hidden" name="sent" value="${esc(p.sent)}"><input type="hidden" name="version" value="${esc(report?.version ?? "")}">
      <label>Bench status<select name="state">${conditions.map(state=>`<option${state === report?.state ? " selected" : ""}>${state}</option>`).join("")}</select></label>
      <small>Complete means finished and ready for assembly.</small>
      <label>Note for the shop<input name="note" maxlength="200" value="${esc(report?.note ?? "")}" placeholder="Optional · What needs attention?"></label>
      <button>Save status</button><small>Saving leaves cut progress and machine work unchanged.</small></form>` : "";
  let map = "";
  if (p.map && !held) {
    const { w, h, x, y, pw, ph } = p.map;
    // Older sends could include a rectangle extending outside the sheet.
    // Keep the label readable but never present a clipped placement.
    const s = 200 / Math.max(w, h);
    const f = (/** @type {number} */ n) => (n * s).toFixed(1);
    map = !Number.isFinite(s) || pw <= 0 || ph <= 0 || x + pw > w || y + ph > h
      ? "<p>Check placement on the saved sheet.</p>"
      : `<svg viewBox="-2 -2 ${(w * s + 4).toFixed(1)} ${(h * s + 22).toFixed(1)}" role="img" aria-label="Where it was on the sheet">` +
      `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#1d1d1b"/>` +
      `<rect x="${f(x)}" y="${f(y)}" width="${f(pw)}" height="${f(ph)}" fill="#1d1d1b"/>` +
      `<text x="0" y="${(h * s + 16).toFixed(1)}" font-size="12">Sheet placement</text></svg>`;
  }
  const where = p.rack ? `<p class="where">Rack ${esc(p.rack)}</p>` : `<p class="where none">No rack saved</p>`;
  const cab = cabinetFor(p);
  const assembly = !held && p.book && cab ? assemblyHtml(p.book, cab, p.tag) : null;
  const status = esc(p.state || "Check status");
  const sent = esc(p.sent.slice(0, 16).replace("T", " "));
  const stamp = `<div class="stamp"><strong>Cut · ${status}</strong><time datetime="${esc(p.sent)}">Sent ${sent} UTC</time></div>`;
  const warning = held ? '<p class="hold">Set this piece aside. Check the label and current project before using it.</p>' : "";
  const label = p.ref || (p.tag ? "#" + p.tag : "");
  const ref = label ? `<p class="ref">${esc(label)}</p>` : "";
  const help = !assembly && !held ? "<p>No matching steps sent. Check the signed-in project and assembly sheet.</p>" : "";
  const name = esc(p.name);
  const cabinet = p.cab ? `<h2>${esc(p.cab)}</h2>` : "";
  const head = `<header><b>Sawpeoko</b><span>${panelForm ? "Home Assistant" : mode === "edit" ? "Paired" : "Read only"}</span></header>`;
  const identity = `<div class="identity">${cabinet}${where}</div><h1>${name}</h1>${ref}${result}`;
  const data = `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(/** @type {string} */ (v))}</dd>`).join("")}</dl>${map}`;
  const links = assembly?.links ?? help;
  const content = editable
    ? (assembly?.instructions || links) + `<details><summary>Dimensions &amp; part ID</summary>${data}</details>` + form +
      (assembly?.instructions ? links : "")
    : links + form + data;
  return page(`${p.name} · ${p.cab || p.role}`, head + stamp + warning + identity + content + (assembly?.body ?? "") +
    `<footer><a class="back" href="#card">Back to label</a>${editable && assembly ? ' <a class="back" href="#report">Update status</a>' : ""}<small>${editable ? "Instructions are a snapshot." : "Read-only snapshot."} After changes, send again from Shop Mode and reload this card.</small></footer>`);
}

/** The card for a label this box has not been sent. */
export function missingHtml() {
  return page("Not on this box · Sawpeoko",
    `<p class="where none">Not on this box yet</p><p>Open Sawpeoko from Home Assistant's sidebar, then <b>Shop Mode › Parts &amp; labels</b> for this batch. Test or refresh the phone link and scan again.</p>`);
}
