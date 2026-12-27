// A router sheet as a Carbide Create project with its toolpaths already set: the same shapes as
// the sheet's DXF (read back from the DXF text that passed the last check, so the two cannot
// differ), and for every cut layer the toolpath, bit, depth and speeds its job sheet gives. The
// person reviews it in Carbide Create and cuts; nothing is left to set up there.
//
// Each layer's toolpath:
// - DRILL_ (holes): a Pocket with an end mill smaller than the hole; a Drilling toolpath only when
//   the bit is the hole's own size;
// - POCKET_ (dados, grooves) and NOTCH_THRU: a Pocket, to the depth in the name, or through;
// - SCORE_: a Contour, Outside / Right, to the score's depth;
// - CUTOUT_THRU (openings): a Contour, Inside / Left, through;
// - PROFILE_THRU (outlines): a Cutout through the sheet, last. On a sheet finished on the saw it is
//   written switched off (the score marks the parts, the saw frees them), and left out when it
//   could not be set up safely. Otherwise it is on. Parts held by tabs get them (sheetTabs.ts), and
//   their outline is a Contour, Outside / Right, through: a Cutout may go round twice and wider, into
//   the next part (docs/research/holding-tabs-sources.md). Parts held by a skin are refused,
//   because the file would need its thickness, which Sawhorse does not have.
// A through cut goes the check's "cut through by" past the sheet (src/c2d/options.ts).
//
// Fails closed. A sheet Sawhorse cannot set up completely is refused with the reasons: a layer
// with no bit, a bit that does not fit, feeds that could not be worked out or carry a "stop", cuts
// in the other face. And the file written is checked by the Carbide Create check (src/c2d) before
// it is returned: one problem and there is no file.
import { checkC2d, problemLine, type C2dResult } from "../c2d/check";
import type { CheckOptions } from "../c2d/options";
import { CannotWriteError, writeC2d, type WriteJob, type WriteLayer, type WriteShape, type WriteTool, type WriteToolpath } from "../c2d/write";
import { describeLayer } from "../c2d/layers";
import { depthFactor } from "../cam/feeds";
import { drillsInC2d, layerJob } from "../cam/layers";
import { tipOnRecord } from "../cam/project";
import type { Shop } from "../cam/store";
import { pastUpcut, type Tool } from "../cam/tools";
import type { Nesting, Placement, StockPiece } from "../kernel/types";
import { parseDxfEntities } from "./dxfVerify";
import { layerFeeds, type JobLayer, type JobSheet } from "./jobsheet";
import { HELD_BY_SKIN } from "./cnc";
import { finishOn } from "./sawFinish";
import { tabSheet, tabWood, type SheetTabs } from "./sheetTabs";
import { TAB_WIDTH } from "./tabs";
import type { EdgeUses } from "./tabEdges";
import { toolpathMinutes } from "./cutTime";

/** One toolpath of the file, in cut order: what the run sheet prints and the person ticks off. */
export interface C2dStep {
  /** Its number in the cut order, from 1. */
  n: number;
  /** Its name in Carbide Create's toolpath list. */
  name: string;
  /** The layer it cuts, as the file names it. */
  layer: string;
  /** "Holes 5 mm", "Dados and grooves", "Score the outlines". */
  what: string;
  /** "pocket 13 mm deep", "outside, through 19.55 mm". */
  how: string;
  shapes: number;
  /** The bit's name, and the tool number the G-code asks for. */
  bit: string;
  toolNumber: number;
  /** Which of `groups` it is in. */
  group: number;
  /** False: written switched off (`off` says why). */
  enabled: boolean;
  off: string | null;
  /** A different bit goes in before this step. */
  changeBit: boolean;
  /** As the file has them: feed and plunge in mm/min, the spindle speed, and mm per pass. */
  feed: number;
  plunge: number;
  rpm: number;
  passDepth: number;
  /** A compression bit's pass, made deep enough to get past its up-cut tip: that depth in mm. Null:
   * the pass is not set by the bit's tip, or the tip's length is one somebody typed (`tipOnRecord`). */
  pastTip: number | null;
  /** The router's dial for that speed (null: an RPM typed in CNC setup). */
  dial: number | null;
  /** About how long it cuts (cutTime.ts): Sawhorse's estimate, not Carbide Create's. */
  minutes: number;
  /** Your push on its feed (1: none; CNC setup > Feeds). */
  push: number;
}

