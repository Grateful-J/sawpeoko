import { describe, expect, it, vi } from "vitest";
import { unzipSync } from "fflate";
import { cutSteps, DONE_PREFIX, FOLDER_REFUSED, jobFolderName, jobPath, jobSaySaved, realHost, saveJob, sheetFolderName, type DirHandle, type JobFile, type JobHost } from "./jobFolder";

const enc = (t: string) => new TextEncoder().encode(t);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const DAY = new Date(2026, 11, 3);

/** A folder in memory with the File System Access API's errors; `failOn` is a file name whose write throws. */
class Fake implements DirHandle {
  dirs = new Map<string, Fake>();
  files = new Map<string, Uint8Array>();
  constructor(private failOn = "") {}
  async getDirectoryHandle(name: string, o: { create?: boolean } = {}): Promise<DirHandle> {
    if (this.files.has(name)) throw new DOMException("a file", "TypeMismatchError");
    let d = this.dirs.get(name);
    if (!d) {
      if (!o.create) throw new DOMException("none", "NotFoundError");
      d = new Fake(this.failOn);
      this.dirs.set(name, d);
    }
    return d;
  }
  async getFileHandle(name: string) {
    return {
      createWritable: async () => ({
        write: async (data: Uint8Array) => {
          if (name === this.failOn) throw new Error("disk full");
          this.files.set(name, data);
        },
        close: async () => {},
      }),
    };
  }
  /** Every file below, "a/b.txt": text. */
  tree(prefix = ""): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [n, b] of this.files) out[prefix + n] = dec(b);
    for (const [n, d] of this.dirs) Object.assign(out, d.tree(`${prefix}${n}/`));
    return out;
  }
}

const FILES: JobFile[] = [
  { kind: "sheet", name: "01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf", bytes: enc("one") },
  { kind: "sheet", name: "02 4 x 8 sheet, 1-4 - 1 of 1.dxf", bytes: enc("two") },
  { kind: "handWork", name: "", bytes: enc("hand") },
  { kind: "jobSheets", name: "", bytes: enc("jobs") },
];
/** Each entry of a .zip's central directory (APPNOTE 4.3.12): the system that made it and the Unix mode in its external attributes. */
function centralDirectory(zip: Uint8Array): Map<string, { os: number; mode: number }> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const out = new Map<string, { os: number; mode: number }>();
  for (let at = 0; at + 46 <= zip.length; at++) {
    if (v.getUint32(at, true) !== 0x02014b50) continue;
    const name = dec(zip.subarray(at + 46, at + 46 + v.getUint16(at + 28, true)));
    out.set(name, { os: v.getUint8(at + 5), mode: v.getUint32(at + 38, true) >>> 16 });
  }
  return out;
}
const host = (parent: Fake | null, extra: Partial<JobHost> = {}): JobHost => ({ pickDirectory: parent ? async () => parent : undefined, saveZip: async () => true, downloads: false, ...extra });

