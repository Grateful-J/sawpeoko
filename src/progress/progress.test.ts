import { describe, expect, it } from "vitest";
import { accept, logIn, markBad, markCut, numberedFrom, readLog, recordPlan, setFirst, withLog, type CutLog, type LogPart } from "./record";
import { changeOf, sameShape, trimTo, type Shape } from "./shape";
import { finishes, statusOf, type Want } from "./status";
import { competingMarks, differences } from "./compare";
import { recordedSheets } from "../plans/recordedSheets";
import { numberBase } from "./useCuts";
import type { Nesting } from "../kernel/types";

const NOW = new Date("2026-12-15T12:00:00Z");
/** A cabinet side, 600 x 760 mm: a dado across the bottom, two pin holes near the front. */
const side: Shape = { s: [1800, 60000, 76000], p: [{ d: 600, r: [2000, 0, 3800, 0, 3800, 60000, 2000, 60000] }], h: [[30000, 5000, 500, 1200], [33200, 5000, 500, 1200]] };
const turn = (a: Shape): Shape => {
  const f = (r: number[]) => r.map((v, i) => (i % 2 ? a.s[1] : a.s[2]) - v);
  return { ...a, p: a.p?.map((x) => ({ d: x.d, r: f(x.r) })), h: a.h?.map(([x, y, d, z]) => [a.s[2] - x, a.s[1] - y, d, z]) };
};
const mirror = (a: Shape): Shape => ({ ...a, p: a.p?.map((x) => ({ d: x.d, r: x.r.map((v, i) => (i % 2 ? v : a.s[2] - v)) })), h: a.h?.map(([x, y, d, z]) => [a.s[2] - x, y, d, z]) });

describe("the same part", () => {
  it("is the same as it lies, turned half round, and within 0.1 mm", () => {
    expect(sameShape(side, side)).toBe(true);
    expect(sameShape(side, turn(side))).toBe(true);
    expect(sameShape(side, { ...side, s: [1810, 60010, 75990] })).toBe(true);
    expect(sameShape(side, { ...side, p: [{ d: 600, r: [3800, 60000, 2000, 60000, 2000, 0, 3800, 0] }] })).toBe(true);
  });
  it("is another part when mirrored, a hair over 0.1 mm off, or with a hole moved, missing, added or deeper", () => {
    expect(sameShape(side, mirror(side))).toBe(false);
    for (const i of [0, 1, 2] as const) expect(sameShape(side, { ...side, s: side.s.map((v, k) => (k === i ? v + 11 : v)) as Shape["s"] })).toBe(false);
    expect(sameShape(side, { ...side, h: [[30000, 5011, 500, 1200], [33200, 5000, 500, 1200]] })).toBe(false);
    expect(sameShape(side, { ...side, h: [side.h![0]] })).toBe(false);
    expect(sameShape(side, { ...side, h: [side.h![0], side.h![0]] })).toBe(false);
    expect(sameShape(side, { ...side, h: [...side.h!, [1, 1, 500, 1200]] })).toBe(false);
    expect(sameShape(side, { ...side, p: [{ ...side.p![0], d: 620 }] })).toBe(false);
    expect(sameShape(side, { ...side, f: { h: [[1, 1, 500, 100]] } })).toBe(false);
    expect(sameShape(side, { ...side, o: [0, 0, 1, 0, 1, 1] })).toBe(false);
  });
  it("is never claimed for a part whose cuts could not be read", () => {
    expect(sameShape({ ...side, u: 1 }, { ...side, u: 1 })).toBe(false);
  });
});