export interface SheetC2d {
  /** The file's name: the sheet's DXF name with .c2d. */
  name: string;
  file: Uint8Array;
  steps: C2dStep[];
  groups: string[];
  /** The sheet's thickness as the file's Job Setup has it, mm. */
  thickness: number;
  /** The Carbide Create check of the file as written: no problems; its warnings are for the person. */
  check: C2dResult;
  /** About how long the router cuts this sheet (`SheetTime`). */
  time: SheetTime;
  /** The tabs that hold its parts, when they are held by tabs. */
  tabs?: SheetTabs;
  /** The openings it cuts through its parts, when it cuts any: the run sheet and the sheet's page say
   * to hold each one's middle down. Absent on a sheet with none. */
  openings?: SheetOpening[];
}

/** An opening through a part (CUTOUT_THRU), as the file has it. Its middle is waste and no tab holds
 * it: the contour goes all the way round, so it comes free under the bit. */
export interface SheetOpening {
  /** The part it is in (null: in no part's box, which the nesting never makes). */
  tag: string | null;
  /** Its box, mm from 0,0 at the sheet's lower-left corner: x0, y0, x1, y1. */
  box: [number, number, number, number];
}

/** About how long a sheet cuts: every toolpath switched on, and what the outlines alone take. */
export interface SheetTime {
  /** Minutes, the toolpaths that are switched on. */
  total: number;
  /** Minutes the outlines (PROFILE_THRU) cut, on or off. */
  outlines: number;
  /** What finishing on the saw would save: the outlines less what replaces them, the score (once
   * round at its depth with the bit that would score) and the notches pocketed through (null:
   * the sheet is already finished on the saw, or has no outlines). Never under 0. */
  sawSaves: number | null;
}

export type SheetC2dResult = { ok: true; sheet: SheetC2d } | { ok: false; why: string[] };

export interface SheetC2dInput {
  /** The router's sheets (`routerShare`) and this sheet's index in them. */
  n: Nesting;
  index: number;
  /** The sheet's job sheet (`jobSheets`), and its DXF text exactly as CNC files would save it. */
  sheet: JobSheet;
  dxf: string;
  shop: Shop;
  /** The person's check settings: how the parts are held, and how far a through cut goes. */
  options: CheckOptions;
  /** What each edge of a part is for (tabEdges.ts), so its tabs go where they do not show. */
  edges?: (q: Placement) => EdgeUses;
}

/** A straight plunge is at most this share of the feed: Carbide Create's own ratio for its 1/4 in
 * end mill (#201: 381 of 1905 mm/min), the lower of its two records in the shop's files. */
const PLUNGE_SHARE = 0.2;
/** Carbide 3D's own end mills have flutes three diameters long (#201); a bit whose cutting length
 * is not typed is written with that, and CNC setup already asks for the real one. */
const FLUTE_DIAMETERS = 3;

/** A cut deeper than a whole number of passes by no more than this (mm) is cut in that many: a
 * 1/16 in score is SCORE_1.59MM, and a 1/8 in bit's 1.5875 mm pass would go round it twice. */
const PASS_HAIR = 0.011;

/** The pass depth as the file has it (mm, three decimals): `pass`, or a hair more where that
 * saves a whole pass for the last few microns of `depth` (never more than the bit's diameter). */
export function wholePasses(pass: number, depth: number, diameter: number): number {
  const k = Math.round(depth / pass);
  const over = depth - k * pass;
  const even = k >= 1 && over > 0 && over <= PASS_HAIR ? Math.ceil((depth / k) * 1000 - 1e-9) / 1000 : null;
  return even !== null && even <= diameter + 1e-9 ? even : Number(pass.toFixed(3));
}

/** A bit's tool number in the file and at the machine: its place in CNC setup's tool list, from 1,
 * so one bit has one number on every sheet of every job. */
export function toolNumber(shop: Shop, tool: Tool): number {
  return shop.tools.findIndex((t) => t.id === tool.id) + 1;
}

/** A length in mm for a name: at most three decimals, "19.55". */
const mm = (v: number): string => String(Number(v.toFixed(3)));
const base = (layer: string): string => layer.split("__")[0];

/** Layer colours in Carbide Create, by what the layer is: grey stock, green outlines, orange
 * score, red openings and notches, blue pockets, purple holes. */
