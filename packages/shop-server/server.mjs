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
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzip as gzipCallback } from "node:zlib";

const gzip = promisify(gzipCallback);

/** @typedef {import("node:http").IncomingMessage} Req */
/** @typedef {import("node:http").ServerResponse} Res */
/** @typedef {(req: Req, res: Res) => unknown} Handler */
/** @typedef {{ root: string; lan: number; ingress: number; from: string[] }} Settings */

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

/**
 * Serves the built app in `root`: GET and HEAD only, hashed files cached for a year, the rest
 * checked again every time, text and the kernel gzipped once and kept.
 * @param {string} root
 * @returns {Handler}
 */
export function shopHandler(root) {
  const base = resolve(root);
  /** @type {Map<string, { tag: string; body: Promise<Buffer> }>} */
  const squeezed = new Map();
  return async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return end(res, 405, { Allow: "GET, HEAD" });
      let pathname;
      try {
        pathname = new URL(req.url ?? "/", "http://shop").pathname;
      } catch {
        return end(res, 404);
      }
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
    } catch {
      if (res.headersSent) res.destroy();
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
  return { root, lan, ingress, from };
}

/**
 * Starts the network port and the Home Assistant port. Refuses a folder with no built app.
 * @param {Settings} s
 * @returns {Promise<import("node:http").Server[]>}
 */
export async function start(s) {
  const index = await stat(join(s.root, "index.html")).catch(() => null);
  if (!index?.isFile()) throw new Error(`No built app in ${s.root}: build it with npm run ha:app.`);
  const serve = shopHandler(s.root);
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
    if (s.ingress) servers.push(await listen(onlyFrom(s.from, serve), s.ingress));
  } catch (e) {
    for (const server of servers) server.close();
    throw e;
  }
  return servers;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const s = settings(process.env);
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