describe("cutting a part down", () => {
  it("takes the back off a side when every hole stays where it is", () => {
    const now: Shape = { ...side, s: [1800, 57000, 76000], p: [{ d: 600, r: [2000, 0, 3800, 0, 3800, 57000, 2000, 57000] }] };
    expect(trimTo(side, now)).toEqual({ x: 0, y: 0, turned: false });
    expect(changeOf(side, now)).toEqual({ thickness: 0, width: -3000, length: 0, cuts: false });
  });
  it("takes the front off when the holes were moved by as much", () => {
    const now: Shape = { ...side, s: [1800, 57000, 76000], p: [{ d: 600, r: [2000, 0, 3800, 0, 3800, 57000, 2000, 57000] }], h: [[30000, 2000, 500, 1200], [33200, 2000, 500, 1200]] };
    expect(trimTo(side, now)).toEqual({ x: 0, y: 3000, turned: false });
  });
  it("takes a plain shelf down both ways", () => {
    expect(trimTo({ s: [1200, 50000, 70000] }, { s: [1200, 49000, 68000] })).toEqual({ x: 0, y: 0, turned: false });
  });
  it("is no way to get a larger part, another thickness, a moved dado, a notch, or a hole the edge runs through", () => {
    const plain: Shape = { s: [1200, 50000, 70000] };
    expect(trimTo(plain, { s: [1200, 50100, 70000] })).toBeNull();
    expect(trimTo(plain, { s: [1200, 49000, 70100] })).toBeNull();
    expect(trimTo(plain, { s: [1300, 49000, 70000] })).toBeNull();
    expect(trimTo(plain, plain)).toBeNull();
    expect(trimTo(side, { ...side, s: [1800, 57000, 76000], p: [{ d: 600, r: [2500, 0, 4300, 0, 4300, 57000, 2500, 57000] }] })).toBeNull();
    expect(trimTo(side, { ...side, s: [1800, 57000, 76000], o: [0, 0, 1, 0, 1, 1] })).toBeNull();
    expect(trimTo({ ...plain, h: [[100, 25000, 500, 1200]] }, { s: [1200, 50000, 69850], h: [[-50, 25000, 500, 1200]] })).toBeNull();
    expect(trimTo({ ...plain, u: 1 }, { s: [1200, 49000, 70000] })).toBeNull();
  });
});

// Two cabinets of two sides and a shelf each; a sheet for the sides of each, one for the shelves.
const shelf: Shape = { s: [1800, 55000, 70000] };
const want = (cab: string, name: string, shape: Shape, n: number): Want => ({ item: { node: n }, tag: String(n), name, cab, material: "Birch", shape });
const model = (): Want[] => ["A1", "A2"].flatMap((c, i) => [want(c, "Left side", side, i * 3 + 1), want(c, "Right side", mirror(side), i * 3 + 2), want(c, "Shelf", shelf, i * 3 + 3)]);
const part = (no: number, w: Want): LogPart => ({ id: `${no}:${w.tag}`, tag: w.tag, name: w.name, cab: w.cab, material: w.material, at: [0, 0, 1, 1], shape: w.shape });
function plan(): CutLog {
  const m = model();
  const sheet = (no: number, ws: Want[], min: number) => ({ no, kind: "sheet" as const, stock: "4 x 4", material: "Birch", size: [1800, 121920, 121920] as [number, number, number], file: `0${no}.c2d`, min, parts: ws.map((w) => part(no, w)) });
  return { v: 1, id: "k", rev: 1, at: NOW.toISOString(), top: 3, first: [], sheets: [sheet(1, [m[0], m[1]], 20), sheet(2, [m[3], m[4]], 20), sheet(3, [m[2], m[5]], 10)] };
}
const nos = (s: { sheet: { no: number } }[]) => s.map((x) => x.sheet.no);

describe("offline copies", () => {
  it("compares the sheets, even when counts, revision and timestamp are equal", () => {
    const one = markCut(plan(), 1, true, NOW);
    const two = markCut(plan(), 2, true, NOW);
    expect(competingMarks(one, two)).toBe(true);
    expect(competingMarks(one, structuredClone(one))).toBe(false);
    // Matching shop work recorded a second apart is not a competing branch.
    const later = markCut(plan(), 1, true, new Date(NOW.getTime() + 1000));
    expect(differences(one, later)).toEqual([]);
    expect(competingMarks(one, later)).toBe(false);
    expect(differences(one, two)).toEqual(["Sheet 1 · here cut · other uncut", "Sheet 2 · here uncut · other cut"]);
    expect(differences(one, structuredClone(one))).toEqual([]);
    expect(differences(one, { ...two, id: "another" })[0]).toContain("Different cut records");
  });
  it("detects missing failures and changed layouts across revisions", () => {
    const one = markCut(plan(), 1, true, NOW);
    const failed = markBad(one, new Set(["1:2"]), true, NOW);
    expect(differences(one, failed)[0]).toContain("failed #2");
    expect(competingMarks(markCut(one, 2, true, NOW), one)).toBe(false);
    expect(competingMarks(markCut(markCut(one, 2, true, NOW), 3, true, NOW), failed)).toBe(true);
    const other = structuredClone(one);
    other.sheets[0].parts[0].shape = shelf;
    expect(differences(one, other)[0]).toContain("Layout");
  });
});

