import { sha256Hex } from "../lib/sha256";

export interface SharedProject { name:string; rev:number; version:string; hash:string; size:number; saved:string }
const limit = 32 * 1024 * 1024;
function checked(p: SharedProject): SharedProject {
  if (!p || typeof p.name !== "string" || !p.name.trim() || p.name.length > 96 || /[\x00-\x1f\\/:*?"<>|]/.test(p.name) ||
      !Number.isSafeInteger(p.rev) || p.rev < 1 || !Number.isSafeInteger(p.size) || p.size < 22 || p.size > limit ||
      !/^[a-f0-9-]{36}$/.test(p.version) || !/^[a-f0-9]{64}$/.test(p.hash) || new Date(p.saved).toISOString() !== p.saved)
    throw new Error("Invalid shared project details. Refresh the list.");
  return p;
}
async function request(name?:string, version?:string, bytes?:Uint8Array, signal?:AbortSignal) {
  const url = new URL("api/projects", document.baseURI);
  if (name !== undefined) url.search = new URLSearchParams({name,version:version ?? "new"}).toString();
  const res = await fetch(url, {
    mode:"same-origin", cache:"no-store", redirect:"error", signal,
    ...(bytes && { method:"PUT", headers:{"Content-Type":"application/octet-stream"}, body:bytes.slice() }),
  });
  if (!res.ok) {
    if (res.status === 404 || res.status === 401 || res.status === 403) throw new Error("Open the updated Sawpeoko app from Home Assistant’s sidebar.");
    throw new Error((await res.text()).slice(0,220) || "Check the connection to Home Assistant.");
  }
  const expected = !bytes && name ? "application/octet-stream" : "application/json";
  if (res.headers.get("Content-Type")?.split(";")[0] !== expected) throw new Error("Sign in to Home Assistant and reopen Sawpeoko.");
  return res;
}
export async function sharedList() {
  const list:unknown = await (await request()).json();
  if (!Array.isArray(list) || list.length > 100) throw new Error("Check the Home Assistant project list.");
  return list.map(checked);
}
export async function readShared(project: SharedProject) {
  const res = await request(project.name,project.version);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length !== project.size || sha256Hex(bytes) !== project.hash) throw new Error("Incomplete project. Refresh and try again.");
  return {name:project.name+".shz",bytes};
}
export async function writeShared(target:string | SharedProject, bytes:Uint8Array, signal?:AbortSignal) {
  if (bytes.length > limit) throw new Error("Shared projects must be 32 MB or smaller. Use Save As.");
  const name = typeof target === "string" ? target : target.name;
  const old = typeof target === "string" ? null : target;
  const saved = checked(await (await request(name,old?.version,bytes,signal)).json());
  if (saved.name !== name || saved.rev !== (old?.rev ?? 0)+1 || saved.size !== bytes.length || saved.hash !== sha256Hex(bytes))
    throw new Error("Save could not be verified. Check the latest shared copy.");
  return saved;
}