describe("the job's layout", () => {
  it("maps each kind of file to its path in one place", () => {
    expect(jobPath({ kind: "sheet", name: "05 Cabinet plywood - 4 x 4 sheet, 3-4 - 1 of 2.c2d" })).toEqual(["CNC", "05 Cabinet plywood - 4 x 4 sheet, 3-4 - 1 of 2.c2d"]);
    expect(jobPath({ kind: "screwHoles", name: "05 - 1 of 2 - screw holes.c2d" })).toEqual(["CNC", "05 - 1 of 2 - screw holes.c2d"]);
    expect(jobPath({ kind: "runSheet", name: "ignored" })).toEqual(["Run sheet.txt"]);
    expect(jobPath({ kind: "jobSheets", name: "" })).toEqual(["Job sheets.txt"]);
    expect(jobPath({ kind: "handWork", name: "" })).toEqual(["Track saw hand work.txt"]);
    expect(jobPath({ kind: "plan", name: "Install plan.pdf" })).toEqual(["Plans", "Install plan.pdf"]);
  });

  it("puts a Carbide Create sheet, its screw holes and what goes with them in the sheet's own folder", () => {
    const folder = sheetFolderName(7, 67, "S24 - 5.60 mm.c2d");
    expect(folder).toBe("07 - S24 - 5.60 mm");
    expect(jobPath({ kind: "sheet", name: "S24 - 5.60 mm.c2d", folder })).toEqual(["CNC", "07 - S24 - 5.60 mm", "S24 - 5.60 mm.c2d"]);
    expect(jobPath({ kind: "screwHoles", name: "S24 - 5.60 mm - screw holes.c2d", folder })).toEqual(["CNC", folder, "S24 - 5.60 mm - screw holes.c2d"]);
    expect(jobPath({ kind: "sheetDoc", name: "Mark done.command", folder })).toEqual(["CNC", folder, "Mark done.command"]);
    // Padded to the count, so Finder and ls both list them in cut order; done ones sort last.
    expect(sheetFolderName(1, 9, "a.c2d")).toBe("01 - a");
    expect(sheetFolderName(7, 120, "a.c2d")).toBe("007 - a");
    const names = ["10 - b", DONE_PREFIX + "01 - a", "02 - c", "09 - d"];
    expect(names.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))).toEqual(["02 - c", "09 - d", "10 - b", "zDONE-01 - a"]);
  });

  it("counts steps in the order picked, else the nesting's, and refuses an order that is not the layout's", () => {
    const pieces = [{ index: 16 }, { index: 17 }, { index: 18 }];
    expect([...cutSteps(pieces)]).toEqual([[16, 1], [17, 2], [18, 3]]);
    expect([...cutSteps(pieces, [18, 16, 17])]).toEqual([[18, 1], [16, 2], [17, 3]]);
    for (const bad of [[16, 17], [16, 16, 17], [16, 17, 19], [16, 17, 18, 19]]) expect(() => cutSteps(pieces, bad)).toThrow(/Cut order changed/);
  });

  it("names the folder for the title and the day, and keeps the day when the title is long", () => {
    expect(jobFolderName("Kitchen", DAY)).toBe("Kitchen 2026-12-03");
    expect(jobFolderName("A/B: \"Pantry\"?", new Date(2026, 0, 9))).toBe("A-B inPantryin 2026-01-09");
    const long = jobFolderName("台所".repeat(200), DAY);
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(120);
    expect(long.endsWith(" 2026-12-03")).toBe(true);
    expect(jobFolderName("", DAY)).toBe("untitled 2026-12-03");
    expect(jobFolderName("x".repeat(500), DAY).endsWith("... 2026-12-03")).toBe(true);
  });
});