describe("recorded sheets on paper", () => {
  it("uses the replacement sheet while it is pending and after it is cut", () => {
    const log = markBad(markCut(plan(), 1, true, NOW), new Set(["1:1"]), true, NOW);
    const m = model();
    expect(recordedSheets(log, m, []).get("1")).toBeUndefined();
    log.sheets.push({ ...log.sheets[0], no: 4, cut: undefined, parts: [part(4, m[0])] });
    const refs = recordedSheets(log, m, []);
    expect([refs.get("1"), refs.get("2")]).toEqual(["S4", "S1"]);
    expect(recordedSheets(markCut(log, 4, true, NOW), m, []).get("1")).toBe("S4");
    expect(recordedSheets(log, m, [{ name: "4 x 4", thickness: 0.015 }]).get("1")).toBeUndefined();
  });
  it("leaves changed shapes, reused tags and stale sheet mates for review", () => {
    const log = plan();
    const m = model();
    m[0].shape = shelf;
    const refs = recordedSheets(log, m, []);
    expect(refs.has("1") || refs.has("2")).toBe(false);
    log.sheets[0].parts[0].tag = "4";
    expect(recordedSheets(log, model(), []).has("4")).toBe(false);
  });
});

describe("what is cut and what is left", () => {
  it("counts parts, sheets, minutes and cabinets", () => {
    const s = statusOf(markCut(plan(), 1, true, NOW), model());
    expect([s.total, s.done.length, s.left.length, s.minutes, s.timed]).toEqual([6, 2, 4, 30, 2]);
    expect(nos(s.ready).sort()).toEqual([2, 3]);
    expect(s.cabs).toEqual([{ name: "A1", done: 2, total: 3, sheets: [3], unplanned: 0 }, { name: "A2", done: 0, total: 3, sheets: [2, 3], unplanned: 0 }]);
    expect(s.questions).toEqual([]);
  });
  it("cuts first what finishes a cabinet soonest, or the cabinet asked for", () => {
    const one = markCut(plan(), 1, true, NOW);
    expect(nos(statusOf(one, model()).ready)).toEqual([3, 2]);
    const fresh = plan();
    expect(nos(statusOf(fresh, model()).ready)).toEqual([3, 1, 2]);
    expect(nos(statusOf(setFirst(fresh, "A2", true, NOW), model()).ready)).toEqual([3, 2, 1]);
    expect([...finishes(statusOf(one, model()))]).toEqual([[3, ["A1"]], [2, ["A2"]]]);
  });
  it("cuts each stock's emptiest sheet last, for a part that fails, unless a cabinet asked for first needs it", () => {
    const m = model();
    const log = plan();
    const fill = (no: number, dy: number) => log.sheets[no - 1].parts.forEach((p, i) => (p.at = [0, i * dy, 100000, dy]));
    fill(1, 50000); fill(2, 50000); fill(3, 10000);
    const s = statusOf(log, m);
    expect(nos(s.ready)).toEqual([1, 2, 3]);
    expect(s.ready.map((r) => !!r.room)).toEqual([false, false, true]);
    // A1 is asked for first, and its shelf is on sheet 3.
    expect(nos(statusOf(setFirst(log, "A1", true, NOW), m).ready)[2]).toBe(2);
    // Another stock's sheets are not weighed against it, and a saw sheet is no place for a router part.
    log.sheets[2].stock = "4 x 4, 1/2";
    expect(statusOf(log, m).ready.some((r) => r.room)).toBe(false);
    log.sheets[2].stock = "4 x 4";
    log.sheets[2].saw = 1;
    expect(statusOf(log, m).ready.some((r) => r.sheet.no === 3 && r.room)).toBe(false);
  });
  it("says when parts on no sheet may go on the last sheet of their stock, and only then", () => {
    const m = model();
    const two = markCut(markCut(plan(), 1, true, NOW), 2, true, NOW);
    expect(statusOf(two, m).ready.map((r) => r.short)).toEqual([undefined]);
    const bad = markBad(two, new Set(["1:1"]), true, NOW);
    expect(statusOf(bad, m).ready.map((r) => r.short)).toEqual([1]);
    // One more sheet of it to cut: not the last one yet.
    expect(statusOf(markBad(markCut(plan(), 1, true, NOW), new Set(["1:1"]), true, NOW), m).ready.map((r) => r.short)).toEqual([undefined, undefined]);
  });
  it("asks for a failed part again, and stops listing it once a good one is cut", () => {
    const bad = markBad(markCut(plan(), 1, true, NOW), new Set(["1:1"]), true, NOW);
    const s = statusOf(bad, model());
    expect(s.failed.map((p) => p.id)).toEqual(["1:1"]);
    expect(s.left.filter((l) => l.sheet === null).map((l) => l.want.tag)).toEqual(["1"]);
    expect(s.cabs[0]).toMatchObject({ done: 1, unplanned: 1 });
    expect(s.questions).toEqual([]);
    const again: CutLog = { ...bad, top: 4, sheets: [...bad.sheets, { ...bad.sheets[0], no: 4, parts: [{ ...part(4, model()[0]) }] }] };
    expect(statusOf(again, model()).failed).toEqual([]);
  });
  it("keeps the failed tag when interchangeable pieces are on different sheets", () => {
    const wants = [1, 2, 3].map((n) => want("A1", "Drawer side", side, n));
    const l = plan();
    l.sheets.forEach((s, i) => { s.parts = [part(s.no, wants[i])]; });
    // Take #3 first, fail #1 and leave #2 on its original sheet.
    const bad = markBad(markCut(markCut(l, 3, true, NOW), 1, true, NOW), new Set(["1:1"]), true, NOW);
    expect(statusOf(bad, wants).left.map(({ want, sheet }) => [want.tag, sheet])).toEqual([["1", null], ["2", 2]]);
    const saved = { ...bad, top: 4, sheets: [...bad.sheets, { ...l.sheets[0], no: 4, parts: [part(4, wants[0])] }] };
    expect(recordedSheets(saved, wants, [])).toEqual(new Map([["1", "S4"], ["2", "S2"], ["3", "S3"]]));
    const replaced = markCut(saved, 4, true, NOW);
    expect(statusOf(replaced, wants).failed).toEqual([]);
    const twice = markBad(replaced, new Set(["4:1"]), true, NOW);
    expect(statusOf(twice, wants).failed.map((p) => p.id)).toEqual(["4:1"]);
    expect(statusOf(twice, wants).left.filter((l) => l.sheet === null).map((l) => l.want.tag)).toEqual(["1"]);
  });
  it("never uses the label alone to accept changed machining or an unreadable part", () => {
    for (const shape of [mirror(side), { ...side, u: 1 as const }]) {
      const m = model();
      m[0].shape = shape;
      const cut = markCut(plan(), 1, true, NOW);
      expect(statusOf(cut, m).done.map((w) => w.tag)).toEqual(["2"]);
      expect(recordedSheets(cut, m, []).has("1")).toBe(false);
      expect(statusOf(plan(), m).stale[0].sheet.no).toBe(1);
    }
  });
  it("only marks parts of a cut sheet failed, and clears them when the sheet was not cut after all", () => {
    expect(markBad(plan(), new Set(["1:1"]), true, NOW).sheets[0].parts[0].bad).toBeUndefined();
    const bad = markBad(markCut(plan(), 1, true, NOW), new Set(["1:1"]), true, NOW);
    const back = markCut(bad, 1, false, NOW);
    expect(back.sheets[0]).toEqual(plan().sheets[0]);
  });
});

