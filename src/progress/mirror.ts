// The newest cut record of each project, kept in this browser the moment it changes: a sheet is
// cut whether or not the project was saved after it. Read when a project is opened, and offered
// when it is newer than the file's. Storage can be blocked or cleared: then there is only the file.
import { readLog, type CutLog } from "./record";

const DB = "sawpeoko-cuts";
const STORE = "records";
/** Projects kept; the oldest goes first. */
const KEEP = 30;

export interface Kept {
  /** The project's file name when it was last marked; null: never saved. */
  name: string | null;
  log: CutLog;
}

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = r.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function use<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore, set: (v: T) => void) => void): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    let v: T | null = null;
    const end = (ok: boolean) => {
      db.close();
      resolve(ok ? v : null);
    };
    try {
      const tx = db.transaction(STORE, mode);
      tx.oncomplete = () => end(true);
      tx.onerror = tx.onabort = () => end(false);
      f(tx.objectStore(STORE), (x) => (v = x));
    } catch {
      end(false);
    }
  });
}

const kept = (v: unknown): Kept | null => {
  const o = v as { name?: unknown; log?: unknown } | null;
  const log = o && typeof o === "object" ? readLog(o.log) : null;
  return log ? { name: typeof o!.name === "string" ? o!.name.slice(0, 400) : null, log } : null;
};

/** Every record kept here, newest first. */
export async function keptLogs(): Promise<Kept[]> {
  const all = await use<unknown[]>("readonly", (s, set) => {
    const r = s.getAll();
    r.onsuccess = () => set(r.result);
  });
  return (all ?? []).map(kept).filter((k): k is Kept => !!k).sort((a, b) => b.log.at.localeCompare(a.log.at));
}

export async function keptLog(id: string): Promise<Kept | null> {
  return kept(await use<unknown>("readonly", (s, set) => {
    const r = s.get(id);
    r.onsuccess = () => set(r.result);
  }));
}

/** False: it is only in memory until the project is saved. */
export async function keepLog(k: Kept): Promise<boolean> {
  const ok = await use<boolean>("readwrite", (s, set) => {
    s.put(k, k.log.id);
    set(true);
  });
  if (ok) {
    const all = await keptLogs();
    if (all.length > KEEP) await use("readwrite", (s) => all.slice(KEEP).forEach((x) => s.delete(x.log.id)));
  }
  return ok === true;
}
