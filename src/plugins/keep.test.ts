// What the cabinet generator keeps in the document: compact, bounded to the 64 KB a plugin's
// document store holds, and read with suspicion (a .shz can come from anyone).
import { describe, expect, it } from "vitest";
import { BASELINE } from "../../plugins/cabinet-generator/baseline.js";
import { applyPreset, defaults, normalize, plan, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { BUDGET, DRAFT_VERSION, describes, keep, keptFor, keptMetric, liveKeysOf, migrateDraft, pack, prune, stampOf, strangers, unpack, validFrame, type Kept } from "../../plugins/cabinet-generator/keep.js";
import { CABINET_PLUGIN } from "../cam/project";
import { dropOldRecords } from "./oldRecords";
import { DOC_QUOTA, DocStore } from "./store";

const frame = { linear: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], translation: [1.2345678901234, -0.5, 0.1016] as [number, number, number] };

describe("shop hardware on the first cabinet", () => {
  it("uses the ordered 21 inch runner before Project setup and refuses a shorter box", () => {
    const fresh = migrateDraft(null, 0, false).draft;
    const box = applyPreset(fresh, "drawers", false);
    expect(box.runner).toBe(533);
    const made = plan(box, false);
    expect(made.runner?.part).toBe("563H5330B");
    expect(made.parts.flatMap(p => p.bom ?? []).map(b => b.sku)).toEqual(expect.arrayContaining(["T51.1901 L", "T51.1901 R"]));
    expect(made).toEqual(plan(applyPreset(defaults(false), "drawers", false), false));
    expect(plan({ ...box, depth: 20 * 0.0254 }, false).error).toMatch(/533 mm .* runner needs 557 mm/);
    const mixed = applyPreset(fresh, "mixed", false);
    expect(plan({ ...mixed, front: "inset" }, false).error).toMatch(/557 mm.*554 mm/);
    expect(plan({ ...box, drawerThickness: 0.450 * 0.0254 }, false).error).toMatch(/563H/);
    const door = plan(applyPreset(fresh, "base", false), false);
    expect(door.parts.flatMap(p => p.bom ?? []).map(b => b.sku)).toEqual(expect.arrayContaining(["71B3550", "173L8100"]));
  });

  it("keeps Automatic, other saved hardware and the metric starting point", () => {
    for (const draft of [defaults(false), { ...defaults(false), runner: 457 }, defaults(true)]) {
      expect(migrateDraft(draft, DRAFT_VERSION, false).draft).toEqual(normalize({ ...draft }, false));
    }
    expect(migrateDraft(null, 0, true).draft).toEqual(normalize(null, true));
  });
});

