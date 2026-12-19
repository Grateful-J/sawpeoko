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
// a part's card at /P/<label code>. The network port only reads.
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
/** @typedef {{ root: string; lan: number; ingress: number; from: string[]; data: string; phoneOrigin?: string | null; directEditor?: boolean }} Settings */
/** @typedef {ReturnType<typeof partsStore>} Store */
/** @typedef {{ projects?: ReturnType<typeof projectRoutes>; parts?: Store | null; send?: boolean; phoneOrigin?: string | null; direct?: boolean; directEditor?: boolean }} Routes */

/** The largest send: about 5,000 parts. */
export { MOST_BYTES };
/** The phone card's own policy: no script, nothing loaded. */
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
function html(req, res, status, html) {
  const body = Buffer.from(html);
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store", "Content-Security-Policy": CARD_POLICY });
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

/**
 * The part-card routes, or false when the path is not one of them.
 * @param {Req} req @param {Res} res @param {string} pathname @param {Routes} o
 * @returns {Promise<boolean>}
 */
async function partRoutes(req, res, pathname, o) {
  const parts = o.parts;
  if (!parts) return false;
  const reads = req.method === "GET" || req.method === "HEAD";
  if (pathname === "/api/shop") {
    if (!reads) end(res, 405, { Allow: "GET, HEAD" });
    else if (o.phoneOrigin !== undefined) {
      // Only the administrator configures the QR destination. Ignore addresses in old jobs.
      json(res, 200, { send: !!o.send && !!o.phoneOrigin, fixed: true, phone: o.phoneOrigin, parts: (await parts.shop()).parts });
    } else json(res, 200, { send: !!o.send, ...(await parts.shop()) });
    return true;
  }
  if (pathname === "/api/parts") {
    if (req.method !== "PUT") end(res, 405, { Allow: "PUT" });
    else if (o.phoneOrigin === null) say(res, 403, "Phone cards are off in Home Assistant.");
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
        if (o.phoneOrigin && input?.phone !== o.phoneOrigin) return say(res, 400, "Reload to use the phone address set in Home Assistant."), true;
        json(res, 200, { parts: await parts.send(input) });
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
    if (o.phoneOrigin === null) return end(res, 404), true;
    if (!reads) return end(res, 405, { Allow: "GET, HEAD" }), true;
    const scan = (card[1] ?? "").toUpperCase();
    const p = SCAN.test(scan) ? await parts.find(scan) : null;
    html(req, res, p ? 200 : 404, p ? cardHtml(p) : missingHtml());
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
      const tag = `W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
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
  const raw = config.phone_origin;
  if (raw === undefined || raw === null || raw === "") return disabled;
  if (typeof raw === "string" && PHONE.test(raw)) {
    try {
      const url = new URL(raw);
      const host = url.hostname;
      const local = /\.(local|lan|home\.arpa)$/.test(host) || /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)\d+(?:\.\d+)*$/.test(host);
      if (url.origin === raw.toLowerCase() && url.port !== "0" &&
          host.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
          (url.protocol === "https:" || local)) return {
        ...s, lan: 8080, phoneOrigin: url.origin, directEditor: config.allow_direct_editor === true,
      };
    } catch { /* Invalid address. Keep the authenticated sidebar available. */ }
  }
  console.error("Phone cards are off. Set phone_origin to a local HTTP or trusted HTTPS origin without a path.");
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
  const parts = partsStore(s.data);
  const serve = shopHandler(s.root, { parts, phoneOrigin: s.phoneOrigin, direct: s.phoneOrigin !== undefined, directEditor: s.directEditor });
  const sidebar = shopHandler(s.root, { projects: projectRoutes(s.data), parts, send: true, phoneOrigin: s.phoneOrigin });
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
      s = homeAssistantSettings(s, raw);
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
