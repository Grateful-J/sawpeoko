// Part cards for phones (docs/HOME-ASSISTANT.md). The Mac sends a job's parts from Shop Mode in
// Home Assistant's sidebar; a phone that scans a label opens /P/<label code> and gets that part's
// card. What is sent is checked field by field and refused with one line; nothing else is kept.
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** @typedef {{ w: number; h: number; x: number; y: number; pw: number; ph: number }} SheetMap */
/** @typedef {{ scan: string; role: string; name: string; cab?: string; ref?: string; size?: string; stock?: string; face?: string; band?: string; grain?: string; rack?: string; bag?: string; state?: string; map?: SheetMap }} Part */
/** @typedef {{ job: string; phone: string; parts: Part[] }} Sent */
/** @typedef {{ v: 1; phone: string | null; jobs: Record<string, { sent: string; parts: Part[] }> }} Kept */

/** A label's code, as tickets.ts makes it: SHOP- and a SHA-256 in upper-case hex. */
export const SCAN = /^SHOP-[0-9A-F]{64}$/;
/** The address phones open: scheme, host and port only, so the label's QR stays upper-case alphanumeric. */
export const PHONE = /^https?:\/\/[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;
/** Most parts in one send: a kitchen is a few hundred. */
export const MOST_PARTS = 5000;
/** Most jobs kept: the oldest go first. */
export const MOST_JOBS = 50;
const TEXT = ["role", "name", "cab", "ref", "size", "stock", "face", "band", "grain", "rack", "bag", "state"];
const MAP = ["w", "h", "x", "y", "pw", "ph"];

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
    const scan = typeof p.scan === "string" && SCAN.test(p.scan) ? p.scan : refuse("A part has no label code: export with Include batch index.");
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
  return { job, phone, parts };
}

/**
 * The parts sent to this box, kept in `dir`/parts.json, written whole and renamed into place.
 * @param {string} dir
 */
export function partsStore(dir) {
  const file = join(dir, "parts.json");
  /** @type {Promise<Kept> | undefined} */
  let snapshot;
  /** @type {Map<string, Part & { sent: string }>} */
  let index = new Map();
  let queue = Promise.resolve();
  /** An old file can have one printed label in several jobs. Hide it until resolved.
   * @param {Kept} k */
  const reindex = (k) => {
    index = new Map();
    const seen = new Set();
    for (const { sent, parts } of Object.values(k.jobs)) for (const p of parts) {
      if (seen.has(p.scan)) index.delete(p.scan);
      else index.set(p.scan, { ...p, sent });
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
      if (!info) return { v: 1, phone: null, jobs: {} };
      if (!info.isFile() || info.size > MAX_STORE) throw new Error();
      const raw = JSON.parse(await readFile(file, "utf8"));
      if (raw?.v !== 1 || !raw.jobs || typeof raw.jobs !== "object" || Array.isArray(raw.jobs) ||
          Object.keys(raw.jobs).length > MOST_JOBS || typeof raw.phone !== "string" || !PHONE.test(raw.phone)) throw new Error();
      const jobs = /** @type {Kept["jobs"]} */ (Object.create(null));
      for (const [job, j] of Object.entries(raw.jobs)) {
        const { parts, sent } = /** @type {{parts: unknown, sent: unknown}} */ (j);
        if (typeof sent !== "string" || new Date(sent).toISOString() !== sent) throw new Error();
        jobs[job] = { sent, parts: sendable({ v: 1, job, phone: raw.phone, parts }).parts };
      }
      const k = /** @type {Kept} */ ({ v: 1, phone: raw.phone, jobs });
      reindex(k);
      return k;
    } catch {
      throw new StoreUnavailable("Cannot read saved cards. Restore parts.json from backup and restart Sawpeoko.");
    }
  };
  // Share the first read, including failure. Only a successful rename replaces the snapshot.
  const load = () => snapshot ??= restore();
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
        const jobs = { ...k.jobs, [s.job]: { sent: now.toISOString(), parts: s.parts } };
        const order = Object.keys(jobs).sort((a, b) => jobs[b].sent.localeCompare(jobs[a].sent));
        for (const old of order.slice(MOST_JOBS)) delete jobs[old];
        /** @type {Kept} */
        const next = { v: 1, phone: s.phone, jobs };
        const data = JSON.stringify(next);
        if (Buffer.byteLength(data) > MAX_STORE) refuse("The card store is full. Send fewer parts.");
        await mkdir(dir, { recursive: true });
        await writeFile(file + ".tmp", data, { mode: 0o600 });
        await rename(file + ".tmp", file);
        snapshot = Promise.resolve(next);
        reindex(next);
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
main{max-width:34rem;margin:0 auto;padding:1rem}
.where{font-size:1.5rem;font-weight:700;background:#1d1d1b;color:#fff;padding:.6rem .8rem;border-radius:.4rem;margin:0 0 .8rem}
.where.none{background:#8a5a00}
h1{font-size:2.4rem;margin:.2rem 0 0;letter-spacing:.02em}
h2{font-size:1.3rem;margin:0 0 .8rem;font-weight:600}
dl{display:grid;grid-template-columns:auto 1fr;gap:.3rem .9rem;margin:0 0 1rem}
dt{color:#5b574f}dd{margin:0;font-weight:600}
svg{width:100%;max-width:20rem;display:block}
small{color:#5b574f}`;

/** @param {string} title @param {string} body */
const page = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;

/**
 * A part's card: where it is first, then what it is.
 * @param {Part & { sent: string }} p
 */
export function cardHtml(p) {
  const rows = /** @type {[string, string | undefined][]} */ ([
    ["Cabinet", p.cab],
    ["Size", p.size],
    ["Stock", p.stock],
    ["Face up", p.face],
    ["Band", p.band],
    ["Grain on sheet", p.grain],
    ["Hardware bag", p.bag],
    ["Sheet", p.ref],
    ["Status", p.state],
  ]).filter(([, v]) => v);
  let map = "";
  if (p.map) {
    const { w, h, x, y, pw, ph } = p.map;
    const s = 200 / Math.max(w, h);
    const f = (/** @type {number} */ n) => (n * s).toFixed(1);
    map = `<svg viewBox="-2 -2 ${(w * s + 4).toFixed(1)} ${(h * s + 22).toFixed(1)}" role="img" aria-label="Where it was on the sheet">` +
      `<rect x="0" y="0" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#1d1d1b"/>` +
      `<rect x="${f(x)}" y="${f(y)}" width="${f(pw)}" height="${f(ph)}" fill="#1d1d1b"/>` +
      `<text x="0" y="${(h * s + 16).toFixed(1)}" font-size="12">Front of bed</text></svg>`;
  }
  const where = p.rack ? `<p class="where">Rack ${esc(p.rack)}</p>` : `<p class="where none">No rack saved</p>`;
  return page(`${p.role} · Sawpeoko`, `${where}<h1>${esc(p.role)}</h1><h2>${esc(p.name)}</h2>` +
    `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(/** @type {string} */ (v))}</dd>`).join("")}</dl>${map}` +
    `<p><small>As sent from Sawpeoko ${esc(p.sent.slice(0, 16).replace("T", " "))} UTC. To change it, save in Shop Mode, then send again.</small></p>`);
}

/** The card for a label this box has not been sent. */
export function missingHtml() {
  return page("Not on this box · Sawpeoko",
    `<p class="where none">Not on this box yet</p><p>On the Mac, open Sawpeoko from Home Assistant's sidebar, then <b>Shop Mode › Parts &amp; labels › Send to phones</b>. Then scan again.</p>`);
}
