// The shop server: the built app for every computer, tablet and phone on the shop's network,
// and for Home Assistant's sidebar (docs/HOME-ASSISTANT.md). Node's own modules only, so the
// box it runs on installs nothing but Node.
//
//   SAWPEOKO_ROOT=dist node packages/shop-server/server.mjs
//
// Environment:
//   SAWPEOKO_ROOT          the built app (default: www beside this file)
//   SAWPEOKO_PORT          the port for the network (default 8080; 0 turns it off)
//   SAWPEOKO_INGRESS_PORT  the port Home Assistant's sidebar uses (default 8099; 0 turns it off)
//   SAWPEOKO_INGRESS_FROM  the only addresses that port answers, separated by commas (default
//                          172.30.32.2, Home Assistant's Supervisor, as its ingress guide asks:
//                          https://contributors.home-assistant.io/apps/guides/ingress/)
//   SAWPEOKO_DATA          where sent parts are kept (default: data beside this file; /data in Home Assistant)
//
// Part cards (parts.mjs): the sidebar port takes a job's parts (PUT /api/parts); both ports show
// a part's card at /P/<label code>. The sidebar and paired browsers can submit bench reports.
import { randomBytes, randomInt } from "node:crypto";
import { clearCards, prepareCards, PANEL } from "./publicCards.mjs";
import { projectRoutes } from "./projects.mjs";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzip as gzipCallback } from "node:zlib";
import { cardHtml, missingHtml, partsStore, Refusal, SCAN, StoreUnavailable, MOST_BYTES, PHONE } from "./parts.mjs";

const gzip = promisify(gzipCallback);

/** @typedef {import("node:http").IncomingMessage} Req */
/** @typedef {import("node:http").ServerResponse} Res */
/** @typedef {(req: Req, res: Res) => unknown} Handler */
/** @typedef {{ configRoot?: string; panel?: boolean; root: string; lan: number; ingress: number; from: string[]; data: string; phoneOrigin?: string | null; directEditor?: boolean }} Settings */
/** @typedef {ReturnType<typeof partsStore>} Store */
/** @typedef {{ panel?: boolean; phones?: ReturnType<typeof phoneAccess>; projects?: ReturnType<typeof projectRoutes>; parts?: Store | null; send?: boolean; phoneOrigin?: string | null; direct?: boolean; directEditor?: boolean }} Routes */

/** The largest send: about 5,000 parts. */
export { MOST_BYTES };
/** The phone card's own policy: no script, nothing loaded. */
// Sent only in the signed-in form, never in a printed URL or a direct card.
const panelForm = randomBytes(32).toString("hex");
const CARD_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Content types by extension. Anything else goes as application/octet-stream. @type {Record<string, string>} */
export const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

/** Sent gzipped to a browser that asks: text and the kernel. Fonts and pictures are packed already. */
const SQUEEZE = new Set([".html", ".js", ".mjs", ".css", ".wasm", ".json", ".webmanifest", ".svg", ".txt"]);

/**
 * The file under `root` that a request path names, or null for anything outside it: "..",
 * hidden files, backslashes, NUL and bad escapes are refused, not cleaned up.
 * @param {string} root an absolute path
 * @param {string} pathname the path of the request, still escaped
 * @returns {string | null}
 */
export function fileFor(root, pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (!path.startsWith("/") || /[\0\\]/.test(path)) return null;
  const parts = path.split("/").filter(Boolean);
  if (parts.some((p) => p.startsWith("."))) return null;
  const file = resolve(root, ...parts);
  return file === root || file.startsWith(root + sep) ? file : null;
}

/** @param {Res} res @param {number} status @param {import("node:http").OutgoingHttpHeaders} [headers] */
function end(res, status, headers = {}) {
  res.writeHead(status, headers).end();
}

/** One line of text: what to change. @param {Res} res @param {number} status @param {string} line */
function say(res, status, line) {
  const body = Buffer.from(line + "\n");
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store" }).end(body);
}

/** @param {Res} res @param {number} status @param {unknown} value */
function json(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store" }).end(body);
}