describe("a model changed after something was cut", () => {
  const narrower = (): Want[] => model().map((w) => (w.cab === "A1" && w.name === "Shelf" ? { ...w, shape: { s: [1800, 55000, 69000] } } : w));
  it("stops a sheet not cut yet from being cut, and plans none of its parts", () => {
    const s = statusOf(plan(), narrower());
    expect(nos(s.stale)).toEqual([3]);
    expect(s.stale[0].wrong.map((p) => p.id)).toEqual(["3:3"]);
    expect(nos(s.ready)).toEqual([1, 2]);
    expect(s.left.filter((l) => l.sheet === null)).toHaveLength(2);
  });
  it("stops every uncut sheet whose stock was measured again, and only those", () => {
    const s = statusOf(markCut(plan(), 1, true, NOW), model(), new Map([["4 x 4", 1826], ["other", 1]]));
    expect(nos(s.stale)).toEqual([2, 3]);
    expect(s.stale.map((x) => x.thickness)).toEqual([1826, 1826]);
    expect(s.done).toHaveLength(2);
    expect(nos(statusOf(plan(), model(), new Map([["4 x 4", 1805]])).stale)).toEqual([]);
  });
  it("asks about a part already cut: not counted until the owner answers, then counted", () => {
    const cut = markCut(plan(), 3, true, NOW);
    const s = statusOf(cut, narrower());
    expect(s.done.map((w) => w.tag)).toEqual(["6"]);
    expect(s.questions).toHaveLength(1);
    const [q] = s.questions;
    expect([q.part.id, q.now?.tag, q.change, q.trim, q.fits]).toEqual(["3:3", "3", { thickness: 0, width: 0, length: -1000, cuts: false }, { x: 0, y: 0, turned: false }, null]);
    const ok = accept(cut, "3:3", q.now!, "trimmed", NOW);
    expect(statusOf(ok, narrower())).toMatchObject({ questions: [], total: 6 });
    expect(statusOf(ok, narrower()).done).toHaveLength(2);
    // Changed again: asked again.
    expect(statusOf(ok, model()).questions).toHaveLength(1);
  });
  it("offers a part that no longer fits its cabinet to another that still needs one, and never counts it there by itself", () => {
    const cut = markCut(plan(), 1, true, NOW);
    const deeper = model().map((w) => (w.cab === "A1" && w.name !== "Shelf" ? { ...w, shape: { ...w.shape, s: [1800, 61000, 76000] as Shape["s"] } } : w));
    const s = statusOf(cut, deeper);
    expect(s.done).toEqual([]);
    expect(s.questions.map((q) => [q.part.id, q.fits?.cab, q.fits?.name, q.trim])).toEqual([["1:1", "A2", "Left side", null], ["1:2", "A2", "Right side", null]]);
    const moved = accept(cut, "1:1", s.questions[0].fits!, "moved", NOW);
    expect(statusOf(moved, deeper).done.map((w) => w.tag)).toEqual(["4"]);
    expect(moved.sheets[0].parts[0].was).toEqual({ name: "Left side", cab: "A1", material: "Birch", shape: side, how: "moved" });
    expect(readLog(JSON.parse(JSON.stringify(moved)))).toEqual(moved);
    // Not cut after all: the sheet is as it was laid out, its parts for the cabinet they were for.
    expect(markCut(moved, 1, false, NOW).sheets).toEqual(plan().sheets);
    // The sheet that had A2's sides still stands: one of its parts is now a spare.
    expect(statusOf(moved, deeper).ready.find((r) => r.sheet.no === 2)?.spare.map((p) => p.id)).toEqual(["2:4"]);
  });
  it("does not take a part of another material", () => {
    const cut = markCut(plan(), 1, true, NOW);
    const s = statusOf(cut, model().map((w) => ({ ...w, material: "Laminated" })));
    expect(s.done).toEqual([]);
    expect(s.questions.every((q) => q.fits === null && q.trim === null && q.now !== null)).toBe(true);
  });
  it("names a part whose cabinet is gone", () => {
    const s = statusOf(markCut(plan(), 1, true, NOW), model().filter((w) => w.cab !== "A1" && w.name === "Shelf"));
    expect(s.questions.map((q) => q.now)).toEqual([null, null]);
  });
});