describe("a job saved in a folder", () => {
  it("makes the job folder where the person picked, the sheets in CNC and the rest at its top", async () => {
    const parent = new Fake();
    const r = await saveJob("Kitchen", DAY, FILES, host(parent));
    expect(r).toEqual({ ok: true, how: "folder", where: "Kitchen 2026-12-03", count: 4, downloaded: false });
    expect(parent.tree()).toEqual({
      "Kitchen 2026-12-03/CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf": "one",
      "Kitchen 2026-12-03/CNC/02 4 x 8 sheet, 1-4 - 1 of 1.dxf": "two",
      "Kitchen 2026-12-03/Track saw hand work.txt": "hand",
      "Kitchen 2026-12-03/Job sheets.txt": "jobs",
    });
    expect(jobSaySaved(r)).toBe("Saved in the folder Kitchen 2026-12-03: 4 files.");
  });

  it("never writes into a folder that is there: the name gets (2), then (3), and what was there is left alone", async () => {
    const parent = new Fake();
    await saveJob("Kitchen", DAY, FILES, host(parent));
    const second = await saveJob("Kitchen", DAY, FILES.slice(0, 1), host(parent));
    expect(second).toMatchObject({ ok: true, where: "Kitchen 2026-12-03 (2)", count: 1 });
    parent.files.set("Kitchen 2026-12-03 (3)", enc("a file of that name"));
    const third = await saveJob("Kitchen", DAY, FILES.slice(1, 2), host(parent));
    expect(third).toMatchObject({ ok: true, where: "Kitchen 2026-12-03 (4)" });
    const tree = parent.tree();
    expect(Object.keys(tree).filter((k) => k.startsWith("Kitchen 2026-12-03/"))).toHaveLength(4);
    expect(tree["Kitchen 2026-12-03 (2)/CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf"]).toBe("one");
    expect(tree["Kitchen 2026-12-03 (3)"]).toBe("a file of that name");
  });

  it("a pick that ends with no folder saves nothing, and says why it may have and the way round", async () => {
    // Chrome refuses Desktop, Documents, Downloads and the home folder themselves; closing
    // its refusal is the same AbortError as Cancel.
    const saveZip = vi.fn(async () => true);
    const r = await saveJob("Kitchen", DAY, FILES, { pickDirectory: async () => Promise.reject(new DOMException("x", "AbortError")), saveZip, downloads: true });
    expect(r).toEqual({ ok: false, cancelled: true, folder: true });
    expect(saveZip).not.toHaveBeenCalled();
    expect(jobSaySaved(r)).toBe(FOLDER_REFUSED);
    expect(FOLDER_REFUSED).toMatch(/Desktop, Documents or Downloads.*folder inside one.*\.zip/);
  });

  it("a failed write stops there, names the file and says what was written", async () => {
    const parent = new Fake("02 4 x 8 sheet, 1-4 - 1 of 1.dxf");
    const r = await saveJob("Kitchen", DAY, FILES, host(parent));
    expect(r).toEqual({ ok: false, cancelled: false, failed: "CNC/02 4 x 8 sheet, 1-4 - 1 of 1.dxf", reason: "disk full", written: ["CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf"], where: "Kitchen 2026-12-03" });
    expect(Object.keys(parent.tree())).toEqual(["Kitchen 2026-12-03/CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf"]);
    expect(jobSaySaved(r)).toBe("Stopped at CNC/02 4 x 8 sheet, 1-4 - 1 of 1.dxf: disk full. Already written to Kitchen 2026-12-03: CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf.");
    // The first file failing: nothing written, and it says that; many written: counted, not listed.
    const none = await saveJob("Kitchen", DAY, FILES, host(new Fake("01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf")));
    expect(jobSaySaved(none)).toContain("Nothing was written to Kitchen 2026-12-03.");
    const many = Array.from({ length: 6 }, (_, i): JobFile => ({ kind: "sheet", name: `${i}.dxf`, bytes: enc("x") }));
    const late = await saveJob("Kitchen", DAY, [...many, { kind: "jobSheets", name: "", bytes: enc("x") }], host(new Fake("Job sheets.txt")));
    expect(jobSaySaved(late)).toContain("Already written to Kitchen 2026-12-03: 6 files.");
  });
});

