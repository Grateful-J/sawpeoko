import { expect, it } from "vitest";
import { readLog, type CutLog } from "./record";
import { exportedRun, inspectFolder } from "./run";
import { sha256Hex } from "../lib/sha256";

const bytes = new Uint8Array([0, 127, 255]);
const batch = "abcdef12-3444-4123-8333-abcdef123456";
const log: CutLog = { id: "a", v: 1, rev: 1, top: 3, first: [], at: new Date().toISOString(),
  sheets: [1,2,3].map(no => ({ no, batch, kind: no === 1 ? "board" : "sheet", stock: "test", size: [1,2,3], material: null,
    file: no === 1 ? undefined : no + ".c2d", parts: [], run: { step: [1,3,2][no-1], grain: "length", tools: [], labels: [],
      hash: no === 1 ? null : sha256Hex(bytes) } })) };
it("resumes the exported steps through save and reopen, never inferring the order of an old layout", () => {
  const copy = readLog(JSON.parse(JSON.stringify(log)))!;
  expect(exportedRun(copy).map(s => s.no)).toEqual([1,3,2]);
  delete copy.sheets[1].run;
  expect(exportedRun(copy)).toEqual([]);
  expect(readLog({...log, sheets: log.sheets.map(s => ({...s, run:{...s.run, step:-2}}))})).toBeNull();
});
it("checks file bytes against the project, including when someone edits both the index and the file", async () => {
  const file = (name:string, data:Uint8Array) => ({webkitRelativePath:"Job/"+name, size:data.length, arrayBuffer:async()=>data.buffer} as File);
  const index = (id:string) => file("Batch.json", new TextEncoder().encode(JSON.stringify({version:1,id})));
  const ok = file("CNC/2.c2d", bytes);
  const check = (...files:File[]) => inspectFolder(log, files);
  expect((await check(index(batch),ok)).rows).toEqual(["2.c2d · Original", "3.c2d · Missing"]);
  expect((await check(index(batch),file("CNC/2.c2d",new Uint8Array([0])))).rows[0]).toContain("Changed");
  await expect(check(index(batch),ok,ok)).rejects.toThrow(/one folder/);
  // In the sheet's own folder, whatever Mark done.command renamed it to; not two copies, not deeper.
  expect((await check(index(batch),file("CNC/03 - 2/2.c2d",bytes),file("CNC/zDONE-02 - 3/3.c2d",new Uint8Array([0])))).rows).toEqual(["2.c2d · Original", "3.c2d · Changed · review CAM edits"]);
  expect((await check(index(batch),ok,file("CNC/zDONE-03 - 2/2.c2d",bytes))).rows[0]).toBe("2.c2d · In 2 folders · keep one");
  expect((await check(index(batch),file("CNC/a/b/2.c2d",bytes))).rows).toEqual(["2.c2d · Missing", "3.c2d · Missing", "CNC/a/b/2.c2d · Outside active plan"]);
  await expect(check(index(batch.replace("a","b")),ok)).rejects.toThrow(/batch/i);
});

import { allowance } from "./Registration";
import { captureRun } from "../io/batchIndex";
import type { Nesting } from "../kernel/types";
it("compares measured travel from the locator, X along length, Y across", () => {
  const s = {...log.sheets[0], size:[1800,60960,121920] as [number,number,number]};
  expect(allowance(s,"48","24",true)).toMatch(/Blank margins/);
  expect(allowance(s,"1219","610",false)).toContain("exceeds X");
  expect(allowance(s,"1220","609",false)).toContain("exceeds Y");
  expect(allowance(s,"1300","620",false)).toMatch(/published/);
  expect(allowance(s,"","620",false)).toMatch(/Enter/);
});
it("refuses duplicate export steps and preserves the selected board order", () => {
  const n = {pieces:[1,2,3].map(index=>({index,placements:[],grain:"none"}))} as unknown as Nesting;
  const make = (sequence:number[]) => captureRun(n,[],new Map(),[],sequence);
  expect(make([1,3,2]).get(3)?.step).toBe(2);
  expect(()=>make([1,1,3])).toThrow(/order/);
});