describe("kept cabinets", () => {
  it("every preset, in both units, comes back exactly as it went in", () => {
    for (const metric of [false, true]) {
      for (const p of PRESETS) {
        const s = { ...applyPreset(defaults(metric), p.id, metric), name: `${p.name} 7`, width: metric ? 0.583 : 0.5207 };
        expect(unpack(pack(s, metric), metric), `${p.id} ${metric ? "mm" : "in"}`).toEqual(s);
      }
    }
  });

  it("keeps only what differs from the baseline: about a fifth of the whole", () => {
    const s = applyPreset(defaults(false), "drawers", false);
    const packed = pack(s, false);
    // Exactly the settings that differ from the baseline, each with its value: none missing, none extra.
    // (A setting newer than the baseline counts only when it is not its default.)
    const base = BASELINE.in as Record<string, unknown>;
    const filled = normalize({ ...base }, false) as unknown as Record<string, unknown>;
    const differ = Object.fromEntries(Object.entries(s).filter(([k, v]) => base[k] !== v && !(!(k in base) && filled[k] === v)));
    expect(packed.d).toEqual(differ);
    expect(Object.keys(differ).length).toBeGreaterThan(0);
    expect(Object.keys(differ).length).toBeLessThan(Object.keys(s).length / 3);
    expect(JSON.stringify({ ...packed, frame }).length).toBeLessThan(JSON.stringify({ sizes: s, frame }).length / 3);
    // A metric cabinet says so, and is read against the metric baseline.
    // The clearance default is past the baseline now (the baseline keeps the 1/32 in clearance cabinets were made with).
    expect(pack(defaults(true), true)).toEqual({ d: { fit: defaults(true).fit }, m: 1 });
  });

  it("reads a cabinet kept whole by an older version, and nothing from junk", () => {
    const s = applyPreset(defaults(false), "sink", false);
    expect(unpack({ sizes: s, frame }, false)).toEqual(normalize({ ...s }, false));
    for (const junk of [null, undefined, 3, "x", {}, { d: [1, 2] }, { d: null }]) expect(unpack(junk as never, false)).toBeNull();
    // Junk values inside are normalized away, never trusted.
    const odd = unpack({ d: { width: "wide", layout: "rocket", shelves: -4e9 } }, false)!;
    expect(odd.width).toBe(BASELINE.in.width);
    expect(odd.layout).toBe(normalize(null, false).layout);
  });

  it("a cabinet saved before Dado ends loads as stopped, with the clearance it was saved with", () => {
    // Saved as differences from the baseline (no dadoEnd there, and the baseline has none): stopped.
    for (const metric of [false, true]) {
      const old = unpack({ d: { width: metric ? 600 * 0.001 : 24 * 0.0254 }, m: metric ? 1 : undefined }, metric)!;
      expect(old.dadoEnd).toBe("stopped");
      expect(old.fit).toBe(metric ? BASELINE.mm.fit : BASELINE.in.fit);
      // Kept whole by an older version, without the field either.
      const whole = { ...defaults(metric), dadoEnd: undefined } as unknown as Partial<Sizes>;
      expect(unpack({ sizes: whole, frame }, metric)!.dadoEnd).toBe("stopped");
    }
    expect(BASELINE.in.fit).toBeCloseTo(0.008 * 0.0254, 12);
    // A cabinet made now stores its clearance, and reads back as made.
    const now = applyPreset(defaults(false), "base", false);
    expect(pack(now, false).d).toHaveProperty("fit", now.fit);
    expect(unpack(pack(now, false), false)).toEqual(now);
    // Through is kept, and reads back as through.
    const thru = { ...now, dadoEnd: "through" as const };
    expect(pack(thru, false).d).toHaveProperty("dadoEnd", "through");
    expect(unpack(pack(thru, false), false)!.dadoEnd).toBe("through");
  });

  it("the baseline is frozen: the values cabinets are kept against never change", () => {
    expect(Object.isFrozen(BASELINE) && Object.isFrozen(BASELINE.in) && Object.isFrozen(BASELINE.mm)).toBe(true);
    // Any edit to baseline.js changes this checksum; a new default goes in cabinet.js, not here.
    const json = JSON.stringify(BASELINE);
    let h = 0x811c9dc5;
    for (const ch of json) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    expect([json.length, h.toString(16)]).toEqual([2532, "22b309a2"]);
    expect([BASELINE.in.width, BASELINE.in.thickness, BASELINE.mm.depth, BASELINE.mm.backThickness]).toEqual([24 * 0.0254, (23 / 32) * 0.0254, 0.56, 0.006]);
  });
});

describe("the remembered draft moves to the new clearance once", () => {
  it("an unstamped draft at the old 0.008 in (0.2 mm) takes the new default, and is stamped", () => {
    const inch = migrateDraft({ fit: BASELINE.in.fit, width: 0.6 }, 0, false);
    expect(inch.changed).toBe(true);
    expect(inch.draft.fit).toBe(defaults(false).fit);
    expect(inch.draft.width).toBe(0.6);
    expect(inch.version).toBe(DRAFT_VERSION);
    const mm = migrateDraft({ fit: 0.0002, width: 0.6 }, 0, true);
    expect(mm.changed).toBe(true);
    expect(mm.draft.fit).toBe(defaults(true).fit);
  });

  it("a draft that is stamped, or whose clearance is something else, is left as it is", () => {
    // Stamped: the user's own choice (even the old value) stays.
    const stamped = migrateDraft({ fit: BASELINE.in.fit }, DRAFT_VERSION, false);
    expect(stamped.changed).toBe(false);
    expect(stamped.draft.fit).toBe(BASELINE.in.fit);
    // Not the old default: kept, and stamped so it is not looked at again.
    const other = migrateDraft({ fit: 0.00015 }, 0, false);
    expect(other.changed).toBe(false);
    expect(other.draft.fit).toBe(0.00015);
    expect(other.version).toBe(DRAFT_VERSION);
    // No draft: the new defaults, stamped.
    const none = migrateDraft(null, 0, false);
    expect(none.changed).toBe(false);
    expect(none.draft.fit).toBe(defaults(false).fit);
    expect(none.version).toBe(DRAFT_VERSION);
    // A draft kept without a clearance at all takes the default it is read with.
    expect(migrateDraft({ width: 0.6 }, 0, false).draft.fit).toBe(defaults(false).fit);
  });

  it("the migration never touches a cabinet already made (its settings are against the frozen baseline)", () => {
    const made = unpack({ d: { width: 0.6 } }, false)!;
    expect(made.fit).toBe(BASELINE.in.fit);
  });
});