describe("a job saved as one .zip", () => {
  it("has the folder's layout inside, in the order the files were given", async () => {
    let saved: { name: string; bytes: Uint8Array } | null = null;
    const r = await saveJob("Kitchen", DAY, FILES, host(null, { downloads: true, saveZip: async (name, bytes) => ((saved = { name, bytes }), true) }));
    expect(r).toEqual({ ok: true, how: "zip", where: "Kitchen 2026-12-03.zip", count: 4, downloaded: true });
    expect(saved!.name).toBe("Kitchen 2026-12-03.zip");
    const zip = unzipSync(saved!.bytes);
    expect(Object.keys(zip)).toEqual(["Kitchen 2026-12-03/CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf", "Kitchen 2026-12-03/CNC/02 4 x 8 sheet, 1-4 - 1 of 1.dxf", "Kitchen 2026-12-03/Track saw hand work.txt", "Kitchen 2026-12-03/Job sheets.txt"]);
    expect(dec(zip["Kitchen 2026-12-03/Job sheets.txt"])).toBe("jobs");
    expect(jobSaySaved(r)).toBe("Saved in Kitchen 2026-12-03.zip, in your downloads: 4 files.");
  });

  it("keeps a script's permissions so it unpacks ready to run, and adds none to the other files", async () => {
    let saved: Uint8Array | null = null;
    const files: JobFile[] = [
      { kind: "sheet", name: "S1.c2d", bytes: enc("c2d"), folder: "01 - S1" },
      { kind: "sheetDoc", name: "Mark done.command", bytes: enc("#!/bin/bash"), folder: "01 - S1", mode: 0o755 },
    ];
    await saveJob("Kitchen", DAY, files, host(null, { saveZip: async (_, bytes) => ((saved = bytes), true) }));
    const zip = unzipSync(saved!);
    expect(dec(zip["Kitchen 2026-12-03/CNC/01 - S1/S1.c2d"])).toBe("c2d");
    // The central directory, read by hand: who made each entry, and its external attributes.
    const made = centralDirectory(saved!);
    expect(made.get("Kitchen 2026-12-03/CNC/01 - S1/Mark done.command")).toEqual({ os: 3, mode: 0o100755 });
    expect(made.get("Kitchen 2026-12-03/CNC/01 - S1/S1.c2d")).toEqual({ os: 0, mode: 0 });
  });

  it("is what a folder picker that will not open falls back to, and a cancelled save saves nothing", async () => {
    const saveZip = vi.fn(async () => true);
    const r = await saveJob("Kitchen", DAY, FILES.slice(0, 1), { pickDirectory: async () => Promise.reject(new DOMException("no", "SecurityError")), saveZip, downloads: false });
    expect(r).toMatchObject({ ok: true, how: "zip", count: 1, downloaded: false });
    expect(jobSaySaved(r)).toBe("Saved in Kitchen 2026-12-03.zip: 1 file.");
    const cancelled = await saveJob("Kitchen", DAY, FILES, host(null, { saveZip: async () => false }));
    expect(cancelled).toEqual({ ok: false, cancelled: true });
    expect(jobSaySaved(cancelled)).toBe("Nothing saved: cancelled.");
  });
});

it("keeps the batch suffix on disk and reports a partial save if the index fails", async () => {
  const id = "0102abcd-3444-4123-8333-abcdef123456";
  const parent = new Fake("Part index.txt");
  const files: JobFile[] = [...FILES, { kind: "index", name: "", bytes: enc("index") }, { kind: "manifest", name: "", bytes: enc("{}") }];
  const result = await saveJob("台所".repeat(200), DAY, files, host(parent), id);
  const folder = [...parent.dirs.keys()][0];
  expect(enc(folder).length).toBeLessThanOrEqual(120);
  expect(folder.endsWith(" 2026-12-03 0102ABCD")).toBe(true);
  expect(result).toMatchObject({ ok: false, failed: "Part index.txt", where: folder, written: FILES.map((f) => jobPath(f).join("/")) });
  expect(Object.keys(parent.tree())).toHaveLength(FILES.length);
  expect(() => jobFolderName("Kitchen", DAY, "../bad")).toThrow(/Invalid batch/);
});

describe("realHost", () => {
  it("for Save as .zip: no folder picker, the zip through the save dialog (it takes the Desktop), not a download", async () => {
    const written: Uint8Array[] = [];
    const showDirectoryPicker = vi.fn();
    const showSaveFilePicker = vi.fn(async () => ({ name: "Kitchen.zip", createWritable: async () => ({ write: async (b: Uint8Array) => void written.push(b), close: async () => undefined }) }));
    vi.stubGlobal("window", { location: { search: "" }, showDirectoryPicker, showSaveFilePicker, showOpenFilePicker: vi.fn() });
    try {
      expect(realHost().pickDirectory).toBeDefined();
      const zip = realHost({ zip: true });
      expect(zip.pickDirectory).toBeUndefined();
      expect(zip.downloads).toBe(false);
      const r = await saveJob("Kitchen", DAY, FILES.slice(0, 1), zip);
      expect(r).toMatchObject({ ok: true, how: "zip", where: "Kitchen 2026-12-03.zip", downloaded: false });
      expect(showDirectoryPicker).not.toHaveBeenCalled();
      expect(showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: "Kitchen 2026-12-03.zip" }));
      expect(Object.keys(unzipSync(written[0]))).toEqual(["Kitchen 2026-12-03/CNC/01 Oak - 4-4 x 12 x 96 - board 1 of 1.dxf"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