describe("a new plan", () => {
  const nest = (tags: string[]): Nesting => ({ pieces: [{ index: 1, kind: "sheet", stock: "4 x 4", material: "Birch", thickness: 0.018, width: 1.2192, length: 1.2192, placements: tags.map((tag) => ({ tag, name: "Shelf", x: 0, y: 0, dx: 0.7, dy: 0.55 })) }] }) as unknown as Nesting;
  const info = { shapes: new Map([["3", shelf], ["6", shelf]]), cabOf: () => "A1", materialOf: () => "Birch", now: NOW, newId: () => "new", files: new Map([[4, { file: "04.c2d", min: 12.34 }]]) };
  it("keeps the original batch for cut and retained sheets and compares full IDs across copies", () => {
    const old = "abcdef12-3444-4123-8333-abcdef123456";
    const batch = "abcdef12-3444-4123-8333-abcdef123457";
    const cut = markCut(plan(), 1, true, NOW);
    for (const sheet of cut.sheets) sheet.batch = old;
    const l = recordPlan(cut, numberedFrom(nest(["3"]), 3), { ...info, batch }, new Set([2]));
    expect(l.sheets.map((s) => s.batch)).toEqual([old, old, batch]);
    expect(logIn(withLog(null, l))).toEqual(l);
    const other = structuredClone(l);
    other.sheets[0].batch = batch;
    expect(competingMarks(l, other)).toBe(true);
    expect(differences(l, other)).toEqual([`Sheet 1 · here cut (batch ${old}) · other cut (batch ${batch})`]);
    other.sheets[0].batch = "../invalid";
    expect(readLog(other)?.sheets[0].batch).toBeUndefined();
    expect(readLog(other)?.sheets[0].cut).toBeTruthy();
    expect(logIn(withLog(null, plan()))).toEqual(plan());
  });
  it("keeps what is cut, replaces the rest, and never gives a new sheet an old number", () => {
    const cut = markCut(plan(), 1, true, NOW);
    const l = recordPlan(cut, numberedFrom(nest(["3"]), cut.top), info);
    expect(l.sheets.map((s) => [s.no, !!s.cut, s.file, s.min])).toEqual([[1, true, "01.c2d", 20], [4, false, "04.c2d", 12.3]]);
    expect([l.id, l.rev, l.top]).toEqual(["k", 3, 4]);
    expect(() => recordPlan(cut, nest(["3"]), info)).toThrow(/already/);
    // Sheet 4 thrown away uncut: its number is not used again.
    expect(recordPlan(l, numberedFrom(nest(["6"]), l.top), info).sheets.map((s) => s.no)).toEqual([1, 5]);
  });
  it("keeps the uncut sheets it is told to, and starts over when nothing is cut", () => {
    const cut = markCut(plan(), 1, true, NOW);
    expect(recordPlan(cut, numberedFrom(nest(["3"]), 3), info, new Set([2])).sheets.map((s) => s.no)).toEqual([1, 2, 4]);
    expect(recordPlan(plan(), nest(["3"]), info).sheets.map((s) => s.no)).toEqual([1]);
  });
});

