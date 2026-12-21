// The cut record of the open project, and the layout of what is left. App.tsx gives it the whole
// job's nesting and the kernel; it gives back the record compared with the model as it is, and,
// when asked for, a second nesting of only what is still to cut. The whole job's nesting is never
// changed by it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KernelClient } from "../kernel/client";
import type { CutList, DocState, Item, Nesting } from "../kernel/types";
import { assemblyIndex } from "../lib/assembly";
import { friendlyError } from "../lib/names";
import type { NestStamp } from "../nesting/exportGuard";
import { sameStamp } from "../nesting/exportGuard";
import { measureNest } from "../nesting/measure";
import { competingMarks } from "./compare";
import { keepLog, keptLog, keptLogs, type Kept } from "./mirror";
import { itemKey } from "./nestLeft";
import { anyCut, logIn, numberedFrom, recordPlan, withLog, type CutLog, type PlanInfo } from "./record";
import { shapesOf, unturned, unit } from "./shape";
import { statusOf, type Status, type Want } from "./status";

/** Records a layout once its files are saved, and gives back the record. `plan` is the record it
 * would write, without writing it: what an export prints its labels from. */
export type Track = ((files?: SavedSheets, batch?: string, run?: PlanInfo["run"]) => CutLog) & {
  plan: (files?: SavedSheets, batch?: string, run?: PlanInfo["run"]) => CutLog;
};

/** What the Nesting section lays out: the whole job, everything not cut, or only what no good sheet has. */
export type Layout = "job" | "left" | "recuts";

/** A sheet's saved file and its minutes, by the sheet's number. */
export type SavedSheets = ReadonlyMap<number, { file: string; min?: number }>;

export interface CutsInput {
  kernel: { readonly current: KernelClient | null };
  queue: { readonly current: Promise<unknown> };
  /** The whole job's nesting when it is of the model as it is, else null. */
  whole: Nesting | null;
  visibleOnly: boolean;
  /** Progress or Nesting is on screen. */
  shown: boolean;
  state: () => DocState | undefined;
  stamp: () => NestStamp | null;
  docName: () => string | null;
  say: (m: { text: string; error: boolean; actions?: { label: string; run: () => void }[] }) => void;
}

const asGraph = (s: DocState) => s.graph;

/** Reuse the same model and full cut list for the optional production board. */
export interface BenchSource {
  current?: { n:Nesting; info:Omit<PlanInfo,"now"|"newId"|"files"> };
  graph: DocState["graph"];
  list: CutList;
  wants: Want[];
  unplaced: Nesting["unplaced"];
  stocks: Nesting["library"]["stocks"];
}

/** Every part of a nesting as the model has it: shape, cabinet, material. */
export async function partsOf(k: KernelClient, s: DocState, n: Nesting): Promise<{ source: BenchSource; wants: Want[]; info: Omit<PlanInfo, "now" | "newId" | "files"> }> {
  const list: CutList = await k.cutList({ rounding: "sixteenth", visible_only: false });
  const material = new Map(list.rows.flatMap((r) => r.occurrences.map((o) => [itemKey(o.item), r.material] as const)));
  const measured = await measureNest(k, asGraph(s).objects, unturned(n));
  const shapes = shapesOf(n, measured);
  const owner = assemblyIndex(asGraph(s));
  const cabOf = (q: { item: Item }) => owner(q.item)?.name ?? null;
  const materialOf = (q: { item: Item }) => material.get(itemKey(q.item)) ?? null;
  const wants = n.pieces.flatMap((p) => p.placements).map((q): Want => ({
    item: q.item,
    ...(q.strip ? { strip: q.strip.n } : {}),
    tag: q.tag,
    name: q.strip ? `${q.name}, strip ${q.strip.n} of ${q.strip.of}` : q.name,
    cab: cabOf(q),
    material: materialOf(q),
    shape: shapes.get(q.tag)!,
  }));
  const info = { shapes, cabOf, materialOf };
  return { source: { graph: s.graph, list, wants, unplaced: n.unplaced, stocks: n.library.stocks, current: { n, info } }, wants, info };
}

/** The numbers a layout of what is left starts after: those of the plan it already is (`stands`:
 * every sheet of it can still be cut as saved), else every number used. A sheet of another size is
 * another file, wherever its parts lie: a file is measured from the near edge, a layout from the far one. */
