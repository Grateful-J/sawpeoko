import { sha256Hex } from "../lib/sha256";

export interface SharedProject {
  name: string;
  rev: number;
  version: string;
  hash: string;
  size: number;
  saved: string;
}
const limit = 32 * 1024 * 1024;
const invalid = "Invalid shared project details. Refresh the list.";

// Keep name matching in step with packages/shop-server/projects.mjs.
export const nameKey = (name: string) => name.normalize("NFC").toLowerCase();
export const validName = (name: string) =>
  !!name && name.length <= 96 && name.trim() === name && !/^[.]|[.\s]$|[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(name);

function checked(p: SharedProject): SharedProject {
  if (
    !p ||
    typeof p.name !== "string" ||
    !validName(p.name) ||
    !Number.isSafeInteger(p.rev) ||
    p.rev < 1 ||
    !Number.isSafeInteger(p.size) ||
    p.size < 22 ||
    p.size > limit ||
    typeof p.version !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(p.version) ||
    typeof p.hash !== "string" ||
    !/^[a-f0-9]{64}$/.test(p.hash) ||
    typeof p.saved !== "string" ||
    !Number.isFinite(Date.parse(p.saved)) ||
    new Date(p.saved).toISOString() !== p.saved
  )
    throw new Error(invalid);
  return p;
}

function deadline(ms: number, caller?: AbortSignal) {
  const limit = AbortSignal.timeout(ms);
  return caller ? AbortSignal.any([caller, limit]) : limit;
}

async function request(name?: string, version?: string, bytes?: Uint8Array, signal?: AbortSignal) {
  const url = new URL("api/projects", document.baseURI);
  if (name !== undefined) url.search = new URLSearchParams({ name, version: version ?? "new" }).toString();
  const res = await fetch(url, {
    mode: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal: deadline(name ? 90000 : 15000, signal),
    ...(bytes && { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: bytes.slice() }),
  });
  if (!res.ok) {
    if (res.status === 409 && !bytes) throw new Error("The shared copy changed. Refresh the list and choose the project again.");
    if (res.status === 404 || res.status === 401 || res.status === 403) throw new Error("Open the updated Sawpeoko app from Home Assistant’s sidebar.");
    const fallback = res.status === 409 ? "Check the latest shared project. Use Save As to keep local edits." : "Check the connection to Home Assistant.";
    const mime = res.headers.get("Content-Type")?.split(";")[0];
    if (mime && mime !== "text/plain") throw new Error(fallback);
    const message = await bounded(res, 1024, fallback).catch(() => {
      throw new Error(fallback);
    });
    const text = new TextDecoder().decode(message).trim();
    throw new Error(text && !text.includes("<") ? text.slice(0, 220) : fallback);
  }
  const expected = !bytes && name ? "application/octet-stream" : "application/json";
  if (res.headers.get("Content-Type")?.split(";")[0] !== expected) throw new Error("Sign in to Home Assistant and reopen Sawpeoko.");
  return res;
}

// Count decoded bytes even if a proxy changed or removed Content-Length.
async function bounded(res: Response, max: number, message: string) {
  const reader = res.body?.getReader();
  if (!reader) throw new Error(message);
  const data = new Uint8Array(max);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return data.subarray(0, offset);
      if (offset + value.length > max) {
        void reader.cancel().catch(() => {});
        throw new Error(message);
      }
      data.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

// The server uses a 1024-byte header per record, plus list commas and brackets.
async function metadata(res: Response, count: number) {
  const data = await bounded(res, count * 1025 + 2, invalid);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    throw new Error(invalid);
  }
}

export async function sharedList(signal?: AbortSignal) {
  const list: unknown = await metadata(await request(undefined, undefined, undefined, signal), 100);
  if (!Array.isArray(list) || list.length > 100) throw new Error(invalid);
  const rows = list.map(checked);
  if (new Set(rows.map((p) => p.version)).size !== rows.length || new Set(rows.map((p) => nameKey(p.name))).size !== rows.length) throw new Error(invalid);
  return rows;
}

export async function readShared(project: SharedProject, signal?: AbortSignal) {
  checked(project);
  const res = await request(project.name, project.version, undefined, signal);
  const incomplete = "Incomplete project. Refresh and try again.";
  const bytes = await bounded(res, project.size, incomplete);
  if (bytes.length !== project.size || sha256Hex(bytes) !== project.hash) throw new Error(incomplete);
  return { name: project.name + ".shz", bytes };
}

export async function writeShared(target: string | SharedProject, bytes: Uint8Array, signal?: AbortSignal) {
  if (bytes.length > limit) throw new Error("Shared projects must be 32 MB or smaller. Use Save As.");
  const name = typeof target === "string" ? target : target.name;
  const old = typeof target === "string" ? null : checked(target);
  if (!validName(name)) throw new Error("Use a project name of 1 to 96 characters without file punctuation.");
  const matches = (saved: SharedProject) =>
    saved.name === name &&
    saved.rev === (old?.rev ?? 0) + 1 &&
    saved.version !== old?.version &&
    saved.size === bytes.length &&
    saved.hash === sha256Hex(bytes);
  try {
    const saved = checked(await metadata(await request(name, old?.version, bytes, signal), 1));
    if (!matches(saved)) throw new Error("Save could not be verified. Check the latest shared copy.");
    return saved;
  } catch (e) {
    // A lost reply can follow a successful write. Never repeat the PUT, guess from
    // the name alone, or recover over a deliberate cancellation or a server refusal.
    signal?.throwIfAborted();
    if (!(e instanceof TypeError || (e instanceof DOMException && e.name === "TimeoutError"))) throw e;
    const probe = deadline(15000, signal);
    try {
      const stored = (await sharedList(probe)).find(matches);
      if (stored) {
        await readShared(stored, probe);
        probe.throwIfAborted();
        return stored;
      }
    } catch {
      signal?.throwIfAborted();
    }
    throw new Error("Could not confirm the save. Use File → Save As to keep your edits locally, then check the latest Home Assistant revision.");
  }
}