export function colourOf(layer: string): [number, number, number] {
  const b = base(layer);
  if (b === "STOCK") return [128, 128, 128];
  if (b === "PROFILE_THRU") return [0, 128, 0];
  if (b.startsWith("SCORE_")) return [255, 128, 0];
  if (b === "CUTOUT_THRU" || b === "NOTCH_THRU") return [200, 0, 0];
  if (b.startsWith("POCKET_")) return [0, 128, 255];
  if (b.startsWith("DRILL_")) return [160, 0, 200];
  return [0, 0, 0];
}

export interface Planned { step: Omit<C2dStep, "n" | "name" | "group" | "changeBit" | "minutes">; path: Omit<WriteToolpath, "name" | "group">; tool: Tool }

/** Why a sheet finished on the saw has its outline toolpath switched off. */
export const OFF_FOR_SAW = "finish on the saw instead";

/** Why the router cannot be given the outlines of parts held this way (null: it can). */
function holdRefusal(hold: CheckOptions["hold"]): string | null {
  const instead = "Turn on Nesting > Finish on the saw, or use the DXF for this sheet";
  if (hold === "skin") return `PROFILE_THRU: ${HELD_BY_SKIN}, and Sawhorse does not know how thick. ${instead}.`;
  return null;
}

/** One cut layer's toolpath; the reasons it cannot be set up; or null for the outline of a sheet
 * finished on the saw that could not be set up (it is off there anyway, so it is left out). */
function planLayer(l: JobLayer, input: SheetC2dInput, count: number): Planned | string[] | null {
  const optional = base(l.name) === "PROFILE_THRU" && finishOn(input.n) && !input.n.pieces[input.index].saw;
  const p = planCut(l, input, count);
  return optional && Array.isArray(p) ? null : p;
}

/** The stops that are only about a chipped top face (src/cam/feeds.ts). */
const CHIPS: ReadonlySet<string> = new Set(["compression-first-pass", "upcut-face"]);