describe("the numbers of a layout of what is left", () => {
  const same = (): Nesting => ({ pieces: [{ index: 1, stock: "4 x 4", width: 1.2192, length: 1.2192, placements: [{ tag: "4", x: 0, y: 0, dx: 0.00001, dy: 0.00001 }, { tag: "5", x: 0, y: 0, dx: 0.00001, dy: 0.00001 }] }, { index: 2, stock: "4 x 4", width: 1.2192, length: 1.2192, placements: [{ tag: "3", x: 0, y: 0, dx: 0.00001, dy: 0.00001 }, { tag: "6", x: 0, y: 0, dx: 0.00001, dy: 0.00001 }] }] }) as unknown as Nesting;
  it("are the plan's own while it is that plan and all of it stands, and new ones otherwise", () => {
    const cut = markCut(plan(), 1, true, NOW);
    expect(numberBase(cut, same(), true)).toBe(1);
    // A hole moved: the parts lie where they did, and the file is another.
    expect(numberBase(cut, same(), false)).toBe(3);
    const other = same();
    other.pieces[1].placements[0].x = 0.1;
    expect(numberBase(cut, other, true)).toBe(3);
  });
  it("are new ones when a sheet is another size, though its parts lie where they did", () => {
    const cut = markCut(plan(), 1, true, NOW);
    for (const side of ["width", "length"] as const) {
      const short = same();
      short.pieces[1][side] -= 0.0762;
      expect(numberBase(cut, short, true), side).toBe(3);
    }
  });
});

describe("the record in a project file", () => {
  it("comes back as it was, beside the plugins' stores", () => {
    const l = markBad(markCut(plan(), 1, true, NOW), new Set(["1:2"]), true, NOW);
    const text = withLog('{"version":1,"plugins":{"a":{"k":1}}}', l);
    expect(logIn(text)).toEqual(l);
    expect(JSON.parse(text).plugins).toEqual({ a: { k: 1 } });
    expect(logIn(withLog(null, l))).toEqual(l);
  });
  it("leaves a project with no record exactly as it was", () => {
    expect(withLog('{"version":1,"plugins":{}}', null)).toBe('{"version":1,"plugins":{}}');
    expect(withLog(null, null)).toBe("");
    expect(logIn('{"version":1,"plugins":{}}')).toBe("none");
    expect(logIn(null)).toBe("none");
  });
  it("refuses one that is not whole, rather than cutting by part of it", () => {
    const l = plan() as unknown as Record<string, unknown>;
    const sheets = l.sheets as Record<string, unknown>[];
    for (const bad of [{ ...l, v: 2 }, { ...l, rev: 0 }, { ...l, top: 2 }, { ...l, sheets: [...sheets, sheets[0]] }, { ...l, sheets: [{ ...sheets[0], cut: "yesterday" }] }, { ...l, sheets: [{ ...sheets[0], size: [1, 2] }] }, { ...l, sheets: [{ ...sheets[0], parts: [{ id: "x" }] }] }, { ...l, at: 5 }, null, [], "x"]) expect(readLog(bad)).toBeNull();
    expect(logIn('{"cuts":{"v":1}}')).toBe("unreadable");
    expect(logIn('{"cuts":')).toBe("unreadable");
  });
});