/** @param {Req} req @param {Res} res @param {number} status @param {string} html */
function html(req, res, status, html, forms = false, panel = false) {
  let policy = CARD_POLICY;
  if (panel) policy = policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
  if (forms) policy = policy.replace("form-action 'none'", "form-action 'self'");
  if (forms) res.setHeader("Referrer-Policy", "strict-origin");
  const body = Buffer.from(html);
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store", "Content-Security-Policy": policy });
  res.end(req.method === "HEAD" ? undefined : body);
}

/** @param {Req} req @returns {Promise<Buffer>} */
function readBody(req) {
  return new Promise((done, fail) => {
    /** @type {Buffer[]} */
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => done(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

// Pair one browser at a time from the signed-in sidebar. No credentials in
// printed links, project data or card storage. Restarting revokes all grants.
export function phoneAccess() {
  /** @type {Map<string, { code:string; until:number; tries:number }>} */
  const codes = new Map();
  /** @type {Map<string, { job:string; until:number }>} */
  const grants = new Map();
  const prune = () => {
    for (const [job, c] of codes) if (c.until <= Date.now()) codes.delete(job);
    for (const [key, g] of grants) if (g.until <= Date.now()) grants.delete(key);
  };
  return {
    /** @param {string} job */
    invite(job) {
      prune();
      const code = String(randomInt(10000000, 100000000));
      codes.set(job, { code, until: Date.now() + 300000, tries: 5 });
      return code;
    },
    /** @param {string} job */
    revoke(job) {
      codes.delete(job);
      for (const [key, g] of grants) if (g.job === job) grants.delete(key);
    },
    /** @param {string} job @param {string} code */
    pair(job, code) {
      prune();
      const c = codes.get(job);
      if (!c) return null;
      if (--c.tries === 0) codes.delete(job);
      if (code !== c.code) return null;
      codes.delete(job);
      const token = randomBytes(32).toString("hex");
      grants.set(token, { job, until: Date.now() + 8 * 3600000 });
      return token;
    },
    /** @param {string} job @param {string} [cookies] */
    mode(job, cookies = "") {
      prune();
      const token = /(?:^|; *)sawbench=([a-f0-9]{64})(?:;|$)/.exec(cookies)?.[1];
      return token && grants.get(token)?.job === job ? "edit" : codes.has(job) ? "pair" : "";
    },
  };
}

/** @param {Req} req @param {Res} res @param {Store} parts @param {ReturnType<typeof phoneAccess> | undefined} phones */
async function managePhones(req, res, parts, phones) {
  if (req.method !== "POST" || req.headers["content-type"] !== "application/json") return end(res, 405);
  const size = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(size) || size < 1 || size > 2048) return end(res, 413);
  const data = await readBody(req);
  let input;
  try { input = JSON.parse(data.toString()); } catch { return end(res, 400); }
  if (typeof input?.job !== "string" || !input.job || input.job.length > 200) return end(res, 400);
  if (input.action === "history") {
    if (input.before !== undefined && (!Number.isSafeInteger(input.before) || input.before < 0)) return end(res, 400);
    return json(res, 200, await parts.history(input.job,input.before));
  }
  if (input.action === "label") return json(res, 200, { layout:await parts.label(input.job) });
  if (input.action === "saveLabel") {
    try { return json(res, 200, { layout:await parts.saveLabel(input.job,input.layout) }); }
    catch(e) {
      if (e instanceof Refusal) return say(res, 400, e.message);
      throw e;
    }
  }
  // Looked at, at the computer: the piece goes back to Open, its note kept, and the change is in the history like any other.
  if (input.action === "clear") {
    const scan = typeof input.scan === "string" ? input.scan.toUpperCase() : "";
    const p = SCAN.test(scan) ? await parts.find(scan) : null;
    if (!p || p.job !== input.job || !p.report) return say(res, 409, "No report on this piece now. Refresh.");
    try { await parts.report(p.job, scan, p.sent, p.report.version, "Open", p.report.note); }
    catch(e) {
      if (e instanceof Refusal) return say(res, 409, e.message);
      throw e;
    }
    return json(res, 200, { reports: await parts.reports(input.job) ?? {} });
  }
  const reports = await parts.reports(input.job);
  if (input.action === "refresh") return json(res, 200, {reports:reports ?? {}});
  if (!phones) return end(res, 404);
  if (!reports) return say(res, 404, "Choose Test phone link or print a sticker first.");
  if (input.action === "revoke") phones.revoke(input.job);
  else if (input.action !== "invite") return end(res, 400);
  json(res, 200, { reports, code: input.action === "invite" ? phones.invite(input.job) : undefined });
}

/**
 * The part-card routes, or false when the path is not one of them.
 * @param {Req} req @param {Res} res @param {string} pathname @param {Routes} o
 * @returns {Promise<boolean>}
 */
async function partRoutes(req, res, pathname, o) {
  const panel = !!(o.send && o.panel && !o.direct);
  const parts = o.parts;
  if (!parts) return false;
  const reads = req.method === "GET" || req.method === "HEAD";
  if (pathname === "/api/bench") {
    if (!o.send || o.phoneOrigin === undefined || o.direct) end(res, 404);
    else await managePhones(req, res, parts, o.phoneOrigin ? o.phones : undefined);
    return true;
  }
  if (pathname === "/api/shop") {
    if (!reads) end(res, 405, { Allow: "GET, HEAD" });
    else if (o.phoneOrigin !== undefined) {
      // Only the administrator configures the QR destination. Ignore addresses in old jobs.
      json(res, 200, { send: panel || (!!o.send && !!o.phoneOrigin), panel: panel || undefined, guest: panel && o.phoneOrigin ? true : undefined, directCards: !panel && o.phoneOrigin ? true : undefined, fixed: true, records: o.send || undefined, bench: !panel && o.phones && o.send && o.phoneOrigin ? true : undefined, phone: o.phoneOrigin, parts: (await parts.shop()).parts });
    } else json(res, 200, { send: !!o.send, ...(await parts.shop()) });
    return true;
  }
  if (pathname === "/api/parts") {
    if (req.method !== "PUT") end(res, 405, { Allow: "PUT" });
    else if (!panel && o.phoneOrigin === null) say(res, 403, "Phone cards are off in Home Assistant.");
    else if (!o.send) say(res, 403, "Send from Sawpeoko in Home Assistant's sidebar.");
    else if (!/^application\/json\s*(?:;|$)/i.test(String(req.headers["content-type"] ?? ""))) say(res, 415, "Send the parts as JSON.");
    else {
      const length = Number(req.headers["content-length"]);
      if (!Number.isSafeInteger(length) || length <= 0) return say(res, 411, "Send the parts with their length."), true;
      if (length > MOST_BYTES) return say(res, 413, "Too many parts at once: send one batch at a time."), true;
      let input;
      try {
        input = JSON.parse((await readBody(req)).toString("utf8"));
      } catch {
        return say(res, 400, "The parts are not JSON."), true;
      }
      try {
        if (panel && !o.phoneOrigin && input?.phone !== req.headers.origin) return say(res, 400, "Reload the Home Assistant sidebar before printing."), true;
        if (o.phoneOrigin && input?.phone !== o.phoneOrigin) return say(res, 400, "Reload to use the phone address set in Home Assistant."), true;
        const route = panel && o.phoneOrigin ? input?.panel : undefined;
        if (panel && o.phoneOrigin && (typeof route !== "string" || !PANEL.test(route)))
          return say(res, 400, "Reload Sawpeoko from the Home Assistant sidebar to update label links."), true;
        json(res, 200, { parts: await parts.send(input, new Date(), route) });
      } catch (e) {
        if (e instanceof StoreUnavailable) throw e;
        if (e instanceof Refusal) say(res, 400, e.message);
        else {
          console.error(`Sawpeoko: could not keep the parts: ${e instanceof Error ? e.message : e}`);
          say(res, 500, "The box could not keep the parts: see Sawpeoko's Log in Home Assistant.");
        }
      }
    }
    return true;
  }
  const card = /^\/p(?:\/([^/]*))?\/?$/i.exec(pathname);
  if (card) {
    if (!panel && o.phoneOrigin === null) return end(res, 404), true;
    const access = o.direct && o.phoneOrigin && !o.directEditor ? o.phones : undefined;
    if (!reads && ((!access && !panel) || req.method !== "POST")) return end(res, 405, { Allow: "GET, HEAD" }), true;
    const scan = (card[1] ?? "").toUpperCase();
    const p = SCAN.test(scan) ? await parts.find(scan) : null;
    if (!p) return html(req, res, 404, missingHtml(), false, panel), true;
    const path = "/P/" + scan;
    if (access && reads && pathname !== path) return end(res, 302, { Location: path, "Cache-Control": "no-store" }), true;
    if (!reads) {
      if ((!panel && req.headers.origin !== o.phoneOrigin) || req.headers["content-type"] !== "application/x-www-form-urlencoded")
        return end(res, 403), true;
      const size = Number(req.headers["content-length"]);
      if (!Number.isSafeInteger(size) || size < 1 || size > 4096) return end(res, 413), true;
      const data = new URLSearchParams((await readBody(req)).toString());
      if (panel && data.get("form") !== panelForm) return say(res, 403, "Scan again before saving."), true;
      if (access && data.has("code")) {
        const token = access.pair(p.job, data.get("code") ?? "");
        if (!token) return say(res, 403, "Code incorrect or expired. Go back or request a new code."), true;
        res.setHeader("Set-Cookie", "sawbench=" + token + "; Path=/P/; HttpOnly; SameSite=Lax; Max-Age=28800" +
          (o.phoneOrigin?.startsWith("https:") ? "; Secure" : ""));
      } else {
        if (!panel && access?.mode(p.job, req.headers.cookie) !== "edit") return say(res, 403, "Pair this browser again."), true;
        try {
          await parts.report(p.job, scan, data.get("sent") ?? "", data.get("version") ?? "", data.get("state"), data.get("note"));
        } catch(e) {
          if (e instanceof Refusal) return say(res, 409, e.message), true;
          throw e;
        }
      }
      return end(res, 303, { Location: panel ? "./" + scan : path, "Cache-Control":"no-store" }), true;
    }
    const mode = panel ? "edit" : access?.mode(p.job, req.headers.cookie) ?? "";
    // A login page can also return 200. Confirm the exact saved card.
    if (o.send || (o.direct && mode !== "edit")) res.setHeader("X-Sawpeoko-Card", scan);
    html(req, res, 200, cardHtml(p, mode, panel ? panelForm : "", !!access && mode === ""), !!mode, panel);
    return true;
  }
  return false;
}

/**
 * Serves the built app in `root`: GET and HEAD only, hashed files cached for a year, the rest
 * checked again every time, text and the kernel gzipped once and kept. With `parts`, the part
 * cards too; `send` lets this port take a job's parts (the sidebar's port only).
 * @param {string} root
 * @param {Routes} [o]
 * @returns {Handler}
 */
export function shopHandler(root, o = {}) {
  const base = resolve(root);
  // Reproducible release ZIPs share timestamps and often HTML lengths.
  // Revalidate the entry page once per server start, even across upgrades.
  const generation = randomBytes(12).toString("hex");
  const directHost = o.direct && o.phoneOrigin ? new URL(o.phoneOrigin).host : null;
  /** @type {Map<string, { tag: string; body: Promise<Buffer> }>} */
  const squeezed = new Map();
  return async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      let pathname;
      try {
        pathname = new URL(req.url ?? "/", "http://shop").pathname;
      } catch {
        return end(res, 404);
      }
      if (pathname === "/api/projects") {
        if (o.direct || !o.send || !o.projects) return end(res, 404);
        await o.projects(req, res);
        return;
      }
      if (o.direct) {
        // Even when recovering local work, the direct port has no shop API.
        if (!directHost || req.headers.host?.toLowerCase() !== directHost) return end(res, 404);
        if (/^\/p\//i.test(pathname)) {
          if (await partRoutes(req, res, pathname, o)) return;
          return end(res, 404);
        }
        if (!o.directEditor || pathname.startsWith("/api/")) return end(res, 404);
      } else if (await partRoutes(req, res, pathname, o)) return;
      if (o.phoneOrigin !== undefined) res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
      if (req.method !== "GET" && req.method !== "HEAD") return end(res, 405, { Allow: "GET, HEAD" });
      let file = fileFor(base, pathname);
      let info = file ? await stat(file).catch(() => null) : null;
      if (file && info?.isDirectory()) {
        file = join(file, "index.html");
        info = await stat(file).catch(() => null);
      }
      if (!file || !info?.isFile()) return end(res, 404);
      const ext = extname(file).toLowerCase();
      const tag = `W/"${ext === ".html" ? generation + "-" : ""}${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
      /** @type {import("node:http").OutgoingHttpHeaders} */
      const headers = {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        // Vite names every file in assets/ by its content, so a new build is a new name.
        "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
        ETag: tag,
      };
      if (SQUEEZE.has(ext)) headers.Vary = "Accept-Encoding";
      if (req.headers["if-none-match"] === tag) return end(res, 304, headers);
      if (SQUEEZE.has(ext) && info.size > 1024 && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) {
        let hit = squeezed.get(file);
        if (hit?.tag !== tag) {
          const from = file;
          hit = { tag, body: readFile(from).then((b) => gzip(b, { level: 9 })) };
          hit.body.catch(() => squeezed.delete(from));
          squeezed.set(file, hit);
        }
        const body = await hit.body;
        res.writeHead(200, { ...headers, "Content-Encoding": "gzip", "Content-Length": body.length });
        res.end(req.method === "HEAD" ? undefined : body);
        return;
      }
      res.writeHead(200, { ...headers, "Content-Length": info.size });
      if (req.method === "HEAD") return void res.end();
      createReadStream(file).on("error", () => res.destroy()).pipe(res);
    } catch (e) {
      if (res.headersSent) res.destroy();
      else if (e instanceof StoreUnavailable) say(res, 503, e.message);
      else end(res, 500);
    }
  };
}

/**
 * `handler`, for connections from `allowed` only; anyone else gets 403.
 * @param {string[]} allowed IP addresses
 * @param {Handler} handler
 * @returns {Handler}
 */
export function onlyFrom(allowed, handler) {
  const ok = new Set(allowed);
  return (req, res) => {
    const from = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
    if (!ok.has(from)) return end(res, 403);
    return handler(req, res);
  };
}

/**
 * The settings from the environment, refused with one line when one cannot work.
 * @param {Record<string, string | undefined>} env
 * @returns {Settings}
 */
export function settings(env) {
  /** @param {string} name @param {number} fallback */
  const port = (name, fallback) => {
    const raw = (env[name] ?? String(fallback)).trim();
    if (!/^\d{1,5}$/.test(raw) || Number(raw) > 65535) throw new Error(`${name} is "${raw}": give a port from 1 to 65535, or 0 for off.`);
    return Number(raw);
  };
  const lan = port("SAWPEOKO_PORT", 8080);
  const ingress = port("SAWPEOKO_INGRESS_PORT", 8099);
  if (!lan && !ingress) throw new Error("SAWPEOKO_PORT and SAWPEOKO_INGRESS_PORT are both 0: turn one on.");
  if (lan === ingress) throw new Error(`SAWPEOKO_PORT and SAWPEOKO_INGRESS_PORT are both ${lan}: give each its own.`);
  const from = (env.SAWPEOKO_INGRESS_FROM ?? "172.30.32.2").split(",").map((s) => s.trim()).filter(Boolean);
  if (ingress && !from.length) throw new Error("SAWPEOKO_INGRESS_FROM is empty: give Home Assistant's address, 172.30.32.2.");
  const root = resolve(env.SAWPEOKO_ROOT || fileURLToPath(new URL("./www", import.meta.url)));
  const data = resolve(env.SAWPEOKO_DATA || fileURLToPath(new URL("./data", import.meta.url)));
  return { root, lan, ingress, from, data };
}

/**
 * The add-on has no network listener unless the owner sets an origin. A stale port
 * mapping or a phone address from parts.json cannot enable it.
 * @param {Settings} s
 * @param {unknown} options
 * @returns {Settings}
 */
export function homeAssistantSettings(s, options) {
  const disabled = { ...s, lan: 0, phoneOrigin: null };
  if (!options || typeof options !== "object" || Array.isArray(options)) return disabled;
  const config = /** @type {{ phone_origin?: unknown; allow_direct_editor?: unknown }} */ (options);
  // Accept an origin pasted from the address bar. Never accept a dashboard
  // path, ingress token, credentials, query string or fragment.
  if (config.phone_origin === undefined || (typeof config.phone_origin === "string" && !config.phone_origin.trim()))
    return { ...disabled, panel: true };
  if (typeof config.phone_origin !== "string") return disabled;
  const entered = config.phone_origin.trim().toLowerCase().replace(/\/$/, "");
  const raw = entered.includes("://") ? entered : "https://" + entered;
  if (PHONE.test(raw)) {
    try {
      const url = new URL(raw);
      const host = url.hostname;
      const local = /\.(local|lan|home\.arpa)$/.test(host) || /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)\d+(?:\.\d+)*$/.test(host);
      const canonical = raw.startsWith("https://") ? raw.replace(/:443$/, "") : raw.replace(/:80$/, "");
      if (url.origin === canonical && url.port !== "0" &&
          host.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
          (url.protocol === "https:" || local || url.port !== "8765")) {
        // Keep old printed links working on existing direct phone ports.
        const direct = local && url.protocol === "http:" && url.port === "8765";
        const recovery = config.allow_direct_editor === true && (local || url.protocol === "https:");
        return { ...s, panel: !direct, lan: direct || recovery || url.protocol === "https:" || (local && !!url.port && url.port !== "8123") ? 8080 : 0,
          phoneOrigin: url.origin, directEditor: recovery };
      }
    } catch { /* Invalid address. Keep the authenticated sidebar available. */ }
  }
  console.error("Phone cards are off. Enter your Home Assistant hostname without a path in phone_origin.");
  return disabled;
}

/**
 * Starts the network port and the Home Assistant port. Refuses a folder with no built app.
 * @param {Settings} s
 * @returns {Promise<import("node:http").Server[]>}
 */
export async function start(s) {
  const index = await stat(join(s.root, "index.html")).catch(() => null);
  if (!index?.isFile()) throw new Error(`No built app in ${s.root}: build it with npm run ha:app.`);
  if (s.configRoot && (!s.panel || !s.phoneOrigin))
    await clearCards(s.configRoot).catch(() => console.error("Unable to clear old guest cards in www/sawpeoko."));
  const cards = s.panel && s.phoneOrigin && s.configRoot ? await prepareCards(s.configRoot).catch(() => {
    console.error("Unable to prepare www/sawpeoko for phone links. Check the Home Assistant app mount.");
    return undefined;
  }) : undefined;
  const parts = partsStore(s.data, cards);
  const phones = s.directEditor ? undefined : phoneAccess();
  const serve = shopHandler(s.root, { phones, parts, phoneOrigin: s.phoneOrigin, direct: s.phoneOrigin !== undefined, directEditor: s.directEditor });
  const sidebar = shopHandler(s.root, { panel: s.panel, phones, projects: projectRoutes(s.data), parts, send: true, phoneOrigin: s.phoneOrigin });
  /** @param {Handler} handler @param {number} port @returns {Promise<import("node:http").Server>} */
  const listen = (handler, port) =>
    new Promise((done, fail) => {
      const server = createServer(handler);
      server.once("error", fail);
      server.listen(port, () => done(server));
    });
  /** @type {import("node:http").Server[]} */
  const servers = [];
  try {
    if (s.lan) servers.push(await listen(serve, s.lan));
    if (s.ingress) servers.push(await listen(onlyFrom(s.from, sidebar), s.ingress));
  } catch (e) {
    for (const server of servers) server.close();
    throw e;
  }
  return servers;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let s = settings(process.env);
    const options = process.env.SAWPEOKO_HA_OPTIONS;
    if (options !== undefined) {
      let raw;
      try { raw = JSON.parse(await readFile(options, "utf8")); }
      catch { console.error("Phone cards are off. Check Home Assistant app options and restart."); }
      s = { ...homeAssistantSettings(s, raw), configRoot: "/homeassistant" };
    }
    const servers = await start(s);
    const ports = [s.lan && `${s.lan} for the network`, s.ingress && `${s.ingress} for Home Assistant`].filter(Boolean).join(", ");
    console.log(`Sawpeoko is up on port ${ports}, serving ${s.root}`);
    const stop = () => {
      for (const server of servers) server.close();
      setTimeout(() => process.exit(0), 2000).unref();
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  } catch (e) {
    console.error(`Sawpeoko did not start: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