export function numberBase(log: CutLog, n: Nesting, stands: boolean): number {
  const uncut = log.sheets.filter((s) => !s.cut);
  if (!stands || !uncut.length || uncut.length !== n.pieces.length) return log.top;
  const base = uncut[0].no - 1;
  const same = n.pieces.every((p, i) => {
    const s = uncut[i];
    return s.no === base + p.index && s.stock === p.stock && s.size[1] === unit(p.width) && s.size[2] === unit(p.length) && s.parts.length === p.placements.length && s.parts.every((a, j) => {
      const q = p.placements[j];
      return a.tag === q.tag && [q.x, q.y, q.dx, q.dy].every((v, c) => unit(v) === a.at[c]);
    });
  });
  return same ? base : log.top;
}

export function useCuts(i: CutsInput) {
  const now = useRef(i);
  now.current = i;
  const [log, setLogState] = useState<CutLog | null>(null);
  // Only a bench annotation can change without invalidating the pending layout.
  const [plan, setPlan] = useState<CutLog | null>(null);
  const logRef = useRef<CutLog | null>(null);
  const [savedRev, setSavedRev] = useState(0);
  const savedRef = useRef(0);
  /** A record in the file that could not be read: put back as it was when the project is saved. */
  const unread = useRef<unknown>(undefined);
  const back = useRef<CutLog[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [competing, setCompeting] = useState<CutLog | null>(null);
  const [offers, setOffers] = useState<Kept[]>([]);

  const [layout, setLayoutState] = useState<Layout>("job");
  const layoutRef = useRef<Layout>("job");
  const [parts, setParts] = useState<{ of: Nesting; source: BenchSource; wants: Want[]; stock: Map<string, number>; unplaced: number } | null>(null);
  const [left, setLeft] = useState<Nesting | null>(null);
  /** As App's nestNow: read at the moment of a click. */
  const leftNow = useRef<{ nesting: Nesting | null; pending: boolean; failed: boolean }>({ nesting: null, pending: false, failed: false });
  const leftStamps = useRef(new WeakMap<Nesting, NestStamp>());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const put = useCallback((l: CutLog | null) => {
    const old = logRef.current;
    logRef.current = l;
    setLogState(l);
    if (old && l && old.bench !== l.bench && old.id === l.id && old.top === l.top &&
        old.sheets === l.sheets && old.first === l.first) return;
    // A layout of what was left a moment ago is not saved from.
    if (layoutRef.current !== "job") leftNow.current.pending = true;
    setPlan(l);
  }, []);

  /** A change to the record: kept in this browser at once. */
  const change = useCallback((f: (l: CutLog) => CutLog) => {
    const was = logRef.current;
    if (!was) return;
    const l = f(was);
    back.current = [...back.current.slice(-49), was];
    setCanUndo(true);
    put(l);
    void keepLog({ name: now.current.docName(), log: l });
  }, [put]);

  const undo = useCallback(() => {
    const was = back.current.pop();
    const is = logRef.current;
    if (!was || !is) return;
    setCanUndo(back.current.length > 0);
    const l = { ...was, rev: is.rev + 1, at: new Date().toISOString() };
    put(l);
    void keepLog({ name: now.current.docName(), log: l });
  }, [put]);

  const setLayout = useCallback((l: Layout) => {
    layoutRef.current = l;
    leftNow.current = { nesting: null, pending: l !== "job", failed: false };
    setLeft(null);
    setLayoutState(l);
  }, []);

  const start = useCallback((l: CutLog | null, saved: number) => {
    back.current = [];
    setCanUndo(false);
    savedRef.current = saved;
    setSavedRev(saved);
    setCompeting(null);
    setParts(null);
    setProblem(null);
    setLayout("job");
    put(l);
  }, [put, setLayout]);

  /** A document was opened (`data`: its plugin-data.json) or made. */
  const opened = useCallback((data: string | null) => {
    unread.current = undefined;
    const found = logIn(data);
    if (found === "unreadable") {
      try {
        unread.current = (JSON.parse(data!) as { cuts?: unknown }).cuts;
      } catch {
        /* nothing to put back */
      }
      now.current.say({ text: "This project's record of what is cut could not be read: it may be from a newer Sawpeoko. Nothing is marked as cut. It stays in the file.", error: true });
    }
    const l = typeof found === "string" ? null : found;
    start(l, l?.rev ?? 0);
    if (l) void keptLog(l.id).then((k) => {
      if (logRef.current !== l) return;
      // A higher counter alone cannot settle independently edited copies.
      if (k && k.log.rev <= l.rev && competingMarks(l, k.log)) {
        setCompeting(k.log);
        now.current.say({ text: "Cut records differ. Compare the marks in Cut list > Progress before continuing.", error: true });
        return;
      }
      if (!k || k.log.rev <= l.rev) return void (k?.log.rev === l.rev || keepLog({ name: now.current.docName(), log: l }));
      // Keep the existing recovery choice for a higher device revision, including an undo.
      if (competingMarks(k.log, l)) setCompeting(k.log);
      const n = k.log.sheets.filter((s) => s.cut).length - l.sheets.filter((s) => s.cut).length;
      now.current.say({
        text: `This device has a higher cut revision${n > 0 ? `: ${n} more ${n === 1 ? "sheet" : "sheets"} cut` : ""}. Use the device’s record?`,
        error: true,
        actions: [
          { label: "Use device marks", run: () => logRef.current === l && (setCompeting(null), put(k.log), now.current.say({ text: "Using this device’s marks. Save the project to keep it in the file.", error: false })) },
          { label: "Keep the file's", run: () => logRef.current === l && (setCompeting(null), change(() => ({ ...l, rev: k.log.rev + 1 }))) },
        ],
      });
    });
  }, [start, put, change]);

  /** Records in this browser, for a project that has none (a crash before its first save). */
  useEffect(() => {
    if (!i.shown || log) return setOffers([]);
    let stale = false;
    void keptLogs().then((all) => !stale && setOffers(all.filter((k) => anyCut(k.log)).slice(0, 5)));
    return () => {
      stale = true;
    };
  }, [i.shown, log]);
  const bringBack = useCallback((k: Kept) => {
    if (logRef.current) return;
    unread.current = undefined;
    put(k.log);
  }, [put]);

  // ---- the record against the model ----------------------------------------------------------

  const has = !!log;
  /** Every part of the model, drawn or not, beside layout `n`: a hidden cabinet is still to be cut.
   * Null while the kernel or the model is not loaded. */
  const modelParts = useCallback(async (n: Nesting) => {
    const { kernel, state, visibleOnly } = now.current;
    const k = kernel.current;
    const s = state();
    if (!k || !s) return null;
    const all = visibleOnly ? await k.nest({ visible_only: false }) : n;
    const { wants, source } = await partsOf(k, s, all);
    return { of: n, source, wants, stock: new Map(all.library.stocks.map((x) => [x.name, unit(x.thickness)])), unplaced: all.unplaced.length };
  }, []);
  useEffect(() => {
    const n = i.whole;
    if (!has || !i.shown || !n) return;
    let stale = false;
    setBusy(true);
    void (async () => {
      const { queue, stamp } = now.current;
      await queue.current;
      const at = stamp();
      if (stale) return;
      const got = await modelParts(n);
      if (!got || stale || !sameStamp(at, stamp())) return;
      setParts(got);
      setProblem(null);
    })()
      .catch((e) => !stale && setProblem(`What is left could not be worked out: ${friendlyError(e instanceof Error ? e.message : String(e))}`))
      .finally(() => !stale && setBusy(false));
    return () => {
      stale = true;
    };
  }, [has, i.shown, i.whole, modelParts]);

  const fresh = !!parts && parts.of === i.whole;
  const status: Status | null = useMemo(() => (plan && parts && fresh ? statusOf(plan, parts.wants, parts.stock) : null), [plan, parts, fresh]);

  // ---- the layout of what is left --------------------------------------------------------------

  const wanted = useMemo(() => {
    if (layout === "job" || !status) return null;
    const items = new Map<string, Item>();
    for (const l of status.left) if (layout === "left" || l.sheet === null) items.set(itemKey(l.want.item), l.want.item);
    return [...items.values()];
  }, [layout, status]);
  const [leftBusy, setLeftBusy] = useState(false);
  const [leftProblem, setLeftProblem] = useState<string | null>(null);
  useEffect(() => {
    if (layout === "job") return;
    leftNow.current.pending = true;
    if (!wanted || !plan) return;
    if (!wanted.length) {
      leftNow.current = { nesting: null, pending: false, failed: false };
      setLeft(null);
      setLeftProblem(null);
      return;
    }
    let stale = false;
    setLeftBusy(true);
    void (async () => {
      await now.current.queue.current;
      const at = now.current.stamp();
      const raw = await now.current.kernel.current!.nestLeft({}, wanted);
      if (stale) return;
      const n = numberedFrom(raw, numberBase(plan, raw, !status?.stale.length));
      if (at) leftStamps.current.set(n, at);
      leftNow.current = { nesting: n, pending: false, failed: false };
      setLeft(n);
      setLeftProblem(null);
      setLeftBusy(false);
    })().catch((e) => {
      if (stale) return;
      leftNow.current = { ...leftNow.current, pending: false, failed: true };
      setLeftBusy(false);
      setLeftProblem(`What is left could not be laid out: ${friendlyError(e instanceof Error ? e.message : String(e))}`);
    });
    return () => {
      stale = true;
    };
  }, [layout, wanted, plan, status]);

  // ---- recording a plan -------------------------------------------------------------------------

  const statusRef = useRef(status);
  statusRef.current = status;
  // The model's parts, while they are of the layout on screen: what `statusFor` compares a record with.
  const partsRef = useRef(parts);
  partsRef.current = fresh ? parts : null;
  /** What is left of `l` against the model's parts, as Progress would show it once `l` is the
   * record: the parts Progress has for the layout on screen, else read now beside layout `n` (a
   * first export, or Progress folded). Null while the kernel or the model is not loaded. */
  const statusFor = useCallback(async (l: CutLog, n: Nesting): Promise<Status | null> => {
    let p = partsRef.current;
    if (!p) {
      await now.current.queue.current;
      p = await modelParts(n);
    }
    return p ? statusOf(l, p.wants, p.stock) : null;
  }, [modelParts]);
  /**
   * Read this layout's parts before its files are saved; the result records it once they are.
   * Throws when the record could not hold it, so a file is never saved that is not tracked.
   */
  const prepare = useCallback(async (n: Nesting): Promise<Track> => {
    const { kernel, state } = now.current;
    const k = kernel.current;
    const s = state();
    if (!k || !s) throw new Error("the kernel is not loaded");
    const { info, source } = await partsOf(k, s, n);
    const { assignIds } = await import("./tickets").catch(() => { throw new Error("Shop IDs could not load. Try again."); });
    const owner = assemblyIndex(s.graph);
    const { stampParts } = await import("./pilot").catch(() => { throw new Error("Part checks could not load. Try again."); });
    info.assign = (sheets, previous) => {
      assignIds(sheets, previous, n, owner);
      stampParts(sheets, n, source.list);
    };
    const of = layoutRef.current;
    const was = logRef.current;
    const st = statusRef.current;
    if (of === "recuts" && !st) throw new Error("what is left is still being worked out");
    const keep = new Set(of === "recuts" ? st!.ready.map((r) => r.sheet.no) : []);
    const make = (files?: SavedSheets, batch?: string, run?: PlanInfo["run"]) => recordPlan(was, n, { ...info, files, batch, run, now: new Date(), newId: () => crypto.randomUUID() }, keep);
    make();
    const track = (files?: SavedSheets, batch?: string, run?: PlanInfo["run"]): CutLog => {
      // A sheet marked while the files were on their way is in one of them too.
      if (logRef.current !== was) throw new Error("the files are written, but something was marked in Progress while they were. Save them again");
      const l = make(files, batch, run);
      back.current = [];
      setCanUndo(false);
      unread.current = undefined;
      put(l);
      void keepLog({ name: now.current.docName(), log: l });
      return l;
    };
    return Object.assign(track, { plan: make });
  }, [put]);

  // ---- in the project file --------------------------------------------------------------------------

  /** plugin-data.json with the record in it, and what to call once that file is written. */
  const toFile = useCallback((plugins: string | null): { text: string; saved: () => boolean } => {
    const l = logRef.current;
    const text = !l && unread.current !== undefined ? JSON.stringify({ ...(plugins ? (JSON.parse(plugins) as object) : { version: 1, plugins: {} }), cuts: unread.current }) : withLog(plugins, l);
    return {
      text,
      saved: () => {
        savedRef.current = l?.rev ?? 0;
        setSavedRev(savedRef.current);
        return (logRef.current?.rev ?? 0) === savedRef.current;
      },
    };
  }, []);

  return {
    log,
    status,
    benchSource: fresh ? parts?.source : undefined,
    unplaced: parts?.unplaced ?? 0,
    busy: busy || (has && !!i.whole && !fresh),
    problem,
    change,
    undo: canUndo ? undo : null,
    offers,
    competing,
    // Only after reviewing differences. A newer device record keeps its existing recovery prompt.
    keepOpened: (opened: CutLog, device: CutLog) => {
      if (logRef.current !== opened || device !== competing || device.rev > opened.rev) return;
      setCompeting(null);
      void keepLog({ name: now.current.docName(), log: opened });
    },
    bringBack,
    layout,
    layoutRef,
    setLayout,
    left,
    leftNow,
    leftStamps,
    leftBusy: leftBusy || (layout !== "job" && !wanted),
    leftProblem,
    /** Nothing to lay out: everything is cut, or (recuts) on a sheet that stands. */
    nothing: layout !== "job" && !!wanted && !wanted.length,
    prepare,
    statusFor,
    opened,
    toFile,
    dirty: (log?.rev ?? 0) !== savedRev,
    dirtyNow: () => (logRef.current?.rev ?? 0) !== savedRef.current,
  };
}
export type Cuts = ReturnType<typeof useCuts>;