export function planCut(l: JobLayer, input: Pick<SheetC2dInput, "n" | "index" | "sheet" | "shop" | "options">, count: number, waste = false): Planned | string[] {
  const piece = input.n.pieces[input.index];
  const finish = finishOn(input.n) && !piece.saw;
  const t = piece.thickness * 1000;
  const through = t + input.options.through;
  const name = l.exportName ?? l.name;
  const job = layerJob(l.name);
  const why: string[] = [];
  if (l.flip) return [`${l.name}: cuts in the other face need a second setup, which Sawhorse does not write yet. Use the DXF for this sheet.`];
  if (!job || !l.kind) return [`${l.name}: not a layer Sawhorse can set up.`];
  const feeds = l.tool && layerFeeds(l.name, l.tool, piece, input.shop, input.sheet.metric, finish);
  const tool = feeds?.trial?.bit ?? l.tool;
  if (!tool || tool.diameter === null) return [`${l.name}: ${tool ? `type ${tool.name}'s cutting diameter (CNC setup > Bits)` : l.toolWhy}.`];
  const d = tool.diameter * 1000;
  const hole = job.hole ? job.hole.diameter * 1000 : null;
  const drills = hole !== null && drillsInC2d(d, hole);
  const roundEnd = l.fits === false && !!l.narrowest && l.narrowest.width * 1000 > d + 1e-6 && l.fitNotes.some((t) => t.includes("cannot square"));
  if (l.fits === false && !drills) why.push(roundEnd ? `${l.name}: ${tool.name} cannot square the end of a dado at the part's edge (Re-nest for my bit, or a smaller bit).` : `${l.name}: ${tool.name} does not fit${l.narrowest ? ` its narrowest shape, ${mm(l.narrowest.width * 1000)} mm` : ""} (CNC setup > Bits).`);
  // A compression bit's every pass is written at one depth, so the first must be deeper than its
  // up-cut part (or the top face chips): an up-cut length nobody measured cannot be trusted.
  if (tool.type === "compression" && tool.upcut === null && !drills) why.push(`${l.name}: measure ${tool.name}'s up-cut length, from the tip to where the flutes change direction (CNC setup > Bits): its first pass must be deeper than that.`);
  if (tool.flutes === null) why.push(`${l.name}: count ${tool.name}'s flutes (CNC setup > Bits).`);
  // A drilled hole's "the end mill must be smaller than the hole" is about pocketing it.
  // A hole in the waste has no face to keep: only there may the top chip.
  const stops = (feeds?.warnings ?? []).filter((w) => w.level === "stop" && !(drills && w.id === "hole-size") && !(waste && CHIPS.has(w.id)));
  // The spindle's speed is wrong for every layer alike: said once for the sheet, not once a layer.
  for (const w of stops) why.push(w.id === "rpm-range" ? w.text : `${l.name}: ${w.text}`);
  const rpm = feeds?.dial?.rpm.value ?? feeds?.rpm ?? null;
  const trial = feeds?.trial;
  if (trial && (input.options.hold !== "tabs" || input.options.through !== .5))
    why.push("Use tabs and 0.5 mm breakthrough for three passes with the #214E.");
  const pass = trial?.pass ?? feeds?.depth.recommended ?? null;
  if (!feeds || feeds.feedMmMin === null || feeds.rampIpm === null || rpm === null || pass === null) why.push(`${l.name}: feeds for ${tool.name} could not be worked out (CNC setup > Feeds).`);
  if (why.length) return why;

  // A compression bit: every pass at least as deep as its first must be (past the up-cut part),
  // at that depth's feed.
  let passMm = Math.min(pass! * 1000, d);
  let feedMm = feeds!.feedMmMin!;
  let pastTip: number | null = null;
  if (tool.type === "compression" && tool.upcut !== null && !drills) {
    const past = Number((pastUpcut(tool)! * 1000).toFixed(2));
    if (past > passMm) {
      const was = depthFactor(passMm / 1000, tool.diameter);
      const now = depthFactor(past / 1000, tool.diameter);
      if (!was || !now) return [`${l.name}: ${tool.name}'s first pass must be deeper than its up-cut part, ${mm(past)} mm, more than 3 times its diameter.`];
      feedMm = (feedMm * now) / was;
      passMm = past;
      if (tipOnRecord(tool)) pastTip = past;
    }
  }
  const feed = Number(feedMm.toFixed(1));
  // The plunge is not pushed: a test cut of the feed says nothing about plunging.
  const pushed = feeds!.push?.used ?? 1;
  const plunge = trial?.plunge ?? Number(Math.min((feeds!.rampIpm! * 25.4) / pushed, (feed / pushed) * PLUNGE_SHARE).toFixed(1));
  const b = base(l.name);
  const held = b === "PROFILE_THRU" && !finish ? holdRefusal(input.options.hold) : null;
  if (held) return [held];
  const bit: WriteTool = { number: toolNumber(input.shop, tool), name: tool.name, diameter: d, flutes: tool.flutes!, cuttingLength: Number(((tool.cuttingLength ?? tool.diameter * FLUTE_DIAMETERS) * 1000).toFixed(3)) };
  if (trial) bit.overallLength = trial.length;
  const named = job.depth === null ? null : Number((job.depth * 1000).toFixed(3));
  const shared = { layer: name, tool: bit, feed, plunge, rpm: Math.round(rpm!), passDepth: wholePasses(passMm, named ?? through, d) };
  const step = { layer: name, shapes: count, bit: tool.name, toolNumber: bit.number, enabled: true, off: null, feed: shared.feed, plunge: shared.plunge, rpm: shared.rpm, passDepth: shared.passDepth, pastTip, dial: feeds!.dial?.dial ?? null, push: feeds!.push?.used ?? 1 };
  if (hole !== null) {
    const depth = named ?? through;
    const deep = named === null ? `through, ${mm(through)} mm` : `${mm(named)} mm deep`;
    return { tool, step: { ...step, what: `Holes ${mm(hole)} mm`, how: `${drills ? "drill" : "pocket"} ${deep}` }, path: { ...shared, kind: drills ? "drill" : "pocket", depth, enabled: true } };
  }
  if (b === "NOTCH_THRU") return { tool, step: { ...step, what: "Notches", how: `pocket through, ${mm(through)} mm` }, path: { ...shared, kind: "pocket", depth: through, enabled: true } };
  if (b.startsWith("POCKET_") && named !== null) return { tool, step: { ...step, what: "Dados and grooves", how: `pocket ${mm(named)} mm deep` }, path: { ...shared, kind: "pocket", depth: named, enabled: true } };
  if (b.startsWith("SCORE_") && named !== null) return { tool, step: { ...step, what: "Score the outlines", how: `outside, ${mm(named)} mm deep` }, path: { ...shared, kind: "contour", side: "outside", depth: named, enabled: true } };
  if (b === "CUTOUT_THRU") return { tool, step: { ...step, what: "Openings", how: `inside, through ${mm(through)} mm` }, path: { ...shared, kind: "contour", side: "inside", depth: through, enabled: true } };
  if (b === "PROFILE_THRU") {
    const off = finish ? OFF_FOR_SAW : null;
    if (!finish && input.options.hold === "tabs") {
      const size = tabWood(t, tool);
      if ("why" in size) return [size.why];
      return { tool, step: { ...step, what: "Outlines", how: `outside, through ${mm(through)} mm, tabs ${mm(size.wood)} mm thick` }, path: { ...shared, kind: "contour", side: "outside", depth: through, enabled: true } };
    }
    return { tool, step: { ...step, what: "Outlines", how: `outside, through ${mm(through)} mm`, enabled: off === null, off }, path: { ...shared, kind: "cutout", depth: through, breakThrough: input.options.through, enabled: off === null } };
  }
  return [`${l.name}: not a layer Sawhorse can set up.`];
}

/** The sheet's shapes from its DXF text, by layer; LABELS and the DXF's layer 0 are not cut or kept. */
export function shapesOf(dxf: string, why: string[]): WriteShape[] {
  const out: WriteShape[] = [];
  for (const e of parseDxfEntities(dxf)) {
    const b = base(e.layer);
    if (b === "0" || b === "LABELS") continue;
    if (e.kind === "circle" && e.center && e.radius !== undefined) out.push({ layer: e.layer, kind: "circle", center: e.center, radius: e.radius });
    else if (e.kind === "poly" && e.closed && e.points.length >= 3) out.push({ layer: e.layer, kind: "poly", points: e.points });
    else why.push(`${b}: a shape that is not a closed outline or a circle.`);
  }
  return out;
}

interface SheetPlan {
  tabs?: SheetTabs;
  planned: Planned[];
  why: string[];
  shapes: WriteShape[];
  count: Map<string, number>;
}

/** Each cut layer's toolpath in cut order, and the reasons any cannot be set up. */
function planSheet(input: SheetC2dInput, place = true): SheetPlan {
  const { sheet } = input;
  const why: string[] = [];
  const blank=input.n.settings.blank;
  if (blank && sheet.layers.some(l=>l.cut && !(l.tool?.diameter && l.tool.diameter<=blank.bit+1e-9)))
    why.push("Reapply Project setup to reserve room for every cutter.");
  const shapes = shapesOf(input.dxf, why);
  const count = new Map<string, number>();
  for (const s of shapes) count.set(s.layer, (count.get(s.layer) ?? 0) + 1);
  const byName = new Map(sheet.layers.map((l) => [l.exportName ?? l.name, l]));
  for (const name of count.keys()) if (!byName.has(name)) why.push(`${base(name)}: the DXF has a layer the job sheet does not.`);

  // The cut order's steps, each layer a toolpath.
  const planned: Planned[] = [];
  const seen = new Set<string>();
  for (const s of sheet.order) {
    for (const name of s.layers) {
      const l = byName.get(name);
      if (!l || !count.get(name)) continue;
      seen.add(name);
      const p = planLayer(l, input, count.get(name)!);
      if (Array.isArray(p)) why.push(...p);
      else if (p) planned.push(p);
    }
  }
  for (const [name, l] of byName) if (l.cut && count.get(name) && !seen.has(name)) why.push(`${l.name}: not in the cut order.`);
  if (!planned.length && !why.length) why.push("Nothing on this sheet is cut.");
  const plan: SheetPlan = { planned, why: [...new Set(why)], shapes, count };
  const outline = planned.findIndex((p) => base(p.path.layer) === "PROFILE_THRU" && p.path.enabled);
  if (!place || plan.why.length || input.options.hold !== "tabs" || outline < 0) return plan;
  const held = tabSheet(input.n.pieces[input.index], shapes, planned[outline].tool, input.options.through, input.edges);
  if (!held.ok) return { ...plan, why: held.why };
  planned[outline] = { ...planned[outline], path: { ...planned[outline].path, tabs: held.held.size } };
  return { ...plan, shapes: held.held.shapes, tabs: held.held };
}

/** Tabs a part, before they are placed: every part gets 4 or more, 4.1 on average in a kitchen. */
const ABOUT_TABS = 4;

/** The plan with each outline's tabs counted, not placed: for the time only, never for a file. */
function withAboutTabs(plan: SheetPlan, input: SheetC2dInput): Pick<SheetPlan, "planned" | "shapes"> {
  const layers = new Set<string>();
  const planned = plan.planned.map((p) => {
    const size = base(p.path.layer) === "PROFILE_THRU" && p.path.enabled ? tabWood(input.n.pieces[input.index].thickness * 1000, p.tool) : null;
    if (!size || "why" in size) return p;
    layers.add(p.path.layer);
    return { ...p, path: { ...p.path, tabs: { width: TAB_WIDTH, height: size.wood + input.options.through } } };
  });
  const shapes = plan.shapes.map((s) => (s.kind === "poly" && layers.has(s.layer) ? { ...s, tabs: Array.from({ length: ABOUT_TABS }, () => s.points[0]) } : s));
  return { planned, shapes };
}

export const minutesOf = (p: Planned, shapes: readonly WriteShape[]): number => toolpathMinutes(p.path, shapes.filter((s) => s.layer === p.path.layer));

function timeOf(planned: readonly Planned[], shapes: readonly WriteShape[], finish: boolean, scoreDepth: number, notches: readonly (readonly [number, number])[][]): SheetTime {
  const total = planned.filter((p) => p.step.enabled).reduce((t, p) => t + minutesOf(p, shapes), 0);
  const outline = planned.filter((p) => base(p.path.layer) === "PROFILE_THRU");
  const outlines = outline.reduce((t, p) => t + minutesOf(p, shapes), 0);
  // What replaces them on a sheet finished on the saw. The score: once round the outlines, that
  // deep, with the bit that would score. A compression bit gives a score no deeper than its
  // up-cut part to a down-cut bit no wider (jobsheet.ts), which is slower: one of this sheet's,
  // at its speeds here. And the notches the saw cannot cut, pocketed through with the outline's
  // bit and speeds.
  const instead = outline.reduce((t, p) => {
    const shallow = p.tool.type === "compression" && (p.tool.upcut === null || scoreDepth <= (p.tool.upcut + (p.tool.upcutTol ?? 0)) * 1000);
    const down = shallow ? planned.find((q) => q.tool.type === "downcut" && q.path.tool.diameter <= p.path.tool.diameter + 1e-6) : undefined;
    const by = down ?? p;
    const score = { ...by.path, tabs: undefined, kind: "contour" as const, side: "outside" as const, depth: scoreDepth, passDepth: wholePasses(by.path.passDepth, scoreDepth, by.path.tool.diameter) };
    const pockets = notches.map((points): WriteShape => ({ layer: "NOTCH_THRU", kind: "poly", points: points.map(([x, y]): [number, number] => [x, y]) }));
    return t + toolpathMinutes(score, shapes.filter((s) => s.layer === p.path.layer)) + toolpathMinutes({ ...p.path, kind: "pocket" }, pockets);
  }, 0);
  return { total, outlines, sawSaves: finish || !outline.length ? null : Math.max(0, outlines - instead) };
}

/** The score's depth (mm) a sheet gets, or would get, finished on the saw. */
const scoreMm = (input: SheetC2dInput): number => Number((input.sheet.scoreDepth * 1000).toFixed(2));

/** About how long the router cuts a sheet, from the toolpaths its Carbide Create file would have,
 * without writing the file; or why it cannot be worked out. Tabs are not placed here, which
 * takes 20 to 60 ms a sheet and would hold the screen up on a big job: they are counted as `ABOUT_TABS`
 * a part. The file's own time counts the ones it has. `tabs` false: their second or so each is left
 * out (to compare one bit with another). */
export function sheetTime(input: SheetC2dInput, tabs = true): { ok: true; time: SheetTime } | { ok: false; why: string[] } {
  const piece = input.n.pieces[input.index];
  if (!piece || piece.saw) return { ok: false, why: ["This sheet is cut on the track saw."] };
  const plan = planSheet(input, false);
  if (plan.why.length) return { ok: false, why: plan.why };
  const { planned, shapes } = tabs && input.options.hold === "tabs" ? withAboutTabs(plan, input) : plan;
  return { ok: true, time: timeOf(planned, shapes, finishOn(input.n), scoreMm(input), input.sheet.sawNotches) };
}

/** The openings among a sheet's shapes, each with the part whose box it lies in. The nesting
 * measures y from the sheet's far edge; the file, like the machine, from the near one. */
function openingsOf(piece: StockPiece, shapes: readonly WriteShape[]): SheetOpening[] {
  const SLACK = 0.01;
  return shapes.map((s): SheetOpening => {
    const pts = s.kind === "poly" ? s.points : [[s.center[0] - s.radius, s.center[1] - s.radius], [s.center[0] + s.radius, s.center[1] + s.radius]];
    const box: SheetOpening["box"] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const host = piece.placements.find((q) => {
      const [x, y] = [q.x * 1000, (piece.width - q.y - q.dy) * 1000];
      return box[0] >= x - SLACK && box[1] >= y - SLACK && box[2] <= x + q.dx * 1000 + SLACK && box[3] <= y + q.dy * 1000 + SLACK;
    });
    return { tag: host?.tag ?? null, box };
  });
}

/** The sheet's Carbide Create file, or why there is none. */
export function sheetC2d(input: SheetC2dInput): SheetC2dResult {
  const { n, index, options } = input;
  const piece = n.pieces[index];
  if (!piece || piece.saw) return { ok: false, why: ["This sheet is cut on the track saw: it has no CNC file."] };
  const { planned, why, shapes, count, tabs } = planSheet(input);
  if (why.length) return { ok: false, why };

  // A group for each run of toolpaths with one bit, and a last one for what is switched off.
  const groups: string[] = [];
  const steps: C2dStep[] = [];
  const toolpaths: WriteToolpath[] = [];
  let last: string | null = null;
  const on = planned.filter((p) => p.step.enabled);
  const off = planned.filter((p) => !p.step.enabled);
  for (const p of [...on, ...off]) {
    const change = p.step.enabled && last !== null && last !== p.tool.id;
    if (!p.step.enabled && (last !== "off")) groups.push(`${groups.length + 1} - SWITCHED OFF - ${p.step.off}`);
    else if (p.step.enabled && last !== p.tool.id) groups.push(`${groups.length + 1} - ${change ? "CHANGE BIT - " : ""}${p.tool.name}`);
    last = p.step.enabled ? p.tool.id : "off";
    const k = steps.length + 1;
    const name = `${k}. ${p.step.enabled ? "" : "OFF - "}${p.step.what} - ${p.step.how}`;
    steps.push({ ...p.step, n: k, name, group: groups.length - 1, changeBit: change, minutes: minutesOf(p, shapes) });
    toolpaths.push({ ...p.path, name, group: groups.length - 1 });
  }
  const layers: WriteLayer[] = input.sheet.layers.map((l) => l.exportName ?? l.name).filter((name) => count.has(name)).map((name) => ({ name, rgb: colourOf(name) }));
  const job: WriteJob = { width: Number((piece.length * 1000).toFixed(4)), height: Number((piece.width * 1000).toFixed(4)), thickness: Number((piece.thickness * 1000).toFixed(4)), layers, shapes, groups, toolpaths };

  let file: Uint8Array;
  try {
    file = writeC2d(job);
  } catch (e) {
    if (e instanceof CannotWriteError || e instanceof Error) return { ok: false, why: [`The file could not be written: ${e.message}.`] };
    throw e;
  }
  const check = checkC2d(file, options);
  if (!check.ready) return { ok: false, why: check.problems.map(problemLine) };
  // The file does not say how long a compression bit's up-cut tip is, so the check cannot tell a
  // pass that has to be deep from a mistake. This plan knows, when that length is on record: the run
  // sheet says to leave it. A length somebody typed may be the mistake, so its warning stays.
  const other = new Set(steps.filter((s) => s.enabled && s.pastTip === null).map((s) => describeLayer(s.layer).short));
  const warnings = check.warnings.filter((w) => w.rule !== "deep-pass" || w.layer === null || other.has(w.layer));
  // The openings this file cuts free: the layers of its Openings toolpaths that are switched on.
  const cutFree = new Set(on.filter((p) => base(p.path.layer) === "CUTOUT_THRU").map((p) => p.path.layer));
  const openings = openingsOf(piece, shapes.filter((s) => cutFree.has(s.layer)));
  return { ok: true, sheet: { name: input.sheet.file.replace(/\.dxf$/i, "") + ".c2d", file, steps, groups, thickness: job.thickness, check: { ...check, warnings }, ...(tabs ? { tabs } : {}), ...(openings.length ? { openings } : {}), time: timeOf(planned, shapes, finishOn(n), scoreMm(input), input.sheet.sawNotches) } };
}
