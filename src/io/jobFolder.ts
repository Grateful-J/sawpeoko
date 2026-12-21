// A job's files in one place: a folder named for the job and the day, the run sheet or job
// sheets at its top and the sheet files in CNC/. A Carbide Create sheet has a folder of its own
// there, named for its step in the cut order, with what goes with its file. Where the browser can
// write to a folder it asks once and writes there; everywhere else the same layout is one .zip.
//
// - Chrome, Edge (`showDirectoryPicker`): pick where, the job folder is made there (a name in
//   use gets " (2)", " (3)": nothing is ever overwritten), every file is written into it.
// - The desktop app: one .zip through its save dialog. Writing into a new folder needs
//   `fs:allow-mkdir` in src-tauri/capabilities/default.json (nothing else: a folder the person
//   picks is in the fs scope, and `save_file_atomic` writes inside it), so it waits for that.
// - Any other browser, or `?io=basic`: the .zip is a download.
import { batchCode } from "./batch";
import { safeName } from "../nesting/cnc";
import { download, hasSaveDialog, ioBasic, isTauri, saveFile, zipFiles, type FileType } from "./files";

export const ZIP_TYPE: FileType = { description: "Zip", mime: "application/zip", extensions: [".zip"] };

export type JobKind = "sheet" | "screwHoles" | "sheetDoc" | "runSheet" | "jobSheets" | "handWork" | "plan" | "index" | "manifest";
export interface JobFile {
  kind: JobKind;
  /** The file's own name (a sheet's file name); the other kinds have a fixed one. */
  name: string;
  bytes: Uint8Array;
  /** The sheet's own folder in CNC/ ({@link sheetFolderName}). None: the file is in CNC/ itself. */
  folder?: string;
  /** Unix permissions a .zip keeps (0o755: a script that runs). A folder the browser writes keeps none. */
  mode?: number;
}

/** Where a file goes inside the job's folder, one name per level. The one place that knows the
 * layout: install plans and assembly sheets are the `plan` kind, in "Plans" (src/plans/planFiles.ts). */
export function jobPath(f: Pick<JobFile, "kind" | "name" | "folder">): string[] {
  switch (f.kind) {
    case "sheet":
    case "screwHoles":
    case "sheetDoc":
      return f.folder ? ["CNC", f.folder, f.name] : ["CNC", f.name];
    case "runSheet":
      return ["Run sheet.txt"];
    case "jobSheets":
      return ["Job sheets.txt"];
    case "handWork":
      return ["Track saw hand work.txt"];
    case "index":
      return ["Part index.txt"];
    case "manifest":
      return ["Batch.json"];
    case "plan":
      return ["Plans", f.name];
  }
}

/** Each piece's step in the cut order, from 1, by its number: the order chosen (`sequence`), else
 * the nesting's. Shop Mode, the run sheet and the sheet folders all count with this. */
export function cutSteps(pieces: readonly { index: number }[], sequence?: readonly number[]): Map<number, number> {
  const steps = new Map((sequence ?? pieces.map((p) => p.index)).map((no, i) => [no, i + 1]));
  if (steps.size !== pieces.length || (sequence && sequence.length !== steps.size) || pieces.some((p) => !steps.has(p.index)))
    throw new Error("Cut order changed. Check the layout and export again.");
  return steps;
}

/** What Mark done.command puts in front of a sheet's folder once it is cut: Finder sorts it after the rest. */
export const DONE_PREFIX = "zDONE-";

/** "07 - S24 - 5.60 mm": a sheet's folder, its step first (padded so they sort in cut order), then
 * its file's name. `of`: how many steps there are. */
export function sheetFolderName(step: number, of: number, file: string): string {
  return `${String(step).padStart(Math.max(2, String(of).length), "0")} - ${file.replace(/\.c2d$/i, "")}`;
}

/** "Kitchen 2026-12-03": the title (cut short, never the date) and the day. */
export function jobFolderName(title: string, day: Date, batch?: string): string {
  const d = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  const suffix = batch ? ` ${batchCode(batch)}` : "";
  return `${safeName(title, 100 - suffix.length)} ${d}${suffix}`;
}

interface Writable {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}
export interface DirHandle {
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{ createWritable(): Promise<Writable> }>;
}

export type JobResult =
  | { ok: true; how: "folder" | "zip"; where: string; count: number; downloaded: boolean }
  | { ok: false; cancelled: true; folder?: true }
  | { ok: false; cancelled: false; failed: string; reason: string; written: string[]; where: string };

/** What the host offers: a folder picker (none: a zip), and a way to save the zip (null: cancelled). */
export interface JobHost {
  pickDirectory?: () => Promise<DirHandle>;
  saveZip: (name: string, bytes: Uint8Array) => Promise<boolean>;
  /** The zip is a download (no dialog): said to be in the downloads. */
  downloads: boolean;
}

const named = (e: unknown, ...names: string[]) => e instanceof DOMException && names.includes(e.name);

