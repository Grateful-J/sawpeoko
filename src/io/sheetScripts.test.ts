// done.sh as the shop runs it: bash, in a sheet's folder of a job saved to disk.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DONE_SH, doneScript } from "./sheetScripts";

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

/** CNC/<folder>/ with a .c2d (unless `c2d` is false) and done.sh, as a .zip unpacks it. */
function sheet(folder = "01 - S24 - 5.60 mm", c2d = true): { cnc: string; run: (...args: string[]) => { code: number; out: string; err: string }; at: (name: string) => string } {
  const root = mkdtempSync(join(tmpdir(), "sheet-"));
  roots.push(root);
  const cnc = join(root, "CNC");
  mkdirSync(join(cnc, folder), { recursive: true });
  if (c2d) writeFileSync(join(cnc, folder, "S24 - 5.60 mm.c2d"), "x");
  writeFileSync(join(cnc, folder, "done.sh"), DONE_SH);
  chmodSync(join(cnc, folder, "done.sh"), 0o755);
  let now = folder;
  return {
    cnc,
    at: (name) => join(cnc, name),
    run: (...args) => {
      const r = spawnSync(join(cnc, now, "done.sh"), args, { encoding: "utf8" });
      const moved = readdirSync(cnc).find((d) => d === now || d === `zDONE-${now}` || `zDONE-${d}` === now);
      if (moved) now = moved;
      return { code: r.status ?? -1, out: r.stdout.trim(), err: r.stderr.trim() };
    },
  };
}

describe("done.sh", () => {
  it("is runnable from a .zip, in the sheet's folder", () => {
    expect(doneScript("01 - S24 - 5.60 mm")).toMatchObject({ kind: "sheetDoc", folder: "01 - S24 - 5.60 mm", name: "done.sh", mode: 0o755 });
    expect(DONE_SH.startsWith("#!/bin/bash\n")).toBe(true);
    expect(DONE_SH).not.toContain("\r");
  });

  it("marks the folder done, says so once, and undo takes the mark off", () => {
    const s = sheet();
    expect(s.run()).toEqual({ code: 0, out: "Now zDONE-01 - S24 - 5.60 mm", err: "" });
    expect(readdirSync(s.cnc)).toEqual(["zDONE-01 - S24 - 5.60 mm"]);
    expect(existsSync(s.at("zDONE-01 - S24 - 5.60 mm/S24 - 5.60 mm.c2d"))).toBe(true);
    expect(s.run()).toEqual({ code: 0, out: "Already done: zDONE-01 - S24 - 5.60 mm", err: "" });
    expect(s.run("undo")).toEqual({ code: 0, out: "Now 01 - S24 - 5.60 mm", err: "" });
    expect(readdirSync(s.cnc)).toEqual(["01 - S24 - 5.60 mm"]);
    expect(s.run("undo")).toEqual({ code: 0, out: "Not marked done: 01 - S24 - 5.60 mm", err: "" });
  });

  it("never renames over another folder, and never a folder that is not a sheet's", () => {
    const s = sheet();
    mkdirSync(s.at("zDONE-01 - S24 - 5.60 mm"));
    const r = s.run();
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/^Not renamed: .*zDONE-01 - S24 - 5.60 mm is already there\.$/);
    expect(readdirSync(s.cnc).sort()).toEqual(["01 - S24 - 5.60 mm", "zDONE-01 - S24 - 5.60 mm"]);
    expect(readdirSync(s.at("zDONE-01 - S24 - 5.60 mm"))).toEqual([]);

    const bare = sheet("Downloads", false);
    expect(bare.run()).toMatchObject({ code: 1, err: "No .c2d file here: this is not a sheet's folder. Nothing renamed." });
    expect(readdirSync(bare.cnc)).toEqual(["Downloads"]);
    expect(bare.run("now")).toMatchObject({ code: 1 });
    expect(sheet().run("now")).toMatchObject({ code: 2, err: "Use ./done.sh to mark this sheet done, or ./done.sh undo." });
  });

  it("works from any folder, and with sh when it is not marked runnable", () => {
    const s = sheet("07 - S68 - 11.75 mm");
    const r = spawnSync("sh", [join(s.cnc, "07 - S68 - 11.75 mm", "done.sh")], { encoding: "utf8", cwd: tmpdir() });
    expect([r.status, r.stdout.trim()]).toEqual([0, "Now zDONE-07 - S68 - 11.75 mm"]);
  });
});