describe("frames read from a document", () => {
  it("takes a real frame (copied, not shared) and refuses anything else", () => {
    const f = validFrame(frame)!;
    expect(f).toEqual(frame);
    expect(f.linear[0]).not.toBe(frame.linear[0]);
    for (const bad of [
      null,
      "frame",
      { linear: [[1, 0, 0], [0, 1, 0]], translation: [0, 0, 0] },
      { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0] },
      { linear: [[1, 0, 0], [0, 1, 0], [0, 0, Number.NaN]], translation: [0, 0, 0] },
      { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, Infinity, 0] },
      { linear: [[1, 0, 0], [0, 1, 0], [0, 0, "1"]], translation: [0, 0, 0] },
      // Flat: no inverse.
      { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 0]], translation: [0, 0, 0] },
    ])
      expect(validFrame(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("the document store stays under its quota", () => {
  it("drops the oldest entries no longer in the model first, never a live one", () => {
    const all: Record<string, string> = { n1: "a".repeat(100), n2: "b".repeat(100), n3: "c".repeat(100), n4: "d".repeat(100) };
    prune(all, new Set(["n1", "n4"]), 250);
    expect(Object.keys(all)).toEqual(["n1", "n4"]);
    // Under budget: nothing goes.
    const small: Record<string, string> = { n1: "a", n2: "b" };
    expect(Object.keys(prune(small, new Set(), 1000))).toEqual(["n1", "n2"]);
    // Live entries over budget stay (the caller hears the store refuse, and warns).
    const live: Record<string, string> = { n1: "a".repeat(500) };
    expect(Object.keys(prune(live, new Set(["n1"]), 10))).toEqual(["n1"]);
  });

  it("a kitchen of 60 cabinets and its edit history fits, with the base frames, in 64 KB", () => {
    const all: Record<string, unknown> = {};
    const live = new Set<string>();
    let id = 1;
    // 60 cabinets, each edited 10 times (every edit is a new instance; the old ones stay for Undo).
    for (let c = 0; c < 60; c++) {
      for (let e = 0; e < 10; e++) {
        const s = { ...applyPreset(defaults(false), PRESETS[c % PRESETS.length].id, false), name: `Cabinet ${c + 1}`, width: (12 + e + (c % 7) * 3) * 0.0254 };
        all[`n${id}`] = { ...pack(s, false), frame: { ...frame, translation: [c * 0.6, 0, 0] } };
        if (e === 9) live.add(`n${id}`);
        id++;
        prune(all, live, BUDGET.cabinets);
      }
    }
    expect(JSON.stringify(all).length).toBeLessThanOrEqual(BUDGET.cabinets);
    for (const k of live) expect(all[k], k).toBeDefined();
    expect(BUDGET.cabinets + BUDGET.bases).toBeLessThan(DOC_QUOTA);
  });
});

describe("each entry is tied to the parts it was made with", () => {
  const ids = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i);
  const sized = (width: number, p: number): Kept => ({ ...pack({ ...defaults(false), width: width * 0.0254 }, false), frame, ...stampOf(ids(p, 7)) });

  it("keeps the parts as a run (or every id when they are not one)", () => {
    expect(stampOf([9, 10, 11, 12, 13, 14, 15])).toEqual({ p: 9, n: 7 });
    expect(stampOf([15, 9, 11, 10, 12, 13, 14])).toEqual({ p: 9, n: 7 });
    expect(stampOf([9, 4294967297, 4294967298])).toEqual({ p: 9, k: [9, 4294967297, 4294967298] });
    expect(stampOf([])).toEqual({});
    expect(strangers({ p: 9, n: 7 }, [9, 12, 15, 16, 40])).toEqual([16, 40]);
    expect(strangers({ p: 9, k: [9, 30] }, [9, 30, 31])).toEqual([31]);
    // An entry from an older file says nothing about its parts: nothing is a stranger, and it describes any instance.
    expect(strangers({}, [1, 2])).toEqual([]);
    expect(describes({ d: {} } as Kept, [])).toBe(true);
  });

  it("an edit made inside an open cabinet, undone: the earlier entry is read, and the later again on Redo", () => {
    const all: Record<string, Kept> = {};
    keep(all, 17, sized(24, 18));
    // Rebuilt in place: the same instance, new parts. The 24 in entry moves aside, for Undo.
    keep(all, 17, sized(30, 41));
    expect(Object.keys(all)).toEqual(["n17/18", "n17"]);
    // Now (parts 41..47): 30 wide.
    expect(unpack(keptFor(all, 17, ids(41, 7))!.kept, false)!.width).toBeCloseTo(30 * 0.0254, 12);
    // Undone (parts 18..24 back): 24 wide, from the entry moved aside.
    const undone = keptFor(all, 17, ids(18, 7))!;
    expect(undone.key).toBe("n17/18");
    expect(unpack(undone.kept, false)!.width).toBeCloseTo(24 * 0.0254, 12);
    // A part deleted by hand does not make it a stranger.
    expect(keptFor(all, 17, ids(42, 6))!.key).toBe("n17");
    // Rebuilt again with the same parts (no change of parts): no history entry.
    keep(all, 17, sized(30, 41));
    expect(Object.keys(all)).toEqual(["n17/18", "n17"]);
  });

  it("an id handed out again after an Undo, to a part of another cabinet, is not taken for a cabinet", () => {
    const all: Record<string, Kept> = {};
    keep(all, 17, sized(24, 18));
    // Node 17 is now "Back rail A" of another cabinet: it has no parts of its own.
    expect(keptFor(all, 17, [])).toBeNull();
    // Or a group holding other things.
    expect(keptFor(all, 17, [90, 91])).toBeNull();
    // An entry from an older file is taken as it was.
    expect(keptFor<Kept>({ n17: { d: {} } }, 17, [])).not.toBeNull();
  });

  it("the entries kept for the model now are never pruned: every node's, and each earlier entry that describes its parts", () => {
    const all: Record<string, Kept> = {};
    keep(all, 17, sized(24, 18));
    keep(all, 17, sized(30, 41));
    keep(all, 60, sized(18, 61));
    const nodes = [{ id: 17, parent: null }, ...ids(18, 7).map((id) => ({ id, parent: 17 }))];
    const live = liveKeysOf(all as Record<string, unknown>, nodes);
    expect([...live].filter((k) => k in all).sort()).toEqual(["n17", "n17/18"]);
    // With the later parts in the model instead, the earlier entry is not live.
    const later = liveKeysOf(all as Record<string, unknown>, [{ id: 17, parent: null }, ...ids(41, 7).map((id) => ({ id, parent: 17 }))]);
    expect(later.has("n17/18")).toBe(false);
  });

  it("prune drops the oldest first, an earlier state of a cabinet edited in place like a cabinet replaced (Undo needs the newest)", () => {
    const all: Record<string, string> = { n1: "a".repeat(100), "n2/5": "b".repeat(100), n3: "c".repeat(100), "n2/9": "d".repeat(100), n2: "e".repeat(100) };
    prune(all, new Set(["n2"]), 330);
    expect(Object.keys(all)).toEqual(["n3", "n2/9", "n2"]);
  });

  // Found on 2026-12-12 in a saved kitchen of 9 base frames with their store near its budget: a new sleeper spacing for any of the 5
  // made first, then Undo, and the frame was no longer one of ours. Its entry was the oldest made, so it was the first dropped.
  it("what was just replaced is kept over what left the model before it, whenever each was made", () => {
    const x = (c: string) => c.repeat(100);
    // n1 was made first and has been in the model since; n2 and n3 were replaced long ago.
    const all: Record<string, string> = { n1: x("a"), n2: x("b"), n3: x("c"), n4: x("d") };
    prune(all, new Set(["n4"]), 230, ["n1"]);
    expect(Object.keys(all)).toEqual(["n1", "n4"]);
  });

  it("with nothing said of what was replaced, an entry live at the last write still outlasts those already gone", () => {
    const x = (c: string) => c.repeat(100);
    const all: Record<string, string> = { n1: x("a"), n2: x("b"), n3: x("c"), n4: x("d") };
    // A write while n1 and n4 are in the model, then n1 is deleted and n5 is made.
    prune(all, new Set(["n1", "n4"]), 1000);
    expect(Object.keys(all)).toEqual(["n2", "n3", "n1", "n4"]);
    all.n5 = x("e");
    prune(all, new Set(["n4", "n5"]), 340);
    expect(Object.keys(all)).toEqual(["n1", "n4", "n5"]);
  });

  it("every frame of a kitchen can be changed and undone in turn, its store at its budget", () => {
    const entry = (k: number) => ({ sizes: { height: k }, frame: { ...frame }, length: 24, depth: 23.25, fit: "0,48,1200,1162", p: k * 10, n: 5 });
    const all: Record<string, unknown> = {};
    const budget = 18 * (JSON.stringify(entry(1)).length + 6);
    for (let k = 1; k <= 18; k++) all[`n${k}`] = entry(k);
    // Frames 1 to 9 stand in the model, made first; 10 to 18 were replaced since.
    const standing = Array.from({ length: 9 }, (_, i) => i + 1);
    for (const changed of standing) {
      const next = 100 + changed;
      all[`n${next}`] = entry(next);
      prune(all, new Set([...standing.filter((k) => k !== changed), next].map((k) => `n${k}`)), budget, [`n${changed}`]);
      // Undo: the frame is in the model again, and its entry is there for it.
      for (const k of standing) expect(all[`n${k}`], `frame ${k} after ${changed} was changed and undone`).toBeDefined();
      expect(JSON.stringify(all).length).toBeLessThanOrEqual(budget);
    }
  });

  it("a kitchen of 60 cabinets, each edited 10 times in place and replaced, fits, and every entry the model needs stays", () => {
    const all: Record<string, Kept> = {};
    let id = 1;
    /** Each cabinet's instance now, and its parts now. */
    const now = new Map<number, number>();
    for (let c = 0; c < 60; c++) {
      let inst = id++;
      for (let e = 0; e < 10; e++) {
        const s = { ...applyPreset(defaults(false), PRESETS[c % PRESETS.length].id, false), name: `Cabinet ${c + 1}`, width: (12 + e + (c % 7) * 3) * 0.0254 };
        // Every other edit made inside the open cabinet (same instance, new parts: the odd ones), the rest from outside (a new instance).
        if (e > 0 && e % 2 === 0) inst = id++;
        const p = id;
        id += 30;
        keep(all, inst, { ...pack(s, false), frame: { ...frame, translation: [c * 0.6, 0, 0] }, ...stampOf(ids(p, 30)) });
        now.set(c, inst);
        const nodes = [...now.values()].flatMap((i) => [{ id: i, parent: null }, ...ids(all[`n${i}`].p!, 30).map((k) => ({ id: k, parent: i }))]);
        prune(all, liveKeysOf(all as Record<string, unknown>, nodes), BUDGET.cabinets);
      }
    }
    expect(JSON.stringify(all).length).toBeLessThanOrEqual(BUDGET.cabinets);
    for (const inst of now.values()) expect(keptFor(all, inst, ids(all[`n${inst}`].p!, 30)), `n${inst}`).not.toBeNull();
    // The newest earlier state is kept (the next Undo needs it), the oldest are gone.
    const last = now.get(59)!;
    expect(Object.keys(all).some((k) => k.startsWith(`n${last}/`))).toBe(true);
    expect(Object.keys(all).some((k) => k.startsWith(`n${now.get(0)}/`))).toBe(false);
  });

  it("a cabinet is planned in its own units: the flag it was kept with, not the document's now", () => {
    expect(keptMetric(pack(defaults(false), false), true)).toBe(false);
    expect(keptMetric(pack(defaults(true), true), false)).toBe(true);
    // Kept whole by an older version: the document's.
    expect(keptMetric({ sizes: defaults(true) }, true)).toBe(true);
    expect(keptMetric({ sizes: defaults(true) }, false)).toBe(false);
  });
});

// The ids are the ones a real kitchen file had: V15, opened, its cabinets changed, saved, opened and changed again.
describe("a document just opened keeps only the records of what is in it", () => {
  const run = (p: number, n: number) => Array.from({ length: n }, (_, i) => p + i);
  const node = (id: number, parent: number | null = null) => ({ id, parent });
  const cabinet = (name: string, kids: number[]): Kept => ({ ...pack({ ...defaults(false), name }, false), frame, ...stampOf(kids) });
  const open = (records: Record<string, Record<string, unknown>>, nodes: { id: number; parent: number | null }[]) => {
    const doc = new DocStore();
    for (const [k, v] of Object.entries(records)) doc.set(CABINET_PLUGIN, k, v);
    dropOldRecords(doc, nodes);
    return doc;
  };

  it("a base frame that was given a dead cabinet's id is a base frame, not that cabinet", () => {
    // M1 was replaced (its parts 650..673 went with it); the file was saved and opened, and the next frame got its id and five of theirs.
    const cabinets = { n674: cabinet("M1", run(650, 24)), n900: cabinet("M1", run(901, 24)) };
    const bases = { n674: { sizes: {}, ...stampOf(run(669, 5)) } };
    const nodes = [node(674), ...run(669, 5).map((id) => node(id, 674)), node(900), ...run(901, 24).map((id) => node(id, 900))];
    // Without the clean-up the frame reads as M1.
    expect(keptFor<Kept>(cabinets, 674, run(669, 5))).not.toBeNull();
    const doc = open({ cabinets, bases }, nodes);
    expect(Object.keys(doc.get(CABINET_PLUGIN, "cabinets") as object)).toEqual(["n900"]);
    expect(doc.get(CABINET_PLUGIN, "bases")).toEqual(bases);
  });

  it("the same whichever record is read first, and for a cabinet that was given a dead frame's id", () => {
    const real = { n30: cabinet("C1", run(31, 24)) }, dead = { n30: { sizes: {}, ...stampOf(run(40, 60)) } };
    const nodes = [node(30), ...run(31, 24).map((id) => node(id, 30))];
    for (const records of [{ cabinets: real, bases: dead }, { bases: dead, cabinets: real }]) {
      const doc = open(records, nodes);
      expect(doc.get(CABINET_PLUGIN, "cabinets")).toEqual(real);
      expect(doc.get(CABINET_PLUGIN, "bases")).toEqual({});
    }
  });

  it("drops what left the model and the ids now held by a part, and keeps a cabinet saved after an Undo as it stands", () => {
    const all: Record<string, Kept> = { n5: cabinet("gone", run(6, 4)), n50: cabinet("a part now", run(51, 4)) };
    keep(all, 17, cabinet("before", run(18, 4)));
    keep(all, 17, cabinet("undone", run(41, 4)));
    const nodes = [node(17), ...run(18, 4).map((id) => node(id, 17)), node(50, 17)];
    const doc = open({ cabinets: all }, nodes);
    const left = doc.get(CABINET_PLUGIN, "cabinets") as Record<string, Kept>;
    expect(Object.keys(left)).toEqual(["n17"]);
    expect(unpack(left.n17, false)!.name).toBe("before");
  });

  it("changes nothing in a file with nothing old in it: older cabinets with no parts listed, parts taken out by hand, keys it does not know", () => {
    const cabinets = { n1: { d: { name: "old file" } }, n2: cabinet("a door taken out", run(10, 8)), later: { any: 1 } };
    const nodes = [node(1), node(3, 1), node(2), ...run(11, 7).map((id) => node(id, 2))];
    const doc = new DocStore();
    doc.set(CABINET_PLUGIN, "cabinets", cabinets);
    doc.set(CABINET_PLUGIN, "project", { v: 1 });
    doc.set("another.plugin", "cabinets", { n99: { x: 1 } });
    const was = doc.json();
    dropOldRecords(doc, nodes);
    expect(doc.json()).toBe(was);
  });
});