/** The host here: the folder picker where the browser has one, the save dialog or a download for
 * a zip. `zip`: no folder picker, the zip through the save dialog where there is one (Chrome's
 * save dialog takes the Desktop, its folder picker does not), else a download. */
export function realHost(o: { zip?: boolean } = {}): JobHost {
  const w = typeof window === "undefined" ? null : (window as unknown as { showDirectoryPicker?: (o: object) => Promise<DirHandle> });
  const picker = !o.zip && !isTauri() && !ioBasic() && typeof w?.showDirectoryPicker === "function" ? w.showDirectoryPicker.bind(w) : null;
  const dialog = isTauri() || (!!o.zip && !ioBasic() && hasSaveDialog());
  return {
    pickDirectory: picker ? () => picker({ id: "sawhorse-job", mode: "readwrite", startIn: "documents" }) : undefined,
    saveZip: async (name, bytes) => (dialog ? !!(await saveFile(name, bytes, ZIP_TYPE)) : (download(name, bytes, ZIP_TYPE.mime), true)),
    downloads: !dialog,
  };
}

/** A new folder in `parent` named `base`, or `base (2)`, `base (3)` when that is taken (by a
 * folder or a file). */
async function newFolder(parent: DirHandle, base: string): Promise<{ name: string; dir: DirHandle }> {
  for (let k = 1; k < 1000; k++) {
    const name = k === 1 ? base : `${base} (${k})`;
    try {
      await parent.getDirectoryHandle(name);
    } catch (e) {
      if (named(e, "NotFoundError")) return { name, dir: await parent.getDirectoryHandle(name, { create: true }) };
      if (!named(e, "TypeMismatchError")) throw e;
    }
  }
  throw new Error(`there are 999 folders named ${base}`);
}

async function writeFolder(parent: DirHandle, folder: string, files: readonly JobFile[]): Promise<JobResult> {
  const { name, dir } = await newFolder(parent, folder);
  const written: string[] = [];
  for (const f of files) {
    const path = jobPath(f);
    try {
      let at = dir;
      for (const part of path.slice(0, -1)) at = await at.getDirectoryHandle(part, { create: true });
      const w = await (await at.getFileHandle(path[path.length - 1], { create: true })).createWritable();
      await w.write(f.bytes);
      await w.close();
    } catch (e) {
      return { ok: false, cancelled: false, failed: path.join("/"), reason: e instanceof Error ? e.message : String(e), written, where: name };
    }
    written.push(path.join("/"));
  }
  return { ok: true, how: "folder", where: name, count: written.length, downloaded: false };
}

/**
 * Save a job's files in one folder (or one .zip with the same layout). The files are made and
 * checked before this is called: nothing here decides whether they may be saved. A cancelled
 * pick writes nothing; a failed write stops there and says what was already written.
 */
export async function saveJob(title: string, day: Date, files: readonly JobFile[], host: JobHost = realHost(), batch?: string): Promise<JobResult> {
  const folder = jobFolderName(title, day, batch);
  if (host.pickDirectory) {
    let parent: DirHandle | null = null;
    try {
      parent = await host.pickDirectory();
    } catch (e) {
      // Closed, or closed after Chrome refused the folder picked (Desktop, Documents, Downloads
      // and the home folder themselves are refused: only a folder inside one is taken).
      if (named(e, "AbortError")) return { ok: false, cancelled: true, folder: true };
      // A picker that will not open here (an iframe, a policy, a folder the browser refuses): a zip.
    }
    if (parent) return writeFolder(parent, folder, files);
  }
  const bytes = zipFiles(files.map((f) => ({ name: `${folder}/${jobPath(f).join("/")}`, bytes: f.bytes, mode: f.mode })));
  if (!(await host.saveZip(`${folder}.zip`, bytes))) return { ok: false, cancelled: true };
  return { ok: true, how: "zip", where: `${folder}.zip`, count: files.length, downloaded: host.downloads };
}

/** Said when the folder pick ends with no folder: the likely cause, and the way round it. */
export const FOLDER_REFUSED = "Nothing saved. Chrome will not save straight into Desktop, Documents or Downloads: pick a folder inside one (New Folder makes one), or save a .zip.";

const plural = (k: number) => `${k} ${k === 1 ? "file" : "files"}`;

/** One or two short sentences on how a save went. */
export function jobSaySaved(r: JobResult): string {
  if (r.ok) return `${r.how === "folder" ? `Saved in the folder ${r.where}` : `Saved in ${r.where}${r.downloaded ? ", in your downloads" : ""}`}: ${plural(r.count)}.`;
  if (r.cancelled) return r.folder ? FOLDER_REFUSED : "Nothing saved: cancelled.";
  const done = r.written.length ? `Already written to ${r.where}: ${r.written.length <= 3 ? r.written.join(", ") : plural(r.written.length)}.` : `Nothing was written to ${r.where}.`;
  return `Stopped at ${r.failed}: ${r.reason}. ${done}`;
}
