// Shared projects belong to the signed-in ingress listener only. Store the .shz as
// opaque bytes. Only the usual project reader in the app ever expands an archive.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const META = 1024;
export const MAX_PROJECT = 32 * 1024 * 1024;
const MAX_TOTAL = 512 * 1024 * 1024;
const FILE = /^[a-f0-9]{64}$/;
const VERSION = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
/** @typedef {{id:string, name:string, version:string, rev:number, saved:string, size:number, hash:string}} Project */
/** @param {string | Uint8Array} bytes */
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
/** @param {string} name */
const key = name => sha(name.normalize("NFC").toLowerCase());
/** @param {unknown} name @returns {name is string} */
function allowed(name) {
  return typeof name === "string" && name.length <= 96 && !!name && name === name.trim() &&
    !/^[.]|[.\s]$|[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(name);
}
/** @param {Buffer} bytes */
function archive(bytes) {
  const end = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  return bytes.length >= 22 && bytes.length <= MAX_PROJECT && bytes.readUInt32LE(0) === 0x04034b50 &&
    end >= 4 && end + 22 <= bytes.length && end + 22 + bytes.readUInt16LE(end + 20) === bytes.length;
}
class Problem extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) { super(message); this.status = status; }
}
const conflict = () => new Problem(409, "A newer copy is in Home Assistant. Save As locally to keep your edits, then reopen the shared project.");

/** @param {string} data */
export function projectRoutes(data) {
  const dir = join(data, "projects");
  let writing = false;
  /** @param {string} id @param {boolean} [body] */
  async function read(id, body = false) {
    const f = await open(join(dir, id), "r");
    try {
      const meta = Buffer.alloc(META);
      if ((await f.read(meta)).bytesRead !== META) throw new Error();
      const p = /** @type {Project} */ (JSON.parse(meta.toString()));
      if (!allowed(p.name) || key(p.name) !== id || p.id !== id || typeof p.version !== "string" || !VERSION.test(p.version) ||
          !Number.isSafeInteger(p.rev) || p.rev < 1 || new Date(p.saved).toISOString() !== p.saved ||
          !Number.isSafeInteger(p.size) || p.size < 22 || p.size > MAX_PROJECT || typeof p.hash !== "string" || !FILE.test(p.hash) ||
          (await f.stat()).size !== META + p.size) throw new Error();
      const bytes = body ? await f.readFile() : null;
      if (bytes && (sha(bytes) !== p.hash || !archive(bytes))) throw new Error();
      return { p, bytes };
    } finally { await f.close(); }
  }
  async function list() {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const files = (await readdir(dir)).filter(f => FILE.test(f));
    if (files.length > 100) throw new Error();
    const result = [];
    for (const id of files) result.push((await read(id)).p);
    return result.sort((a,b) => b.saved.localeCompare(a.saved));
  }

  /** @param {import("node:http").IncomingMessage} req @param {import("node:http").ServerResponse} res */
  return async function projects(req, res) {
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'");
    /** @param {unknown} value */
    const json = value => { res.writeHead(200, {"Content-Type":"application/json"}); res.end(JSON.stringify(value)); };
    try {
      const url = new URL(req.url ?? "/", "http://shop");
      const name = url.searchParams.get("name");
      const version = url.searchParams.get("version");
      if (req.method === "GET" && name === null) return json(await list());
      if (!allowed(name)) throw new Problem(400,"Use a project name of 1 to 96 characters without file punctuation.");
      const id = key(name);
      if (req.method === "GET") {
        const { p, bytes } = await read(id, true);
        if (version !== p.version) throw conflict();
        res.writeHead(200, {"Content-Type":"application/octet-stream","Content-Disposition":"attachment","Content-Length":p.size});
        return res.end(bytes);
      }
      if (req.method !== "PUT") throw new Problem(405, "Use Open or Save.");
      if (req.headers["content-type"] !== "application/octet-stream") throw new Problem(415, "Save a Sawpeoko project.");
      const size = Number(req.headers["content-length"]);
      if (!Number.isSafeInteger(size) || size < 22 || size > MAX_PROJECT) throw new Problem(413,"Shared projects must be 32 MB or smaller.");
      if (writing) throw new Problem(409,"Another save is in progress. Try again in a moment.");
      writing = true;
      try {
        const all = await list();
        const old = all.find(p => p.id === id);
        if (old && version === "new") throw new Problem(409,"That name is taken. Open it or pick another name.");
        if (version !== (old?.version ?? "new")) throw conflict();
        if ((!old && all.length >= 100) || all.reduce((n,p) => n+p.size,0) - (old?.size ?? 0) + size > MAX_TOTAL)
          throw new Problem(507,"Shared storage is full. Use Save As to keep a local copy.");
        if (old) await read(id,true); // Never overwrite a damaged project.
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > size) throw new Problem(413,"Check project size.");
          chunks.push(chunk);
        }
        const bytes = Buffer.concat(chunks);
        if (length !== size || !archive(bytes)) throw new Problem(400,"Save a complete Sawpeoko project.");
        const p = { id, name:old?.name ?? name, rev:(old?.rev ?? 0)+1, version:randomUUID(), size, hash:sha(bytes), saved:new Date().toISOString() };
        const header = Buffer.from(JSON.stringify(p));
        if (header.length > META) throw new Error();
        const file = join(dir, id);
        await writeFile(file+".tmp", Buffer.concat([header,Buffer.alloc(META-header.length,32),bytes]), { mode:0o600, flush:true });
        await rename(file+".tmp", file);
        return json(p);
      } finally { writing = false; }
    } catch (e) {
      if (res.headersSent) return res.destroy();
      res.writeHead(e instanceof Problem ? e.status : 503, {"Content-Type":"text/plain"});
      res.end(e instanceof Problem ? e.message : "Shared storage unavailable. Check Home Assistant storage and backups.");
    }
  };
}
