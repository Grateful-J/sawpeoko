// @ts-check
// Cabinet generator: a frameless cabinet from its sizes, ready for a CNC router.
//
// The panel is laid out like a cabinet shop's order form: a starting point, a name, then
// numbered groups (size, layout, fronts, materials, construction, hardware, CNC, cuts), each
// saying in one line what is in it while closed.
//
// Two modes. With nothing of ours selected the panel holds the settings for a NEW cabinet,
// and Generate adds it beside the model. Select a cabinet this plugin made (a click, or a
// double-click into it) and the panel shows THAT cabinet's settings (kept in the document by
// its instance id); every change rebuilds it in place, one undo step each. New cabinet (or a
// click on empty space) goes back to a new cabinet.
//
// Every part is a named component on a plywood material with its grain set (doors, faces and
// sides as asked, the hidden parts free to turn), so the cut list nests it as sheet goods, and
// carries the hardware it takes (hinges on a door, runners on a drawer front, pins on a shelf)
// for the shopping list.
//
// Sizes are metres inside; the panel shows and reads them in the document's units.
import { events, model, plugin, storage, ui, units } from "sawhorse";
import { MICRO_FINISHES, MICRO_KINDS, MICROS, microFinishes, microFitted, microMaterials, microOn } from "./microwave.js";
import { between, fitSections, hasBoxes, hasDoors as doorsIn, hasFaces, hasShelves as shelvesIn, MOST_SECTIONS, sectionsOf, sectionsText, takesShelves } from "./sections.js";
import { apronOn, apronPull, APRONS, SINK, SINK_DRAIN, sinkShown } from "./sinkbase.js";
import { BOWLS, bowlMaterials, bowlOn, bowlWidth, FINISHES, finishesOf } from "./undermount.js";
import { pinDiameter, applyPreset, backInsetOf, backClearance, shopStepOf, shopStepStart, BAND, bandList, END_NOTCH, BINS, TRASH_KITS, binRoom, CONFIRMAT, CONFIRMAT_LAYOUT, doorCore, doorStandOff, doorThick, exactThickness, faceFit, flatImportOp, frontZones, isMetric, issue, materialsFor, MATERIALS, phrase, plan, normalize, PRESETS, runnerLine, stockMaterial, summary } from "./cabinet.js";
import { savedMarks } from "./valueLine.js";
import { stayHidden } from "./hidden.js";
import { BUDGET, cabinetSaves, describes, keep, keptFor, keptMetric, liveKeysOf, migrateDraft, pack, prune, stampOf, strangers, unpack, validFrame } from "./keep.js";
import { clearanceText, areaText, fitFromPicks, ladderRecord, liveLadders, partArea, pickOptions, testCut, TEST_TAG, TEST_TITLES, validLadderRecord } from "./testcuts.js";
import { apply, applyVector, BASE_LUMBER, boxesOf, cncLength, edgesOf, floorRow, frameName, freeName, hangRefusal, hangZ, ladderPicture, nextName, rigid, sawStripDefaults, compose, cutRows, IDENTITY, invert, lineUp, lumberDefaults, normalizeBase, placeNext, planBase, reach, rightOf, rowLayout, rowOf, TOUCH, translation, unturned } from "./row.js";
import { APPLIANCES, laminateOf, finishedLine, KCMA, openingStart, OTR, planCabinet, standOut, trimChecks, trimEnds } from "./trim.js";
import { PAN, cookwareFit, panRoom, replaceBlind, withoutPan } from "./panbase.js";
import { insert, JARS, onTracks } from "./spiceinserts.js";
import { RACK, SPECIAL_UPPERS, plainUpper, spiceStyle } from "./specialuppers.js";
import { blindOn } from "./blind.js";
import { fillerStart } from "./trimsizes.js";
import { compareCabinets, measurements, sinkSpace } from "./review.js";
import { followXform, framesAfterDelete, offFloor, ownRow, planFollow, standsOn } from "./follow.js";
import { fingerprint, ladderNote, ladderState } from "./ladderfit.js";
import { blindFixes, checksAround, cornerPlace, stripDefault } from "./blindrow.js";
import { deadCorner, deadSide } from "./deadcorner.js";
import { fillOffers } from "./filloffers.js";
import { writers, ownUnits } from "./unitsay.js";
import { withNext } from "./nextstep.js";
import { binsThatFit, waysOut } from "./waysout.js";
import { fitDraft, fitOf, nextDraft } from "./nextdraft.js";
import { generateLabel, readLength, readPlace } from "./placing.js";
import { doorsTyped, sheetNamed } from "./sheetname.js";
import { differences, grouped, hungHigher, who } from "./differ.js";
import { remeasured } from "./remeasured.js";
import { attachmentIssue, rowIssues, STRIP_HOLD } from "./construction.js";
import { displayParts } from "./display.js";
import { gripMaterials } from "./handles.js";
import { DOOR_LOOKS, DRAWER_LOOKS, LOOKS, PULL_FINISHES } from "./pullstyle.js";
import { pullPatch, pullsDiffer } from "./pulls.js";
import { SHARED, SHARED_KEYS, markShared, sharedDiffers, sharedPatch } from "./shared.js";
import { dealerStock, facingPatch, heightKind, heightsOf, inFinish, ladderFor, ladderSheet, ladderStart, projectHeight, readProject, sheetsMatch, shopPatch, withEdgeBand, withFacing, withSheets, withoutKick } from "./project.js";
import { frontLam, lamOn, lamStrips, readPiece, sheetOf, underLam, withoutLaminate } from "./laminate.js";
import { runUnder, solidBlocker, stripBox } from "./runfill.js";
import { frameOver, overFridgeSpace } from "./overfridge.js";
import { overRowOffer, selectedOf, standingIn } from "./overrowplan.js";
import { planMake, runOffers } from "./runmake.js";
import { buildVoid } from "./voidbox.js";
import { footprint as voidFoot, packVoid, planMakeVoid, unpackVoid, voidOffers, VOIDS } from "./voidkeep.js";
import { bareRanges, doorHit, openMicrowaves, frontLines, notChecked, obstaclesOf, pullRoom, pullsOf, roomWall, wholeAppliances } from "./clearance.js";

const IN = 0.0254;
const MM = 0.001;

/** @typedef {import("./cabinet.js").Sizes} Sizes */
/** @typedef {import("sawhorse").Field} Field */

const metric = () => isMetric(units.system());

// Offer the planned 50 qt kit first among trash bases without changing either recipe.
const starts = [...PRESETS, PAN, ...SPECIAL_UPPERS];
const valueKit = { id: "trash-value", label: "Trash pull-out · Value Line 4VLWCSC-1550DM-1" };
const inchStarts = starts.slice();
const kitIndex = inchStarts.findIndex(p => p.id === "trash-kit");
const builtIndex = inchStarts.findIndex(p => p.id === "trash");
if (kitIndex > builtIndex && builtIndex >= 0) inchStarts.splice(builtIndex, 0, ...inchStarts.splice(kitIndex, 1));
starts.splice(builtIndex, 0, valueKit);
inchStarts.splice(builtIndex, 0, valueKit);

/** The project Project setup stored (docs/PROJECT-DEFAULTS.md), checked: the document's, else the app's; null when there is none.
 * Read again at each sync, as the app writes it, not the plugin. */
const projectNow = async () => readProject((await storage.document.get("project")) ?? (await storage.app.get("project")), metric());
let project = await projectNow();

/** The settings for a new cabinet (kept for next time). */
// The remembered draft, moved to the current clearance default once (keep.js migrateDraft).
const draftStamp = Number(await storage.app.get("sizesVersion")) || 0;
const migrated = migrateDraft(await storage.app.get("sizes"), draftStamp, metric());
// A document can carry different hardware from the last one on this device.
function projectDraft(/** @type {Sizes} */ s) {
  s = dealerStock(s,project);
  const rule = project?.pulls;
  // Laminate from sheets is the project's: what another document's project laminated is not.
  if (project) s = project.facing?.sheets ? (sheetsMatch(s, project.facing) ? s : withFacing(s, project.facing)) : withEdgeBand(withoutLaminate(s), project);
  if (project?.shared && !s.ownShared) s = normalize({ ...s, ...sharedPatch(s, project.shared) }, metric());
  // With a style, what is being set up takes the project's for its kind, unless its pulls are its own.
  if (rule?.style) return s.ownPulls ? s : normalize({ ...s, ...(s.doorPull === "goldenwarm" ? { doorPull: "none" } : {}), ...(s.drawerPull === "goldenwarm" ? { drawerPull: "none" } : {}), ...pullPatch(s, rule) }, metric());
  if (rule?.goldenwarm) return { ...s, ...rule.goldenwarm, doorPull: /** @type {const} */ ("goldenwarm"), drawerPull: /** @type {const} */ ("goldenwarm"), drawerTwoAt:rule.drawer.twoAt };
  if (s.doorPull !== "goldenwarm" && s.drawerPull !== "goldenwarm") return s;
  return normalize({ ...s, ...(s.doorPull === "goldenwarm" ? {doorPull:"none"} : {}),
    ...(s.drawerPull === "goldenwarm" ? {drawerPull:"none"} : {}), ...pullPatch(s,rule ?? null) }, metric());
}
/** The project's pulls, when it says which they are (a style, or the edge pull): a cabinet then takes them or has its own. */
const projectPulls = () => (project?.pulls?.style || project?.pulls?.goldenwarm ? project.pulls : null);
/** The draft fitted to the project's base, heights and step, once for each time they change: what the panel started as, or was
 * typed for another project, is not the project's. What it was last fitted to is kept, so a toe kick put back by hand stays. */
const FITTED = "fitted";
let fitted = await storage.app.get(FITTED);
function toProject(/** @type {Sizes} */ s) {
  const now = fitOf(project);
  if (!now || JSON.stringify(now) === JSON.stringify(fitted ?? null)) return s;
  const out = fitDraft(s, project, fitted, metric());
  fitted = now;
  void storage.app.set(FITTED, now);
  void storage.app.set("sizes", out);
  return out;
}
// A fit check belongs to one cabinet, never to the next project.
delete migrated.draft.valueLineMarks;
// Only the new-cabinet draft starts at the shop fit. Saved cabinets keep their original bores.
if (migrated.draft.shelfPin === undefined) migrated.draft.shelfPin = "hillman";
let draft = toProject(projectDraft(migrated.draft));
/** A cabinet on the project's fronts, hinges, shelves and pulls, but for what is its own. @param {Sizes} s @param {import("./project.js").Project | null} p @returns {Sizes} */
function onProject(s, p) {
  const rule = p?.pulls?.style || p?.pulls?.goldenwarm ? p.pulls : null;
  const own = s.ownShared ? s : { ...s, ...sharedPatch(s, p?.shared) };
  return s.ownPulls ? own : { ...own, ...pullPatch(own, rule) };
}
let edgeCount = 0;
/** @type {"pulls" | "settings"} */
let edgeWhat = "pulls";
if (migrated.changed) void storage.app.set("sizes", draft);
if (draftStamp < migrated.version) void storage.app.set("sizesVersion", migrated.version);
/** What the panel shows: the draft, or the selected cabinet's settings. */
let sizes = draft;
/** The cabinet being edited (its instance id), or null for a new one. */
let editing = /** @type {number | null} */ (null);
/** The entry the panel was filled from ("n12|40": its key and first part): when an Undo brings
 * back an earlier state of the same instance, this changes and the panel is filled again. */
let editingKey = /** @type {string | null} */ (null);
/** Whether the width was typed since the last Start from pick: a pick then keeps it. */
let typedWidth = false;
/** The Start from pick this cabinet's settings began as ("" for none yet, or for a cabinet that was selected): the select keeps showing it. */
let presetId = "";
let reviewOpen = false;
/** @type {{ preset:string, sizes:Sizes, error:string|null, shift?:number } | null} */
let proposal = null;
/** @type {string[]} */
let following = [];
let previousName = "";
/** @type {Map<number,{key:string,done:Set<string>}>} */
const verified = new Map();
let rowKey = "";
const previewOn = () => !!kept && editing !== null && (reviewOpen || sinkSpace(kept));

/** The cabinet the panel edits was made as one kind and changed to another: its settings before, its name and kind now,
 * the settings it was first built with as that (null until it is), and the document it is in. Picking the next cabinet's kind with the last one still selected does this, unmeant.
 * @typedef {{ was: Sizes, name: string, preset: string, begun: Sizes | null, doc: number }} Became */
let became = /** @type {Became | null} */ (null);
/** Whether `b` is about the cabinet in the panel, as it is now (not undone, not another one). @param {Became | null} b @returns {b is Became} */
const sameCabinet = (b) => !!b && b.doc === docCount && editing !== null && !!kept && kept.name === b.name && JSON.stringify(kept) !== JSON.stringify(b.was);

/** @param {Field[]} out @param {Sizes} built @param {number} id */
function reviewFields(out,built,id) {
  const checks = measurements(built);
  const entry = verified.get(id);
  const done = entry?.key===rowKey ? entry.done : new Set();
  const left = checks.filter(x=>!done.has(x)).length;
  out.push({type:"section",id:"reviewOpen",label:"Before cutting",value:reviewOpen,
    summary:left ? left+" to check · Preview replacements" : "Marked by you · Preview replacements"});
  if (reviewOpen && !proposal) {
    out.push(help("Mark site checks here. Pick a preset below to preview changes.",
      "Session only. Checks apply to this cabinet as built. They reset after changes to the cabinet or its row. Check the room for new obstacles. This list does not approve hardware or cuts."));
    checks.forEach((label,i)=>out.push({type:"checkbox",id:"siteCheck"+i,label,value:done.has(label)}));
  }
}

/** Keep the preview with the preset on Overview, independent of the open section.
 * @param {Field[]} out @param {Sizes} built */
function previewFields(out,built) {
  if (!proposal) return;
  const {rows,edges,motion} = compareCabinets(built,proposal.sizes,following,exactSaid,proposal.shift,previousName);
  out.push({type:"note",id:"reviewName",tone:sinkSpace(built)?"warning":"info",
      text:built.name+" → "+proposal.sizes.name+(sinkSpace(built) ? ". Check the sink, plumbing and disposal first." : ".")},
    {type:"table",id:"newSize",columns:["Box","Now","Proposed"],rows},
    {type:"note",id:"rowMotion",text:edges+" "+motion,tone:"info",
      more:"Facing the fronts. Includes attached fillers, panels and openings. Check walls, appliances, frame and countertop separately."});
  if (proposal.shift!==undefined) out.push(help("Keep the accessible edge. Check support over the unused corner."));
  const problem = why || proposal.error;
  if (problem) out.push({type:"note",text:problem,tone:"warning"});
  out.push({type:"button",id:"discardPreview",label:"Keep current cabinet"},
    {type:"button",id:"applyPreview",label:"Apply replacement",disabled:!!problem});
}
let sinkOpen = false;
// Measurements belong to the person comparing cabinets. Never persist them on a part.
let measurePans = false;
/** @type {Record<string,number>} */
let cookware = {};
const cookwareFields = {fitRim:"Pan rim thickness",fitPanHigh:"Pan upright height",fitPanDeep:"Pan front to back",
  fitHandles:"Pot across handles",fitPotHigh:"Pot with lid",fitPotDeep:"Pot front to back",fitGap:"Extra space per dimension"};
/** The edited cabinet's settings as built (null when they were never kept), and its units. */
let kept = /** @type {Sizes | null} */ (null);
let keptUnits = false;
/** The row checks for the cabinet being edited (trim.js rowChecks), as of the last sync. @type {string[]} */
let aroundChecks = [];
/** The fixes for the blind-corner warnings among them (blindrow.js blindFixes), as of the last sync: one button each. @type {{ id: number, name: string, side: "left" | "right", width: number }[]} */
let aroundFixes = [];
/** The ends of the row the new cabinet goes against (the first and last cabinet of the anchor's row), as of the last sync. @type {{ left: Placed, right: Placed } | null} */
let rowEnds = null;
/** The filler strip tick as the user set it, or null: it follows the cabinet it goes round (blind at that end: on). */
let stripChoice = /** @type {boolean | null} */ (null);
/** Why the edited cabinet is not rebuilt as the panel changes (null: it is), and whether a
 * press of "replace" rebuilds it anyway. */
let why = /** @type {string | null} */ (null);
let replace = /** @type {string | null} */ (null);
/** The units the panel's settings are planned in: the edited cabinet's own, else the document's. */
const planMetric = () => (editing !== null ? keptUnits : metric());
/** The names of the cabinets in the model, so a new one gets a name of its own. */
let taken = /** @type {Set<string>} */ (new Set());
/** What the Room layout plugin's room holds, as of the last sync (nextstep.js): none, runs, or a room without runs. @type {import("./nextstep.js").NextState["room"]} */
let roomHolds = "none";

/** Whether a Room group is in the model and has run strips (the same strips fillFor reads); a read that fails counts as no runs. @param {Snapshot} snap @returns {Promise<import("./nextstep.js").NextState["room"]>} */
async function roomOf(snap) {
  const room = snap.nodes.find((n) => n.kind === "group" && n.parent == null && (n.name === "Room" || n.label === "Room"));
  if (!room) return "none";
  try {
    return (await model.solids()).some((x) => x.tag === "Room runs" && x.parent === room.id) ? "runs" : "bare";
  } catch {
    return "bare";
  }
}
/** Which group is open ("" for none). */
let view = /** @type {string} */ ((await storage.app.get("view")) ?? "");

/** The test the Test cuts group shows (kept for next time). @type {import("./testcuts.js").TestKind} */
let testKind = /** @type {import("./testcuts.js").TestKind} */ ("machine");
{
  const saved = await storage.app.get("testKind");
  if (saved === "machine" || saved === "ladders" || saved === "drawer" || saved === "door" || saved === "mount") testKind = saved;
}
/** The last joint ladders added to this model, as cut (kept in the document), while they are in it; or null. */
let ladderCut = /** @type {import("./testcuts.js").LadderRecord | null} */ (null);
/** The dado picked on each ladder: "1" to "5", "tight", "loose", or "" (not tried). */
let picks = /** @type {Record<string, string>} */ ({});
/** The Test cuts group's own fields: not settings of the cabinet. */
const TEST_FIELDS = ["testKind", "fit_dado", "fit_back", "fit_bottom"];
const LADDERS = "ladders";

/** @typedef {import("./row.js").Frame} Frame */

/** Each cabinet's settings (what differs from the baseline, keep.js), frame (where its own
 * origin is, in its component's coordinates) and the parts it was made with, by instance id
 * ("n12"), in the document. Old ids stay while there is room, so an undone update finds its
 * cabinet again; so do the earlier states of a cabinet rebuilt in place ("n12/40").
 * @typedef {import("./keep.js").Kept} Kept */
const CABINETS = "cabinets";
async function cabinets() {
  const all = await storage.document.get(CABINETS);
  return /** @type {Record<string, Kept>} */ (all && typeof all === "object" && !Array.isArray(all) ? all : {});
}
/** Each node's children (ids), by its id. @param {import("sawhorse").Node[]} nodes */
function childrenOf(nodes) {
  /** @type {Map<number, number[]>} */
  const kids = new Map();
  for (const n of nodes) if (n.parent != null) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n.id]);
  return kids;
}
/** A cabinet's entry as kept: its settings in its own units, its frame, the parts it is made with.
 * @param {Sizes} s @param {boolean} m @param {Frame} frame @param {number[]} kids @returns {Kept} */
const entry = (s, m, frame, kids) => ({ ...pack(s, m), frame, ...stampOf(kids) });
/** Keep cabinets' entries, in one write. Rejects when the document's store is full even after
 * the entries for cabinets no longer in the model went: the caller says so, as a warning.
 * @param {[number, Kept][]} list @param {number[]} [gone] the cabinets these replaced: the next Undo brings them back */
async function remember(list, gone = []) {
  const all = await cabinets();
  for (const [id, e] of list) keep(all, id, e);
  // The void fillers' entries share the store: what they take comes off the cabinets' undone states. With no filler nothing changes.
  const voids = await storage.document.get(VOIDS);
  await storage.document.set(CABINETS, prune(all, liveKeysOf(all, await model.nodes()), BUDGET.cabinets - (voids ? JSON.stringify(voids).length : 0), gone.map((id) => `n${id}`)));
}
/** Keep them, and say so if they cannot be kept (the cabinet is made either way). @param {string} name @param {[number, Kept][]} list @param {number[]} [gone] the cabinets these replaced */
async function rememberOrWarn(name, list, gone = []) {
  try {
    await remember(list, gone);
    return true;
  } catch (e) {
    await ui.notify(`${name} is made, but its settings could not be kept in the document (${e instanceof Error ? e.message : String(e)}): it will not be edited as a cabinet. Delete cabinets you no longer need, or save and reopen.`, { kind: "warning" });
    return false;
  }
}

/** A store record read from the document, or an empty one. @param {unknown} v */
const record = (v) => /** @type {Record<string, any>} */ (v && typeof v === "object" && !Array.isArray(v) ? v : {});

/**
 * Everything a sync reads, read once and together (the calls go out at once): the groups and
 * instances, the selection (each item as the node it starts from), the open context, and what
 * is kept in the document. A sync used to ask for the whole node list three times and the
 * store five times for each click.
 * @typedef {{ nodes: import("sawhorse").Node[], byId: Map<number, import("sawhorse").Node>, kids: Map<number, number[]>, copies: Map<number, number[]>, starts: (number | null)[], context: number | null, cabinets: Record<string, Kept>, bases: Record<string, any>, last: number | null, legacy: number | null, ladders: import("./testcuts.js").LadderRecord | null, project: import("./project.js").Project | null }} Snapshot
 * @returns {Promise<Snapshot>}
 */
async function snapshot() {
  const [nodes, sel, doc, cabs, bs, last, legacy, ladders, proj] = await Promise.all([
    model.nodes(),
    model.selection(),
    model.document(),
    storage.document.get(CABINETS),
    storage.document.get(BASES),
    storage.document.get(LAST),
    storage.document.get("cabinet"),
    storage.document.get(LADDERS),
    projectNow(),
  ]);
  // A solid or a face selected starts from the group or instance it is in.
  const starts = await Promise.all(
    sel.map(async (it) => {
      if (it.kind === "instance" || it.kind === "group") return it.id;
      if (it.kind === "solid") return (await model.solid(it.id))?.parent ?? null;
      if (it.kind === "face") return (await model.solid(it.solid))?.parent ?? null;
      return null;
    }),
  );
  /** The instances of each component definition. @type {Map<number, number[]>} */
  const copies = new Map();
  for (const n of nodes) if (n.kind === "instance" && n.definition != null) copies.set(n.definition, [...(copies.get(n.definition) ?? []), n.id]);
  const snap = {
    nodes,
    byId: new Map(nodes.map((n) => [n.id, n])),
    kids: childrenOf(nodes),
    copies,
    starts,
    context: doc.context,
    cabinets: record(cabs),
    bases: record(bs),
    last: typeof last === "number" ? last : null,
    legacy: typeof legacy === "number" ? legacy : null,
    ladders: validLadderRecord(ladders),
    project: proj,
  };
  await recoverKitMarks(snap, doc.hash);
  return snap;
}

// Never write on open. The next rebuild packs the recovered setting along
// with the cabinet. Cache by model and record so panel refreshes do no geometry work.
let inspectedHash = "";
/** @type {Map<string, Sizes["valueLineMarks"]>} */
const inspectedKits = new Map();
/** @param {Snapshot} snap @param {string} hash */
async function recoverKitMarks(snap, hash) {
  if (hash !== inspectedHash) {
    inspectedKits.clear();
    inspectedHash = hash;
  }
  for (const [key, entry] of Object.entries(snap.cabinets)) {
    const raw = entry?.d ?? entry?.sizes;
    if (raw?.trashUnit !== "rv-4vlwcsc" || raw.layout !== "trash" || raw.valueLineMarks !== undefined) continue;
    const id = Number(key.split("/")[0].slice(1));
    const children = snap.kids.get(id);
    if (!children || keptFor(snap.cabinets, id, children)?.key !== key) continue;
    const m = keptMetric(entry, metric());
    const s = unpack(entry, m);
    if (!s) continue;
    const token = JSON.stringify([hash, key, entry]);
    if (!inspectedKits.has(token)) {
      const frame = validFrame(entry.frame);
      const world = compose(worldOf(snap.byId, id), frame ?? IDENTITY);
      const solids = (await model.solids()).filter(x => x.parent !== null && children.includes(x.parent));
      const faces = await Promise.all(solids.map(x => model.faces(x.id)));
      inspectedKits.set(token, rigid(world) ? savedMarks(s, m, world, faces.flat()) : "review");
    }
    const marks = inspectedKits.get(token);
    if (marks) snap.cabinets[key] = { ...entry, ...pack({ ...s, valueLineMarks: marks }, m) };
  }
}

/**
 * What is kept for an instance, if it is a cabinet of ours: its own entry (or, after an edit
 * in place was undone, the earlier one that describes its parts now), or, for a copy of a
 * cabinet (Move with Ctrl, copy and paste: another instance of its component), the
 * cabinet's. `owner` is the instance the entry is kept under.
 * @param {Snapshot} snap @param {import("sawhorse").Node} node
 * @returns {{ key: string, kept: Kept, owner: number } | null}
 */
function entryOf(snap, node) {
  if (node.kind !== "instance") return null;
  const own = keptFor(snap.cabinets, node.id, snap.kids.get(node.id) ?? []);
  if (own) return { ...own, owner: node.id };
  if (node.definition == null) return null;
  for (const other of snap.copies.get(node.definition) ?? []) {
    if (other === node.id) continue;
    const o = keptFor(snap.cabinets, other, snap.kids.get(other) ?? []);
    if (o) return { ...o, owner: other };
  }
  return null;
}

/** A cabinet of ours as the panel edits it: its node, its settings (null for a cabinet whose
 * settings were never kept), its frame, its own units, and the entry it was read from.
 * @typedef {{ node: import("sawhorse").Node, sizes: Sizes | null, frame: Frame, metric: boolean, key: string, owner: number, kept: Kept | null }} Focus */
/** @param {Snapshot} snap @param {import("sawhorse").Node} node @returns {Focus | null} */
function focusOf(snap, node) {
  const e = entryOf(snap, node);
  // A document from before settings were kept per cabinet names its one cabinet.
  if (!e) return node.kind === "instance" && node.id === snap.legacy ? { node, sizes: null, frame: IDENTITY, metric: metric(), key: "legacy", owner: node.id, kept: null } : null;
  const m = keptMetric(e.kept, metric());
  const s = unpack(e.kept, m);
  // A cabinet made before frames were kept was one assembly: its parts sit at its origin.
  return s ? { node, sizes: { ...s, name: node.name ?? s.name }, frame: validFrame(e.kept.frame) ?? IDENTITY, metric: m, key: `${e.key}|${e.kept.p ?? ""}`, owner: e.owner, kept: e.kept } : null;
}

/** The cabinet of ours the selection is in (or, with nothing selected, the one open for
 * editing), with its settings; null when the selection is anything else.
 * @param {Snapshot} [snap] @returns {Promise<Focus | null>} */
async function focused(snap) {
  const sn = snap ?? (await snapshot());
  const { byId, starts, context } = sn;
  /** @param {number | null | undefined} id */
  const climb = (id) => {
    for (let n = id == null ? undefined : byId.get(id); n; n = n.parent == null ? undefined : byId.get(n.parent)) {
      const f = focusOf(sn, n);
      if (f) return f;
    }
    return null;
  };
  /** @type {Focus | null} */
  let hit = null;
  for (const start of starts) {
    const f = climb(start);
    // Anything else in the selection, or two cabinets: not one cabinet to edit.
    if (!f || (hit && hit.node.id !== f.node.id)) return null;
    hit = f;
  }
  if (!starts.length) hit = climb(context);
  return hit;
}

/** A node's frame in the model: its parents' transforms, outermost first, then its own.
 * @param {Map<number, import("sawhorse").Node>} byId @param {number | null | undefined} id @returns {Frame} */
function worldOf(byId, id) {
  let m = IDENTITY;
  for (let n = id == null ? undefined : byId.get(id); n; n = n.parent == null ? undefined : byId.get(n.parent)) m = compose(/** @type {Frame} */ (n.transform), m);
  return m;
}

/** A cabinet of ours where it stands: its box and its own axes in the model (`world`), its
 * node, settings (in its own units, `metric`), kept frame, its parent's frame in the model,
 * and the entry it was read from.
 * @typedef {import("./row.js").Cab & { node: import("sawhorse").Node, sizes: Sizes, frame: Frame, parent: Frame, metric: boolean, owner: number, kept: Kept }} Placed */
/** The cabinets already read from a snapshot: one change or click asks for them several times over, and a snapshot never changes.
 * @type {WeakMap<Snapshot, Placed[]>} */
const placedIn = new WeakMap();
/** Every cabinet of ours in the model (copies too), and the nodes by id. The list is shared: copy it to change it. @param {Snapshot} [snap] */
async function placed(snap) {
  const sn = snap ?? (await snapshot());
  const { byId } = sn;
  const known = placedIn.get(sn);
  if (known) return { list: known, byId };
  /** @type {Placed[]} */
  const list = [];
  for (const node of sn.nodes) {
    const e = node.kind === "instance" ? focusOf(sn, node) : null;
    if (!e || !e.sizes || !e.kept) continue;
    // A frame that cannot be read (a damaged or hand-made document): its parts sit at its origin.
    const frame = e.frame;
    const parent = worldOf(byId, node.parent);
    const world = compose(compose(parent, /** @type {Frame} */ (node.transform)), frame);
    const s = e.sizes;
    list.push({ id: node.id, name: s.name, width: s.width, depth: s.depth, height: s.height, world, ends: trimEnds(s), node, sizes: s, frame, parent, metric: e.metric, owner: e.owner, kept: e.kept });
  }
  placedIn.set(sn, list);
  return { list, byId };
}

/** The transform op that moves a cabinet to stand at `world` (in its parent's axes, as ops take it). @param {Placed} c @param {Frame} world */
const moveTo = (c, world) => /** @type {import("sawhorse").Transform} */ (compose(compose(compose(invert(c.parent), world), invert(c.frame)), invert(/** @type {Frame} */ (c.node.transform))));
/** The transform op that slides a node by `v` (model axes). @param {Frame} parent @param {[number, number, number]} v */
const slide = (parent, v) => /** @type {import("sawhorse").Transform} */ (compose(compose(invert(parent), translation(v)), parent));

/** Where a new cabinet goes: against the last cabinet worked on, or apart. Kept for next time.
 * `deadRight` and `deadLeft`: at a dead corner, a filler strip on each row closing the corner (deadcorner.js).
 * @typedef {import("./row.js").Place | "deadRight" | "deadLeft" | "apart"} PlaceNew */
let place = /** @type {PlaceNew} */ ("right");
let filler = 0;
/** The depth of a cabinet over the room's refrigerator (kept for next time): 24 in to start, the owner's figure. */
let overDepth = 24 * IN;
/** A setting kept with the document, and in the app for the next new document: the document's own value, else the app's
 * (written to the document then), else nothing. Checked by the caller. @param {string} key @returns {Promise<unknown>} */
async function keptSetting(key) {
  const own = await storage.document.get(key);
  if (own !== undefined) return own;
  const app = await storage.app.get(key);
  if (app !== undefined) void storage.document.set(key, app);
  return app;
}
/** Write a setting to both stores. @param {string} key @param {unknown} value */
function keepSetting(key, value) {
  void storage.app.set(key, value);
  void storage.document.set(key, value);
}
/** Where the next cabinet goes, the corner filler and the depth over the fridge, as this document keeps them. */
async function loadPlacing() {
  place = /** @type {PlaceNew} */ (readPlace(await keptSetting("place")));
  filler = readLength(await keptSetting("filler"), fillerStart(metric()), true);
  overDepth = readLength(Number(await keptSetting("overDepth")), 24 * IN);
}
await loadPlacing();
/** The cabinet a new one goes against (the one edited, else the last made or edited), named. @type {{ id: number, name: string } | null} */
let anchor = null;
const LAST = "last";

/** The last update sent to each panel, as JSON: one saying nothing new is not sent (most syncs
 * change nothing a panel shows). Forgotten when the panel's body is replaced. */
const lastSent = new Map();
/** @param {import("sawhorse").Panel} p @param {Record<string, Record<string, unknown>>} fields */
async function send(p, fields) {
  const key = JSON.stringify(fields);
  if (lastSent.get(p.id) === key) return;
  lastSent.set(p.id, key);
  await p.update({ fields });
}

/** A drawer box of any kind (drawers, or the trash pull-out). */
const hasDrawers = () => hasFaces(sizes);
const isTrash = () => sizes.layout === "trash";
/** A bought trash pull-out (TRASH_KITS): no drawer box and no runners of ours. */
const isKit = () => isTrash() && sizes.trashUnit !== "built";
/** A drawer box built here, on Blum runners. */
const builtDrawers = () => hasBoxes(sizes) && !isKit();
const hasDoors = () => doorsIn(sizes);
const hasShelves = () => takesShelves(sizes);
const drawerHoles = () => sizes.drawerPull === "center" || sizes.drawerPull === "top";

/** The runner lengths of the chosen runner and catalogue, with Automatic first. */
const runnerOptions = () => [
  { value: "0", label: "Automatic: longest that fits" },
  ...runnerLine(sizes).lengths.map((r) => ({ value: String(r.nl), label: `${r.nl} mm${sizes.catalog === "us" ? ` (${Math.round(r.nl / 25.4)} in)` : ""} · ${r.part}` })),
];
/** Panel values into sizes: a select's value is text, and two selects stand for two settings. @param {Record<string, unknown>} values */
const read = (values) => {
  const v = { ...values };
  for (const k of Object.keys(v)) if (k === "reviewOpen" || k.startsWith("siteCheck")) delete v[k];
  if (typeof v.runner === "string") v.runner = Number(v.runner) || 0;
  if (typeof v.bandCount === "string") v.bandCount = Number(v.bandCount) || 1;
  // Blum's boring distance is in millimetres whatever the document's units.
  if (typeof v.cupDistance === "string") v.cupDistance = Number(v.cupDistance) * MM;
  if (typeof v.confirmatLength === "string") v.confirmatLength = Number(v.confirmatLength) || 0;
  // Shop sizes: the box stands for the step (1/32 in, 1 mm), kept on the cabinet; off, none.
  if (typeof v.shopOn === "boolean") v.shopStep = v.shopOn ? shopStepOf(sizes) || shopStepStart(metric()) : 0;
  // One select stands for the dados and the fastener: blind dados, butt joints, dowels or Confirmat.
  if (v.joinery === "dado" || v.joinery === "butt") Object.assign(v, { dados: v.joinery === "dado", fastener: "none" });
  else if (v.joinery === "dowels" || v.joinery === "confirmat") Object.assign(v, { dados: false, fastener: v.joinery });
  if (v.backType === "groove" || v.backType === "butt") Object.assign(v, { back: true, backMount: v.backType });
  else if (v.backType === "none") v.back = false;
  for (const k of ["preset", "sheet", "pullsFrom", "lamPickEdges", "lamPickFronts", "lamPickUnder", "view", "joinery", "backType", "shopOn", "place", "filler", "stripOn", "measurePans", ...Object.keys(cookwareFields), ...TEST_FIELDS, ...SECTIONS.map((x) => x.id)]) delete v[k];
  return normalize({ ...sizes, .../** @type {Partial<Sizes>} */ (v) }, metric());
};

/** The project's sheets as a select: each by name and measured thickness, or "Typed by hand" (the
 * thicknesses under it are whatever is typed). Picking one sets the carcass and drawer face
 * thickness and the cabinet's `stock` together. @param {Sizes} s @returns {Field} */
function sheetField(s) {
  const sheets = project?.stocks ?? [];
  const at = sheets.findIndex((x) => x.name === s.stock && Math.abs(x.thickness - s.thickness) < 1e-9 && (s.dealerFronts || Math.abs(x.thickness - s.frontThickness) < 1e-9));
  return pick("sheet", "Sheet", at < 0 ? "typed" : String(at), [...sheets.map((x, i) => /** @type {[string, string]} */ ([String(i), `${x.name || "Carcass"} · ${exactThickness(x.thickness, metric())}`])), ["typed", "Typed by hand"]]);
}

/** The doors' and drawer faces' sheet as a select: "As the box", a project sheet (its thickness
 * and name for the doors and the faces), or "Typed by hand". @param {Sizes} s @returns {Field} */
function frontsField(s) {
  const sheets = project?.stocks ?? [];
  const same = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) < 1e-9;
  const box = !(s.doorThickness > 0) && !s.doorStock && same(s.frontThickness, s.thickness);
  const at = sheets.findIndex((x) => s.doorStock === x.name && same(x.thickness, doorCore(s)) && same(x.thickness, s.frontThickness) && s.doorThickness > 0);
  return pick("frontsSheet", "Fronts sheet", box ? "box" : at < 0 ? "typed" : String(at), [["box", "As the box"], ...sheets.map((x, i) => /** @type {[string, string]} */ ([String(i), `${x.name || "Carcass"} · ${exactThickness(x.thickness, metric())}`])), ["typed", "Typed by hand"]]);
}

/** @param {string} id @param {string} label @param {number} value */
const len = (id, label, value) => /** @type {Field} */ ({ type: "number", id, label, unit: "length", value, min: 0 });
/** @param {string} id @param {string} label @param {string} value @param {[string, string][]} options */
const pick = (id, label, value, options) => /** @type {Field} */ ({ type: "select", id, label, value, options: options.map(([v, l]) => ({ value: v, label: l })) });
/** The shelf type, and the slots' spacing when they are chosen. @param {import("./cabinet.js").Sizes} s @returns {Field[]} */
const shelfTypeFields = (s) => [
  pick("shelfType", "Shelf type", s.shelfType, [["adjustable", "Adjustable, on pins"], ["fixed", "Fixed, in dados"], ["slots", "Slots: slide in from the front"]]),
  ...(s.shelfType === "slots"
    ? [len("slotStep", "Slot spacing", s.slotStep ?? 0), help("Dados open at the front, stopped at the back.", "A row of slots up each side, a shelf's thickness wide, cut at Dado depth. Any shelf goes in any slot. None is cut across a hinge plate or a joint. The spacing is a starting value: 2 in (50 mm).")]
    : []),
];
/** One short line of help under a field; `why` (the reasons, sources, standards) is folded under "Why?". @param {string} text @param {string} [why] */
const help = (text, why) => /** @type {Field} */ (why ? { type: "note", text, more: why, tone: "info" } : { type: "note", text, tone: "info" });
/** A small heading inside a group, in capitals so it reads apart from help. @param {string} text */
const heading = (text) => /** @type {Field} */ ({ type: "note", text: text.toUpperCase() });

const f = (/** @type {number} */ m) => units.format(m);
/** A length for a sentence that stands alone, with the document's unit (f has none: the fields carry it), and text of such lengths with the unit once after it. */
const { said, unit } = writers(units);
const stock = (/** @type {number} */ m) => exactThickness(m, metric()).replace(/ (in|mm)$/, "");
/** A length as the document writes it, but exact where its precision would round ("~ 24" for 23 31/32 in). */
const exact = (/** @type {number} */ m) => {
  const t = f(m);
  return t.startsWith("~ ") ? stock(m) : t;
};
/** A sheet's thickness exactly, with its unit: "23/32 in" (inch documents), "18 mm" (metric). */
const thick = (/** @type {number} */ m) => exactThickness(m, metric());
/** The same, with the document's unit: "23 31/32 in". */
const exactSaid = (/** @type {number} */ m) => unit(exact(m));

/** What the Joinery select says for each choice. */
const JOINERY = { dado: "Blind dados", butt: "Butt joints", dowels: "Dowels", confirmat: "Confirmat screws" };
/** Which Joinery choice the settings are. @param {Sizes} s @returns {keyof typeof JOINERY} */
const joineryOf = (s) => (s.dados ? "dado" : s.fastener === "none" ? "butt" : s.fastener);

/** A closed group's one line: its first three items, then "…" when there are more (items are joined by " · "). @param {string} text */
const capSummary = (text) => {
  const items = text.split(" · ");
  return items.length > 3 ? `${items.slice(0, 3).join(" · ")} · …` : text;
};

/** The panel's groups, in a cabinet shop's order. Each says what is in it while closed. */
const SECTIONS = [
  { id: "secSize", label: "1 · Size", applies: () => true, summary: () => `${unit(`${f(sizes.width)} × ${f(sizes.height)} × ${f(sizes.depth)}`)} · ${sizes.base === "toekick" ? `${said(sizes.toeKick)} toe kick` : "no toe kick"}` },
  {
    id: "secLayout",
    label: "2 · Layout",
    applies: () => true,
    summary: () => {
      const s = sizes;
      const shelves = s.shelves ? `${s.shelves} ${s.shelfType === "slots" ? "slotted" : s.shelfType === "adjustable" ? "adjustable" : "fixed"} ${s.shelves === 1 ? "shelf" : "shelves"}` : "no shelves";
      const drawers = `${s.drawers} ${s.drawers === 1 ? "drawer" : "drawers"}`;
      if (s.layout === "sections") return sectionsText(s);
      if (s.layout === "doors") return `Doors · ${shelves}`;
      if (s.layout === "shelves") return `Open · ${shelves}`;
      if (s.layout === "drawers") return `${drawers} · ${s.drawerFronts === "graduated" ? `${said(s.drawerFront)} top, rest equal` : "equal fronts"}`;
      if (s.layout === "mixed") return `${drawers} over a door · ${shelves}`;
      if (s.trashUnit !== "built") return `Trash · ${TRASH_KITS[s.trashUnit].label}`;
      return `Trash · ${s.trashBins === "one" ? "one bin" : s.trashBins === "side" ? "two side by side" : "two front to back"} · ${s.bin === "custom" ? "measured bins" : BINS[s.bin].label.replace("Rev-A-Shelf ", "")}`;
    },
  },
  {
    id: "secFronts",
    label: "3 · Fronts and pulls",
    applies: () => sizes.layout !== "shelves",
    summary: () => `${sizes.front === "overlay" ? "Full overlay" : "Inset"} · ${said(sizes.gap)} gaps${sizes.grainMatch ? " · grain-matched" : ""}${hasDoors() ? ` · hinged ${blindOn(sizes) ? (sizes.blind === "right" ? "left" : "right") : sizes.doors === "two" ? "both sides" : sizes.hingeSide}` : ""}`,
  },
  {
    id: "secMaterials",
    label: "4 · Materials",
    applies: () => true,
    summary: () => [`${thick(sizes.thickness)} carcass`, ...(hasDoors() && sizes.doorThickness > 0 ? [`${thick(sizes.doorThickness)} doors`] : []), ...(hasDrawers() ? [`${thick(sizes.frontThickness)} faces`, `${thick(sizes.drawerThickness)} boxes`] : []), `${thick(sizes.backThickness)} back`].join(" · "),
  },
  {
    id: "secBuild",
    label: "5 · Construction",
    applies: () => true,
    summary: () => [JOINERY[joineryOf(sizes)], ...(sizes.dados && sizes.dadoEnd === "through" ? ["through dados"] : []), ...(shelvesIn(sizes) && sizes.shelfType === "adjustable" && sizes.lineBoring === "full" ? ["full-height pins"] : []), ...(sizes.drawerCorner === "step" && builtDrawers() && !isTrash() ? ["stepped drawer corners"] : []), !sizes.back ? "no back" : sizes.backMount === "groove" ? "back in a groove" : "back between the sides", sizes.top === "stretchers" ? "stretchers" : "full top", ...(sizes.nailers !== "none" ? ["nailers"] : [])].join(" · "),
  },
  {
    id: "secHardware",
    label: "6 · Hardware",
    applies: () => sizes.layout !== "shelves" || sizes.shelfType === "adjustable",
    summary: () => [sizes.hardware ? "Holes drilled" : "No hardware holes", ...(builtDrawers() ? [runnerLine(sizes).name] : []), ...(hasDoors() ? [sizes.zenyoung ? "Zenyoung · no door pull" : sizes.hingeClose === "push" ? "Push to open · no pull" : "Blum CLIP top"] : [])].join(" · "),
  },
  { id: "secCnc", label: "7 · CNC", applies: () => true, summary: () => `${exactThickness(sizes.bit, metric())} bit · ${exactThickness(sizes.fit, metric())} joint clearance` },
  { id: "secCuts", label: "8 · Cuts and holes", applies: () => true, summary: () => "Every cut and hole, and how it is made" },
  { id: "secTests", label: "9 · Test cuts", applies: () => true, summary: () => `${TEST_TITLES[testKind]} · prove the setup before the real sheet` },
  { id: "secBand", label: "10 · Edge banding", applies: () => true, summary: () => bandSummary() },
  { id: "secTrim", label: "11 · Ends, fillers and openings", applies: () => true, summary: () => trimSummary() },
];

/** What the Ends, fillers and openings group says while closed. */
function trimSummary() {
  const s = sizes;
  /** @type {string[]} */
  const out = [];
  for (const [side, kind, w] of /** @type {const} */ ([["left", s.endLeft, s.fillerLeft], ["right", s.endRight, s.fillerRight]])) {
    if (kind === "panel") out.push(`${side} end panel`);
    else if (kind === "laminate") out.push(`${side} laminate ${exactThickness(lamOn(s) ? sheetOf(s).thickness : s.endLaminate, metric())}`);
    else if (kind === "filler" || kind === "scribe") out.push(`${side} ${kind === "scribe" ? "scribe filler" : "filler"} ${said(w)}`);
  }
  for (const [side, kind, w] of /** @type {const} */ ([["left", s.openLeft, s.openLeftWidth], ["right", s.openRight, s.openRightWidth]])) if (kind !== "none") out.push(`${APPLIANCES[kind].short.toLowerCase()} ${side}${w > 0 ? ` ${said(w)}` : ""}`);
  if (blindOn(s)) out.push(`blind ${s.blind} ${said(s.blindWidth)}`);
  if (s.base === "toekick" && s.kickSkin !== "none") out.push("kick skin");
  if (apronOn(s)) out.push("farmhouse sink");
  else if (bowlOn(s)) out.push("undermount sink");
  else if (s.sinkWidth > 0 || s.sinkApron) out.push(s.sinkApron ? "farmhouse sink" : `${said(s.sinkWidth)} sink`);
  if (s.otr) out.push("over a microwave");
  if (!out.length) return "Nothing beside it: no end panels, fillers or openings";
  const text = out.join(" · ");
  return text[0].toUpperCase() + text.slice(1);
}

/** One laminate pick on a cabinet (laminateFields). @param {Sizes} s @param {string} id @param {string} to @returns {Sizes} */
function pickLaminate(s, id, to) {
  const lam = laminateFor(s);
  if (!lam) return s;
  const on = { ...s, lamName: lam.name, lamThick: lam.thickness };
  const { lamEdges: _e, ...noStrips } = on;
  const { lamFronts: _f, ...bareFronts } = on;
  const { lamUnderName: _n, lamUnderThick: _t, ...noOther } = on;
  const h = project?.facing?.sheets;
  if (id === "lamPickEdges") return to === "strips" ? { ...on, ...facingPatch(lam), bandPremill: 0, lamEdges: true } : { ...noStrips, band: to === "roll" };
  if (id === "lamPickFronts") return to === "both" ? { ...on, lamFronts: true } : bareFronts;
  if (to !== "other") return { ...noOther, lamUnder: to === "same" ? "same" : "none" };
  return s.lamUnder === "other" ? s : h?.under === "other" ? { ...on, lamUnder: "other", lamUnderName: h.underName, lamUnderThick: h.underThickness } : s;
}

/** What the Edge banding group says while closed: off, or which parts take which band. */
function bandSummary() {
  const s = sizes;
  if (lamOn(s)) return [sheetOf(s).name, s.band ? (lamStrips(s) ? "edge strips" : "banded edges") : "bare edges", ...(frontLam(s) && hasFronts() ? ["both faces of the fronts"] : []), ...(underLam(s) ? ["underneath"] : [])].join(" · ");
  if (!s.band) return "Off · cut at the finished sizes, no edges banded";
  const list = bandList(s, planMetric());
  const mm = (/** @type {import("./cabinet.js").BandPick} */ p) => {
    const b = list[Number(p) - 1];
    return b ? thick(b.thickness) : "?";
  };
  const on = /** @type {[import("./cabinet.js").BandPick, string][]} */ ([
    [s.bandFronts, "fronts"],
    [s.bandCarcass, "carcass edges"],
    [s.bandShelves, "shelves"],
  ]).filter(([p]) => p !== "none");
  return on.length ? on.map(([p, w]) => `${w} ${mm(p)}`).join(" · ") : "On · no part picked";
}

/** How a pull is drawn. @param {"doorLook" | "drawerLook"} id @param {string} value @param {import("./pullstyle.js").Look[]} looks */
const lookField = (id, value, looks) => pick(id, "Style", value, [["", "Holes only, not drawn"], ...looks.map((k) => /** @type {[string, string]} */ ([k, LOOKS[k]]))]);
/** A pull in a few words: "Bar, 128 mm". @param {string} pull doorPull or drawerPull @param {Sizes["drawerLook"]} look @param {number} spacing */
const pullWords = (pull, look, spacing) =>
  pull === "none" ? "none" : pull === "goldenwarm" ? "edge pull" : look === "knob" ? "knob" : `${look ? LOOKS[look].toLowerCase() : "holes only"}, ${said(spacing)}`;

/** The doors' and drawers' pulls. With the project's, one choice: the project's, or this cabinet's own and then every field of them.
 * @param {Sizes} s @returns {Field[]} */
function pullFields(s) {
  /** @type {Field[]} */
  const out = [];
  const rule = projectPulls();
  const doors = hasDoors() && !s.zenyoung && s.hingeClose !== "push";
  if (rule && (doors || hasDrawers())) {
    const own = s.ownPulls || pullsDiffer(s, rule) !== null;
    out.push(heading("Pulls"), pick("pullsFrom", "Pulls", own ? "own" : "project", [["project", "The project's"], ["own", "This cabinet's own"]]));
    if (!own) {
      const drawn = (doors && s.doorLook && s.doorPull !== "none") || (hasDrawers() && s.drawerLook && s.drawerPull !== "none");
      const words = [...(doors ? [`Doors: ${pullWords(s.doorPull, s.doorLook, s.doorPullSpacing)}`] : []), ...(hasDrawers() ? [`Drawers: ${pullWords(s.drawerPull, s.drawerLook, s.pullSpacing)}`] : [])];
      out.push(help(`${words.join(" · ")}${drawn ? ` · ${PULL_FINISHES[s.pullFinish].label.toLowerCase()}` : ""}.`, "Set once for every cabinet in Project setup, under Hardware."));
      return out;
    }
  }
  const edge = project?.pulls?.goldenwarm || s.doorPull === "goldenwarm" || s.drawerPull === "goldenwarm";
  const options = /** @type {[string,string][]} */ (edge ? [["goldenwarm", "Goldenwarm · champagne bronze"]] : []);
  if (hasDoors()) {
    out.push(heading("Door pull"));
    if (s.zenyoung) out.push(help("Handleless · Zenyoung latch selected in Hardware."));
    else if (s.hingeClose === "push") out.push(help("Handleless · Push to open is selected in Hardware."));
    else out.push(pick("doorPull", "Pull", s.doorPull, [...options, ["vertical", "Vertical"], ["horizontal", "Horizontal"], ["none", "None"]]));
    if (doors && s.doorPull !== "none" && s.doorPull !== "goldenwarm") {
      out.push(lookField("doorLook", s.doorLook, DOOR_LOOKS));
      const several = sectionsOf(s).filter((x) => x.inside !== "drawers" && x.front === "door").length > 1;
      if (several) out.push(help("The top door is pulled at its bottom, the ones under it at their tops."));
      else out.push(pick("doorPullFrom", "Measure from", s.doorPullFrom, [["top", "Top (base cabinets)"], ["bottom", "Bottom (wall cabinets)"]]));
      out.push(len("doorPullEnd", several ? "From that end" : s.doorPullFrom === "top" ? "From the top" : "From the bottom", s.doorPullEnd), len("doorPullEdge", "From the edge", s.doorPullEdge), ...(s.doorLook === "knob" ? [] : [len("doorPullSpacing", "Hole spacing", s.doorPullSpacing)]));
      out.push(help("To the nearer hole, on the edge away from the hinges. Spacing is centre to centre."));
    }
  }
  if (hasDrawers()) {
    out.push(heading("Drawer pull"));
    out.push(pick("drawerPull", "Pull", s.drawerPull, [...options, ["center", "Centred"], ["top", "Near the top"], ["notch", "Finger notch"], ["none", "None"]]));
    if (s.drawerPull === "notch") out.push(len("notchWidth", "Notch width", s.notchWidth), len("notchDepth", "Notch depth", s.notchDepth));
    else if (drawerHoles()) {
      out.push(lookField("drawerLook", s.drawerLook, DRAWER_LOOKS));
      if (s.drawerPull === "top") out.push(len("drawerPullFromTop", "From the top", s.drawerPullFromTop));
      if (s.drawerLook !== "knob") out.push(len("pullSpacing", "Hole spacing", s.pullSpacing));
      out.push(len("drawerTwoAt", "Two pulls from (0: never)", s.drawerTwoAt));
    }
  }
  if ((!s.zenyoung && s.doorPull === "goldenwarm") || s.drawerPull === "goldenwarm") {
    out.push(help(s.hardware ? "Goldenwarm · 128 mm centers · blind pilots on the back" : "Goldenwarm · turn on hardware drilling to cut the pilots."));
  }
  if ((doors && s.doorPull !== "none" && s.doorPull !== "goldenwarm") || (hasDrawers() && drawerHoles())) {
    if ((hasDoors() && s.doorLook) || (hasDrawers() && s.drawerLook)) out.push(pick("pullFinish", "Finish", s.pullFinish, Object.entries(PULL_FINISHES).map(([k, f]) => /** @type {[string, string]} */ ([k, f.label]))));
    out.push(len("pullHole", "Pull hole", s.pullHole));
    if (!s.hardware) out.push(help("Pull holes are drilled when Drill hinge, runner and pull holes (6 · Hardware) is on."));
  }
  return out;
}

/** The fields of the open group. @returns {Field[]} */
function details() {
  const s = sizes;
  /** @type {Field[]} */
  const out = [];
  if (view === "secSize") {
    out.push(len("width", "Width", s.width), len("height", "Height", s.height), len("depth", "Depth", s.depth));
    out.push(pick("base", "Toe kick", s.base, [["toekick", "Notched into the sides"], ["none", "None (on a separate base)"]]));
    if (s.base === "toekick") out.push(len("toeKick", "Kick height", s.toeKick), len("toeSetback", "Kick setback", s.toeSetback));
    out.push(help("Height includes the toe kick. Depth is the box, without the doors."));
    out.push({ type: "note", id: "finishedSize", text: finishedLine(s, exactSaid), tone: "info" });
    if (project?.base === "frame") out.push(help("Project: ladder base, no toe kicks."));
    if (project?.heights) out.push(help(`Project: counter ${said(project.heights.counter)}, uppers to ${said(heightsOf(project.heights, project.base, project.grid).upperTop)}.`));
  } else if (view === "secLayout") {
    out.push(pick("layout", "Style", s.layout, [["doors", "Doors and shelves"], ["drawers", "Drawers"], ["mixed", "Drawers over a door"], ["trash", "Trash pull-out"], ["shelves", "Open shelves"], ["sections", "Sections, each its own"]]));
    if (s.panSide) out.push(help("Edit pan storage above. Change Style to remove the rack."));
    else if (s.spice) out.push(...shelfTypeFields(s));
    else if (s.layout === "sections") out.push(...sectionFields(s));
    else if (hasShelves()) {
      out.push({ type: "number", id: "shelves", label: "Shelves", unit: "count", value: s.shelves, min: 0, max: 20 });
      if (s.shelves) out.push(...shelfTypeFields(s));
    }
    if (s.layout === "drawers" || s.layout === "mixed") out.push({ type: "number", id: "drawers", label: "Drawers", unit: "count", value: s.drawers, min: 0, max: 8 });
    if (s.layout === "drawers") out.push(pick("drawerFronts", "Drawer heights", s.drawerFronts, [["equal", "All equal"], ["graduated", "Short top drawer, rest equal"]]));
    if (s.layout === "mixed" || (s.layout === "drawers" && s.drawerFronts === "graduated")) out.push(len("drawerFront", s.layout === "mixed" ? "Drawer face height" : "Top face height", s.drawerFront));
    if (hasDoors() && blindOn(s)) out.push(help("Blind corner: one door, hinged away from the corner."));
    else if (hasDoors()) {
      out.push(pick("doors", "Doors", s.doors, [["auto", `Automatic: a pair over ${metric() ? "609.6 mm" : "24 in"}`], ["one", "Single"], ["two", "Double"]]));
      if (s.doors !== "two") out.push(pick("hingeSide", "Hinge side", s.hingeSide, [["left", "Left"], ["right", "Right"]]));
    }
    if (bowlOn(s) || (s.layout === "doors" && (s.top === "stretchers" || apronOn(s)))) out.push(...sinkFields(s));
    if (isTrash()) out.push(pick("trashUnit", "Pull-out", s.trashUnit, [["built", "Built here · Blum runners"], ...Object.entries(TRASH_KITS).map(([k, x]) => /** @type {[string, string]} */ ([k, `${x.label} · bought, ${x.open.width} in inside`]))]));
    if (isKit()) {
      const k = TRASH_KITS[/** @type {keyof typeof TRASH_KITS} */ (s.trashUnit)];
      out.push(help(`Needs ${k.open.width} × ${k.open.depth} × ${k.open.height} in inside. One 50 qt bin; screws to the bottom, front on its brackets.`));
      if (s.trashUnit === "rv-4vlwcsc") {
        const state = s.valueLineMarks;
        /** @type {[string, string][]} */
        const options = [["off", "Off"], ["checked", "Fit checked · 8 marks"]];
        if (state === "saved") options.push(["saved", "Keep 8 saved marks"]);
        if (state === "review") options.push(["review", "Review saved marks"]);
        out.push(pick("valueLineMarks", "Kit marks", state ?? "off", options),
          help("The 310 mm bracket spacing is a shop choice. Leave marks off unless all four floor slots and all four door holes match.",
            "With the strap ¾ in back, check slots 43.74 and 507.98 mm from the finished front, 171.04 mm apart. Check bracket holes 81.88 and 233.88 mm above the cabinet floor. Each mark is 4 mm across and 2 mm deep."));
      } else if (k.screws) {
        out.push({ type: "checkbox", id: "hingeMarks", label: "Mark its screws", value: s.hingeMarks === true });
        if (s.hingeMarks && s.front !== "overlay") out.push(help("Not cut with an inset front: use the template in the pull-out's box."));
        else if (s.hingeMarks && frontLam(s)) out.push(help("Not cut on the front: the laminate you glue on after would cover the marks."));
      }
    } else if (isTrash()) {
      out.push(pick("trashBins", "Bins", s.trashBins, [["deep", "Two, front to back"], ["side", "Two, side by side"], ["one", "One"]]));
      out.push(pick("bin", "Bin", s.bin, [...Object.entries(BINS).map(([k, b]) => /** @type {[string, string]} */ ([k, b.label])), ["custom", "Other: measure it"]]));
      if (s.bin === "custom") {
        out.push(len("binWidth", "Cutout, side to side", s.binWidth), len("binLength", "Cutout, front to back", s.binLength), len("binHeight", "Frame height", s.binHeight));
        const room = binRoom(s, metric());
        out.push(help("Measure the bin just under its rim for the cutout.", `Measure the rim's height with the bin standing on the floor for the frame.${room ? ` This cabinet takes cutouts up to ${unit(`${f(room.across)} × ${f(room.deep)}`)}.` : ""}`));
      } else {
        const b = BINS[s.bin];
        out.push(help("Each bin hangs by its rim in a cutout.", `The cutout is sized from Rev-A-Shelf's drawing (${b.cut[0]} × ${b.cut[1]} in minimum opening), its bottom 1/4 in off the tray floor. Other brands differ: pick Other and measure.`));
      }
      out.push(len("trayHeight", "Tray side height", s.trayHeight));
    }
  } else if (view === "secFronts") {
    out.push(pick("front", "Mounting", s.front, [["overlay", "Full overlay"], ["inset", "Inset"]]), len("gap", "Reveal gap", s.gap));
    out.push(help(s.front === "overlay" ? "Gap between fronts; half of it at the cabinet's edges." : "Gap all round each front, inside the opening."));
    if (project?.shared?.front || project?.shared?.gap) out.push(help(`Project: ${[...(project.shared.front ? [SHARED.front[project.shared.front].toLowerCase()] : []), ...(project.shared.gap ? [`${said(project.shared.gap)} gaps`] : [])].join(", ")}.`));
    out.push({ type: "checkbox", id: "grainMatch", label: "Grain-matched fronts", value: s.grainMatch });
    out.push(
      s.grainMatch
        ? help(
            "Fronts are cut from one panel, so the grain runs on between them.",
            "Cut from one panel in the order they stand, a kerf apart: the grain runs on from front to front, jumping only by the gap the router leaves between them (Nesting's Kerf; the reveal gap is a separate number). Needs one column of fronts, the grain one way (Materials › Grain) and one thickness. Vertical grain is cut end to end, grain across side by side. A stack longer than the sheet is reported in Nesting, never split.",
          )
        : help("Off: each front is nested on its own."),
    );
    out.push(...pullFields(s));
  } else if (view === "secMaterials") {
    if (project?.stocks.length) out.push(sheetField(s));
    out.push(len("thickness", hasDoors() && !s.dealerFronts ? "Carcass, doors" : "Carcass", s.thickness));
    if (hasDoors()) out.push(/** @type {Field} */ ({ type: "number", id: "doorThickness", label: "Doors (0: as the box)", unit: "length", min: 0, ...(s.doorThickness > 0 ? { value: s.doorThickness } : {}) }));
    if (hasDrawers()) out.push(len("frontThickness", "Drawer faces", s.frontThickness));
      if (builtDrawers()) out.push(len("drawerThickness", "Drawer boxes", s.drawerThickness));
    out.push(len("backThickness", hasDrawers() ? "Back, bottoms" : "Back", s.backThickness));
    if (project?.stocks.length && (hasDoors() || hasDrawers())) out.push(frontsField(s));
    out.push(help("Measure each sheet: every joint is cut to it.", `"3/4" plywood is usually 23/32. For a 4 × 4 bed: Nesting › Stock › Use 4 × 4 plywood.`));
    out.push({ type: "checkbox", id: "shopOn", label: metric() ? "Sizes to the whole mm" : "Sizes to 1/32 in", value: shopStepOf(s) > 0 });
    out.push(help(`Every part you measure is a whole ${metric() ? "millimetre" : "1/32 in"}: no 22.9566 in.`, `Rails, shelves, backs, fronts, kicks and drawer bottoms are rounded down, never up: a joint only gets looser, by at most half a step a side, and the gaps between fronts a hair wider. A part banded only at its front loses it at its back edge, by the wall: fronts stay flush. A sanded 3/4 in sheet may itself be 1/64 in off (the US plywood standard, PS 1-22).${!metric() && s.catalog !== "eu" ? ` Drawer sides are Blum's whole inch (533 mm is "21 in" on Blum's sheet).` : ""} A drawer box's inside width stays the opening less 42 mm, as Blum asks.`));
    if (shopStepOf(s) > 0) {
      if (s.otrAccess || s.bowl === "kguw2-33mbl") out.push(help("The appliance keeps full-depth panels off the rounding grid."));
      else out.push({ type: "checkbox", id: "exactDepth", label: "Keep exact box depth after banding", value: !!s.exactDepth });
    }
    out.push(heading("Grain"));
    if (hasDoors() || isTrash()) out.push(pick("grainDoors", isTrash() ? "Pull-out front" : "Doors", s.grainDoors, [["vertical", "Vertical"], ["horizontal", "Across"]]));
    if (hasDrawers() && !isTrash()) out.push(pick("grainFronts", "Drawer faces", s.grainFronts, [["horizontal", "Across"], ["vertical", "Vertical"]]));
    out.push(pick("grainSides", "Sides", s.grainSides, [["vertical", "Vertical"], ["any", "Free to turn"]]));
    out.push(pick("grainHidden", "Inside parts", s.grainHidden, [["any", "Free to turn"], ["length", "Along their length"]]));
    out.push(help("Free to turn lets nesting rotate a part to save plywood.", "The parts: the bottom, stretchers, back, toe kick, nailers and drawer boxes. Shelves always run along their span, where plywood is stiffest."));
  } else if (view === "secBuild") {
    out.push(pick("joinery", "Joinery", joineryOf(s), /** @type {[string, string][]} */ (Object.entries(JOINERY))));
    if (s.dados) {
      out.push(pick("dadoEnd", "Dado ends", s.dadoEnd, [["stopped", "Stopped short of the front"], ["through", "Through, out the front"]]));
      out.push(len("dadoDepth", "Dado depth", s.dadoDepth));
      // A through dado has no stop: the field is left out.
      if (s.dadoEnd === "stopped") out.push(len("dadoStop", "Dado stop", s.dadoStop));
      out.push(s.dadoEnd === "through" ? help("Dados run out of the front, so the rails are plain rectangles (no notches).", "Not with inset fronts, fixed shelves or edge banding on the carcass: those are refused.") : help("Dados stop short of the front so they don't show; the rails are notched to match."));
    } else if (s.fastener === "dowels") {
      out.push(help("8 mm dowels where the top, bottom and fixed shelves meet the sides.", `Häfele's layout: 37 mm from the front and back edges, at least 3 up to 18 in deep, 4 up to 24 in, those between on the 32 mm grid. The router drills the sides' holes, 11 mm deep; the rails' end holes, 25 mm deep, are listed for a doweling jig (Cuts and holes). The depths are Häfele's for its 8 mm assembly dowel.`));
    } else if (s.fastener === "confirmat") {
      out.push(pick("confirmatLength", "Confirmat length", String(s.confirmatLength), Object.entries(CONFIRMAT.lengths).map(([l, x]) => /** @type {[string, string]} */ ([l, `7 x ${l} mm · Häfele ${x.sku}`]))));
      out.push(help("Self-countersinking Confirmat screws: no countersink cut.", `The router drills a 7 mm through hole in the sides; the rails' 5 mm end pilots are listed for a jig, as deep as the screw maker's instructions give. Placed by ${CONFIRMAT_LAYOUT}.`));
    }
    out.push(pick("top", "Top", s.top, [["full", "Full panel"], ["stretchers", "Two stretchers"]]));
    if (s.top === "stretchers") out.push(len("stretcher", "Stretcher width", s.stretcher), help("Front and rear, under the countertop: open for a sink.", !s.dados && s.fastener !== "none" ? `With dowels or Confirmat they are made at least ${said(117 * MM)} wide: Häfele's pattern of three dowels in each end.` : undefined));
    out.push(pick("backType", "Back", !s.back ? "none" : s.backMount, [["groove", "In a groove"], ["butt", "Between the sides"], ["none", "None"]]));
    if (bowlOn(s) || s.sinkAccess)
      out.push({type:"checkbox", id:"sinkAccess", label:"Sink back opening · 2⅛ in border", value:!!s.sinkAccess});
    if (s.back && s.backMount === "groove") {
      out.push(len("backGrooveDepth", "Groove depth", s.backGrooveDepth), len("backInset", "Back inset", s.backInset));
      out.push(help("How far the groove sits in from the rear edge."));
      // The bit's width plus 1/64 in, for a 1/4 in bit to cut the groove (the drawer bottoms keep theirs).
      const c = backClearance(s);
      out.push({ type: "checkbox", id: "wideGroove", label: "Wide back groove, for the bit", value: !!s.wideGroove });
      out.push(help(`Groove ${exactThickness(s.backThickness + c, metric())} for the ${exactThickness(s.backThickness, metric())} back: ${exactThickness(c / 2, metric())} play each side${s.wideGroove ? ", wide enough for the bit" : ""}.`));
    }
    // Drawers and trays, not a trash pull-out (its bin frame's dado runs the sub-front's whole length).
    if (builtDrawers() && !isTrash()) {
      out.push(pick("drawerCorner", "Drawer box corners", s.drawerCorner ?? "butt", [["butt", "Butt joint"], ["step", "Step in the sides"]]));
      out.push(s.drawerCorner === "step"
        ? help("Each side is stepped at both ends; the box's front and back walls sit in the steps. Glue and brads.", "The step is as deep as the bottom's groove and cut from the same face, so no part is turned over. It sets where each wall goes while you fasten it. 1/4 in deep in 1/2 in Baltic birch is a published drawer build's depth (Popular Woodworking, Fast-and-Easy Drawer Boxes); the Architectural Woodwork Standards list rabbeted drawer sides, glued, with two or more fasteners a joint at most 3 in apart.")
        : help("The box's front and back walls butt between its sides. Glue and brads."));
    }
    out.push(pick("nailers", "Rear nailers", s.nailers, [["none", "None"], ["top", "Top"], ["both", "Top and bottom"]]));
    if (s.nailers !== "none") out.push(len("nailerHeight", "Nailer height", s.nailerHeight), help("Boards behind the back, to screw the cabinet to the wall."));
    if (hasShelves() && s.shelves && s.shelfType === "adjustable") {
      out.push(pick("shelfPin", "Shelf pins", s.shelfPin ?? "5mm", [["hillman", "6.25 mm · shop fit"], ["quarter", "6.35 mm · ¼″ nominal"], ["5mm", "5 mm"]]));
      out.push(pick("lineBoring", "Line boring", s.lineBoring, [["shelves", "Around each shelf"], ["full", "Full height"]]));
      if (s.lineBoring === "full") out.push(help("Shelf-pin rows the full height on the 32 mm grid.", "The lowest hole 46.5 mm above the bottom of the box, none nearer the top than 56.5 mm (Blum Process 32's 775 mm side, generalised). Holes that would meet a hinge plate, a runner screw or a joint are left out."));
    }
  } else if (view === "secHardware") {
    out.push({ type: "checkbox", id: "hardware", label: "Drill hinge, runner and pull holes", value: s.hardware });
    if (builtDrawers()) {
      if ((s.layout === "drawers" || s.layout === "mixed") && s.drawerPull === "goldenwarm") {
        out.push({ type: "checkbox", id: "faceMount", label: "Match drawer faces", value: !!s.faceMount });
        if (s.faceMount) {
          if (s.faceRows) {
            out.push({ type: "checkbox", id: "faceRows", label: "Keep original screw rows", value: true },
              help("Clear to switch this cabinet to two or four screws by size."));
          } else {
            out.push(len("facePairBelow", "Two screws below height", s.facePairBelow ?? 0),
              help("Four screws for cabinets 36″ wide or wider and for taller box fronts.", "Below this box front height, a narrower drawer gets a centered pair spaced half the inside width apart, up to 12″. Check each drawer under Cuts and holes."));
          }
          out.push(len("faceReturn", "Pull reach on back", s.faceReturn ?? 0), len("faceGap", "Extra gap", s.faceGap ?? 0),
            len("faceScrew", "#8 length (0 auto)", s.faceScrew ?? 0));
          const fit = faceFit(s);
          const mm = (/** @type {number} */ m) => +(m / MM).toFixed(3);
          if (fit) out.push(help(`#8 × ${mm(fit.screw)} mm · pilot ${mm(fit.depth)} mm deep · ${mm(fit.wood)} mm left`,
            "Measure down to the lowest metal including screw heads. The straight box front clears that by the extra gap. Use butt joints. Zero chooses the shortest fitting listed screw. Verify length under the washer head, flute reach and grip on scrap."));
        }
      }
      out.push(heading("Drawer runners"));
      out.push(pick("slides", "Runners", s.slides, [["tandem", "Blum TANDEM"], ["movento", "Blum MOVENTO"]]));
      out.push(pick("catalog", "Catalogue", s.catalog, [["us", "Blum Inc. (US, inch lengths)"], ["eu", "Blum Europe (mm lengths)"]]));
      out.push({ type: "select", id: "runner", label: "Length", value: String(s.runner), options: runnerOptions() });
    }
    if (hasDoors()) {
      out.push(heading("Hinges"));
      out.push(len("hingeInset", "From top, bottom", s.hingeInset));
      const k = String(Math.round((s.cupDistance / MM) * 2) / 2);
      const ks = ["3", "3.5", "4", "4.5", "5", "5.5", "6", "6.5", "7"];
      out.push(pick("cupDistance", "Boring distance", k, (ks.includes(k) ? ks : [...ks, k]).map((x) => [x, `${x} mm${x === "5" ? " · 16 mm overlay" : ""}`])));
      out.push(help("The cup's edge to the door's edge. Cuts and holes compares the overlay it gives with your door's."));
      out.push(pick("hingeClose", "Hinges", s.hingeClose, [["soft", "BLUMOTION (soft close)"], ["self", "Self-closing"], ["push", "Push to open · Blum TIP-ON"]]));
      out.push({ type: "checkbox", id: "hingeMarks", label: "Mark the hinge screws", value: s.hingeMarks === true });
      if (s.hingeMarks && frontLam(s)) out.push(help("Not cut on these doors: the laminate you glue on after would cover the marks."));
      if (s.hingeClose !== "push" || s.zenyoung) {
        out.push({ type: "checkbox", id: "zenyoung", label: "Zenyoung push latch · no door pulls", value: !!s.zenyoung });
        if (s.zenyoung) out.push(help(`Hand fit${heightKind(s) === "base" ? ", at the top of the door" : ""} · test hinge release and door gap first.`, "One B0GVHQD2P4 per door as a starting count. Use the locator for overlay doors. Transfer the catch from the fitted latch. Drill the pilots by hand. Damped hinges take doors up to 2 m with this latch."));
      }
      out.push(s.hingeClose === "push"
        ? help("No door pull · 2 mm behind the door. Fit the latch by hand.", "For single overlay doors up to 1300 mm tall, 650 mm wide and 12 kg. A free-swing 70T3550.TL works with the short magnetic 956.1004. Mount its 956.1201 adapter opposite the hinges at the press point. See Cuts and holes for the screw positions. Verify finished weight and try the release with the actual hardware.")
        : help("Which CLIP top hinge the shopping list names: the holes are the same."));
    }
    if (s.shelfType === "adjustable" && hasShelves() && s.shelves) out.push(heading("Shelf pins"), help(`${pinDiameter(s)} mm shelf-pin holes, 32 mm apart.`, `${pinDiameter(s)} mm holes, 10 deep, 32 mm apart, ${s.lineBoring === "full" ? "the full height (Construction › Line boring)" : "five around each shelf"}: a row 37 mm from the front and a rear row on the same 32 mm grid. Drilled whenever shelves are adjustable.`));
  } else if (view === "secCnc") {
    out.push(len("bit", "Bit diameter", s.bit), len("fit", "Joint clearance", s.fit));
    out.push(help("Clearance is added to every dado and groove over the stock.", "Grooves and holes smaller than the bit are listed in Cuts and holes, for a smaller bit."));
    out.push(help("To cut: Nesting › CNC spacing, then CNC files for a DXF per sheet."));
  } else if (view === "secCuts") {
    out.push({ type: "table", id: "holes", columns: ["Part", "What", "Hole", "Depth", "How"], rows: [], align: ["left", "left", "right", "right", "left"] });
  } else if (view === "secTests") {
    out.push(...testFields());
  } else if (view === "secBand") {
    out.push(...bandFields());
  } else if (view === "secTrim") {
    out.push(...trimFields());
  }
  return out;
}

/** A cabinet in sections: each one's inside, count, height and front, the top one first, as it stands. @param {import("./cabinet.js").Sizes} s @returns {Field[]} */
function sectionFields(s) {
  /** @type {Field[]} */
  const out = [{ type: "number", id: "sections", label: "Sections", unit: "count", value: s.sections, min: 2, max: MOST_SECTIONS }];
  out.push(pick("stack", "Boxes", s.stack, [["one", "One box"], ["boxes", "One per section, stacked"]]));
  if (s.stack === "boxes") out.push(help("Each section is its own box: shorter sides and backs.", "For a cabinet taller than the sheet or the bed. Each box has its own sides, top, bottom, back and nailer; two panels meet where a fixed shelf stood. A door shared with the section below covers the seam. Stack the boxes and fasten each to the one under it and to the wall: no maker's instructions for stacked frameless boxes were found, so no screw is named."));
  const all = sectionsOf(s);
  for (let i = all.length - 1; i >= 0; i--) {
    const x = all[i];
    const id = `sec${i + 1}`;
    out.push(heading(`Section ${i + 1}${i === all.length - 1 ? " · top" : i ? "" : " · bottom"}`));
    out.push(pick(`${id}In`, "Inside", x.inside, [["trays", "Pull-out trays, no faces"], ["shelves", "Shelves"], ["drawers", "Drawers with faces"], ...(i < all.length - 1 || x.inside === "microwave" ? [/** @type {[string, string]} */ (["microwave", "Built-in microwave"])] : [])]));
    if (x.inside === "microwave") {
      out.push(...microFields(s));
      continue;
    }
    out.push({ type: "number", id: `${id}Count`, label: "How many", unit: "count", value: x.count, min: 0, max: 12 });
    if (i < all.length - 1) out.push(len(`${id}High`, "Height inside", x.high));
    if (x.inside !== "drawers") out.push(pick(`${id}Front`, "Door", x.front, [["door", "Its own"], ...(i ? [/** @type {[string, string]} */ (["shared", "Shared with the section below"])] : []), ["open", "None: it shows"]]));
  }
  if (all.some((x) => x.inside === "trays")) out.push(heading("Trays and shelves"), len("trayHigh", "Tray height", s.trayHigh));
  if (all.some((x) => x.inside === "shelves" && x.count)) out.push(...shelfTypeFields(s));
  out.push(help("The top section takes the height that is left.", "A fixed shelf stands between two sections. Behind a door, trays run on strips that keep them clear of the open hinges, each side a thickness narrower."));
  return out;
}

/** A section's built-in microwave: which one, its colour, another's sizes, and a button that makes the cabinet fit it.
 * @param {import("./cabinet.js").Sizes} s @returns {Field[]} */
function microFields(s) {
  /** @type {Field[]} */
  const out = [pick("micro", "Microwave", s.micro, MICRO_KINDS.map((k) => /** @type {[string, string]} */ ([k, k === "other" ? "Another: type its sizes" : MICROS[k].label])))];
  const colors = microFinishes(s.micro);
  if (colors.length > 1) out.push(pick("microFinish", "Color", s.microFinish, colors.map((k) => /** @type {[string, string]} */ ([k, MICRO_FINISHES[k].label]))));
  if (s.micro === "other") out.push(len("microWide", "Opening width", s.microWide), len("microHigh", "Opening height", s.microHigh), len("microDeep", "Opening depth", s.microDeep), len("microTrimWide", "Frame width", s.microTrimWide), len("microTrimHigh", "Frame height", s.microTrimHigh));
  const fitted = microFit(s);
  if (fitted) out.push({ type: "button", id: "microFit", label: `Make it fit: ${microChanges(s, fitted).join(", ")}` });
  const k = s.micro === "other" ? null : MICROS[s.micro];
  out.push(help(k?.floor ? `At least ${k.floor} in from the floor. Drawn, never cut.` : "Drawn, never cut.", `${k ? "Sizes are the maker's installation sheet's." : "Type them from the maker's installation sheet."} The section is the maker's cutout; a strip each side takes what the cabinet is wider. The doors over and under it stay clear of the frame, and a rail closes the space to each.${k && !k.floor ? " Its maker's sheets give no least height from the floor: ask before it goes under a counter." : ""} Have the microwave in hand before you cut.`));
  return out;
}

/** The cabinet made to fit its microwave, or null when it does, or no button can. @param {import("./cabinet.js").Sizes} s */
const microFit = (s) => microFitted(s, sectionsOf, between(s), planMetric());
/** What that changes, in a few words. @param {import("./cabinet.js").Sizes} s @param {import("./cabinet.js").Sizes} to */
function microChanges(s, to) {
  const out = [];
  if (to.width !== s.width) out.push(`${said(to.width)} wide`);
  if (to.depth !== s.depth) out.push(`${said(to.depth)} deep`);
  for (const i of /** @type {const} */ ([1, 2, 3])) if (to[`sec${i}High`] !== s[`sec${i}High`]) out.push(`section ${i} ${said(to[`sec${i}High`])} tall`);
  return out;
}

/** An undermount sink under the countertop: which one, its colour, and another's sizes. @param {import("./cabinet.js").Sizes} s @returns {Field[]} */
function bowlFields(s) {
  /** @type {Field[]} */
  const out = [pick("bowl", "Undermount sink", s.bowl, [["none", "None"], ...Object.entries(BOWLS).map(([k, b]) => /** @type {[string, string]} */ ([k, b.label])), ["other", "Another: type its sizes"]])];
  if (!bowlOn(s)) return out;
  const colors = finishesOf(s.bowl);
  if (colors.length > 1) out.push(pick("bowlFinish", "Sink color", s.bowlFinish, colors.map((k) => /** @type {[string, string]} */ ([k, FINISHES[k].label]))));
  if (s.bowl === "other") out.push(len("bowlWide", "Sink width", s.bowlWide), len("bowlDeep", "Sink front to back", s.bowlDeep), len("bowlHigh", "Bowl depth", s.bowlHigh), len("bowlBase", "Narrowest cabinet", s.bowlBase));
  const need = bowlWidth(s, planMetric());
  if (bowlShort(s)) out.push({ type: "button", id: "bowlFit", label: `Make it ${said(need)} wide` });
  out.push(help("Drawn, never cut. The countertop opens over it.", "Sizes are the maker's spec sheet's. The stretchers are made narrower when the sink needs the room. Kraus specifies a cabinet 24 in front to back. Confirm the actual box depth, rim and clip space against the supplied sink template before cutting."));
  return out;
}

/** Whether the cabinet is narrower than its undermount sink takes. @param {import("./cabinet.js").Sizes} s */
const bowlShort = (s) => bowlOn(s) && bowlWidth(s, planMetric()) > s.width + 0.0005;

/** A farmhouse sink over the doors: which one, and another's sizes. @param {import("./cabinet.js").Sizes} s @returns {Field[]} */
function sinkFields(s) {
  if (bowlOn(s)) return bowlFields(s);
  /** @type {Field[]} */
  const out = [pick("apron", "Farmhouse sink", s.apron, [["none", "None"], ...Object.entries(APRONS).map(([k, a]) => /** @type {[string, string]} */ ([k, a.label])), ["other", "Another: type its sizes"]])];
  if (s.apron === "other") {
    out.push(len("apronBody", "Body width", s.apronBody), len("apronDeep", "Body depth", s.apronDeep), len("apronHigh", "Sink height", s.apronHigh), len("apronDoors", "Top to doors", s.apronDoors), len("apronRail", "Rail below top", s.apronRail));
    out.push(help("From the sink's own sheet.", "Body: the part behind the apron, side to side and front to back. Top to doors: the least the maker asks from the cabinet's top to the doors. Rail below top: the rim's thickness and a little, so the rim is not above the cabinet."));
  } else if (apronOn(s)) out.push(help("The apron shows over the doors. Two rails and four posts carry the sink.", "Sizes from Kohler's spec sheets and installation guides. Have the sink in hand before the rails are fixed."));
  if (!apronOn(s)) out.push(...bowlFields(s));
  return out;
}

/** The Ends, fillers and openings group's fields. @returns {Field[]} */
function trimFields() {
  const s = sizes;
  const m = metric();
  /** @type {Field[]} */
  const out = [heading("Sides")];
  /** @type {[string, string][]} */
  const sideOptions = [["none", "Nothing: a cabinet or the bare side"], ["panel", "Finished end panel"], ["filler", "Filler"], ["scribe", "Scribe filler: cut wider, scribed by hand"], ["laminate", "Laminated by hand"]];
  out.push(pick("endLeft", "Left side", s.endLeft, sideOptions));
  if (s.endLeft === "filler" || s.endLeft === "scribe") out.push(len("fillerLeft", "Left filler width", s.fillerLeft));
  out.push(pick("endRight", "Right side", s.endRight, sideOptions));
  if (s.endRight === "filler" || s.endRight === "scribe") out.push(len("fillerRight", "Right filler width", s.fillerRight));
  if (s.endLeft === "laminate" || s.endRight === "laminate")
    out.push(...(lamOn(s) ? [] : [len("endLaminate", "Laminate thickness", s.endLaminate)]), help(lamOn(s) ? `${sheetOf(s).name}, ${thick(sheetOf(s).thickness)}: the box is narrower by this.` : "Inside the cabinet's width: the box is narrower by this.", "The laminate is glued to the side's outer face by hand after the cabinet is built: no plywood part is cut. The cabinet's width is its finished width, laminate included, so the carcass is that much narrower. High-pressure laminate is about 0.9 mm thick: measure yours. Buy it by the side's depth and height."));
  const panels = s.endLeft === "panel" || s.endRight === "panel";
  const fillers = [s.endLeft, s.endRight].some((k) => k === "filler" || k === "scribe");
  if (fillers) out.push({ type: "checkbox", id: "fillerHoles", label: "Drill the fillers' screw holes", value: !!s.fillerHoles }, help("Holes in the cabinet's side for the screws that hold the filler.", "Through the side, 5 mm, in line with the middle of the filler's edge: two up to 24 in of filler, three up to 36 in, four above. Screw the filler on from inside the cabinet with #8 x 1 1/4 in screws before the cabinet is installed, as makers' installation guides say. The count and the 3 in from each end are starting values. Needs hardware holes on."));
  const scribes = panels || s.endLeft === "scribe" || s.endRight === "scribe";
  if (panels || fillers) out.push(pick("endStock", panels && fillers ? "End panel and filler stock" : panels ? "End panel stock" : "Filler stock", s.endStock, [["carcass", "Carcass plywood"], ["doors", "Door plywood"]]));
  if (panels) {
    if (s.base === "toekick") out.push(pick("endDown", "Panel bottom", s.endDown, [["floor", "To the floor, over the toe kick"], ["box", "Flush with the cabinet's bottom"]]));
    out.push(pick("endFront", "Panel front", s.endFront, [["doors", "Flush with the door faces"], ["carcass", "Flush with the carcass front"]]));
    out.push(pick("endBand", "Panel edges banded", s.endBand, [["front", "Front edge"], ["frontBottom", "Front and bottom edges"], ["frontTopBottom", "Front, bottom and top edges"], ["none", "None"]]));
    out.push(help("An end panel is a part of its own on the side's outer face.", `Its grain is up, ${exactThickness(s.thickness, m)} thick (the stock's thickness in 4 · Materials). Screw it on from inside the cabinet, with 1-1/8 in screws, as Decor Cabinets' installation guide does (a cabinet maker's guide). It is not drilled: no source gives a hole pattern. Its edges take the band the carcass front edges take (10 · Edge banding${s.band ? "" : ", off now"}). On a base frame the panel stops at the cabinet's bottom: set the frame's showing end back (Rows and base frames › Ends) so the toe space turns the corner.`));
  }
  if (scribes) {
    out.push(len("endScribe", "Scribe allowance", s.endScribe));
    out.push(help("Extra width cut for scribing to the wall by hand.", "Your setting, not a standard: how much wider a scribe filler is cut, and how much deeper an end panel is cut at its back edge, to scribe to the wall by hand. Wider than 1-1/2 in (38.1 mm) is warned of (the figure is from the Architectural Woodwork Standards, AWS, a standard that architects specify cabinetwork to, for scribes at wall-to-wall installations)."));
  }
  if (fillers) out.push(help("A filler strip keeps doors and drawers clear of a wall.", `A filler is a strip ${s.base === "toekick" ? "above the toe kick" : "the cabinet's height"}, its face flush with the carcass front, so doors and drawers clear a wall or the next cabinet: the row counts its width. KraftMaid ships a 3 in filler with each blind corner base; IKEA's planning guide puts at least 50 mm between a cabinet and a wall (its Canadian checklist says 1 in). No general table of filler widths was found. Screw through the cabinet's side into the filler (IKEA's planning guide); not drilled.`));
  out.push(heading("Blind corner"));
  out.push(pick("blind", "Blind corner", s.blind, [["none", "None"], ["left", "Left end in the corner"], ["right", "Right end in the corner"]]));
  if (blindOn(s)) out.push(len("blindWidth", "Blind width", s.blindWidth), help("The next cabinet's depth plus the corner filler."), len("blindPanel", "Blind panel width", s.blindPanel));
  out.push(heading("Appliance openings"));
  /** @type {[string, string][]} */
  const openOptions = [["none", "None"], ...Object.entries(APPLIANCES).map(([k, a]) => /** @type {[string, string]} */ ([k, a.label]))];
  for (const [side, kind, w] of /** @type {const} */ ([["Left", s.openLeft, s.openLeftWidth], ["Right", s.openRight, s.openRightWidth]])) {
    out.push(pick(`open${side}`, `Opening on the ${side.toLowerCase()}`, kind, openOptions));
    if (kind !== "none") out.push(len(`open${side}Width`, `${side} opening width`, w), help("Preset width from the maker's installation guide.", `${APPLIANCES[kind].source} Check your appliance's installation guide: models differ.`));
  }
  out.push(help("An opening is space in the row where no cabinet goes.", "The next cabinet stands past it, and nothing is cut. Picking a preset sets its width; every check is a warning."));
  if (s.base === "toekick") {
    out.push(heading("Toe kick"));
    out.push(pick("kickSkin", "Toe-kick skin", s.kickSkin, [["none", "None"], ["carcass", "Carcass plywood"], ["doors", "Door plywood"], ["back", "Back plywood"]]));
    if (s.kickSkin !== "none") out.push(help("A strip in front of the toe kick, as tall as the kick.", `It goes under the cabinet and its fillers. KCMA A161.1 (the Kitchen Cabinet Manufacturers Association's cabinet standard) asks a toe kick to be at least ${m ? `${KCMA.height.mm} mm` : `${KCMA.height.in} in`} high and ${m ? `${KCMA.depth.mm} mm` : `${KCMA.depth.in} in`} deep: less is warned of, never refused.`));
  }
  out.push(heading("Sink and microwave"));
  // A farmhouse sink's own sizes are checked where it is picked.
  if (!apronOn(s) && !bowlOn(s)) {
    out.push(len("sinkWidth", "Sink width (0: no sink)", s.sinkWidth), { type: "checkbox", id: "sinkApron", label: "Farmhouse (apron-front) sink", value: s.sinkApron });
    out.push(help("Narrower than the sink needs is warned of.", "Kohler's spec sheets: a 24 to 25 in sink needs a base at least 27 in (686 mm) wide; 32 to 33 in, 36 in; its 35 in sink, 36 in (which may need modifications); a farmhouse sink, at least 36 in (914 mm). A narrower cabinet is warned of. Check your sink's own spec sheet."));
  }
  if (s.base === "none") {
    out.push({ type: "checkbox", id: "otr", label: "A microwave over the range hangs under this cabinet", value: s.otr });
    if (s.otr || s.otrAccess)
      out.push({type:"checkbox", id:"otrAccess", label:"Rear notch · 16 × 6½ in", value:!!s.otrAccess},
        help("Check bolt seats, cord and vent against the microwave template first."));
    if (s.otr) out.push(help("Space limits from GE's installation guide.", `${OTR.source} Check your microwave's installation guide.`));
  }
  out.push(heading("Checks"), { type: "note", id: "trimChecks", text: "" }, ...blindFixFields(editing !== null ? aroundFixes : []));
  return out;
}

/** The button that makes a cabinet blind at one end: the Blind corner select's own words. @param {string} name @param {string} side */
const blindFixLabel = (name, side) => `Make ${name} blind: ${side} end in the corner`;
/** A button under the checks for each cabinet that a blind-corner warning is cured by making blind. @param {{ id: number, name: string, side: string }[]} fixes @returns {Field[]} */
const blindFixFields = (fixes) => fixes.map((f) => ({ type: "button", id: `blind_${f.id}_${f.side}`, label: blindFixLabel(f.name, f.side) }));

/** Whether this cabinet has doors, drawer faces or a blind panel to laminate. */
const hasFronts = () => hasDoors() || hasDrawers() || blindOn(sizes);

/** The laminate a pick of one puts on: the cabinet's own, else the project's. @param {Sizes} s */
const laminateFor = (s) => (lamOn(s) ? sheetOf(s) : project?.facing?.sheets ? { name: project.facing.name, thickness: project.facing.thickness } : null);

/** What laminate from sheets goes on this cabinet (docs/LAMINATE.md): three picks, when the project or the cabinet has some. @returns {Field[]} */
function laminateFields() {
  const s = sizes;
  const lam = laminateFor(s);
  if (!lam) return [];
  /** @type {Field[]} */
  const out = [heading("Laminate"), pick("lamPickEdges", "Edges", !s.band ? "none" : lamStrips(s) ? "strips" : "roll", [["strips", `Strips of ${lam.name}`], ["roll", "Edge banding"], ["none", "Bare"]])];
  for (const side of /** @type {const} */ (["Left","Right"])) {
    const end = s[side==="Left"?"endLeft":"endRight"];
    if (end==="none" || end==="laminate") out.push({type:"checkbox",id:"lamPaint"+side,label:"Laminate "+side.toLowerCase()+" side",value:end==="laminate"});
  }
  if (s.dealerFronts && hasFronts()) out.push(help("Dealer-faced fronts · edges only"));
  else if (hasFronts()) out.push(pick("lamPickFronts", "Doors and drawer faces", frontLam(s) ? "both" : "bare", [["both", `${lam.name}, both faces`], ["bare", "Bare"]]));
  if (s.base === "none") {
    const h = project?.facing?.sheets;
    const other = s.lamUnder === "other" ? s.lamUnderName : h?.under === "other" ? h.underName : undefined;
    out.push(pick("lamPickUnder", "Underneath", s.lamUnder ?? "none", [["none", "Bare"], ["same", lam.name], ...(other ? [/** @type {[string, string]} */ (["other", other])] : [])]));
  }
  out.push(help("Every size you type is the finished one. The wood is cut smaller.", `${lam.name} is ${thick(lam.thickness)} thick. A front is its sheet with a layer on each face, so its hinge cups are bored that much shallower. The wood's own thickness is in 4 · Materials, and a laminated side is picked in 11 · Ends, fillers and openings. Project setup sets all of it for every cabinet.`));
  return out;
}

/** The Edge banding group's fields. @returns {Field[]} */
function bandFields() {
  const s = sizes;
  const laminate = laminateFields();
  // Strips are cut from the sheet: no band to pick, no roll, no edgebander.
  if (laminate.length && (lamStrips(s) || !s.band)) {
    if (s.band) {
      const which = [["none", "Bare"], ["1", `Strips of ${sheetOf(s).name}`]];
      laminate.push(heading("Which edges"));
      laminate.push(pick("bandFronts", "Doors and drawer fronts, all four edges", s.bandFronts, /** @type {[string, string][]} */ (which)));
      laminate.push(pick("bandCarcass", "Front edges of the sides, top, bottom, fixed shelves and front stretcher", s.bandCarcass, /** @type {[string, string][]} */ (which)));
      laminate.push(pick("bandShelves", "Adjustable shelves, front edge", s.bandShelves, /** @type {[string, string][]} */ (which)));
    }
    return [...laminate, ...laminateTable()];
  }
  /** @type {Field[]} */
  const out = [
    ...laminate,
    { type: "checkbox", id: "band", label: "Band the edges", value: s.band },
    help("Each banded edge is cut short by its band.", "The cut is short by the band's thickness, so the part comes out at its size with the band on. Holes, dados and notches stay where they are in the finished part: Blum gives the boring distance from the door's edge and the 37 mm lines from the side's front edge, and with a band on, that edge is the band's face. No maker's rule for this was found: it is the geometry. The model shows the blanks: a banded edge stands a band short, and a size measured in the model is the cut size."),
  ];
  if (!s.band) return out;
  out.push(pick("bandCount", "Bands", String(s.bandCount), [["1", "One band"], ["2", "Two bands"], ["3", "Three bands"]]));
  const raw = /** @type {const} */ ([
    ["band1", s.band1Size, s.band1Thick, s.band1Name, s.band1Width],
    ["band2", s.band2Size, s.band2Thick, s.band2Name, s.band2Width],
    ["band3", s.band3Size, s.band3Thick, s.band3Name, s.band3Width],
  ]).slice(0, Math.max(1, Math.min(3, s.bandCount)));
  raw.forEach(([id, size, thick, name, width], i) => {
    out.push(heading(`Band ${i + 1}`));
    out.push(pick(`${id}Size`, "Thickness", size, [...BAND.sizes.map(([v, , label]) => /** @type {[string, string]} */ ([v, label])), ["custom", "Measured: type it"]]));
    if (size === "custom") out.push({ type: "number", id: `${id}Thick`, label: "Measured thickness", unit: "length", value: thick, min: BAND.minThick, max: BAND.maxThick });
    out.push({ type: "text", id: `${id}Name`, label: "Name or colour", value: name, placeholder: "White PVC" }, len(`${id}Width`, "Width", width));
  });
  out.push(help("Measure the band with calipers and type its thickness.", `As you did the plywood: REHAU's 1 mm band is made to +-0.1 mm. REHAU sells 0.018 in (0.457 mm), 1, 2 and 3 mm, 15/16 in wide among other widths. Sawhorse's own limits, not sourced rules: at most 1/4 in thick, and at least as wide as the stock it covers.`));
  const list = bandList(s, planMetric());
  const which = [["none", "No banding"], ...list.map((b) => /** @type {[string, string]} */ ([String(b.n), `Band ${b.n} · ${b.label}`]))];
  out.push(heading("Which edges"));
  out.push(pick("bandFronts", "Doors and drawer fronts, all four edges", s.bandFronts, /** @type {[string, string][]} */ (which)));
  out.push(pick("bandCarcass", "Front edges of the sides, top, bottom, fixed shelves and front stretcher", s.bandCarcass, /** @type {[string, string][]} */ (which)));
  out.push(pick("bandShelves", "Adjustable shelves, front edge", s.bandShelves, /** @type {[string, string][]} */ (which)));
  out.push(help("Pick which band goes on which edges.", "The starting choices follow the AWS standard (2009): it counts the \"visible front edges of stretchers, ends, divisions, tops, bottoms, shelves, and nailers\" as exposed, and an adjustable shelf's three hidden edges as concealed. Nailers are not banded here: they sit behind the back, at the rear edge. Doors and drawer fronts are banded all round, as one owner's spec asks (all exposed edges, 3 mm on fronts and 1 mm elsewhere: one spec, not a standard). The rear stretcher, the back, the toe kick, nailers and drawer boxes are never banded. An applied end panel (11 · Ends, fillers and openings) takes the carcass front edges' band on the edges picked there."));
  out.push(heading("Edgebander and waste"));
  out.push(len("bandPremill", "Edgebander pre-mill", s.bandPremill));
  out.push(help("Extra left on each edge for the jointing cutter. Iron-on: 0.", "Edgebanders only: what the jointing cutter takes off each edge before the band goes on (Felder and SCM: 0 to 3 mm). Each banded edge's blank is cut that much larger. Iron-on banding: 0."));
  out.push(len("bandWasteEnd", "Waste per banded side", s.bandWasteEnd));
  out.push(help("Band waste per banded side; 5% more is added once.", `Microvellum's default, not a standard: ${metric() ? "25.4 mm" : "1 in"} per banded side, then 5% of the total. Each part carries the ${metric() ? "25.4 mm" : "1 in"} a side; the 5% is the shopping list's banding overage, added once. An edge with a notch at its end (the toe kick, a rail's tongues) counts its whole run: the band runs across the notch and is trimmed by hand at its inside corner.`));
  out.push(heading("Banded parts"), { type: "table", id: "bandRows", columns: ["Part", "Qty", "Banded edges", "Band", "Finished", "Cut", "Band each"], rows: [], align: ["left", "right", "left", "left", "right", "right", "right"] });
  out.push({ type: "note", id: "bandTotal", text: "" });
  if (laminate.length) out.push(...laminateTable());
  return out;
}

/** The pieces of laminate, filled in by explainLaminate. @returns {Field[]} */
const laminateTable = () => [heading("Pieces of laminate"), { type: "table", id: "lamRows", columns: ["Part", "Pieces", "Covers", "Finished"], rows: [], align: ["left", "right", "left", "right"] }, { type: "note", id: "lamTotal", text: "" }];

/** Fill in the laminate pieces: each part's, at the size it covers. @param {Record<string, Record<string, unknown>>} fields @param {ReturnType<typeof plan> | null} planned */
function explainLaminate(fields, planned) {
  if (!laminateFor(sizes)) return;
  const say = (/** @type {number} */ m) => (planMetric() ? `${Math.round((m / MM) * 10) / 10}` : (m / IN).toFixed(3));
  const rows = (planned?.parts ?? []).flatMap((p) =>
    (p.bom ?? []).flatMap((b) => {
      const x = readPiece(b.item);
      return x ? [{ part: p.name, n: b.qty * p.copies.length, what: lamOn(sizes) && x.name !== sheetOf(sizes).name ? `${x.what}, ${x.name}` : x.what, size: `${say(x.along)} × ${say(x.across)}${planMetric() ? " mm" : " in"}` }] : [];
    }));
  fields.lamRows = { rows: rows.map((r) => [r.part, r.n, r.what, r.size]) };
  const n = rows.reduce((t, r) => t + r.n, 0);
  fields.lamTotal = { text: !planned ? "" : n ? `${n} ${n === 1 ? "piece" : "pieces"}. The first size runs along the sheet. The shopping list counts the sheets.` : "Nothing of this cabinet is laminated." };
}

/** Fill in the Edge banding group's table: each banded part, finished and cut, and its band.
 * @param {Record<string, Record<string, unknown>>} fields @param {ReturnType<typeof plan> | null} planned */
function explainBand(fields, planned) {
  if (!sizes.band) return;
  const m = planMetric();
  const face = (/** @type {[number, number, number]} */ v) => {
    const thin = v.indexOf(Math.min(...v));
    return v.filter((_, k) => k !== thin).map((x) => (m ? `${Math.round((x / MM) * 10) / 10}` : `${(x / IN).toFixed(3)}`)).join(" × ") + (m ? " mm" : " in");
  };
  const banded = (planned?.parts ?? []).filter((p) => p.bands);
  fields.bandRows = {
    rows: banded.map((p) => {
      const on = /** @type {import("./cabinet.js").PartBand[]} */ (p.bands);
      const metres = (p.bom ?? []).filter((x) => x.unit === "m").reduce((t, x) => t + x.qty, 0);
      const notched = on.some((e) => e.span[0] > 1e-9 || e.span[1] < e.run - 1e-9);
      return [p.name, p.copies.length, `${on.length === 4 ? "all four" : on.map((e) => e.edge).join(", ")}${notched ? " (notched end: trim by hand)" : ""}`, [...new Set(on.map((e) => e.band))].map((n) => `Band ${n}`).join(", "), face(/** @type {[number, number, number]} */ (p.finished)), face(p.blank), `${metres.toFixed(3)} m`];
    }),
  };
  /** @type {Map<string, number>} */
  const total = new Map();
  for (const p of banded) for (const x of p.bom ?? []) if (x.unit === "m") total.set(x.item, (total.get(x.item) ?? 0) + x.qty * p.copies.length);
  fields.bandTotal = {
    text: planned
      ? banded.length
        ? `In all, with waste: ${[...total].map(([item, q]) => `${q.toFixed(2)} m of ${item.replace(/^Edge banding, /, "")}`).join("; ")}. Cut sizes are what the CNC files draw, and what the model shows; the shopping list counts the band.${banded.some((p) => (p.bands ?? []).some((e) => e.span[0] > 1e-9 || e.span[1] < e.run - 1e-9)) ? ` ${END_NOTCH}.` : ""}`
        : "No part of this cabinet is banded: pick a band for a kind of part above."
      : "",
  };
}

// --- test cuts ------------------------------------------------------------------------------
//
// Small pieces that prove a setup before the real sheet (testcuts.js): each planned from the
// panel's settings, through the same planner and mesh builder as the cabinet.

/** The test the group shows, planned from the panel's settings (kept until they change). */
let testMemo = { key: "", value: /** @type {import("./testcuts.js").TestCut | null} */ (null) };
function currentTest() {
  const m = planMetric();
  const key = JSON.stringify([testKind, sizes, m]);
  if (testMemo.key !== key || !testMemo.value) testMemo = { key, value: testCut(testKind, sizes, m) };
  return /** @type {import("./testcuts.js").TestCut} */ (testMemo.value);
}
/** The ladders the picks name: those added to this model (as cut: each dado's width, and the
 * mating stock then), else those Add would make now. */
const pickLadders = () => {
  if (ladderCut) return ladderCut.ladders;
  const t = currentTest();
  return testKind === "ladders" && !t.error ? t.coupons.map((c) => ({ kind: c.kind, name: c.name, mating: c.mating, widths: c.widths })) : [];
};

/** The Test cuts group's fields. @returns {Field[]} */
function testFields() {
  const t = currentTest();
  const m = planMetric();
  /** @type {Field[]} */
  const out = [
    pick("testKind", "Test", testKind, [
      ["machine", `Machine check · scrap, about ${m ? "130 × 130 mm" : "5 × 5 in"}`],
      ["ladders", "Joint ladders · the real sheets"],
      ["drawer", "Mini drawer · its runner and holes"],
      ["door", "Mini door · hinges and shelf pins"],
      ["mount", "Drawer screw test · scrap only"],
    ]),
    { type: "note", id: "testProves", text: "", tone: "info" },
    { type: "note", id: "testStock", text: "" },
    heading("Measure"),
    { type: "table", id: "testRows", columns: ["Measure", "Expected", "If it is off"], rows: [], align: ["left", "left", "left"] },
  ];
  if (t.columns.length) out.push({ type: "table", id: "testCuts", columns: t.columns, rows: [], align: t.columns.map(() => /** @type {"left"} */ ("left")) });
  // The picks stay while ladders are in the model, even when the settings now could not make them.
  const ladders = testKind === "ladders" ? pickLadders() : [];
  if (ladders.length) {
    out.push(heading("Which dado fits"));
    for (const l of ladders) out.push(pick(`fit_${l.kind}`, l.name, picks[l.kind] ?? "", pickOptions(l, sizes, m)));
    out.push({ type: "button", id: "applyFit", label: "Set Joint clearance" }, { type: "note", id: "fitStatus", text: "" });
  }
  out.push({ type: "note", id: "testArea", text: "" });
  out.push({ type: "button", id: "makeTest", label: `Add the ${TEST_TITLES[testKind].toLowerCase()} to the model` });
  out.push({ type: "note", id: "testStatus", text: "" });
  return out;
}

/** What the ladders' picks come to (testcuts.js fitFromPicks), and which ladders they name. */
function fitAdvice() {
  const m = planMetric();
  const a = fitFromPicks(pickLadders(), picks, sizes, m);
  const t = currentTest();
  const c = (/** @type {number} */ v) => clearanceText(v, m);
  const steps = ladderCut?.steps;
  const which = !ladderCut
    ? " No ladders were added to this model: the dados named are those Add makes now."
    : !t.error && steps && steps.some((v, k) => Math.abs(v - t.steps[k]) > 1e-9)
      ? ` The ladders in the model were cut at ${c(steps[0])} to ${c(steps[steps.length - 1])} over their stock; Add makes ${c(t.steps[0])} to ${c(t.steps[t.steps.length - 1])} now.`
      : "";
  return { ...a, text: `${a.text}${which}` };
}

/** Fill in the Test cuts group. @param {Record<string, Record<string, unknown>>} fields @param {ReturnType<typeof plan> | null} planned */
function explainTests(fields, planned) {
  const t = currentTest();
  const m = planMetric();
  fields.testProves = { text: t.proves };
  fields.testStock = { text: [t.stock ? `Stock: ${t.stock}` : "", t.skipped.length ? `Not made, nothing to fit with these settings: ${t.skipped.join(" ")}` : ""].filter(Boolean).join(" ") };
  fields.testRows = { rows: t.error ? [] : t.rows };
  if (t.columns.length) fields.testCuts = { rows: t.error ? [] : t.holes };
  const cab = planned ? partArea(planned.parts) : 0;
  const size = t.sizes ? ` (${unit(`${f(t.sizes.width)} × ${f(t.sizes.height)} × ${f(t.sizes.depth)}`)})` : "";
  const pieces = t.parts.reduce((n, p) => n + p.copies.length, 0);
  const pct = cab ? (t.area / cab) * 100 : 0;
  fields.testArea = { text: t.error ? "" : `${t.name}${size}: ${pieces} ${pieces === 1 ? "part" : "parts"}, ${areaText(t.area, m)} of plywood${cab ? `, ${pct < 1 ? pct.toFixed(1) : Math.round(pct)}% of the ${areaText(cab, m)} in ${sizes.name}` : ""}.` };
  fields.makeTest = { label: `Add the ${TEST_TITLES[testKind].toLowerCase()} to the model`, disabled: !!t.error };
  fields.testStatus = t.error
    ? { text: t.error, more: "", tone: "warning" }
    : { text: `It goes beside the model as ${t.name}, on the tag ${TEST_TAG}.`, more: `It nests with everything shown. To cut one test alone: hide the cabinets, the base frames and the other tests (Outliner), and tick Visible only in the Cut list. For a test cut from MDF, add your MDF sheet at its measured thickness (Stock…) and give the test's parts that sheet (Cut list, right-click, Stock / material…), or it nests on your plywood. To cut only the cabinets: hide the tag ${TEST_TAG} (Tags pane) and tick Visible only.`, tone: "info" };
  if (testKind === "ladders" && pickLadders().length) {
    const a = fitAdvice();
    fields.fitStatus = { text: a.text, tone: a.tone };
    fields.applyFit = { label: a.value === null ? "Set Joint clearance" : `Set Joint clearance to ${clearanceText(a.value, m)} (${editing === null ? "new cabinets" : sizes.name})`, disabled: a.value === null };
  }
}

/**
 * Add a test to the model, beside it, as its own assembly on the tag Test cuts: one undo step.
 * The selection stays where it is, so the panel keeps the cabinet it was showing.
 * @param {import("./testcuts.js").TestKind} kind @param {Sizes} s
 */
async function makeTestNow(kind, s) {
  const m = planMetric();
  const snap = await snapshot();
  // Made in the open context, a test inside one of ours would go with it at its next rebuild.
  const holder = openPath(snap).find((n) => focusOf(snap, n) || baseOf(snap, n));
  if (holder) {
    await ui.notify(`Leave ${holder.name ?? holder.label} first (Esc): a test cut cannot be made inside a cabinet or a base frame.`, { kind: "warning" });
    return;
  }
  const t = testCut(kind, s, m);
  if (t.error) {
    await ui.notify(t.error, { kind: "warning" });
    return;
  }
  const b = await model.bounds();
  /** @type {Frame} */
  const world = { ...IDENTITY, translation: b ? [b.max[0] + (metric() ? 50 * MM : 2 * IN), b.min[1], 0] : [0, 0, 0] };
  const frame = compose(invert(await contextFrame()), world);
  const batch = model.batch(`Test cuts: ${TEST_TITLES[kind]}`);
  const items = addParts(batch, t.parts, frame, (await materialsToAdd())(materialsFor(s.stock, s.doorStock)));
  const label = t.sizes ? `${t.name} ${f(t.sizes.width)} x ${f(t.sizes.height)} x ${f(t.sizes.depth)}` : t.name;
  const ref = batch.makeComponent(items, label);
  batch.rename({ node: ref.node }, t.name);
  batch.setTag([{ node: ref.node }], TEST_TAG);
  /** @type {import("sawhorse").BatchResult} */
  let result;
  try {
    result = await batch.commit();
  } catch (e) {
    await ui.notify(`Could not add ${t.name}: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    await syncOnce();
    return;
  }
  if (kind === "ladders") {
    // The picks name the dados of the ladders just made, by the node they were added as: an
    // Undo of the Add, or the ladders deleted, and the record is no longer used.
    const record = ladderRecord(t, /** @type {number} */ (result.value(ref.node)));
    ladderCut = record;
    picks = {};
    try {
      await storage.document.set(LADDERS, record);
    } catch {
      // Not kept (the store is full): this session still names these ladders while they are in the model.
    }
  }
  await syncOnce();
  const parts = t.parts.map((p) => (p.copies.length > 1 ? `${p.name} x ${p.copies.length}` : p.name)).join(", ");
  await ui.notify(`Added ${t.name} beside the model, on the tag ${TEST_TAG}: ${parts}.`);
}

/**
 * Set Joint clearance to the one the ladders agree on: to the cabinet the panel edits (one
 * rebuild, one undo step, as a change typed in 7 · CNC) or to new cabinets. Says what happened:
 * a cabinet that is not rebuilt from the panel (an older one, one scaled by hand), or whose
 * rebuild was refused, keeps its build, and the message says why.
 * @param {import("sawhorse").Values} values
 */
async function applyFit(values) {
  const a = fitAdvice();
  if (a.value === null) return;
  const v = a.value;
  sizes = { ...read(values), fit: v };
  picks = {};
  const c = clearanceText(v, planMetric());
  if (editing === null) {
    draft = sizes;
    void storage.app.set("sizes", sizes);
    shown = "";
    await refresh();
    await ui.notify(`Joint clearance is ${c} for new cabinets. Cabinets already made keep theirs: select each and set it in 7 · CNC.`);
    return;
  }
  const name = sizes.name;
  if (why) {
    shown = "";
    await refresh();
    await ui.notify(`Joint clearance is ${c} in the panel, but ${name} is not rebuilt: ${why}`, { kind: "warning" });
    return;
  }
  liveUpdate();
  // Built now, not in a moment, so the message says what was built.
  await flushEdit();
  shown = "";
  await refresh();
  const built = editing !== null && kept && Math.abs(kept.fit - v) < 1e-12;
  if (built) await ui.notify(`Joint clearance is ${c} for ${name}, rebuilt with it (Ctrl+Z undoes it). Other cabinets keep theirs: select each and set it in 7 · CNC.`);
  else await ui.notify(`${name} is not rebuilt with a Joint clearance of ${c}: ${why ?? issue({ ...sizes, fit: v }, planMetric()) ?? "the change was refused (the note under Generate says why)"}`, { kind: "warning" });
}

/** The whole panel for the sizes and the open group. @returns {Field[]} */
function body() {
  /** @type {Field[]} */
  const out = [];
  // While a cabinet is selected the panel edits it: New cabinet leaves it and starts the next one.
  if (editing !== null) out.push({ type: "button", id: "newCabinet", label: "New cabinet" });
  if (sameCabinet(became))
    out.push({ type: "note", id: "became", text: `${became.was.name} is now ${became.name}.`, tone: "info" }, { type: "button", id: "keepBoth", label: `Keep ${became.was.name} too`, primary: true });
  if (editing !== null && kept && projectPulls() && pullsDiffer(sizes, projectPulls()))
    out.push({ type:"button", id:"projectEdge", label:"Use the project's pulls", primary:true });
  if (edgeCount > 1) out.push({type:"button", id:"edgeAll", label:`Use the project's ${edgeWhat} on ${edgeCount} cabinets`});
  if (editing !== null && kept && !blindOn(sizes) && sizes.layout === "doors" && ((sizes.top === "stretchers" && !sizes.shelves) || apronOn(sizes))) {
    // Use the generator's own sink choices and ordinary live edit, including the
    // undermount choices when installed. Selecting a cabinet changes no parts.
    out.push(help(`To keep ${kept.name}, choose New cabinet before picking another build.`));
    const sinks = sinkFields(sizes);
    const fitted = sinks.some(f => f.type === "select" && (f.id === "apron" || f.id === "bowl") && f.value !== "none");
    out.push({ type: "button", id: "sinkPicker", label: sinkOpen ? "Close sink options" : fitted ? "Edit sink" : "Add sink", primary: true });
    if (sinkOpen) out.push(...sinks);
  }
  if (editing !== null && kept) previewFields(out,kept);
  out.push(
    {
      type: "select",
      id: "preset",
      label: previewOn() ? "Preview replacement" : editing === null ? "Start from" : "Replace selected",
      value: proposal?.preset ?? presetId,
      options: [{ value: "", label: editing === null ? "Choose a cabinet..." : "Change this cabinet..." }, ...(metric() ? starts : inchStarts).map((p) => ({ value: p.id, label: p.label }))],
    },
    { type: "text", id: "name", label: "Name", value: sizes.name, placeholder: "Sink base 1" },
  );
  if (sizes.panSide) {
    out.push(pick("panSide","Pan rack",sizes.panSide,[["left","Left"],["right","Right"]]),
      pick("sec1Front","Front",sizes.sec1Front,[["door","One door"],["open","Open shelves"]]),
      len("panBay","Pan bay",sizes.panBay ?? 0),
      {type:"number",unit:"count",id:"panSlots",label:"Pan slots",min:1,max:8,value:sizes.panSlots},
      len("panDepth","Rack depth",sizes.panDepth ?? 0), len("panHeight","Divider height",sizes.panHeight ?? 0),
      len("sec1High","Below shelf",sizes.sec1High),
      {type:"note",id:"panRoom",tone:"info",text:panLine(sizes),more:"The pan bay includes the internal dividers and one end. The outer end adds one sheet thickness. Measure pans across the rim and pots across handles. The rack lifts out in one piece. The full-width shelf is fixed when built."});
    out.push({type:"checkbox",id:"measurePans",label:"Check my cookware",value:measurePans});
    if (measurePans) {
      const {text,tone,canTurn} = fitReport(sizes);
      for (const [id,label] of Object.entries(cookwareFields)) out.push(len(id,label,cookware[id] ?? 0));
      out.push({type:"note",id:"cookwareResult",text,tone,
        more:"Session only. Zero skips a measurement. The extra gap is total on each axis. Measure the full thickness across the rolled edges. The pan must sit fully on the rack. Check the open door and the approach by hand."},
        {type:"button",id:"swapPan",label:"Turn pan onto its other edge",disabled:!canTurn},
        {type:"button",id:"clearCookware",label:"Clear measurements"});
    }
  }
  if (sizes.spice) {
    const tracked = onTracks(sizes.spice);
    out.push(pick("spice", "Spice rack", sizes.spice, [["pullout", "Narrow pull-out"], ["open", "Open rack"], ["door", "Door-mounted"],
      ["angled","Angled jars"], ["rail","Upright · one pull-out"], ["twin","Upright · two pull-outs"]]),
      len("sec1High", "Rack opening height", sizes.sec1High));
    if (!tracked) out.push({ type: "number", id: "spiceLevels", label: "Spice tiers", unit: "count", value: sizes.spiceLevels, min: 1, max: 12 });
    if (tracked || sizes.spice === "angled") {
      out.push(pick("sec1Front", "Lower front", sizes.sec1Front, [["open","Exposed"],["door","Behind a door"]]));
      if (tracked) out.push({type:"checkbox",id:"spiceShort",label:"Half-height bottles",value:!!sizes.spiceShort});
      else out.push(len("jarWidth","Jar width",sizes.jarWidth ?? 0),len("jarHeight","Jar height",sizes.jarHeight ?? 0),
        {type:"number",id:"spiceAngle",label:"Tilt above level (°)",unit:"none",value:sizes.spiceAngle,min:5,max:60});
      const {code,text,fit} = spiceRoom(sizes);
      out.push(help(code ? `Rev-A-Shelf ${code} · two tiers` : "Angled insert · starting sizes",
        code ? "Floor mounted, 7/8 extension. Allow 14 in above the floor for 5 in bottles, 12 in for half-height. Check slide travel, hinge clearance and fasteners against the actual unit. No insert drilling."
          : "Measure jars including caps. The tilted trays and jars are for planning. Check grip room, stops and access with your insert. Only the cabinet, doors and upper storage enter the cut list."),
        {type:"note", id:"spiceClear", tone:"info", text});
      if (fit) out.push({type:"button",id:"spiceFit",label:"Enlarge for rack · " + fit.label});
    } else if (sizes.spice !== "open") out.push(len("spiceDepth", "Rack depth", sizes.spiceDepth ?? 0),
      help("Starting sizes. Check your insert before cutting.", "The organizer is shown for planning. Confirm fit, movement, door loading and drilling with its maker. Only the cabinet and storage above are cut."));
    out.push({ type: "number", id: "sec2Count", label: "Shelves above", unit: "count", value: sizes.sec2Count, min: 0, max: 12 });
  }
  if (blindOn(sizes) && sizes.nailers === "both") out.push(help("Corner upper · check the blind width in Ends.", "The blind end goes in the corner. Check the return cabinet depth, fronts and filler before cutting. These widths are starting values."));
  if (anchor) {
    const by = anchor.name;
    out.push(
      pick("place", "Where it goes", place, [
        ["right", `Right of ${by} (the end of its row)`],
        ["left", `Left of ${by} (the start of its row)`],
        ["cornerRight", `Around the corner, right of ${by}'s row`],
        ["cornerLeft", `Around the corner, left of ${by}'s row`],
        ["deadRight", `Closing a dead corner, right of ${by}`],
        ["deadLeft", `Closing a dead corner, left of ${by}`],
        ["apart", "Not on a row: beside the model"],
      ]),
    );
    if (place === "cornerRight" || place === "cornerLeft") out.push(len("filler", "Corner filler", filler), help("From the corner cabinet's carcass front to the new one's side, for its doors and pulls to clear."), { type: "checkbox", id: "stripOn", label: "Add the filler strip", value: stripOn() });
    else if (deadSide(place)) out.push(len("filler", "Corner filler", filler), help("Each row's fronts stop this far short of the other's."));
  }
  if (editing !== null && kept) reviewFields(out,kept,editing);
  for (const sec of SECTIONS) {
    if (!sec.applies()) continue;
    out.push({ type: "section", id: sec.id, label: sec.label, summary: capSummary(sec.summary()), value: view === sec.id });
    if (view === sec.id) out.push(...details());
  }
  // Over the room's refrigerator, with nothing of ours selected: its depth, then the button that makes the cabinet.
  if (editing === null) out.push(len("overDepth", "Depth over the fridge", overDepth), { type: "button", id: "overFridge", label: "Cabinet over the fridge" });
  out.push({ type: "button", id: "generate", label: generateLabel(place, anchor?.name ?? null, editing !== null), primary: true });
  if (editing !== null && replace) out.push({ type: "button", id: "replace", label: replace });
  out.push({ type: "note", id: "status", text: "" });
  // Under a refusal, the changes that cure it.
  ways = waysNow();
  ways.forEach((w, i) => out.push({ type: "button", id: `way_${i}`, label: w.label }));
  out.push({ type: "note", id: "cutHold", text: "" });
  out.push({ type: "note", id: "summary", text: "" });
  return out;
}
/** The ways out of the refusal in the panel (waysout.js), a button each. @type {{ label: string, sizes: Sizes }[]} */
let ways = [];
/** The last ones worked out, and for what: typing elsewhere in the panel does not work them out again. */
let waysKept = { key: "", ways: /** @type {typeof ways} */ ([]) };
/** The ways out for the cabinet in the panel: none when it can be built, or when what is wrong is the corner it would stand at. */
function waysNow() {
  if (editing !== null && why) return [];
  if (cornerNow(sizes) || deadNow(sizes)) return [];
  const m = planMetric();
  const key = JSON.stringify([sizes, m]);
  if (key !== waysKept.key) waysKept = { key, ways: waysOut(sizes, m, said) };
  return waysKept.ways;
}

/** @param {Sizes} s */
function fitReport(s) {
  const {left,right} = laminateOf(s);
  const back = s.back ? s.backThickness+(s.backMount==="groove" ? backInsetOf(s) : 0) : s.nailers==="none" ? 0 : s.thickness;
  const fit = cookwareFit({...s,width:s.width-left-right},back,cookware,exactSaid);
  return {text:fit.text,tone:fit.warning ? /** @type {const} */ ("warning") : /** @type {const} */ ("info"),canTurn:fit.swap};
}

/** @param {Sizes} s */
function fitUpdates(s) {
  const {text,tone,canTurn} = fitReport(s);
  return {cookwareResult:{text,tone},swapPan:{disabled:!canTurn}};
}

/** @param {Sizes} s */
function panLine(s) {
  const {left,right} = laminateOf(s);
  const r = panRoom({...s,width:s.width-left-right});
  if (Math.min(r.slot,r.pots,r.tall,r.above) <= 0) return "Adjust the bay, slots or shelf height.";
  return `Each slot ${exactSaid(r.slot)} wide × ${exactSaid(r.tall)} high · Pots ${exactSaid(r.pots)} wide after hinges · Above ${exactSaid(r.above)} high`;
}

/** @param {Sizes} s */
function spiceRoom(s) {
  const spec = insert(s);
  const ends = laminateOf(s);
  const back = !s.back ? s.thickness : s.backThickness + (s.backMount === "groove" ? backInsetOf(s) : 0);
  const width = Math.max(s.width, spec.minW + 2*s.thickness + ends.left + ends.right);
  const depth = Math.max(s.depth, spec.minD + back);
  const sec1High = Math.max(s.sec1High, spec.minH);
  const label = [width-s.width > 1e-9 ? "width " + exactSaid(width) : "",
    depth-s.depth > 1e-9 ? "depth " + exactSaid(depth) : "",
    sec1High-s.sec1High > 1e-9 ? "opening " + exactSaid(sec1High) : ""].filter(Boolean).join(", ");
  return { code: spec.code, text:"Clear W × D × H needed · " + [spec.minW,spec.minD,spec.minH].map(n=>exactSaid(n)).join(" × "),
    fit: label ? { label, sizes:{ ...s,width,depth,sec1High } } : null };
}

/** The ids the panel shows now, to rebuild it only when they change. */
let shown = "";
// A select's options by value and label: a label that changes (a ladder's dado, its clearance now) is redrawn.
const idsOf = (/** @type {Field[]} */ fields) => fields.map((x) => ("id" in x && x.id ? `${x.id}:${x.type === "select" ? x.options.map((o) => `${o.value}=${o.label}`).join("|") : ""}` : "")).join(",");

/** Rebuild the panel when what it shows changes, then say what Generate will do. */
async function refresh() {
  const b = body();
  const fit = b.find(f=>f.type==="button" && f.id==="spiceFit");
  const ids = idsOf(b) + edgeCount + (fit?.type === "button" ? fit.label : "") + ways.map((w) => w.label).join("|");
  if (ids !== shown) {
    shown = ids;
    lastSent.delete("cabinet");
    await panel.setBody(b);
  }
  await explain();
}

const panel = await ui.registerPanel({
  id: "cabinet",
  title: "Cabinet",
  body: body(),
  onChange: (id, values) => {
    if (id === "reviewOpen" || id.startsWith("siteCheck")) {
      if (editing === null || !kept) return;
      if (id === "reviewOpen") {
        reviewOpen = values[id] === true;
        if (reviewOpen) view = "";
        proposal = null;
      } else {
        const item = measurements(kept)[Number(id.slice("siteCheck".length))];
        if (!item) return;
        const saved = verified.get(editing);
        const done = saved?.key===rowKey ? saved.done : new Set();
        if (values[id] === true) done.add(item);
        else done.delete(item);
        verified.set(editing,{key:rowKey,done});
      }
      shown = "";
      return refresh();
    }
    if (proposal) { proposal = null; shown = ""; }
    // A group's heading: open it (closing the one that was), or close it.
    if (SECTIONS.some((x) => x.id === id)) {
      sinkOpen = false;
      reviewOpen = false;
      view = values[id] ? id : "";
      void storage.app.set("view", view);
      return refresh();
    }
    // The Test cuts group's own fields: not settings of the cabinet.
    if (id === "testKind") {
      const k = String(values.testKind);
      if (k === "machine" || k === "ladders" || k === "drawer" || k === "door" || k === "mount") testKind = k;
      void storage.app.set("testKind", testKind);
      shown = "";
      return refresh();
    }
    if (id === "measurePans") {
      measurePans = values[id] === true;
      return refresh();
    }
    if (Object.hasOwn(cookwareFields,id)) {
      const v = values[id];
      cookware[id] = typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
      lastSent.delete("cabinet");
      return panel.update({fields:fitUpdates(sizes)});
    }
    if (id.startsWith("fit_")) {
      picks = { ...picks, [id.slice(4)]: String(values[id] ?? "") };
      return refresh();
    }
    // Where the next cabinet goes: not a setting of this one.
    if (id === "overDepth") {
      if (typeof values.overDepth === "number" && values.overDepth > 0) {
        overDepth = values.overDepth;
        keepSetting("overDepth", overDepth);
      }
      return;
    }
    if (id === "stripOn") {
      stripChoice = values.stripOn === true;
      return refresh();
    }
    if (id === "place" || id === "filler") {
      if (id === "place") {
        place = /** @type {PlaceNew} */ (String(values.place));
        stripChoice = null;
      }
      else if (typeof values.filler === "number" && values.filler >= 0) filler = values.filler;
      keepSetting(id, id === "place" ? place : filler);
      shown = "";
      return refresh();
    }
    const before = sizes;
    if (id === "preset") {
      sinkOpen = false;
      const p = String(values.preset ?? "");
      if (!p) return refresh();
      const chosen = starts.some((x) => x.id === p) ? p : "";
      if (!chosen) return;
      // The pan conversion keeps the accessible edge. Offer it only for an eligible end cabinet.
      if (p === "pan" && editing !== null && kept && blindOn(kept)) {
        const conversion = replaceBlind(kept,keptUnits);
        const end = rowView.kind==="row" && (kept.blind==="left" ? rowView.row[0] : rowView.row.at(-1));
        if (!conversion || !end || end.id!==editing) {
          shown = "";
          void ui.notify("Select the blind cabinet at the end of its row or start a new pan base.",{kind:"warning"});
        } else {
          const {sizes:after,rowShift} = conversion;
          proposal = {preset:p,sizes:after,shift:rowShift,error:planCabinet(after,keptUnits).error};
          shown = "";
        }
        return refresh();
      }
      const next = startedAs(p, read(values), typedWidth);
      if (previewOn()) {
        proposal = {preset:chosen,sizes:next,error:planCabinet(next,planMetric()).error};
        shown = "";
        return refresh();
      }
      // A cabinet that was made is another kind now: both are one press away (Keep both).
      if (editing !== null && kept) became = { was: sameCabinet(became) ? became.was : kept, name: next.name, preset: chosen, begun: null, doc: docCount };
      presetId = chosen;
      typedWidth = false;
      sizes = next;
      // Its values are new: rebuild with them.
      shown = "";
    } else {
      sizes = read(values);
      if ((id === "doorPull" || id === "drawerPull") && sizes[id] === "goldenwarm" && project?.pulls?.goldenwarm)
        sizes = { ...sizes, ...project.pulls.goldenwarm };
      // Fronts, hinges or shelves picked here that are not the project's are this cabinet's own. Another change keeps it on the project's.
      if (project?.shared) {
        if (SHARED_KEYS.some((k) => k === id)) sizes = markShared(sizes, project.shared);
        else if (sharedDiffers(before, project.shared) === null && sharedDiffers(sizes, project.shared)) sizes = { ...sizes, ...sharedPatch(sizes, project.shared) };
      }
      // The project's pulls, or this cabinet's own (they start as they are). While it has the project's, what it becomes keeps them.
      const rule = projectPulls();
      if (id === "pullsFrom") {
        sizes = values.pullsFrom === "project" ? { ...sizes, ...pullPatch(sizes, rule), ownPulls: false } : { ...sizes, ownPulls: true };
        shown = "";
      } else if (rule?.style && !before.ownPulls && pullsDiffer(before, rule) === null && pullsDiffer(sizes, rule) !== null) sizes = { ...sizes, ...pullPatch(sizes, rule) };
      // The owner's V24 drawer test. Apply it once on opt-in, only to the measured
      // stack and shared test pattern. Mixed cabinets also drill doors from this setting.
      if (id === "faceMount" && !before.faceMount && sizes.faceMount && sizes.layout === "drawers" &&
          !sizes.ownPulls && rule?.style && sizes.drawerThickness === .01175 && sizes.frontThickness === .02040 &&
          sizes.edgeSetback === .008 && sizes.edgeDiameter === .004 && sizes.edgeDepth === .004) {
        sizes = { ...sizes, faceGap: 0, faceScrew: IN, edgeDiameter: IN / 8, edgeDepth: 5 * MM, ownPulls: true };
      }
      if (id==="lamPaintLeft" || id==="lamPaintRight") {
        const key = id==="lamPaintLeft"?"endLeft":"endRight";
        const lam = laminateFor(before);
        if (lam && (before[key]==="none" || before[key]==="laminate"))
          sizes = {...sizes,lamName:lam.name,lamThick:lam.thickness,endLaminate:lam.thickness,[key]:values[id]===true?"laminate":"none"};
        shown = "";
      } else if (id === "lamPickEdges" || id === "lamPickFronts" || id === "lamPickUnder") {
        sizes = pickLaminate(sizes, id, String(values[id]));
        shown = "";
      } else if (project?.facing?.sheets && sheetsMatch(before, project.facing) && !sheetsMatch(sizes, project.facing)) {
        // While it has the project's laminate, what it becomes (a wall cabinet, one over a microwave) keeps it.
        sizes = withFacing(sizes, project.facing);
        shown = "";
      }
      if (id === "spice" && sizes.spice) {
        sizes = spiceStyle(sizes, sizes.spice, planMetric());
        shown = "";
      }
      if (id === "spiceLevels" && sizes.spice === "open") sizes = { ...sizes, sec1Count: (sizes.spiceLevels ?? 1) - 1 };
      if (id === "sec1Front" && sizes.panSide) sizes = {...sizes,sec2Front:sizes.sec1Front === "open" ? "open" : "shared"};
      if (id === "layout" && sizes.panSide) sizes = withoutPan(sizes);
      if (id === "layout" && sizes.spice) sizes = plainUpper(sizes);
      if (id === "width") typedWidth = true;
      // A sheet of the project: its thickness for the carcass and the drawer faces, and its name on the materials.
      if (id === "sheet") {
        const x = project?.stocks[Number(values.sheet)];
        sizes = x ? { ...sizes, thickness: x.thickness, frontThickness: sizes.dealerFronts ? sizes.frontThickness : x.thickness, stock: x.name } : { ...sizes, stock: "" };
        shown = "";
      } else if (id === "frontsSheet") {
        // The doors' and drawer faces' sheet in one pick; "As the box" is the carcass's thickness and sheet.
        const x = project?.stocks[Number(values.frontsSheet)];
        if (project?.dealerFronts && x?.name==="Double-faced") sizes = {...sizes, dealerFronts:true};
        else if (sizes.dealerFronts) delete sizes.dealerFronts;
        if (values.frontsSheet === "box") sizes = { ...sizes, doorThickness: 0, doorStock: "", frontThickness: sizes.thickness };
        else if (x) sizes = { ...sizes, doorThickness: x.thickness, frontThickness: x.thickness, doorStock: x.name };
        shown = "";
      } else if (id === "doorThickness" && sizes.doorStock && !project?.stocks.some((x) => x.name === sizes.doorStock && Math.abs(x.thickness - sizes.doorThickness) < 1e-9)) {
        // Typed by hand to what is no project sheet: no sheet is named for the doors.
        sizes = doorsTyped(sizes);
      } else if (id === "thickness" || id === "frontThickness") {
        // The sheet's name stays while the thicknesses are a project sheet's; typed to anything else, no sheet is named.
        const named = sheetNamed(project, sizes.dealerFronts ? {...sizes, frontThickness:sizes.thickness} : sizes);
        if (named !== sizes.stock) sizes = { ...sizes, stock: named };
      }
      // Fewer bands: a kind of part that took one no longer listed takes band 1.
      if (id === "bandCount") {
        const n = sizes.bandCount;
        for (const k of /** @type {const} */ (["bandFronts", "bandCarcass", "bandShelves"])) if (sizes[k] !== "none" && Number(sizes[k]) > n) sizes = { ...sizes, [k]: "1" };
      }
      // Another runner has other lengths: back to Automatic.
      if ((id === "slides" || id === "catalog") && sizes.runner && !runnerLine(sizes).lengths.some((r) => r.nl === sizes.runner)) sizes = { ...sizes, runner: 0 };
      // Fields whose label or options name another choice are rebuilt with it.
      if (id === "layout" || id === "sections" || id === "stack") sizes = fitSections(sizes);
      // A trash pull-out starts with bins that fit: the starting two, front to back, need a deeper box than the longest runner here.
      if (id === "layout" && before.layout !== "trash") sizes = binsThatFit(sizes, planMetric());
      // A farmhouse sink fills its cabinet: no shelf, an open top, and the hinges near the ends of its short doors.
      if (id === "apron" && apronOn(sizes) && !apronOn(before)) {
        const p = applyPreset(sizes, "farmhouse", planMetric());
        sizes = { ...sizes, shelves: 0, top: "stretchers", sinkWidth: 0, sinkApron: false, hingeInset: p.hingeInset, doorPullFrom: p.doorPullFrom };
      }
      if (id === "apron" && apronOn(sizes)) sizes = { ...sizes, doorPullEnd: apronPull(sizes) * (planMetric() ? 0.0255 : 0.0254) };
      // An undermount sink hangs in an open cabinet over its doors: no shelf, two stretchers.
      if (id === "bowl" && bowlOn(sizes) && !bowlOn(before)) sizes = { ...sizes, shelves: 0, top: "stretchers", sinkWidth: 0, sinkApron: false };
      if (bowlShort(sizes) !== bowlShort(before)) shown = "";
      // The button that makes it fit says what it changes, and goes when it does.
      if (microOn(sizes) || microOn(before)) {
        const says = (/** @type {Sizes} */ s) => { const to = microFit(s); return to ? microChanges(s, to).join() : ""; };
        // A new model's panel may still be on its way with the previous finish.
        if (id === "micro" || id === "microFinish" || says(sizes) !== says(before)) shown = "";
      }
      // A new opening starts at its preset's width (the maker's), or none to type.
      if (id === "openLeft" && sizes.openLeft !== before.openLeft) sizes = { ...sizes, openLeftWidth: openingStart(sizes.openLeft, planMetric()) };
      if (id === "openRight" && sizes.openRight !== before.openRight) sizes = { ...sizes, openRightWidth: openingStart(sizes.openRight, planMetric()) };
      // The first laminated side starts at the project's facing, when it has one.
      if ((id === "endLeft" || id === "endRight") && sizes[id] === "laminate" && before.endLeft !== "laminate" && before.endRight !== "laminate" && project?.facing) sizes = { ...sizes, endLaminate: project.facing.thickness };
      // The first filler on a cabinet starts with its screw holes drilled.
      if ((id === "endLeft" || id === "endRight") && (sizes[id] === "filler" || sizes[id] === "scribe") && ![before.endLeft, before.endRight].some((k) => k === "filler" || k === "scribe")) sizes = { ...sizes, fillerHoles: true };
      if (/^sec(tions|\d(In|Count|Front))$/.test(id) || ["shelfPin", "hingeClose", "zenyoung", "apron", "bowl", "doorPullFrom", "layout", "slides", "catalog", "front", "trashBins", "trashUnit", "valueLineMarks", "shelves", "drawerFronts", "top", "backType", "joinery", "lineBoring", "nailers", "base", "drawerPull", "doorPull", "doorLook", "drawerLook", "doors", "endLeft", "endRight", "fillerHoles", "openLeft", "openRight", "kickSkin", "otr", "sinkApron", "grainMatch", "blind", "drawerCorner", "faceMount", "faceScrew", "faceRows"].includes(id) || before.runner !== sizes.runner) shown = "";
    }
    if (!SECTIONS.some((x) => x.id === view && x.applies())) view = "";
    if (editing === null) {
      draft = sizes;
      void storage.app.set("sizes", sizes);
    } else if (!why) liveUpdate();
    return refresh();
  },
  // A save must wait even when a double-click would be ignored by press().
  onAction: (id, values) => id === "prepareSave" ? prepareSave(values.queued === true) :
    press(async () => {
      if (id === "discardPreview" || id === "applyPreview") {
        const proposed = proposal;
        if (id === "applyPreview" && proposed && !proposed.error && !why && editing !== null && kept) {
          if (pending || queued.size) return ui.notify("Let the previous edit finish and preview again.",{kind:"warning"});
          if (proposed.shift!==undefined) {
            proposal = null;
            shown = "";
            await convertBlind("panFromBlind_"+editing);
            return refresh();
          }
          sizes = proposed.sizes;
          presetId = proposed.preset;
          typedWidth = false;
          if (!SECTIONS.some(x=>x.id===view && x.applies())) view = "";
          liveUpdate();
        }
        proposal = null;
        shown = "";
        return refresh();
      }
      if (id === "swapPan" || id === "clearCookware") {
        if (id === "clearCookware") cookware = {};
        else if (fitReport(sizes).canTurn) [cookware.fitPanHigh,cookware.fitPanDeep] = [cookware.fitPanDeep,cookware.fitPanHigh];
        shown = "";
        return refresh();
      }
      if (id === "generate") {
        sizes = read(values);
        // A change still waiting is made first, to the cabinet it was made for.
        await flushEdit();
        return generate("new", sizes);
      }
      if (id === "edgeAll") {
        await flushEdit();
        return exclusive(applyEdgeHardware);
      }
      if (id === "projectEdge" && editing !== null && kept && projectPulls()) return fixCabinet(editing, "pulls");
      if (id === "sinkPicker" && editing !== null && kept) {
        sinkOpen = !sinkOpen;
        view = "";
        shown = "";
        return refresh();
      }
      if (id === "newCabinet") return startNew();
      if (id === "keepBoth") return keepBoth();
      if (id === "bowlFit") {
        sizes = read(values);
        if (bowlShort(sizes)) sizes = { ...sizes, width: bowlWidth(sizes, planMetric()) };
        shown = "";
        if (editing === null) {
          draft = sizes;
          void storage.app.set("sizes", sizes);
        } else if (!why) liveUpdate();
        return refresh();
      }
      const way = /^way_(\d)$/.exec(id);
      if (way) {
        const pressedLabel = ways[Number(way[1])]?.label;
        sizes = read(values);
        // Worked out again for what the panel holds now: a number typed since the button was drawn has its own ways out.
        const to = waysNow().find((w) => w.label === pressedLabel);
        if (to) {
          if (to.sizes.width !== sizes.width) typedWidth = true;
          sizes = to.sizes;
        }
        shown = "";
        if (editing === null) {
          draft = sizes;
          void storage.app.set("sizes", sizes);
        } else if (!why) liveUpdate();
        return refresh();
      }
      if (id === "microFit" || id === "spiceFit") {
        // Fit can arrive between those redraws. Keep the finish already chosen for this model.
        sizes = read(id === "microFit" && values.micro === sizes.micro ? { ...values, microFinish: sizes.microFinish } : values);
        sizes = (id === "spiceFit" ? spiceRoom(sizes).fit?.sizes : microFit(sizes)) ?? sizes;
        shown = "";
        if (editing === null) {
          draft = sizes;
          void storage.app.set("sizes", sizes);
        } else if (!why) liveUpdate();
        return refresh();
      }
      if (id === "makeTest") {
        sizes = read(values);
        await flushEdit();
        const s = sizes;
        const kind = testKind;
        return exclusive(() => makeTestNow(kind, s));
      }
      const direct = /^overFridge_(\d+)$/.exec(id);
      if (direct) {
        await flushEdit();
        return exclusive(() => overFridgeNow(overDepth, draft, Number(direct[1])));
      }
      if (id === "overFridge") {
        sizes = read(values);
        const s = sizes;
        const depth = typeof values.overDepth === "number" ? values.overDepth : overDepth;
        await flushEdit();
        return exclusive(() => overFridgeNow(depth, s));
      }
      if (id === "applyFit") return applyFit(values);
      const blind = /^blind_(\d+)_(left|right)$/.exec(id);
      if (blind) return fixCabinet(Number(blind[1]), "blind", /** @type {"left" | "right"} */ (blind[2]));
      if (id === "replace" && editing !== null && replace) {
        sizes = read(values);
        const s = sizes;
        const target = editing;
        await flushEdit();
        return exclusive(() => generateNow("update", s, target, true));
      }
    }),
});
shown = idsOf(body()) + edgeCount;

/** Whether the filler strip is on: as ticked, else on when the cabinet the new one goes round the corner of is blind at that end. */
function stripOn() {
  if (stripChoice !== null) return stripChoice;
  const end = rowEnds?.[place === "cornerRight" ? "right" : "left"];
  return !!end && !!end.sizes && stripDefault(end.sizes, /** @type {import("./row.js").Place | "apart"} */ (place));
}

/** How a new cabinet would go round a corner now (its filler strip, where it stands), or null when it is not going round one. @param {Sizes} s */
function cornerNow(s) {
  if (editing !== null || !anchor || (place !== "cornerRight" && place !== "cornerLeft")) return null;
  const end = rowEnds?.[place === "cornerRight" ? "right" : "left"];
  return end && end.sizes ? cornerPlace({ ...end, sizes: end.sizes }, s, place, filler, stripOn(), planMetric(), said) : null;
}

/** How a new cabinet would stand at a dead corner now (its strip, the anchor's, where it stands), or null when it is not going to one. @param {Sizes} s */
function deadNow(s) {
  const side = deadSide(place);
  if (editing !== null || !anchor || !side) return null;
  const end = rowEnds?.[side];
  return end && end.sizes ? deadCorner({ ...end, sizes: end.sizes }, s, side, filler, planMetric(), said) : null;
}

/** What the next step is chosen from (nextstep.js), now. */
const stepState = () => ({ cabinets: taken.size, hasProject: project !== null, room: roomHolds, selected: editing !== null });

/** Keep the note, the summary and the button saying what Generate will do. */
async function explain() {
  const m = planMetric();
  // Planned once, with its ends, fillers and skin: what cannot be built among them is refused too.
  const round = cornerNow(sizes);
  const corner = round ?? deadNow(sizes);
  const all = planCabinet(corner && !corner.error ? corner.sizes : sizes, m);
  const wrong = corner?.error ?? all.error;
  const what = phrase(sizes, units.format, m, unit);
  const planned = wrong ? null : all;
  const holds = planned?.parts.map(p => attachmentIssue(p.name, sizes)).filter(Boolean);
  const hold = holds?.includes(STRIP_HOLD) ? STRIP_HOLD : holds?.[0] ?? (planned && rowIssues(planned.rows)[0]);
  /** @type {Record<string, Record<string, unknown>>} */
  const fields = {
    ...(sizes.panSide ? {panRoom:{text:panLine(sizes)}} : {}),
    ...(sizes.panSide && measurePans ? fitUpdates(sizes) : {}),
    ...(onTracks(sizes.spice) || sizes.spice === "angled" ? {spiceClear:{text:spiceRoom(sizes).text}} : {}),
    generate: { label: generateLabel(place, anchor?.name ?? null, editing !== null), disabled: !!wrong },
    status:
      editing !== null && why
        ? { text: why, tone: "warning" }
        : wrong
          ? { text: editing === null ? ownUnits(wrong, metric()) : `${ownUnits(wrong, metric())} The cabinet keeps its last good build.`, tone: "warning" }
          : editing === null
            ? { text: withNext(`Adds ${freeName(sizes.name, taken)}: ${what}${anchor && place !== "apart" ? `, ${place === "right" ? "right of" : place === "left" ? "left of" : deadSide(place) ? "at a dead corner, " + deadSide(place) + " of" : "around the corner from"} ${anchor.name}'s row` : ""}.`, stepState()), tone: "info" }
            : { text: withNext(`${sizes.name} is selected: this panel edits it. New cabinet starts the next one.`, stepState()), tone: "info" },
    cutHold: { text: hold ? `Preview only. ${hold}` : "", tone: "warning" },
    summary: { text: planned ? summary(sizes, planned, m) : "" },
  };
  if (editing !== null && replace) fields.replace = { disabled: !!wrong };
  // The strip's tick follows the cabinet it goes round (that one may have been made blind since).
  if (round) fields.stripOn = { value: stripOn() };
  // The Sheet select follows the thicknesses (typed by hand, it says so) without redrawing the field being typed in.
  if (project?.stocks.length && view === "secMaterials") {
    fields.sheet = { value: /** @type {{ value: string }} */ (sheetField(sizes)).value };
    if (sizes.layout !== "shelves") fields.frontsSheet = { value: /** @type {{ value: string }} */ (frontsField(sizes)).value };
  }
  // Each group's heading says what is in it now.
  for (const sec of SECTIONS) if (sec.applies()) fields[sec.id] = { summary: capSummary(sec.summary()) };
  if (view === "secSize") fields.finishedSize = { text: finishedLine(sizes, exactSaid) };
  if (view === "secCuts") fields.holes = { rows: planned ? planned.rows : [] };
  if (view === "secTests") explainTests(fields, planned);
  if (view === "secBand") {
    if (!lamStrips(sizes)) explainBand(fields, planned);
    explainLaminate(fields, planned);
  }
  if (view === "secTrim") {
    const warn = [...trimChecks(sizes, m, said), ...(editing !== null ? aroundChecks : [])];
    fields.trimChecks = warn.length ? { text: warn.join(" "), tone: "warning" } : { text: editing !== null ? "Nothing to warn of." : "Nothing to warn of in its own settings. The cabinets beside and over its openings are checked once it is made.", tone: "info" };
    if (editing !== null) for (const f of aroundFixes) fields[`blind_${f.id}_${f.side}`] = { label: blindFixLabel(f.name, f.side) };
  }
  await send(panel, fields);
}

const saves = cabinetSaves();

/** The sync running now, and whether another was asked for while it ran. */
let syncing = /** @type {Promise<void> | null} */ (null);
let syncAgain = false;
/**
 * The selection moved or the model changed: bring both panels up to date. One at a time: the
 * events come in bursts (a rebuild is a selection change and a document change), and two
 * syncs reading the model at once could finish out of order, the older one last, leaving the
 * panel saying what was true before (a row changed under its base frame, shown unchanged).
 * One asked for while one runs makes one more run after it, with the model as it is then.
 */
function sync() {
  // A cabinet or frame being made: it syncs when it is done, and once more after that.
  if (holds) {
    syncAgain = true;
    return Promise.resolve();
  }
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    try {
      do {
        syncAgain = false;
        await syncOnce();
      } while (syncAgain);
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** Changes to the model under way (a cabinet or frame made, cabinets lined up), and the last
 * one queued: each waits for the one before it. */
let holds = 0;
let chain = /** @type {Promise<unknown>} */ (Promise.resolve());
/**
 * Make a change with no sync in the middle of it: a sync that read the model between the
 * batch and the settings kept for it saw a cabinet with no settings, took it for someone
 * else's, and put the new-cabinet draft in the panel, which the update then kept (a cabinet
 * edited live came out named and sized as the next new one). One at a time, in the order
 * asked: two at once both read the model before either changed it (a double-click on
 * Generate made two cabinets in one place). Waits for a sync running now; syncs asked for
 * meanwhile run once, after.
 * @template T @param {() => Promise<T>} fn @returns {Promise<T>}
 */
async function exclusive(fn) {
  holds++;
  const run = chain.then(async () => {
    while (syncing) await syncing;
    return fn();
  });
  chain = run.then(
    () => {},
    () => {},
  );
  try {
    return await run;
  } finally {
    holds--;
    if (!holds && syncAgain) void sync();
  }
}

/** A button press (or the frame tool's click, or the command) being handled: a second one
 * meanwhile is dropped, so a double-click does it once. */
let pressing = false;
/** Settles when the last button press is done: after the model change it made, which is in `chain`. */
let pressed = /** @type {Promise<unknown>} */ (Promise.resolve());
/** Recheck the current selection and row before applying the preview or the Rows shortcut.
 * @param {string} id */
async function convertBlind(id) {
  await flushEdit();
  return exclusive(async () => {
    const snap = await snapshot();
    const current = await rowFocus(snap);
    if (current.kind !== "row" || current.selected.length !== 1) return syncOnce();
    const c = current.selected[0];
    const proposal = replaceBlind(c.sizes,c.metric);
    if (!proposal || id !== "panFromBlind_"+c.id ||
      (c.sizes.blind === "left" ? current.row[0] : current.row.at(-1))?.id !== c.id) return syncOnce();
    if (snap.context === c.id) return ui.notify("Close the cabinet before replacing it.",{kind:"warning"});
    const problem = planCabinet(proposal.sizes,c.metric).error;
    if (problem) return ui.notify(problem,{kind:"warning"});
    return generateNow("update",proposal.sizes,c.id,false,{rowShift:proposal.rowShift});
  });
}

/** @template T @param {() => Promise<T>} fn @returns {Promise<T | undefined>} */
async function press(fn) {
  if (pressing) return undefined;
  pressing = true;
  const run = (async () => {
    try {
      return await fn();
    } finally {
      pressing = false;
    }
  })();
  pressed = run.then(
    () => {},
    () => {},
  );
  return run;
}

/** Why a cabinet is not rebuilt as the panel changes, or null. @param {Focus} f @param {Snapshot} snap */
function whyNot(f, snap) {
  const name = f.node.name ?? "This cabinet";
  if (!f.sizes) return `${name} was made by an older version of this plugin, which did not keep its settings: the panel shows the settings for a new cabinet. Set them to what it should be, then press Rebuild it.`;
  if (!rigid(worldOf(snap.byId, f.node.id))) return `${name} was scaled or mirrored by hand, so it cannot be rebuilt from its settings: undo that (or delete it and make it again) to change it here.`;
  return null;
}

/** Edit the cabinet the selection is in, or go back to a new one; then the rows panel. */
async function syncOnce() {
  const snap = await snapshot();
  // A project changed in the app since the last sync: the panels are drawn again.
  if (JSON.stringify(snap.project) !== JSON.stringify(project)) {
    proposal = null;
    project = snap.project;
    draft = toProject(projectDraft(draft));
    if (editing === null) sizes = draft;
    shown = "";
    if (rowsReady) rowsShown = "";
  }
  const f = await focused(snap);
  const id = f ? f.node.id : null;
  const key = f ? f.key : null;
  const { list } = await placed(snap);
  const off = list.map((c) => [pullsDiffer(c.sizes, projectPulls()), sharedDiffers(c.sizes, project?.shared)]).filter(([pulls, rest]) => pulls || rest);
  edgeCount = off.length;
  edgeWhat = off.some(([, rest]) => rest) ? "settings" : "pulls";
  taken = new Set(list.map((c) => c.name));
  roomHolds = await roomOf(snap);
  // What the cabinets around the edited one's openings, and over them, say (Ends, fillers and openings).
  const around = id !== null && list.some((c) => c.id === id) ? rowOf(list, id) : [];
  const pos = around.findIndex(c=>c.id===id);
  previousName = pos>0 ? around[pos-1].name : "";
  following = pos<0 ? [] : around.slice(pos+1).map(c=>c.name);
  const currentKey = id===null ? "" : JSON.stringify([key,around.map(c=>[c.id,c.world,c.width,c.depth,c.height,c.name,c.ends])]);
  if (currentKey!==rowKey) {
    rowKey = currentKey;
    if (proposal) shown = "";
    proposal = null;
    if (id!==null && verified.has(id)) {
      if (verified.get(id)?.key!==rowKey) verified.delete(id);
      shown = "";
    }
  }
  aroundChecks = around.length ? checksAround(around, list, metric(), said) : [];
  aroundFixes = around.length ? blindFixes(around, list) : [];
  // The last joint ladders added, while they are in the model: what the picks name. This session's
  // record first (its write to the document may have failed), then the document's; one whose
  // ladders are gone (an Undo of the Add, deleted) names nothing.
  const cut = liveLadders(ladderCut, snap.ladders, (id) => snap.byId.get(id)?.kind === "instance");
  if (JSON.stringify(cut) !== JSON.stringify(ladderCut)) {
    ladderCut = cut;
    picks = {};
  }
  // The cabinet a new one goes against: this one, else the last one made or edited (kept in
  // the document only when one is made or rebuilt: a click writes nothing).
  if (id !== null) lastId = id;
  const was = anchor;
  anchor = anchorCabinet(id, snap, list);
  const anchorRow = anchor ? rowOf(list, anchor.id) : [];
  rowEnds = anchorRow.length ? { left: anchorRow[0], right: anchorRow[anchorRow.length - 1] } : null;
  if (was?.name !== anchor?.name) stripChoice = null;
  // The Where it goes labels name it: redraw only when that changes. A rebuilt cabinet has a new id
  // and the same name; redrawing then would throw away what is being typed in the panel.
  if (!!was !== !!anchor || was?.name !== anchor?.name) shown = "";
  // Another cabinet, or the same one with other parts (an edit in place undone or redone).
  if (id !== editing || key !== editingKey) {
    const same = id !== null && id === editing;
    if (!same) { sinkOpen = false; reviewOpen = false; }
    proposal = null;
    // A change still waiting for the cabinet the panel showed is made to that cabinet now.
    if (pending && pending.id !== id) void flushEdit();
    editing = id;
    editingKey = key;
    typedWidth = false;
    presetId = "";
    kept = f?.sizes ?? null;
    if (became && !became.begun && sameCabinet(became)) became.begun = kept;
    keptUnits = f ? f.metric : metric();
    why = f ? whyNot(f, snap) : null;
    replace = f && !f.sizes ? "Rebuild it" : null;
    // The same cabinet with a change of the panel's still waiting: what was typed stays.
    if (!(same && pending?.id === id)) sizes = f ? (f.sizes ?? draft) : draft;
    if (!SECTIONS.some((x) => x.id === view && x.applies())) view = "";
    shown = "";
  } else if (f?.sizes && kept && f.sizes.name !== kept.name) {
    // Renamed in the Outliner (or labelled by the room): the panel says so, or its next change would put the old name back. A name being
    // typed here stays.
    if (sizes.name === kept.name) sizes = { ...sizes, name: f.sizes.name };
    kept = { ...kept, name: f.sizes.name };
  }
  await refresh();
  await rowsSync(snap);
}

/** The cabinet selected or worked on last in this session (the document keeps the last made). */
let lastId = /** @type {number | null} */ (null);

/** The cabinet a new one goes against, if it is still in the model: the one edited, else the
 * last one worked on, else the newest kept that is still there (an Undo took the last away).
 * @param {number | null} editingId @param {Snapshot} snap @param {Placed[]} list */
function anchorCabinet(editingId, snap, list) {
  const byId = new Map(list.map((c) => [c.id, c]));
  for (const id of [editingId, lastId, snap.last]) {
    const c = id == null ? undefined : byId.get(id);
    if (c) return { id: c.id, name: c.name };
  }
  const keys = Object.keys(snap.cabinets);
  for (let i = keys.length - 1; i >= 0; i--) {
    const m = /^n(\d+)$/.exec(keys[i]);
    const c = m ? byId.get(Number(m[1])) : undefined;
    if (c) return { id: c.id, name: c.name };
  }
  return null;
}

/** Each material a batch adds, once: those the model lacks (so a stock chosen for one is kept). */
async function materialsToAdd() {
  const have = new Set((await model.materials()).map((m) => m.name));
  const finishes = await storage.app.get("finishes");
  return (/** @type {{ name: string, color: [number, number, number, number] }[]} */ list) => {
    const out = inFinish(list.filter((m) => !have.has(m.name)), finishes);
    for (const m of out) have.add(m.name);
    return out;
  };
}

/** The materials a cabinet's parts are in, with its sink's. @param {import("./cabinet.js").Sizes} s */
const sheetsOf = (s) => [...gripMaterials(s, doorsIn(s), hasFaces(s)), ...materialsFor(s.stock, s.doorStock), ...(sinkShown(s).length ? [SINK, SINK_DRAIN] : []), ...(s.spice && s.spice !== "open" ? [RACK] : []), ...(onTracks(s.spice) || s.spice === "angled" ? [JARS] : []), ...bowlMaterials(s), ...microMaterials(s)];

/** @param {ReturnType<typeof plan>} planned @param {Sizes} s */
const assemblyParts = (planned, s) => [...planned.parts, ...displayParts(planned, s)];

/** Replace only the fronts' hardware settings. Plan and check the whole batch
 * before committing it, so an incompatible leaf leaves the entire room alone. */
async function applyEdgeHardware() {
  const snap = await snapshot();
  const rule = snap.project?.pulls?.goldenwarm || snap.project?.pulls?.style ? snap.project.pulls : null;
  const shared = snap.project?.shared;
  if (!rule && !shared) return;
  const warn = (/** @type {string} */ text) => ui.notify(text, {kind:"warning"});
  if (snap.context != null) return warn("Leave the open cabinet or group first (Esc).");
  const changed = (await placed(snap)).list.filter(c=>pullsDiffer(c.sizes,rule) || sharedDiffers(c.sizes,shared));
  const what = edgeWhat;
  if (!changed.length || changed.length !== edgeCount) return syncOnce();
  const parents = new Set((await model.solids()).map(x=>x.parent));
  const batch = model.batch(`Use the project's ${what}`);
  const need = await materialsToAdd();
  const built = [];
  for (const c of changed) {
    if (c.node.parent != null || c.node.locked || !rigid(c.world)) return warn(`Unlock ${c.name} and check its group and scale first.`);
    if (strangers(c.kept,snap.kids.get(c.owner) ?? []).length || parents.has(c.owner))
      return warn(`Move the extra parts out of ${c.name} first.`);
    const s = onProject(c.sizes, snap.project);
    if (!s.hardware && ((!s.zenyoung && s.doorPull === "goldenwarm") || s.drawerPull === "goldenwarm")) return warn(`Turn on hardware drilling for ${c.name} first.`);
    const planned = planCabinet(s,c.metric);
    if (planned.error) return warn(c.name + ": " + ownUnits(planned.error, metric()));
    const parts = assemblyParts(planned,s);
    const items = addParts(batch,parts,c.world,need(sheetsOf(s)));
    hideAgain(batch,c.node.id,snap,items,parts);
    const ref = batch.makeComponent(items,`${s.name} ${f(s.width)} x ${f(s.height)} x ${f(s.depth)}`);
    batch.rename({node:ref.node},c.name);
    carryOver(batch,ref,c.node);
    built.push({ c, s, ref });
  }
  for (const {c} of built) batch.delete({node:c.id});
  const result = await batch.commit().catch(() => null);
  if (!result) return warn(`Could not change the ${what}. Try the selected cabinet first.`);
  const kids = childrenOf(await model.nodes());
  /** @type {[number,Kept][]} */
  const entries = [];
  for (const {c,s,ref} of built) {
    const id = /** @type {number} */ (result.value(ref.node));
    entries.push([id,entry(s,c.metric,c.world,kids.get(id) ?? [])]);
    retarget(c.id,id);
    if (snap.last === c.id) await storage.document.set(LAST,id);
  }
  const keptAll = await rememberOrWarn(`the project's ${what}`, entries);
  await syncOnce();
  if (keptAll) await ui.notify(`The project's ${what} are on ${built.length} cabinets. Undo restores them together.`);
}

/** Add parts to a batch at `frame`, each part's grain and hardware (its `bom`, for the shopping
 * list) set through its first copy; returns the copies, to wrap into a component. Set on the
 * part's component, the hardware is counted once per copy: a copied cabinet doubles it, a
 * deleted one takes it away. A grain-matched front (match.js) is kept together with the
 * cabinet's other fronts (`set_together`); each is a part of one copy. @param {import("sawhorse").FollowBatch} batch
 * @param {import("./cabinet.js").Part[]} parts @param {Frame} frame
 * @param {{ name: string, color: [number, number, number, number] }[]} materials */
function addParts(batch, parts, frame, materials) {
  const imported = batch.op(flatImportOp(parts, frame, materials));
  /** @type {import("sawhorse").Item[]} */
  const items = [];
  let k = 0;
  for (const part of parts) {
    const first = imported.get(`groups.${k}`);
    for (let c = 0; c < part.copies.length; c++) items.push({ node: imported.get(`groups.${k++}`) });
    // "length" is every part's grain until said otherwise.
    if (part.grain !== "length") batch.op({ op: "set_grain", part: { node: first }, grain: part.grain });
    if (part.bom?.length) batch.op({ op: "set_bom", part: { node: first }, bom: part.bom });
    if (part.bought) batch.op({ op: "set_include", part: { node: first }, include: false });
    if (part.together) batch.op({ op: "set_together", part: { node: first }, together: part.together });
  }
  return items;
}

/** A rebuilt cabinet or frame keeps what was set on it by hand: its tag, and hidden.
 * @param {import("sawhorse").FollowBatch} batch @param {import("sawhorse").Ref} ref @param {import("sawhorse").Node} was */
function carryOver(batch, ref, was) {
  if (was.tag) batch.setTag([{ node: ref.node }], was.tag);
  if (was.hidden) batch.op({ op: "set_hidden", items: [{ node: ref.node }], hidden: true });
}

/** The parts hidden in a cabinet (a door taken off to see inside) are hidden in the one that replaces it (hidden.js).
 * @param {import("sawhorse").FollowBatch} batch @param {number} was @param {Snapshot} snap
 * @param {import("sawhorse").Item[]} items @param {import("./cabinet.js").Part[]} parts */
function hideAgain(batch, was, snap, items, parts) {
  const old = (snap.kids.get(was) ?? []).flatMap((id) => snap.byId.get(id) ?? []).map((n) => ({ name: n.label, hidden: n.hidden }));
  // The names in the order addParts makes the copies.
  const off = stayHidden(old, parts.flatMap((p) => p.copies.map((c) => c.name ?? p.name)));
  const hide = items.filter((_, i) => off[i]);
  if (hide.length) batch.op({ op: "set_hidden", items: hide, hidden: true });
}

/** The open group or component's frame in the model (where new parts are made). */
async function contextFrame() {
  const ctx = (await model.document()).context;
  if (ctx == null) return IDENTITY;
  return worldOf(new Map((await model.nodes()).map((n) => [n.id, n])), ctx);
}

/** Whether the selection now is all in one node (the cabinet or frame about to be rebuilt): it
 * is selected again once rebuilt. Not when nothing is selected (empty space was clicked
 * meanwhile), or something else is. @param {Snapshot} snap @param {number} id */
async function selectedIn(snap, id) {
  const sel = await model.selection();
  if (!sel.length) return false;
  for (const it of sel) {
    const start = it.kind === "instance" || it.kind === "group" ? it.id : it.kind === "solid" ? ((await model.solid(it.id))?.parent ?? null) : it.kind === "face" ? ((await model.solid(it.solid))?.parent ?? null) : null;
    let n = start == null ? undefined : snap.byId.get(start);
    while (n && n.id !== id) n = n.parent == null ? undefined : snap.byId.get(n.parent);
    if (!n) return false;
  }
  return true;
}

/** The open group or component and each one holding it, innermost first. @param {Snapshot} snap */
function openPath(snap) {
  const out = [];
  for (let n = snap.context == null ? undefined : snap.byId.get(snap.context); n; n = n.parent == null ? undefined : snap.byId.get(n.parent)) out.push(n);
  return out;
}

/** What the plugin did not make inside a cabinet or frame (it is rebuilt from its settings,
 * and these would go with it), named: nodes not among the parts it was made with, and, when
 * the whole instance is replaced, solids drawn straight into it.
 * @param {Snapshot} snap @param {import("./keep.js").Stamp} stamp @param {number} id @param {boolean} solidsToo */
async function strangersIn(snap, stamp, id, solidsToo) {
  const out = strangers(stamp, snap.kids.get(id) ?? []).map((c) => snap.byId.get(c)?.label ?? "a group");
  if (solidsToo && typeof stamp.p === "number") for (const sol of await model.solids()) if (sol.parent === id) out.push("a solid");
  return out;
}
/** "Cabinet 1 holds a solid and Drawer this plugin did not make" and the rest. @param {string} name @param {string[]} what @param {string} out the way to rebuild anyway */
function holdsText(name, what, out) {
  const list = what.length > 3 ? `${what.slice(0, 3).join(", ")} and ${what.length - 3} more` : what.join(", ");
  return `${name} holds ${what.length === 1 ? "something" : `${what.length} things`} this plugin did not make (${list}): rebuilding it would delete ${what.length === 1 ? "it" : "them"}. Move ${what.length === 1 ? "it" : "them"} out first, or ${out}.`;
}

let timer = /** @type {ReturnType<typeof setTimeout> | null} */ (null);
/** A change made in the panel, not yet built: the cabinet it is for (its id, which follows it
 * through rebuilds), the settings, and the document it was made in. Bound to its cabinet, not
 * to the panel: a click on another cabinet before it is built does not lose it, or send it
 * there. @type {{ id: number, sizes: Sizes, doc: number } | null} */
let pending = null;
/** Changes handed on to be built and not built yet (their ids follow rebuilds, as pending's). */
const queued = /** @type {Set<{ id: number, sizes: Sizes, doc: number }>} */ (new Set());
/** Counts documents opened: a change made in one is never built in the next. */
let docCount = 0;
/** A cabinet rebuilt from outside has a new id: what is waiting for it follows. @param {number} from @param {number} to */
function retarget(from, to) {
  if (pending && pending.id === from) pending.id = to;
  for (const q of queued) if (q.id === from) q.id = to;
}
/** Both the model batch and its settings write run inside exclusive(). A save
 * requested from inside the app's edit queue cannot wait on a batch behind it.
 * @param {boolean} queuedSave */
async function prepareSave(queuedSave) {
  const doc = docCount;
  const busy = () => pending || pendingBase || holds || pressing;
  if (!busy()) return;
  const retry = "Finish the cabinet edit, then save again.";
  if (queuedSave) throw new Error(retry);
  // A press ends after the change it made (the panels are read again), and can make more than one change.
  while (doc === docCount && busy()) {
    await flushEdit();
    await flushBase();
    await chain;
    await pressed;
  }
  if (doc !== docCount) throw new Error(retry);
}

/** Rebuild the cabinet being edited a moment after the last change. */
function liveUpdate() {
  if (editing === null) return;
  pending = { id: editing, sizes, doc: docCount };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushEdit(), 250);
}
/** Build the change waiting now, if any (after whatever is being built). */
function flushEdit() {
  if (timer) clearTimeout(timer);
  timer = null;
  const p = pending;
  pending = null;
  if (!p) return Promise.resolve();
  queued.add(p);
  return exclusive(async () => {
    if (p.doc === docCount) await generateNow("update", p.sizes, p.id);
  })
    .catch((e) => ui.notify(`Could not update the cabinet: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" }))
    .finally(() => queued.delete(p));
}

/**
 * New cabinet: the panel leaves the cabinet it edits and shows the next cabinet's draft,
 * numbered on. A change still waiting is built first, on the cabinet it was made for. The
 * selection is cleared with it, so the next change is the draft's, not that cabinet's (a click
 * on empty space does the same through the selection).
 */
async function startNew() {
  proposal = null;
  reviewOpen = false;
  await flushEdit();
  if (editing !== null) {
    editing = null;
    editingKey = null;
    typedWidth = false;
    presetId = "";
    kept = null;
    why = null;
    replace = null;
    sizes = draft;
    if (!SECTIONS.some((x) => x.id === view && x.applies())) view = "";
    shown = "";
    await model.select([]);
  }
  await refresh();
  await ui.notify(`New cabinet: ${freeName(draft.name, taken)}. Generate adds it.`);
}

/** A cabinet's settings as a starting point begins them in this project. @param {string} p a preset's id @param {Sizes} from @param {boolean} keepWidth a width typed before the pick stays: the pick sets the rest */
function startedAs(p, from, keepWidth) {
  let started = applyPreset(from, p, metric());
  if (keepWidth) started = { ...started, width: from.width };
  // On a ladder base (the project's) a cabinet starts with no toe kick, its box the kick shorter: the base frame's own arithmetic.
  let next = project?.base === "frame" ? withoutKick(started) : started;
  // With the project's heights, it starts at the height the project gives its kind (wall, tall or base); the planner then takes or refuses it as always.
  const h = projectHeight(project, heightKind(started));
  if (h !== null) next = { ...next, height: h };
  // The project's pulls for its kind (pulls.js), when it sets them.
  if (project?.shared) next = { ...next, ...sharedPatch(next, project.shared), ownShared: false };
  next = { ...next, ...pullPatch(next, project?.pulls ?? null), ownPulls: false };
  return withSheets({ ...next, ...shopPatch(project) }, project);
}

/** The cabinet that was changed to another kind goes back to what it was, in its place, and the panel shows the other kind as a new
 * cabinet, with what was changed on it since. Generate adds it. */
async function keepBoth() {
  const b = became;
  if (!sameCabinet(b)) return;
  // What was set on it after the pick goes with it.
  /** @type {Record<string, unknown>} */
  const since = {};
  const [now, begun] = /** @type {Record<string, unknown>[]} */ (/** @type {unknown} */ ([sizes, b.begun ?? sizes]));
  for (const k of Object.keys(now)) if (JSON.stringify(now[k]) !== JSON.stringify(begun[k])) since[k] = now[k];
  await flushEdit();
  if (!sameCabinet(b) || editing === null) return;
  const id = editing;
  await exclusive(() => generateNow("update", b.was, id));
  // Refused: the message said why, and it is as it was before the press.
  if (kept?.name !== b.was.name) return;
  became = null;
  await startNew();
  sizes = draft = { ...startedAs(b.preset, draft, false), ...since };
  shown = "";
  await refresh();
  await ui.notify(`${b.was.name} is back. ${freeName(draft.name, taken)} is next: Generate adds it.`);
}

/** A change to a cabinet was refused: the panel goes back to what the model is. @param {number} id */
async function restore(id) {
  if (pending && pending.id === id) {
    pending = null;
    if (timer) clearTimeout(timer);
    timer = null;
  }
  if (editing === id && kept) {
    sizes = kept;
    shown = "";
  }
  await syncOnce();
}

/**
 * Make a new cabinet beside the model. One batch, one undo step: the parts at the top level
 * (so each part's grain is set through its instance), then wrapped into the cabinet's component.
 * @param {"new"} mode @param {Sizes} s
 */
function generate(mode, s) {
  return exclusive(() => generateNow(mode, s));
}

/**
 * The anchor of a dead corner, to be rebuilt with its strip in the same batch as the new cabinet:
 * what the batch needs of it, or null after saying (a warning) why not. As a rebuild in place from
 * outside refuses: a cabinet scaled or mirrored by hand, one made before settings were kept, one open
 * for editing, one holding what the plugin did not make.
 * @param {Snapshot} snap @param {Placed} end @param {Sizes} sizes the anchor's settings with the strip
 */
async function anchorRebuild(snap, end, sizes) {
  const refuse = async (/** @type {string} */ text) => {
    await ui.notify(text, { kind: "warning" });
    return null;
  };
  const own = end.node;
  const f0 = focusOf(snap, own);
  const scaled = f0 ? whyNot(f0, snap) : null;
  if (!f0 || !f0.sizes || !f0.kept) return refuse(scaled ?? `${end.name} cannot be rebuilt from its settings: change Where it goes.`);
  if (scaled) return refuse(`${scaled} The dead corner needs it rebuilt with its strip: change Where it goes.`);
  if (openPath(snap).some((n) => n.id === own.id)) return refuse(`Leave ${end.name} first (Esc): the dead corner rebuilds it with its strip.`);
  const extra = await strangersIn(snap, f0.kept, f0.owner, true);
  if (extra.length) return refuse(holdsText(end.name, extra, "change Where it goes"));
  const planned = planCabinet(sizes, f0.metric);
  if (planned.error) return refuse(planned.error);
  const f = units.format;
  const label = `${sizes.name} ${f(sizes.width)} x ${f(sizes.height)} x ${f(sizes.depth)}`;
  // Its copies keep the old component, and go on as cabinets with the settings it had.
  const adopt = f0.owner === own.id && own.definition != null ? (snap.copies.get(own.definition) ?? []).filter((c) => c !== own.id) : [];
  return { own, f0, sizes, m: f0.metric, planned, frame: compose(/** @type {Frame} */ (own.transform), f0.frame), label, adopt };
}

/**
 * Make a cabinet: a new one, or `target` again in its place (one undo step either way). A
 * cabinet open for editing (double-clicked) is rebuilt from inside instead: new parts in, old
 * parts out, the same cabinet.
 * @param {"new" | "update"} mode @param {Sizes} s the settings, read once
 * @param {number | null} [target] the cabinet to rebuild
 * @param {boolean} [force] rebuild it although its settings were never kept, or it holds what the plugin did not make
 * @param {{ frame: Frame } | null} [over] a new cabinet at this frame (over a refrigerator), not against a row
 * @param {{ rowShift: number, lift?: number, fitOpening?: boolean } | null} [extra] a rebuild a row's button asked for, not the panel: the rebuilt cabinet's whole row moves this far along itself as well (filling the space left at a row's left end: the row grows left); `lift` raises the rebuilt cabinet (its toe kick taken off: the box stays where it was)
 */
async function generateNow(mode, s, target = null, force = false, extra = null, over = null) {
  const snap = await snapshot();
  /** @type {Focus | null} */
  let f0 = null;
  if (mode === "update") {
    const node = target == null ? undefined : snap.byId.get(target);
    f0 = node ? focusOf(snap, node) : null;
    // Gone (deleted, or undone): nothing to update.
    if (!f0) return;
  }
  const own = f0 ? f0.node : null;
  // A cabinet is planned in its own units, whatever the document's are now.
  const m = f0 ? f0.metric : metric();
  const { list } = await placed(snap);
  // Round a corner, the new cabinet may take a filler strip on its near side (blindrow.js).
  const typed = s;
  /** @type {ReturnType<typeof cornerPlace> | null} */
  let corner = null;
  /** At a dead corner: the strips and the new cabinet's frame, and the anchor to rebuild with its strip, in the same step. @type {ReturnType<typeof deadCorner> | null} */
  let dead = null;
  /** @type {Awaited<ReturnType<typeof anchorRebuild>>} */
  let rebuild = null;
  const deadAt = deadSide(place);
  if (mode === "new" && !over && anchor && place !== "apart") {
    const row = rowOf(list, anchor.id);
    const end = place === "right" || place === "cornerRight" || place === "deadRight" ? row[row.length - 1] : row[0];
    if (end && end.sizes && deadAt) {
      dead = deadCorner({ ...end, sizes: end.sizes }, s, deadAt, filler, m, said);
      if (dead.error) {
        await ui.notify(dead.error, { kind: "warning" });
        return;
      }
      s = dead.sizes;
      rebuild = await anchorRebuild(snap, end, dead.endSizes);
      if (!rebuild) return;
    } else if (end && end.sizes) {
      corner = cornerPlace({ ...end, sizes: end.sizes }, s, /** @type {import("./row.js").Place} */ (place), filler, stripOn(), m, said);
      if (corner.error) {
        await ui.notify(corner.error, { kind: "warning" });
        return;
      }
      s = corner.sizes;
    }
  }
  // An upper beside a base hangs at the project's upper bottom (row.js hangZ): with no heights to hang it at, it is refused.
  if (mode === "new" && !over && anchor && (place === "right" || place === "left")) {
    const row = rowOf(list, anchor.id);
    const end = place === "right" ? row[row.length - 1] : row[0];
    const refusal = end?.sizes ? hangRefusal(heightKind(s), heightKind(end.sizes), snap.project) : null;
    if (refusal) {
      await ui.notify(refusal, { kind: "warning" });
      return;
    }
  }
  const planned = planCabinet(s, m);
  if (planned.error) {
    // A live change that cannot be made: the panel's note says why.
    if (mode === "new" || force) await ui.notify(ownUnits(planned.error, metric()), { kind: "warning" });
    return;
  }
  const path = openPath(snap);
  const inside = !!own && snap.context === own.id;
  if (own && f0) {
    const refuse = async (/** @type {string} */ text) => {
      await ui.notify(text, { kind: "warning" });
      await restore(own.id);
    };
    // Open deeper than the cabinet (a part of it double-clicked): it cannot be rebuilt from there.
    if (!inside && path.some((n) => n.id === own.id)) return refuse("Leave the part (Esc) to change the cabinet.");
    const scaled = whyNot(f0, snap);
    if (scaled && f0.sizes) return refuse(scaled);
    if (!f0.sizes && !force) return;
    if (!force && f0.kept) {
      // The parts of the instance the entry is kept under (a copy's are the same, by their component).
      const extra = await strangersIn(snap, f0.kept, f0.owner, !inside);
      if (extra.length) {
        const text = holdsText(own.name ?? s.name, extra, "press Rebuild it");
        if (editing === own.id) {
          why = text;
          replace = "Rebuild it";
          shown = "";
        }
        await ui.notify(text, { kind: "warning" });
        await refresh();
        return;
      }
    }
    // Open, a wider or narrower cabinet would move the cabinets right of it: they are not in it.
    if (inside && f0.sizes && Math.abs(s.width - f0.sizes.width) > 1e-9 && rightOf(list, own.id).length) return refuse("Close the cabinet (Esc) to change its width: the cabinets right of it move with it.");
    // So would what stands beside it (a filler, an end panel, an opening): one on its left moves the cabinet itself.
    if (inside && f0.sizes) {
      const was = { ends: trimEnds(f0.sizes) };
      const now = { ends: trimEnds(s) };
      const moves = Math.abs(reach(now, "left") - reach(was, "left")) > 1e-9 || (Math.abs(reach(now, "right") - reach(was, "right")) > 1e-9 && rightOf(list, own.id).length);
      if (moves) return refuse("Close the cabinet (Esc) to change what stands beside it: the cabinet, or the cabinets right of it, move with it.");
    }
  } else {
    // Made in the open context, a new cabinet inside one of ours would go with it at its next rebuild.
    const holder = path.find((n) => focusOf(snap, n) || baseOf(snap, n));
    if (holder) {
      await ui.notify(`Leave ${holder.name ?? holder.label} first (Esc): a new cabinet cannot be made inside a cabinet or a base frame.`, { kind: "warning" });
      return;
    }
  }
  const name = mode === "new" ? (editing !== null ? nextName(s.name, new Set(list.map((c) => c.name))) : freeName(s.name, new Set(list.map((c) => c.name)))) : s.name;
  const made = { ...s, name };
  const f = units.format;
  const label = `${name} ${f(made.width)} x ${f(made.height)} x ${f(made.depth)}`;
  const batch = model.batch(own ? "Update cabinet" : "Generate cabinet");
  /** The new positions of neighbours that slide with the edited cabinet. @type {Map<number, Frame>} */
  const moved = new Map();
  /** Where the cabinet's origin goes, in the coordinates the new parts are made in. @type {Frame} */
  let frame;
  /** Where a new cabinet went against another: the way its row goes on from there. @type {PlaceNew | null} */
  let turned = null;
  if (own && f0) {
    frame = inside ? f0.frame : compose(/** @type {Frame} */ (own.transform), f0.frame);
    const old = f0.sizes;
    if (old) {
      if (extra?.lift) frame = compose(frame, translation([0, 0, extra.lift]));
      // A deeper or shallower box keeps its back where it was: on the wall.
      if (Math.abs(old.depth - made.depth) > 1e-9) frame = compose(frame, translation([0, old.depth - made.depth, 0]));
      // A wider or narrower one moves the cabinets right of it in its row along with its side,
      // and so does more or less beside it (a filler, an end panel, an opening). More or less on
      // its left moves the cabinet itself, and those right of it, by that much.
      const was = { ends: trimEnds(old) };
      const now = { ends: trimEnds(made) };
      const dl = reach(now, "left") - reach(was, "left") + (extra?.rowShift ?? 0);
      const dw = dl + made.width + reach(now, "right") - old.width - reach(was, "right");
      if (Math.abs(dl) > 1e-9) frame = compose(frame, translation([dl, 0, 0]));
      if (Math.abs(dw) > 1e-9) {
        const me = list.find((c) => c.id === own.id);
        const shift = rightOf(list, own.id);
        if (me && extra?.fitOpening) {
          // Keep paired uppers exactly over the bases they matched before the shift.
          const paired = list.filter((upper) => heightKind(upper.sizes) === "wall" && shift.some((base) => {
            if (heightKind(base.sizes) !== "base" || Math.abs(base.width - upper.width) > TOUCH) return false;
            const rel = compose(invert(base.world), upper.world);
            return unturned(rel) && Math.abs(rel.translation[0]) < TOUCH && Math.abs(rel.translation[1] + upper.depth - base.depth) < TOUCH;
          }));
          for (const upper of paired) if (!shift.includes(upper)) shift.push(upper);
          const group = snap.nodes.find((n) => n.kind === "group" && n.parent == null && (n.name === "Room" || n.label === "Room"));
          const ids = shift.map((c) => c.id);
          if (Math.abs(dl) > TOUCH) ids.push(own.id);
          const error = await plugin.ask("com.sawhorse3d.room-layout", "openings", { group: group?.id, ids, delta: dw }).catch(() => false);
          if (error !== null) return void (await ui.notify(typeof error === "string" ? error : "Reopen Room layout to check the opening first.", { kind: "warning" }));
        }
        if (me) for (const c of shift) {
          const delta = applyVector(me.world, [dw, 0, 0]);
          moved.set(c.id, compose(translation(delta), c.world));
          batch.transform([{ node: c.id }], slide(c.parent, delta));
        }
      }
    }
  } else {
    const at = anchor && place !== "apart" ? list.find((c) => c.id === anchor?.id) : undefined;
    if (over) {
      // Over the refrigerator: where the space says, in the open context's axes (no row to go on from).
      frame = compose(invert(await contextFrame()), over.frame);
    } else if (at && place !== "apart") {
      // Against the anchor's row, at the end the place names.
      const row = rowOf(list, at.id);
      const end = place === "right" || place === "cornerRight" || place === "deadRight" ? row[row.length - 1] : row[0];
      const next = dead?.frame ?? corner?.frame ?? placeNext(end, { ...made, ends: trimEnds(made) }, /** @type {import("./row.js").Place} */ (place), filler);
      // Beside a row's end of the other kind: an upper hangs at the upper bottom, a base stands on the floor (hangZ).
      const hung = place === "right" || place === "left" ? hangZ(heightKind(made), end?.sizes ? heightKind(end.sizes) : null, snap.project) : null;
      frame = compose(invert(await contextFrame()), hung === null ? next : { ...next, translation: [next.translation[0], next.translation[1], hung] });
      if ((place === "right" || place === "left") && heightKind(made) !== "wall") {
        const gap = besideOpening(await openings(snap), end.id, place);
        if (gap) {
          // A saved opening may already reserve some or all of the same space.
          const other = place === "right" ? "left" : "right";
          const reserved = [...(end.ends?.[place] ?? []), ...trimEnds(made)[other]].filter((x) => x.kind === "opening").reduce((n, x) => n + x.width, 0);
          if (reserved && Math.abs(reserved - gap.width) > TOUCH) return void (await ui.notify(`Allow ${said(gap.width)} for ${gap.name}. Fit the opening in Rows first.`, { kind: "warning" }));
          if (!reserved) frame = compose(frame, translation([place === "right" ? gap.width : -gap.width, 0, 0]));
        }
      }
      // Nothing is made in a cabinet that stands there already (one that ends its row short of touching, or stands round a corner).
      const stuck = standingIn([{ sizes: made, frame: compose(await contextFrame(), frame) }], list.filter((c) => c.id !== rebuild?.own.id));
      if (stuck) return void (await ui.notify(`${stuck} Or pick another place in Where it goes.`, { kind: "warning" }));
      if (place === "cornerRight" || place === "deadRight") turned = "right";
      else if (place === "cornerLeft" || place === "deadLeft") turned = "left";
    } else {
      const b = await model.bounds();
      frame = { ...IDENTITY, translation: b ? [b.max[0] + (metric() ? 50 * MM : 2 * IN), b.min[1], 0] : [0, 0, 0] };
    }
  }
  const need = await materialsToAdd();
  const parts = assemblyParts(planned, made);
  const items = addParts(batch, parts, frame, need(sheetsOf(made)));
  // A door taken off in the Outliner stays off in the cabinet as changed.
  if (own) hideAgain(batch, own.id, snap, items, parts);
  // The old parts or the old cabinet go last: deleted first, their ids would be free for the
  // new parts, and the batch would number them differently from the same ops one by one.
  /** @type {import("sawhorse").Ref | null} */
  let cabinet = null;
  if (inside && own) {
    // Gathered into one group and deleted with it: one deletion inside an open component is
    // far quicker than one per part.
    const old = (snap.kids.get(own.id) ?? []).map((c) => ({ node: c }));
    if (old.length) {
      const g = batch.op({ op: "make_group", items: old });
      batch.op({ op: "delete_node", node: g.get("group") });
    }
  } else {
    cabinet = batch.makeComponent(items, label);
    batch.rename({ node: cabinet.node }, name);
    if (own) {
      carryOver(batch, cabinet, own);
    }
  }
  // A dead corner's anchor, rebuilt with its strip in the same batch: the same cabinet, its parts and its place.
  /** @type {import("sawhorse").Ref | null} */
  let anchorRef = null;
  if (rebuild) {
    const parts = assemblyParts(rebuild.planned, rebuild.sizes);
    const items = addParts(batch, parts, rebuild.frame, need(sheetsOf(rebuild.sizes)));
    hideAgain(batch, rebuild.own.id, snap, items, parts);
    anchorRef = batch.makeComponent(items, rebuild.label);
    batch.rename({ node: anchorRef.node }, rebuild.sizes.name);
    carryOver(batch, anchorRef, rebuild.own);
    batch.delete({ node: rebuild.own.id });
  }
  let afterFrames = null;
  if (own && !inside && f0?.sizes && Object.keys(snap.bases).length && (moved.size || made.width !== f0.sizes.width || made.depth !== f0.sizes.depth || JSON.stringify(trimEnds(made)) !== JSON.stringify(trimEnds(f0.sizes)))) {
    try {
      afterFrames = await resizeFrames(snap, list, own.id, made, frame, moved, batch, need);
    } catch (e) {
      await ui.notify(e instanceof Error ? e.message : String(e), { kind: "warning" });
      return restore(own.id);
    }
  }
  if (own && !inside) batch.delete({ node: own.id });
  // Rebuilt from outside, the cabinet gets a component of its own: its copies keep the old one,
  // and go on as cabinets with the settings it had.
  const adopt = own && f0?.kept && !inside && f0.owner === own.id && own.definition != null ? (snap.copies.get(own.definition) ?? []).filter((c) => c !== own.id) : [];
  // Selected now, it is selected again once rebuilt.
  const reselect = !!own && !!cabinet && (await selectedIn(snap, own.id));
  const saved = await saves.write(async () => {
    /** @type {import("sawhorse").BatchResult} */
    let result;
    try {
      result = await batch.commit();
    } catch (e) {
      await ui.notify(`Could not ${own ? "update" : "make"} the cabinet: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
      return null;
    }
    const id = cabinet ? /** @type {number} */ (result.value(cabinet.node)) : /** @type {number} */ (own?.id);
    // Selected before the panels say so: a click on empty space after the message is never
    // undone by the selection landing after it. A rebuilt cabinet is selected again only if it
    // was selected as it was rebuilt, and nothing else is selected since; at once, so a click
    // elsewhere just after is not overridden (no sync runs meanwhile: it waits for this).
    if (cabinet && (!own || (reselect && (await model.selection()).every((it) => it.kind === "instance" && it.id === own.id)))) await model.select([{ kind: "instance", id }], { ifEmpty: !!own });
    // Open, the entry stays with the instance it is kept under (a copy opened changes the cabinet's component).
    const holder = cabinet || !f0 ? id : f0.owner;
    const kids = childrenOf(await model.nodes());
    // A new component's own coordinates are the model's: its origin is where the parts went.
    const mine = entry(made, m, frame, kids.get(holder) ?? []);
    /** @type {[number, Kept][]} */
    const keepList = [[holder, mine]];
    if (f0?.kept) {
      const { p: _p, n: _n, k: _k, ...was } = f0.kept;
      for (const c of adopt) if (kids.has(c)) keepList.push([c, { ...was, ...stampOf(kids.get(c) ?? []) }]);
    }
    if (rebuild && anchorRef) {
      // The anchor, rebuilt with its strip: kept as the update keeps a cabinet rebuilt from outside.
      const aid = /** @type {number} */ (result.value(anchorRef.node));
      keepList.push([aid, entry(rebuild.sizes, rebuild.m, rebuild.frame, kids.get(aid) ?? [])]);
      const { p: _p, n: _n, k: _k, ...was } = rebuild.f0.kept ?? /** @type {Kept} */ ({});
      if (rebuild.f0.kept) for (const c of rebuild.adopt) if (kids.has(c)) keepList.push([c, { ...was, ...stampOf(kids.get(c) ?? []) }]);
      retarget(rebuild.own.id, aid);
    }
    await rememberOrWarn(name, keepList, [own?.id, rebuild?.own.id].flatMap((x) => x ?? []));
    return { result, id, holder, mine };
  });
  if (!saved) {
    if (own) await restore(own.id);
    else await syncOnce();
    return;
  }
  const { result, id, holder, mine } = saved;
  if (afterFrames) await afterFrames(result);
  if (own) {
    retarget(own.id, id);
    verified.delete(own.id);
    if (editing === own.id) {
      // Still the cabinet the panel shows: it is what was built (what is typed meanwhile stays).
      editing = id;
      // Built by a row's button (`extra`), not by the panel: the sync below reads the cabinet again, or the panel's next
      // change would be made to the settings it had before and take the button's back.
      editingKey = extra ? null : `n${holder}|${mine.p ?? ""}`;
      kept = made;
      why = null;
      replace = null;
      shown = "";
    }
    // Rebuilt, it has a new id: new cabinets still go against it.
    lastId = id;
    await storage.document.set(LAST, id);
  } else {
    // The next new cabinet gets the next number ("Base 1", then "Base 2"), and goes against this one.
    // It starts from the project, with this one's size, layout and doors carried (nextdraft.js), not from the strip this one took
    // nor from its end pieces, openings, blind corner or sink.
    // A cabinet over the refrigerator leaves the next new cabinet's settings as they were.
    if (!over) {
      draft = { ...nextDraft(typed, project, m), name: nextName(name, new Set([...list.map((c) => c.name), name])) };
      typedWidth = false;
      void storage.app.set("sizes", draft);
    }
    lastId = id;
    await storage.document.set(LAST, id);
    // Around a corner, the row goes on down the new wall: right of a right turn, left of a left one.
    if (turned) {
      place = turned;
      keepSetting("place", place);
    }
  }
  await syncOnce();
  if (!own) {
    const parts = planned.parts.map((p) => (p.copies.length > 1 ? `${p.name} x ${p.copies.length}` : p.name)).join(", ");
    await ui.notify(`Made ${name}: ${parts}.${rebuild && deadAt ? ` ${rebuild.sizes.name} now has its ${deadAt} filler.` : ""} It is selected, so changes now apply to it; New cabinet starts the next one.`);
    // Beside a row on a ladder base, the base is fitted to it at once; on a project whose cabinets stand on a ladder base, a row
    // with none gets one (a second step: Ctrl+Z takes the ladder back first).
    if (!over) await ladderForNew(id, name);
  }
}

/** The Room plugin owns appliance sizes. Ignore malformed replies and answers for a different group.
 * @param {Snapshot} snap */
async function openings(snap) {
  const group = snap.nodes.find((n) => n.kind === "group" && n.parent == null && (n.name === "Room" || n.label === "Room"));
  if (!group) return [];
  const raw = await plugin.ask("com.sawhorse3d.room-layout", "openings", group.id).catch(() => null);
  /** @type {{ id?: number, overDepth?: number, rear?: number, name: string, kind: string, width: number, left: number, right: number, above: number, before: number | null, after: number | null, uppers: number[] }[]} */
  const valid = [];
  if (Array.isArray(raw)) for (const a of raw) {
    if (!a || typeof a.name !== "string" || typeof a.kind !== "string" || !(a.width > 0)) continue;
    if (a.rear !== undefined && !(Number.isFinite(a.rear) && a.rear>=0 && a.rear<100)) continue;
    if (![a.width, a.left, a.right, a.above].every((x) => Number.isFinite(x) && x >= 0) || !Number.isFinite(a.width + a.left + a.right)) continue;
    if (Array.isArray(a.uppers) && a.uppers.every(Number.isSafeInteger) && [a.before, a.after].every((x) => x === null || Number.isSafeInteger(x))) valid.push(a);
  }
  return valid;
}

/** @param {Awaited<ReturnType<typeof openings>>} all @param {number} id @param {"left" | "right"} side */
function besideOpening(all, id, side) {
  const match = all.filter((a) => (side === "right" ? a.before : a.after) === id);
  const a = match[0];
  return match.length === 1 ? { name: a.name, width: a.width + a.left + a.right, kind: a.kind } : null;
}

// --- a cabinet over the refrigerator -------------------------------------------------------
//
// The room's refrigerator (room-layout) is solids on the tag "Room appliances": its case, named as the appliance ("Refrigerator",
// "Refrigerator 2"), and its parts named after it ("Refrigerator, door 1"). Read from the model only. The cabinet goes between
// the cabinets either side (ours, on the same wall, reaching up into its height), from above the fridge's top and its clearance
// up to the project's upper top, its back on the wall line. Made as a new cabinet: one undo step. Its depth is then the panel's.

const APPLIANCE_TAG = "Room appliances";
const FRIDGE_CASE = /^Refrigerator( \d+)?$/;
const FRONT_PART = /, (door|drawer) \d+$/;

/** The refrigerator to go over: the one selected (or one of its parts), else the only one in the room. Null with the reason. */
/** @returns {Promise<{ error: string } | { case: import("sawhorse").Solid, parts: import("sawhorse").Solid[] }>} */
async function refrigeratorNow(wanted = "") {
  const solids = (await model.solids()).filter((x) => x.tag === APPLIANCE_TAG);
  const cases = solids.filter((x) => x.name !== null && FRIDGE_CASE.test(x.name));
  if (wanted) {
    const matches = cases.filter(c => c.name === wanted);
    if (matches.length !== 1) return { error: "Choose a refrigerator with a unique name." };
    return { case: matches[0], parts: solids.filter(x => x.name === wanted || x.name?.startsWith(wanted + ", ")) };
  }
  const sel = (await model.selection()).flatMap((it) => (it.kind === "solid" ? solids.filter((x) => x.id === it.id) : []));
  const picked = cases.find((c) => sel.some((x) => x.name !== null && (x.name === c.name || x.name.startsWith(`${c.name}, `))));
  if (picked) return { case: picked, parts: solids.filter((x) => x.name === picked.name || (x.name ?? "").startsWith(`${picked.name}, `)) };
  if (cases.length === 0) return { error: "No refrigerator found: draw one in Room layout (Appliances), or select it, then press the button again." };
  if (cases.length > 1) return { error: `There are ${cases.length} refrigerators: select the one to go over, then press the button again.` };
  const only = cases[0];
  return { case: only, parts: solids.filter((x) => x.name === only.name || (x.name ?? "").startsWith(`${only.name}, `)) };
}

/** Low and high of a box along a unit axis. @param {import("sawhorse").Bounds} b @param {number[]} a */
const extentOf = (b, a) => {
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < 3; i++) {
    lo += a[i] > 0 ? b.min[i] * a[i] : b.max[i] * a[i];
    hi += a[i] > 0 ? b.max[i] * a[i] : b.min[i] * a[i];
  }
  return [lo, hi];
};

/**
 * A new cabinet over the room's refrigerator, `depth` deep, made from `s` (the wall preset's layout). Refused with one line
 * saying what to change when the project has no heights, the fridge is not found or not upright, or there is no room above it.
 * @param {number} depth @param {Sizes} s @param {number} [id] from the Room appliance editor
 */
async function overFridgeNow(depth, s, id) {
  const snap = await snapshot();
  const warn = (/** @type {string} */ text) => ui.notify(text, { kind: "warning" });
  const proj = snap.project;
  if (!proj?.heights) return warn("Set the project's heights first, in Shop > Project setup > Cabinets: the cabinet over the fridge goes up to the upper top.");
  const gaps = await openings(snap);
  let wanted = "";
  if (id != null) {
    const matches = gaps.filter(a => a.id === id && a.kind === "refrigerator");
    const picked = matches[0];
    if (matches.length !== 1 || !picked.name || typeof picked.overDepth !== "number" || !Number.isFinite(picked.overDepth))
      return warn("Choose the refrigerator again in Appliances.");
    depth = picked.overDepth;
    wanted = picked.name;
  }
  if (!(depth > 0)) return warn("The depth over the fridge must be more than 0: type a depth.");
  const fridge = await refrigeratorNow(wanted);
  if ("error" in fridge) return warn(fridge.error);
  const caseBox = await model.bounds([{ kind: "solid", id: fridge.case.id }]);
  if (!caseBox) return warn("The refrigerator has no box to go over: draw it again in Room layout.");
  const dims = [0, 1, 2].map((i) => caseBox.max[i] - caseBox.min[i]);
  const upright = Math.abs(fridge.case.volume - dims[0] * dims[1] * dims[2]) <= 1e-3 * dims[0] * dims[1] * dims[2] && dims[2] >= Math.max(dims[0], dims[1]);
  if (!upright) return warn(`${fridge.case.name ?? "The refrigerator"} is not upright (its box is turned or lies on its side): set it upright in Room layout, then press the button again.`);
  const fronts = fridge.parts.filter((x) => FRONT_PART.test(x.name ?? ""));
  if (!fronts.length) return warn(`The doors of ${fridge.case.name} cannot be found: draw it again in Room layout.`);
  const frontBoxes = await Promise.all(fronts.map((x) => model.bounds([{ kind: "solid", id: x.id }])));
  const mid = (/** @type {import("sawhorse").Bounds} */ b) => [0, 1].map((i) => (b.min[i] + b.max[i]) / 2);
  const cc = mid(caseBox);
  const fc = [0, 1].map((i) => frontBoxes.reduce((t, b) => t + mid(/** @type {import("sawhorse").Bounds} */ (b))[i], 0) / frontBoxes.length);
  const off = [fc[0] - cc[0], fc[1] - cc[1]];
  // The fronts face the room: the horizontal axis the doors are offset along, toward them.
  const F = Math.abs(off[0]) >= Math.abs(off[1]) ? [Math.sign(off[0]), 0, 0] : [0, Math.sign(off[1]), 0];
  if (Math.max(Math.abs(off[0]), Math.abs(off[1])) < 0.01) return warn(`The doors of ${fridge.case.name} do not stand out from its box: draw it again in Room layout.`);
  const want = frameOver(/** @type {[number, number, number]} */ (F), 0, 0, 0, 0);
  const X = [want.linear[0][0], want.linear[1][0], want.linear[2][0]];
  const Y = [want.linear[0][1], want.linear[1][1], want.linear[2][1]];
  const alongX = (/** @type {number[]} */ p) => p[0] * X[0] + p[1] * X[1] + p[2] * X[2];
  const alongY = (/** @type {number[]} */ p) => p[0] * Y[0] + p[1] * Y[1] + p[2] * Y[2];
  // The fridge's box (its parts): its sides along the wall and its top. Its back: the case's side away from its fronts.
  const all = await model.bounds(fridge.parts.map((x) => ({ kind: "solid", id: x.id })));
  if (!all) return warn("The refrigerator has no box to go over: draw it again in Room layout.");
  const [left, right] = extentOf(all, X);
  const top = all.max[2];
  const backOfCase = extentOf(caseBox, Y)[1];
  // The cabinets of ours standing on this wall, facing the room the same way, with their faces and backs.
  const { list } = await placed(snap);
  const same = (/** @type {number[][]} */ a) => a.every((row, r) => row.every((v, c) => Math.abs(v - want.linear[r][c]) < 1e-6));
  const beside = list
    .filter((c) => same(c.world.linear))
    .map((c) => ({
      name: c.name,
      from: alongX(apply(c.world, [-reach(c, "left"), 0, 0])),
      to: alongX(apply(c.world, [c.width + reach(c, "right"), 0, 0])),
      back: alongY(apply(c.world, [0, c.depth, 0])),
      z0: c.world.translation[2],
      z1: c.world.translation[2] + c.height,
    }));
  const heights = heightsOf(proj.heights, proj.base, proj.grid);
  const matching = gaps.filter((a) => a.kind === "refrigerator" && a.name === fridge.case.name);
  const a = matching[0];
  if (matching.length !== 1 || Math.abs(right - left - a.width) > TOUCH) return warn("Enable Room layout and check the refrigerator dimensions before adding its upper.");
  const wallFridge = backOfCase + (a.rear ?? 0);
  const space = overFridgeSpace({ left: left - a.left, right: right + a.right, top, side: 0, above: a.above, upperTop: heights.upperTop, beside, fmt: said });
  if ("error" in space) return warn(space.error);
  if (beside.some((c) => Math.min(c.z1, heights.upperTop) - Math.max(c.z0, space.z0) > TOUCH && Math.min(c.to, space.x1) - Math.max(c.from, space.x0) > TOUCH && c.back > wallFridge - depth && c.back <= wallFridge + TOUCH)) return warn("Clear the space over the refrigerator before adding an upper.");
  const wall = (space.left ?? space.right)?.back ?? wallFridge;
  const frame = frameOver(/** @type {[number, number, number]} */ (F), space.x0, wall, depth, space.z0);
  const made = { ...applyPreset(s, "wall", metric()), width: space.width, height: space.height, depth };
  if (proj.shared) Object.assign(made, sharedPatch(made, proj.shared), { ownShared: false });
  if (proj.pulls?.goldenwarm || proj.pulls?.style) Object.assign(made, pullPatch(made, proj.pulls));
  return generateNow("new", withSheets(made, proj), null, false, null, { frame });
}

// --- uppers over a row, a base under one -------------------------------------------------------
//
// "Uppers over it": for a selected row of base cabinets, one wall cabinet per base cabinet, the same width over the same place, at
// the project's upper bottom and height, its back on the row's back line; "Base under it" the same for a row of uppers. What is
// made, and what is refused, is worked out in overrowplan.js; here it is read from the model and made in one batch (one undo step).
// The note and its button are worked out when the selection changes (rowsSync), not on every pointer move.

/** What the offer is for the selected row now. @param {Snapshot} snap @param {Placed[]} row */
async function overRowFor(snap, row, spice = false) {
  const { list } = await placed(snap);
  return overRowOffer({ spice, row, others: list, project: snap.project, draft, metric: metric(), taken: new Set(list.map((c) => c.name)), say: said, depths: overDepths });
}

/** The depth typed for the new cabinets: kept, and the note and the cabinets' plans worked out again. @param {"uppers" | "base"} mode @param {unknown} value */
async function setOverDepth(mode, value) {
  if (typeof value !== "number" || !(value > 0) || !(value < 10)) return;
  overDepths[mode] = value;
  void storage.app.set(mode === "uppers" ? "overRowUppers" : "overRowBase", value);
  await syncOnce();
}

/** The rows panel's fields for an offer: its note, and, when it can be made, the depth and the button; with the offer for the
 * selected cabinets (two or more of the row), its button too. @param {NonNullable<typeof overRow>} o @param {typeof overRow} sel @param {number} n the cabinets selected in the row @returns {Field[]} */
function overRowFields(o, sel, n) {
  /** @type {Field[]} */
  const out = [{ type: "note", id: "overRow", text: "", tone: "info" }];
  if (o.error === undefined) {
    const up = o.mode === "uppers";
    out.push(len(`overDepth_${o.mode}`, up ? "Uppers depth" : "Base depth", o.depth), help(`A starting value: the ${up ? "wall" : "base"} cabinet's own depth. Kept for next time.`), { type: "button", id: `overGo_${o.mode}`, label: o.label });
  }
  // Offered on its own too: a row with uppers over part of it is refused as a whole, and the cabinets without any are the ones selected.
  if (sel && sel.error === undefined && sel.mode === o.mode) out.push({ type: "button", id: "overGo_selected", label: `${sel.mode === "uppers" ? "Uppers over these" : "Base under these"} ${n}` });
  return out;
}

/** Make the offer's cabinets for the selected row, all in one undo step, each kept as a cabinet of ours. `of`: "picked" for the row's
 * selected cabinets only (two or more), "spice" for a spice rack over the one selected. @param {"uppers" | "base"} mode @param {"row" | "picked" | "spice"} [of] */
async function overRowNow(mode, of = "row") {
  const snap = await snapshot();
  const v = await rowFocus(snap);
  if (v.kind !== "row") return;
  const spice = of === "spice";
  const row = of === "row" ? v.row : spice ? v.selected : selectedOf(v.row, new Set(v.selected.map((c) => c.id)));
  if (of === "picked" && row.length < 2) return;
  const o = await overRowFor(snap, row, spice);
  if (!o || o.mode !== mode) return;
  if (o.error !== undefined) return void (await ui.notify(o.error, { kind: "warning" }));
  // Made in the open context, a new cabinet inside one of ours would go with it at its next rebuild.
  const holder = openPath(snap).find((n) => focusOf(snap, n) || baseOf(snap, n));
  if (holder) return void (await ui.notify(`Leave ${holder.name ?? holder.label} first (Esc): a new cabinet cannot be made inside a cabinet or a base frame.`, { kind: "warning" }));
  const batch = model.batch(spice ? "Spice rack above" : mode === "uppers" ? "Uppers over the row" : "Base under the row");
  const add = await materialsToAdd();
  const ctx = invert(await contextFrame());
  const refs = o.made.map((m) => {
    const frame = compose(ctx, m.frame);
    const items = addParts(batch, assemblyParts(m.planned, m.sizes), frame, add(sheetsOf(m.sizes)));
    const ref = batch.makeComponent(items, `${m.sizes.name} ${f(m.sizes.width)} x ${f(m.sizes.height)} x ${f(m.sizes.depth)}`);
    batch.rename({ node: ref.node }, m.sizes.name);
    return { m, frame, ref };
  });
  /** @type {import("sawhorse").BatchResult} */
  let result;
  try {
    result = await batch.commit();
  } catch (e) {
    await ui.notify(`Could not make the cabinets: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    await syncOnce();
    return;
  }
  const ids = refs.map((r) => /** @type {number} */ (result.value(r.ref.node)));
  const kids = childrenOf(await model.nodes());
  const m = metric();
  await rememberOrWarn(refs.map((r) => r.m.sizes.name).join(", "), refs.map((r, i) => /** @type {[number, Kept]} */ ([ids[i], entry(r.m.sizes, m, r.frame, kids.get(ids[i]) ?? [])])));
  await model.select(ids.map((id) => ({ kind: "instance", id })));
  await syncOnce();
  await ui.notify(o.done);
}

// --- a run's cabinets, for the Room layout plugin ------------------------------------------------
//
// Two requests the room asks (plugin.json `contributes.requests`; runmake.js works them out and checks everything it is sent):
// "run-offers", what widths of a cabinet fit a run (nothing is changed), and "make-on-run", the cabinets at the places the
// room worked out, named by its labels, in one batch (one undo step). On a ladder project a base or tall row is then put on a
// ladder base as "Put the row on a ladder base" does: its own batch, so a second undo step. A refusal throws one line.

/** "make-on-run". @param {unknown} data @returns {Promise<{ ids: number[], names: string[], ladder: string | null }>} */
function makeOnRun(data) {
  return exclusive(async () => {
    const snap = await snapshot();
    const { list } = await placed(snap);
    const run = planMake(data, { draft, project: snap.project, metric: metric(), others: list, taken: new Set(list.map((c) => c.name)) });
    // Made in the open context, a new cabinet inside one of ours would go with it at its next rebuild.
    const holder = openPath(snap).find((n) => focusOf(snap, n) || baseOf(snap, n));
    if (holder) throw new Error(`Leave ${holder.name ?? holder.label} first (Esc): a new cabinet cannot be made inside a cabinet or a base frame.`);
    const batch = model.batch(run.title);
    const add = await materialsToAdd();
    const ctx = invert(await contextFrame());
    const refs = run.made.map((m) => {
      const frame = compose(ctx, m.frame);
      const items = addParts(batch, assemblyParts(m.planned, m.sizes), frame, add(sheetsOf(m.sizes)));
      const ref = batch.makeComponent(items, `${m.sizes.name} ${f(m.sizes.width)} x ${f(m.sizes.height)} x ${f(m.sizes.depth)}`);
      batch.rename({ node: ref.node }, m.name);
      return { m, frame, ref };
    });
    /** @type {import("sawhorse").BatchResult} */
    let result;
    try {
      result = await batch.commit();
    } catch (e) {
      await syncOnce();
      throw new Error(`Could not make the cabinets: ${e instanceof Error ? e.message : String(e)}`);
    }
    const ids = refs.map((r) => /** @type {number} */ (result.value(r.ref.node)));
    const kids = childrenOf(await model.nodes());
    await rememberOrWarn(refs.map((r) => r.m.sizes.name).join(", "), refs.map((r, i) => /** @type {[number, Kept]} */ ([ids[i], entry(r.m.sizes, metric(), r.frame, kids.get(ids[i]) ?? [])])));
    const row = ids.slice(0, run.lowerCount ?? ids.length);
    await model.select(row.map((id) => ({ kind: "instance", id })));
    const ladder = run.ladder ? await ladderUnder(row) : null;
    await syncOnce();
    return { ids, names: refs.map((r) => r.m.name), ladder };
  });
}

// --- void fillers, for the Room layout plugin ----------------------------------------------------
//
// A base cabinet cut to the shape of a space (voidbox.js). The room reads the space; this plugin plans it, makes it in one batch and
// keeps what it was planned from under a key of its own (voidkeep.js): it is in no row, on no ladder, and no cabinet's panel edits it.

/** The fillers in the model, as kept and where they stand. @param {Snapshot} snap */
async function voidsIn(snap) {
  const all = record(await storage.document.get(VOIDS));
  const list = [];
  for (const key of Object.keys(all)) {
    const node = snap.byId.get(Number(key.slice(1)));
    if (!node || node.kind !== "instance" || !describes(all[key], snap.kids.get(node.id) ?? [])) continue;
    const k = unpackVoid(all[key]);
    if (!k) continue;
    const world = compose(compose(worldOf(snap.byId, node.parent), /** @type {Frame} */ (node.transform)), k.ask.frame);
    list.push({ id: node.id, node, name: node.name ?? node.label, kept: /** @type {import("./keep.js").Stamp} */ (all[key]), ...k, world, foot: voidFoot(k.ask.outline, world), lo: world.translation[2], hi: world.translation[2] + k.sizes.height });
  }
  return { all, list };
}

/** "voids": the fillers in the model, for the room to hold against its walls. Nothing is changed. */
async function listVoids() {
  const { list } = await voidsIn(await snapshot());
  return list.map((v) => ({
    id: v.id, name: v.name, by: v.by, outline: v.foot, wall: v.ask.wall, width: v.ask.width, turn: v.ask.turn, fillers: v.ask.fillers, shelves: v.ask.shelves, hinge: v.ask.hinge,
    height: v.world.translation[2] + v.sizes.height, proud: doorThick(v.sizes) + doorStandOff(v.sizes),
    at: [v.world.translation[0], v.world.translation[1]], dir: [v.world.linear[0][0], v.world.linear[1][0]], ...(v.ask.hang ? { bottom: v.world.translation[2], tall: v.sizes.height, open: !!v.ask.hang.open, ...(v.ask.inside ? { inside: v.ask.inside } : {}), ...(v.ask.hang.pull ? { pull: v.ask.hang.pull } : {}), ...doorsAndTrays(v) } : {}),
  }));
}

/** What of one that hangs swings or slides out past what stands beside it. @param {Pick<Awaited<ReturnType<typeof voidsIn>>["list"][number], "ask" | "sizes" | "metric">} v */
function doorsAndTrays(v) {
  const p = buildVoid(v.ask, v.sizes, v.metric);
  return { leaves: p.leaves ?? [], ...(p.slide ? { slide: p.slide } : {}), ...(p.pulled ? { pulled: p.pulled } : {}) };
}

/** "make-void": one new filler, or (`replace`) one of ours made again in its place, with its name. @param {unknown} data */
function makeVoid(data) {
  return exclusive(async () => {
    const snap = await snapshot();
    const { all, list } = await voidsIn(snap);
    const { list: others } = await placed(snap);
    const again = data && typeof data === "object" ? /** @type {{ replace?: unknown }} */ (data).replace ?? null : null;
    const old = again === null ? null : list.find((v) => v.id === again);
    if (old === undefined) throw new Error("That void filler is no longer in the model.");
    const holder = openPath(snap).find((n) => focusOf(snap, n) || baseOf(snap, n));
    if (holder || (old && snap.context != null)) throw new Error("Leave the cabinet or group you are inside first (Esc).");
    if (old) {
      const extra = await strangersIn(snap, old.kept, old.id, true);
      if (extra.length) throw new Error(holdsText(old.name, extra, "delete the filler yourself"));
    }
    const p = planMakeVoid(data, { draft, project: snap.project, metric: metric(), others, fillers: list.filter((v) => v !== old), taken: new Set(snap.nodes.map((n) => n.name ?? n.label)) });
    // Cabinets it takes the place of go in the same step, so one undo brings them back. One that holds something else is not ours to delete.
    const gone = others.filter((c) => p.gone.some((g) => g.id === c.id));
    for (const c of gone) {
      if (c.node.parent != null || c.node.locked) throw new Error(`Unlock ${c.name} and take it out of its group first.`);
      const extra = await strangersIn(snap, c.kept, c.owner, true);
      if (extra.length) throw new Error(holdsText(c.name, extra, "delete the cabinet yourself"));
    }
    const name = old?.name ?? p.name;
    const batch = model.batch(old ? `Refit ${name}` : `Make ${name}`);
    const frame = compose(invert(await contextFrame()), p.frame);
    const parts = [...p.parts, ...p.shown];
    const items = addParts(batch, parts, frame, (await materialsToAdd())(sheetsOf(p.sizes)));
    if (old) hideAgain(batch, old.id, snap, items, parts);
    const ref = batch.makeComponent(items, `${p.name} ${f(p.sizes.width)} x ${f(p.sizes.height)} x ${f(p.sizes.depth)}`);
    batch.rename({ node: ref.node }, name);
    if (old) {
      carryOver(batch, ref, old.node);
      batch.delete({ node: old.id });
    }
    // Last, as a rebuilt cabinet's old one goes: deleted before the new parts are made, the step is refused.
    for (const c of gone) batch.delete({ node: c.id });
    /** @type {import("sawhorse").BatchResult} */
    let result;
    try {
      result = await batch.commit();
    } catch (e) {
      throw new Error(`Could not make ${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
    const id = /** @type {number} */ (result.value(ref.node));
    const nodes = await model.nodes();
    all[`n${id}`] = { ...packVoid(p.ask, p.from, metric(), p.by), frame, ...stampOf(childrenOf(nodes).get(id) ?? []) };
    await keepVoids(all, nodes, name);
    await model.select([{ kind: "instance", id }]);
    await syncOnce();
    return { id, name, info: p.info, height: p.sizes.height };
  });
}

/** Keep the fillers. A full store gives up the cabinets' oldest undone states first, never one in the model.
 * @param {Record<string, any>} all @param {import("sawhorse").Node[]} nodes @param {string} name */
async function keepVoids(all, nodes, name) {
  const mine = prune(all, liveKeysOf(all, nodes), BUDGET.voids);
  try {
    await storage.document.set(VOIDS, mine).catch(async () => {
      const cabs = await cabinets();
      const room = Math.min(BUDGET.cabinets, JSON.stringify(cabs).length) - JSON.stringify(mine).length;
      await storage.document.set(CABINETS, prune(cabs, liveKeysOf(cabs, nodes), room));
      await storage.document.set(VOIDS, mine);
    });
  } catch (e) {
    await ui.notify(`${name} is made, but what it was made from could not be kept in the document (${e instanceof Error ? e.message : String(e)}): it cannot be refitted, and it gets no assembly sheet. Delete cabinets you no longer need, then make it again.`, { kind: "warning" });
  }
}

/** The row the cabinets just made stand in, on a ladder base: made as "Put the row on a ladder base" makes it, or, when the row
 * already stands on one, fitted to it as Generate fits it. The frame's name, or null when none was made (its own line says why).
 * Inside the exclusive section. @param {number[]} ids @returns {Promise<string | null>} */
async function ladderUnder(ids) {
  const snap = await snapshot();
  const v = await rowFocus(snap);
  if (v.kind !== "row") return null;
  if (!v.base) return (await buildBaseNow({ kind: "make", sizes: ladderFor(baseDraft, snap.project) }))?.name ?? null;
  await fitLadderToNew(ids[0]);
  return frameName(v.base.node);
}

// --- rows and base frames -------------------------------------------------------------------
//
// A second panel. Select a cabinet: it names the row the cabinet stands in (cabinets side by
// side, backs in line) and plans the base frame for it, with its cut list; select several to
// line them up. Select a base frame: its own settings, every change rebuilding it in place.

/** @typedef {import("./row.js").BaseSizes} BaseSizes */
/** Each base frame's settings and frame (as a cabinet's), the row it was made for (its
 * length, depth and fingerprint), and the parts it was made with (keep.js), by instance id,
 * in the document.
 * @typedef {{ sizes: Partial<BaseSizes>, frame: Frame, length: number, depth: number, fit: string, p?: number, n?: number, k?: number[] }} KeptBase */
const BASES = "bases";
async function bases() {
  const all = await storage.document.get(BASES);
  return /** @type {Record<string, KeptBase>} */ (all && typeof all === "object" && !Array.isArray(all) ? all : {});
}
/** @param {number} id @param {KeptBase} kept @param {number[]} [gone] the frames it replaced: the next Undo brings them back */
async function rememberBase(id, kept, gone = []) {
  const all = await bases();
  delete all[`n${id}`];
  all[`n${id}`] = kept;
  await storage.document.set(BASES, prune(all, liveKeysOf(all, await model.nodes()), BUDGET.bases, gone.map((x) => `n${x}`)));
}
/** What is kept for an instance, if it is a base frame of ours (made with the parts it holds).
 * @param {Snapshot} snap @param {import("sawhorse").Node} node @returns {KeptBase | null} */
function baseOf(snap, node) {
  const kept = node.kind === "instance" ? snap.bases[`n${node.id}`] : undefined;
  return kept && typeof kept === "object" && describes(kept, snap.kids.get(node.id) ?? []) ? kept : null;
}

/** A base frame of ours where it stands. @typedef {{ id: number, node: import("sawhorse").Node, sizes: BaseSizes, world: Frame, parent: Frame, frame: Frame, kept: KeptBase }} PlacedBase */
/** @param {Map<number, import("sawhorse").Node>} byId @param {Snapshot} snap */
async function placedBases(byId, snap) {
  /** @type {PlacedBase[]} */
  const out = [];
  for (const key of Object.keys(snap.bases)) {
    const node = byId.get(Number(key.slice(1)));
    const kept = node ? baseOf(snap, node) : null;
    if (!node || !kept) continue;
    // Read with suspicion: a frame, a length and a depth, or it is not one of ours.
    const frame = validFrame(kept.frame);
    if (!frame || !(kept.length > 0 && Number.isFinite(kept.length)) || !(kept.depth > 0 && Number.isFinite(kept.depth))) continue;
    const world = compose(compose(worldOf(byId, node.parent), /** @type {Frame} */ (node.transform)), frame);
    out.push({ id: node.id, node, sizes: normalizeBase(kept.sizes, metric()), world, parent: worldOf(byId, node.parent), frame, kept: { ...kept, frame, fit: typeof kept.fit === "string" ? kept.fit : "" } });
  }
  return out;
}


/** What the rows panel shows: nothing of ours; a row (from a selected cabinet); or a base frame.
 * A row's `floor` is the part of it a ladder base runs under (row.js floorRow: the selected cabinet and its neighbours as far as
 * the first upper; empty when the selected cabinet is an upper), its `ladder` says which frames it stands on and which cabinets are on none (ladderfit.js), and the `base` of a row is its first frame. The `row` of
 * a base frame is the floor part it stands under.
 * @typedef {{ kind: "none" } | { kind: "row", row: Placed[], floor: Placed[], selected: Placed[], base: PlacedBase | null, ladder: import("./ladderfit.js").LadderState } | { kind: "base", base: PlacedBase, row: Placed[] }} RowView */
/** @type {RowView} */
let rowView = { kind: "none" };
/** The base frame settings for a new frame (kept for next time). */
const savedBase = /** @type {Partial<BaseSizes> | null} */ (await storage.app.get("base"));
let baseDraft = normalizeBase(savedBase, metric());
// On a ladder base with a laminate facing (the project's), a new frame starts with its front rails faced, unless a skin was ever chosen.
if (project?.base === "frame" && project.facing && !(savedBase && typeof savedBase === "object" && "skin" in savedBase)) baseDraft = { ...baseDraft, skin: "facing" };
// With the project's heights, a new frame starts at the project's ladder (and its lumber), for each field the saved draft never held.
if (project?.base === "frame" && project.heights) baseDraft = normalizeBase({ ...baseDraft, ...ladderStart(project, savedBase, lumberDefaults(metric())) }, metric());
/** A new frame on the sheet of the row it goes under. @param {BaseSizes} b @param {Placed[]} row */
const onRowSheet = (b, row) => ladderSheet(b, project, row[0]?.sizes?.thickness, normalizeBase(null, metric()).thickness);
/** What the fields show: the draft, or the selected frame's settings. */
let baseSizes = baseDraft;
/** The plan the rows panel shows now (null: none, or one that cannot be made). @type {ReturnType<typeof planBase> | null} */
let plannedNow = null;
/** The rows panel is registered: until then the selection has nothing to update. */
let rowsReady = false;
/** The preview tool while it is the active tool. @type {import("sawhorse").Tool | null} */
let previewing = null;

/** What the selection is, for the rows panel. @returns {Promise<RowView>} */
async function rowFocus(/** @type {Snapshot} */ snap) {
  const { list, byId } = await placed(snap);
  const frames = await placedBases(byId, snap);
  const ours = (/** @type {number} */ id) => list.some((c) => c.id === id) || frames.some((b) => b.id === id);
  /** @param {number | null | undefined} id */
  const climb = (id) => {
    for (let n = id == null ? undefined : byId.get(id); n; n = n.parent == null ? undefined : byId.get(n.parent)) if (n.kind === "instance" && ours(n.id)) return n.id;
    return null;
  };
  const ids = new Set();
  for (const start of snap.starts) {
    const id = climb(start);
    if (id == null) return { kind: "none" };
    ids.add(id);
  }
  if (!snap.starts.length) {
    const id = climb(snap.context);
    if (id != null) ids.add(id);
  }
  const base = frames.find((b) => ids.has(b.id));
  if (base) {
    return { kind: "base", base, row: ladderRowOf(base, list, frames) };
  }
  const selected = list.filter((c) => ids.has(c.id));
  if (!selected.length) return { kind: "none" };
  const row = rowOf(list, selected[0].id);
  const floor = floorRow(row, selected[0].id);
  const ladder = ladderState(floor, frames);
  return { kind: "row", row, floor, selected, base: ladder.frames[0] ?? null, ladder };
}

/** The row a ladder base runs under, as the frame has it: the floor part of the row of a cabinet standing on it that is not
 * an upper, as far as the cabinets that stand on another of the `frames` (follow.js ownRow). Empty when none stands on it (a frame
 * made around uppers before they were left out is not refit).
 * @param {PlacedBase} base @param {Placed[]} list @param {PlacedBase[]} frames @returns {Placed[]} */
function ladderRowOf(base, list, frames) {
  const on = list.find((c) => heightKind(c.sizes) !== "wall" && standsOn(base, c));
  return on ? ownRow(floorRow(rowOf(list, on.id), on.id), base, frames) : [];
}

/** The cabinets a ladder base is planned for in this view (empty: none, or an upper). @param {RowView} v @returns {Placed[]} */
const ladderRow = (v) => (v.kind === "row" ? v.floor : v.kind === "base" ? v.row : []);

/** The space left on the Room layout's run under the selected row, and what fills it (filloffers.js). @typedef {{ run: string, ends: import("./filloffers.js").End[] }} Fill */
/** @type {Fill | null} */
let fill = null;
/** What "Uppers over it" / "Base under it" would make for the selected row, as of the last sync (overrowplan.js); null for none. @type {import("./overrowplan.js").Offer | null} */
let overRow = null;
/** The same offer for the row's selected cabinets, when two or more are selected (overrowplan.js selectedOf); null for none. @type {import("./overrowplan.js").Offer | null} */
let overSel = null;
/** How many cabinets are selected in the row, for the button's words. */
let overSelCount = 0;
/** The depth typed for each, kept for next time; null: the starting point's own depth (12 in / 300 mm for an upper). */
const overDepths = { uppers: /** @type {number | null} */ (Number(await storage.app.get("overRowUppers")) || null), base: /** @type {number | null} */ (Number(await storage.app.get("overRowBase")) || null) };
/** The run strips of the Room layout plugin's room: solids named `Run A` on the tag `Room runs`, in the top-level
 * group named `Room` (plugins/room-layout/main.js). Read in the model's axes, so only while that group has not been
 * moved or turned by hand. Null when there is no room, or the row stands on no run (or anything is not as expected).
 * @param {Snapshot} snap @param {Placed[]} row @returns {Promise<Fill | null>} */
async function fillFor(snap, row) {
  try {
    const room = snap.nodes.find((n) => n.kind === "group" && n.parent == null && (n.name === "Room" || n.label === "Room"));
    if (!room || !row.length) return null;
    const home = worldOf(snap.byId, room.id);
    if (!unturned(home) || home.translation.some((v) => Math.abs(v) > 1e-9)) return null;
    const solids = await model.solids();
    const strips = solids.filter((x) => x.tag === "Room runs" && x.parent === room.id && /^Run [A-Z]{1,2}$/.test(x.name ?? ""));
    if (!strips.length) return null;
    // The room's appliances (placeholder boxes, never cut) stand in a run's way too: the space stops at them.
    const blockers = wholeAppliances(solids.filter((x) => x.tag === "Room appliances" && x.parent === room.id).map((x) => ({ name: x.name ?? "Appliance", min: x.min, max: x.max }))).map((x) => solidBlocker(row[0].world, x, x.name));
    /** @type {(import("./runfill.js").RunBox)[]} */
    const runs = [];
    for (const x of strips) {
      const box = stripBox(x, await model.faces(x.id), row[0].world);
      if (box) runs.push({ name: /** @type {string} */ (x.name), ...box });
    }
    const run = runUnder(row, runs);
    if (!run) return null;
    const { list } = await placed(snap);
    const others = list.filter((c) => !row.some((r) => r.id === c.id));
    const ends = fillOffers({ row, run, others, metric: metric(), fmt: said, draft, blockers });
    return ends.length ? { run: run.name, ends } : null;
  } catch (e) {
    console.error("The space left on the run could not be read:", e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** The base frame's fields. @param {BaseSizes} b @returns {Field[]} */
function baseFields(b) {
  /** @type {Field[]} */
  const out = [len("height", "Height", b.height), len("setback", "Toe setback", b.setback), len("backInset", "Back inset", b.backInset)];
  out.push(pick("ends", "Ends", b.ends, [["none", "Against walls or cabinets"], ["left", "Left end shows"], ["right", "Right end shows"], ["both", "Both ends show"]]));
  out.push(help("An end that shows is set back like the front, so the toe space turns the corner."));
  out.push(pick("stock", "Stock", b.stock, [["plywood", "Plywood strips (CNC)"], ["saw", "Plywood strips, long rails on the track saw"], ["lumber", "Lumber"]]), len("thickness", "Thickness", b.thickness));
  out.push(pick("joints", "Sleepers", b.joints, [["dado", "In dados in the rails"], ["butt", "Butted between the rails"]]));
  if (b.joints === "dado") out.push(len("dadoDepth", "Dado depth", b.dadoDepth));
  out.push(len("spacing", "Sleepers at most", b.spacing), len("maxLength", "Longest piece", b.maxLength));
  out.push(pick("skin", "Toe-kick skin", b.skin, [["none", "None"], ["carcass", "Carcass plywood"], ["doors", "Door plywood"], ["back", "Back plywood"], ...(project?.facing || b.skin === "facing" ? [/** @type {[string, string]} */ (["facing", "Laminate facing"])] : [])]));
  if (b.skin === "facing") out.push(help(project?.facing ? "The front rails are faced with laminate: no plywood part is made." : "The project has no laminate facing.", `${project?.facing ? `The front rails are faced with ${project.facing.name} laminate, ${exactThickness(project.facing.thickness, metric())}: no plywood part is made.` : "The project has no laminate facing."} The toe setback must be more than its thickness.`));
  else if (b.skin !== "none") out.push(help("A strip of the row's first cabinet's stock in front of each front rail.", `As long and as tall as the rail. KCMA A161.1 (the Kitchen Cabinet Manufacturers Association's cabinet standard) asks a toe kick to be at least ${metric() ? `${KCMA.height.mm} mm` : `${KCMA.height.in} in`} high and ${metric() ? `${KCMA.depth.mm} mm` : `${KCMA.depth.in} in`} deep: less is warned of, never refused.`));
  out.push(
    help(
      "Sleepers: centre to centre, and one under every joint between cabinets.",
      b.stock === "plywood"
        ? `Longest piece: ${said(cncLength(metric()))} fits a 4 × 4 sheet inside the CNC trim; a longer row is split into ladders at the joints between cabinets. Plywood strips nest with the carcass.`
        : b.stock === "saw"
          ? `Longest piece: ${said(sawStripDefaults(metric()).maxLength)} fits a 4 × 8 inside the track saw's trim. Rails longer than ${said(cncLength(metric()))} are ripped on the track saw (Nesting › Track saw what won't fit); the sleepers stay on the CNC.`
          : "Longest piece: the boards you buy; a longer row is split into ladders at the joints between cabinets.",
    ),
  );
  return out;
}

/** Whether anything stands beside a cabinet of the row (an end panel, a filler, an opening). @param {Placed[]} row */
const hasPieces = (row) => row.some((c) => c.ends && (c.ends.left.length || c.ends.right.length));

/** The cabinets that differ from the project, with their lines: as of the last sync. @type {{ id: number, name: string, lines: import("./differ.js").Difference[] }[]} */
let diffsNow = [];
/** The doors and drawers that cannot open, per cabinet, as of the last sync (clearance.js): one line per clash or
 * warning, and the cabinet's hinge side when hinging it the other way would clear its door. */
let clashesNow = /** @type {{ both: boolean, id: number, name: string, hinge: "left" | "right", lines: import("./clearance.js").Line[] }[]} */ ([]);
/** What that check left out, as of the last sync: said, since an empty list would read as a pass. */
let uncheckedNow = /** @type {import("./clearance.js").Line[]} */ ([]);
/** The base frames off the floor, from the last sync (follow.js offFloor). @type {ReturnType<typeof offFloor>} */
let floorNow = [];

/** The frames off the floor, a line each and a button that puts it down (or up) with the cabinets on it. @returns {Field[]} */
function floorFields() {
  /** @type {Field[]} */
  const out = [];
  if (!floorNow.length) return out;
  out.push(heading("Off the floor"));
  for (const o of floorNow) {
    const name = o.base.node.name ?? "A base frame";
    out.push({ type: "note", id: `floor_note_${o.base.id}`, text: `${name} is ${said(Math.abs(o.drop))} ${o.drop > 0 ? "above" : "below"} the floor${o.cabs.length ? `, with ${o.cabs.length === 1 ? o.cabs[0].name : `${o.cabs.length} cabinets`} on it` : ""}.`, more: "A frame is made on the floor. A move that carried a height (a Mate's clicked points, a vertical Move) took it off. The fix moves the frame and the cabinets standing on it straight down to the floor, one undo step.", tone: "warning" });
    out.push({ type: "button", id: `floor_${o.base.id}`, label: "Put it on the floor" });
  }
  return out;
}

/** Put a base frame on the floor, with the cabinets standing on it: one undo step. @param {number} id */
async function floorBase(id) {
  await flushEdit();
  return exclusive(async () => {
    const snap = await snapshot();
    const { list } = await placed(snap);
    const o = offFloor(await placedBases(snap.byId, snap), list).find((x) => x.base.id === id);
    if (!o) return void (await ui.notify("That frame is on the floor now.", { kind: "info" }));
    const name = o.base.node.name ?? "The base frame";
    const stuck = [o.base.node, ...o.cabs.map((c) => c.node)].find((n) => n.locked || (n.parent ?? null) !== (snap.context ?? null));
    if (stuck) return void (await ui.notify(`${stuck.name ?? stuck.label} is locked or inside a group: unlock it, or open the group, then put the frame on the floor.`, { kind: "warning" }));
    const batch = model.batch(`Put ${name} on the floor`);
    batch.transform([{ node: o.base.id }], slide(o.base.parent, [0, 0, -o.drop]));
    for (const c of o.cabs) batch.transform([{ node: c.id }], slide(c.parent, [0, 0, -o.drop]));
    try {
      await batch.commit();
      await ui.notify(`${name} is on the floor${o.cabs.length ? `, ${o.cabs.length === 1 ? o.cabs[0].name : `${o.cabs.length} cabinets`} with it` : ""}.`);
    } catch (e) {
      await ui.notify(`Could not move ${name}: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    }
    await syncOnce();
  });
}
/** The blind-corner fixes for the row the rows panel shows, as of the last sync (a button each). @type {{ id: number, name: string, side: "left" | "right", width: number }[]} */
let rowFixes = [];
/** The most differences the list names; the rest are counted. */
const MOST_DIFFS = 8;
const FIXES = { stock:"Use both project sheets", kick: "Remove its toe kick", facing: "Use the laminate facing", height: "", pulls: "Use the project's pulls", shared: "Use the project's", shop: "Sizes to 1/32 in", sheets: "Redraw it for your sheets" };

/** What differs from the project, one line a cabinet's difference and a button under a line with a fix (none without a project or a difference).
 * Shop sizes is one line and one button for every cabinet without it: the same change, not a wall of buttons. @returns {Field[]} */
function diffFields() {
  /** @type {Field[]} */
  const out = [];
  if (!diffsNow.length) return out;
  out.push(heading("Differs from Project setup"));
  const shop = diffsNow.filter((d) => d.lines.some((l) => l.fix === "shop"));
  // Laminate on more than one cabinet is one line and one button too: sheets picked for a kitchen already drawn.
  const lam = project?.facing?.sheets ? diffsNow.filter((d) => d.lines.some((l) => l.fix === "facing")) : [];
  const stock = diffsNow.filter(d=>d.lines.some(l=>l.fix==="stock"));
  if (stock.length) out.push({type:"button",id:"fixall_stock",label:"Use plain boxes and dealer-faced fronts · "+stock.length});
  // Sheets measured again: what changed said once with both numbers, and one button for every cabinet drawn for the old ones.
  const old = diffsNow.filter((d) => d.lines.some((l) => l.fix === "sheets"));
  /** @type {Map<string, string[]>} */
  const texts = new Map();
  for (const d of old) for (const l of d.lines) if (l.fix === "sheets") texts.set(l.text, [...(texts.get(l.text) ?? []), d.name]);
  [...texts].forEach(([text, names], i) => out.push({ type: "note", id: `diff_sheets_${i}`, text: `${names.length === 1 ? names[0] : `${names.length} cabinets`}: ${text}`, tone: "warning" }));
  if (old.length) out.push({ type: "button", id: "fixall_sheets", label: old.length === 1 ? FIXES.sheets : `Redraw all ${old.length} for your sheets` });
  // Every other difference once, with the cabinets it is true of: ten base boxes a hair too tall are one line and one button.
  const rest = grouped(diffsNow, (l) => l.fix !== "shop" && l.fix !== "stock" && l.fix !== "sheets" && !(lam.length > 1 && l.fix === "facing"));
  rest.slice(0, MOST_DIFFS).forEach((g, i) => {
    out.push({ type: "note", id: `diff_${g.cabs[0].id}_${i}`, text: `${who(g.cabs.map((c) => c.name))}: ${g.line.text}`, tone: "warning" });
    if (!g.line.fix) return;
    const label = g.line.label ?? FIXES[g.line.fix];
    out.push(g.cabs.length === 1 ? { type: "button", id: `fix_${g.cabs[0].id}_${g.line.fix}`, label } : { type: "button", id: `fixsame_${g.cabs[0].id}_${g.line.fix}`, label: `${label.replace(/ it /, " them ").replace(/ its /, " their ")}: all ${g.cabs.length}` });
  });
  if (rest.length > MOST_DIFFS) out.push(help(`And ${rest.length - MOST_DIFFS} more.`));
  if (lam.length > 1) {
    out.push({ type: "note", id: "diff_facing", text: `${lam.length} cabinets: laminate is not the project's`, tone: "warning" });
    out.push({ type: "button", id: "fixall_facing", label: `Use the project's laminate: all ${lam.length}` });
  }
  if (shop.length) {
    const line = /** @type {NonNullable<(typeof shop)[number]["lines"][number]>} */ (shop[0].lines.find((l) => l.fix === "shop"));
    out.push({ type: "note", id: "diff_shop", text: `${shop.length === 1 ? shop[0].name : `${shop.length} cabinets`}: ${line.text}`, tone: "warning" });
    out.push({ type: "button", id: "fixall_shop", label: `${line.label ?? FIXES.shop}${shop.length > 1 ? `: all ${shop.length}` : ""}` });
  }
  return out;
}

/** The most clashes the list names; the rest are counted. */
const MOST_CLASHES = 8;

/** The runner a cabinet's drawers take, by its settings: the whole cabinet is planned to find it, so it is planned once for each
 * set of settings and not again at every click. @type {Map<string, ReturnType<typeof planCabinet>["runner"]>} */
const runners = new Map();
/** @param {Sizes} s @param {boolean} inMetric */
function runnerOf(s, inMetric) {
  const key = JSON.stringify([inMetric, s]);
  let r = runners.get(key);
  if (r === undefined) {
    if (runners.size > 200) runners.clear();
    runners.set(key, (r = planCabinet(s, inMetric).runner));
  }
  return r;
}

/** The clashes of every cabinet, from clearance.js, on the model as it stands (once per sync; nothing is written). The
 * room's walls and appliances count when the Room group stands where it was drawn (fillFor's rule); when it is moved they
 * do not. `unchecked` says what was left out (clearance.js notChecked): never an empty list for a check that did not run.
 * @param {Snapshot} snap @returns {Promise<{ clashes: typeof clashesNow, unchecked: typeof uncheckedNow }>} */
async function clashesOf(snap) {
  try {
    const { list } = await placed(snap);
    if (!list.length) return { clashes: [], unchecked: [] };
    const room = snap.nodes.find((n) => n.kind === "group" && n.parent == null && (n.name === "Room" || n.label === "Room"));
    /** @type {{ name: string, min: number[], max: number[] }[]} */
    const solids = [];
    /** @type {ReturnType<typeof openMicrowaves>} */
    let opened = [];
    let moved = false;
    if (room) {
      const home = worldOf(snap.byId, room.id);
      moved = !unturned(home) || home.translation.some((v) => Math.abs(v) > 1e-9);
      if (!moved) {
        const scene = await model.solids();
        opened = openMicrowaves(scene);
        for (const x of scene) if ((x.tag === "Room walls" || x.tag === "Room appliances") && x.parent === room.id) solids.push({ name: x.tag === "Room walls" ? roomWall(x.name) : (x.name ?? "an appliance"), min: x.min, max: x.max });
      }
    }
    const say = said;
    const ranges = bareRanges(solids);
    const inWay = wholeAppliances(solids);
    /** @type {string[]} */
    const cabinets = [];
    /** @type {import("./clearance.js").Line[]} */
    const pulls = [];
    const clashes = list.flatMap((c) => {
      const zones = frontZones(c.sizes, c.metric);
      const runner = zones?.drawers.length ? runnerOf(c.sizes, c.metric) : null;
      // No fronts to read, or drawers with no runner that are not a bought pull-out's: it cannot be built as it is.
      const bought = c.sizes.layout === "trash" && c.sizes.trashUnit !== "built";
      if (!zones || (zones.drawers.length && !runner && !bought)) cabinets.push(c.name);
      if (!zones) return [];
      const obstacles = obstaclesOf(c, list, inWay);
      const room = bought ? pullRoom(c.name, c.sizes.depth, zones.drawers, obstacles, say, pullsOf(c.sizes).drawer) : null;
      if (room) pulls.push(room);
      const s = c.sizes;
      const blind = blindOn(s) ? (s.blind === "right" ? { x0: s.width - s.blindWidth, x1: s.width } : { x0: 0, x1: s.blindWidth }) : null;
      const lines = frontLines({ name: c.name, zones, travel: runner ? runner.nl * MM : 0, runner: runner ? `${runner.part}, ${runner.nl} mm` : "", blind, pulls: pullsOf(c.sizes) }, obstacles, say);
      const hinge = /** @type {"left" | "right"} */ (s.hingeSide === "left" ? "right" : "left");
      // Conditional conflicts do not imply the door is blocked on its own or that a hinge swap is safe.
      const both = opened.length && zones.leaves.length ? obstaclesOf(c, [], opened) : [];
      const crosses = zones.leaves.some(leaf => doorHit(leaf, both));
      return lines.length || crosses ? [{ id: c.id, name: c.name, hinge, lines, both: crosses }] : [];
    });
    return { clashes, unchecked: notChecked({ moved, cabinets, pulls, ranges }) };
  } catch (e) {
    console.error("The doors and drawers could not be checked:", e instanceof Error ? e.message : String(e));
    return { clashes: [], unchecked: notChecked({ failed: true }) };
  }
}

/** The doors and drawers that cannot open: a line each, its reason under Why?, and one hinge button per cabinet whose
 * other hinge side clears its door. @returns {Field[]} */
function clashFields() {
  /** @type {Field[]} */
  const out = [];
  if (clashesNow.some(d => d.lines.length)) out.push(heading("Cannot open"));
  let shown = 0;
  let more = 0;
  for (const d of clashesNow) {
    let hinged = false;
    d.lines.forEach((l, i) => {
      if (shown++ >= MOST_CLASHES) return void more++;
      out.push({ type: "note", id: `clash_${d.id}_${i}`, text: l.text, ...(l.why ? { more: l.why } : {}), tone: "warning" });
      if (l.fix === "hinge" && !hinged) {
        hinged = true;
        out.push({ type: "button", id: `hinge_${d.id}`, label: `Hinges on the ${d.hinge}` });
      }
    });
  }
  if (more) out.push(help(`And ${more} more.`));
  const together = clashesNow.filter(d => d.both);
  if (together.length) out.push(heading("Both doors open"));
  for (const d of together.slice(0, MOST_CLASHES)) {
    out.push({ type: "note", id: "both_" + d.id, tone: "warning",
      text: d.name + " may hit the microwave door when it is open to 90°. Open one at a time.",
      more: "The preview holds the microwave door at 90° and checks the cabinet swing up to 90°. Verify the actual hinge, stops and handles on site." });
  }
  if (together.length > MOST_CLASHES) out.push(help("And " + (together.length - MOST_CLASHES) + " more."));
  if (uncheckedNow.length) out.push(heading("Not checked"));
  uncheckedNow.slice(0, MOST_CLASHES).forEach((l, i) => out.push({ type: "note", id: `unchecked_${i}`, text: l.text, more: l.why, tone: "warning" }));
  if (uncheckedNow.length > MOST_CLASHES) out.push(help(`And ${uncheckedNow.length - MOST_CLASHES} more.`));
  return out;
}

/** What the rows panel says for an upper, where the ladder base would be. */
const NO_BASE = "Uppers hang on the wall: no ladder base.";

/** @param {Snapshot} snap @param {Awaited<ReturnType<typeof openings>>} all */
async function openingFixes(snap, all) {
  if (!all.length) return [];
  const { list } = await placed(snap);
  const withOpening = list.filter((c) => c.sizes.openRight !== "none" || c.sizes.openLeft !== "none");
  const frames = await placedBases(snap.byId, snap);
  return withOpening.flatMap((c) => (/** @type {const} */ (["left", "right"])).flatMap((side) => {
    const kind = side === "right" ? c.sizes.openRight : c.sizes.openLeft;
    const width = side === "right" ? c.sizes.openRightWidth : c.sizes.openLeftWidth;
    const gap = besideOpening(all, c.id, side);
    if (kind === "none" || !gap || Math.abs(width - gap.width) <= TOUCH) return [];
    const appliance = APPLIANCES[kind].kind;
    if ((appliance === "fridge" ? "refrigerator" : appliance === "cooler" ? "wine" : appliance) !== gap.kind) return [];
    const floor = floorRow(rowOf(list, c.id), c.id);
    const overlap = floor.some((box) => frames.filter((b) => standsOn(b, box)).length > 1);
    return [{ id: c.id, side, name: c.name, width, gap, overlap }];
  }));
}

/** @type {Awaited<ReturnType<typeof openingFixes>>} */
let gapFixes = [];
/** The rows panel for what is selected. @returns {Field[]} */
function rowsBody() {
  const v = rowView;
  /** @type {Field[]} */
  const out = [...floorFields(), ...diffFields(), ...clashFields()];
  for (const x of gapFixes) {
    const key = `${x.id}_${x.side}`;
    out.unshift({ type: "note", id: `gap_${key}`, text: `${x.name} allows ${said(x.width)} on the ${x.side}. ${x.gap.name} needs ${said(x.gap.width)} including clearances.`, tone: "error" },
      x.overlap ? { type: "button", id: `showFrames_${key}`, label: "Select row to join overlapping ladders first" }
        : { type: "button", id: `fitOpening_${key}`, label: `Fit opening to ${x.gap.name.toLowerCase()} and shift row with matching uppers` });
  }
  if (v.kind === "none") {
    out.push({ type: "note", id: "row", text: "Select a cabinet to see its row and plan the base frame it stands on. Select two or more to line them up.", tone: "info" });
    out.push(help("Build a row with Where it goes: each new cabinet goes against the last, backs in line."));
    return out;
  }
  out.push({ type: "note", id: "row", text: "", tone: "info" });
  // What stands beside the cabinets (end panels, fillers, openings), along the row, and what its checks say.
  if (hasPieces(v.row)) out.push({ type: "table", id: "rowItems", columns: ["Along the row", "What", "From", "Width"], rows: [], align: ["left", "left", "right", "right"] });
  out.push({ type: "note", id: "rowChecks", text: "" }, ...blindFixFields(rowFixes));
  // Space left on a Room run at either end of the row, and what fills it: one line and its buttons per end.
  if (v.kind === "row" && fill)
    for (const e of fill.ends) {
      out.push({ type: "note", id: `fill_${e.side}`, text: e.line, tone: "info" });
      for (const o of e.offers) {
        out.push({ type: "button", id: `fill_${e.side}_${o.id}`, label: o.label });
        if (o.help) out.push({ type: "note", id: `fillhelp_${e.side}_${o.id}`, text: o.help, tone: "info" });
      }
      if (e.why) out.push({ type: "note", id: `fillwhy_${e.side}`, text: e.why, tone: "warning" });
    }
  // One placed cabinet with one hinge side (not two doors, not blind): its hinges on the other side in one step.
  if (v.kind === "row" && v.selected.length === 1) {
    const c = v.selected[0];
    const replacement = replaceBlind(c.sizes,c.metric);
    if (replacement && (c.sizes.blind === "left" ? v.row[0] : v.row.at(-1))?.id === c.id) {
      const pos = v.row.findIndex(item=>item.id===c.id);
      const motion = compareCabinets(c.sizes,replacement.sizes,v.row.slice(pos+1).map(x=>x.name),
        exactSaid,replacement.rowShift,v.row[pos-1]?.name);
      out.push({type:"note",id:"panMovement",tone:"info",text:motion.edges+" "+motion.motion},
        {type:"button",id:"panFromBlind_"+c.id,label:`Replace ${c.name} with ${exactSaid(replacement.sizes.width)} pan base`},
        help(`Leave ${exactSaid(c.sizes.blindWidth)} empty on the ${c.sizes.blind}.`,
          "Only the selected end cabinet changes. Keep its accessible edge, depth and height. Plan corner filler, floor frame and countertop support separately."));
    }
    // Not twice: the Cannot open list above may already show this cabinet's hinge button.
    if (doorsIn(c.sizes) && c.sizes.doors !== "two" && !blindOn(c.sizes) && !out.some((f) => f.id === `hinge_${c.id}`)) out.push({ type: "button", id: `hinge_${c.id}`, label: `Hinges on the ${c.sizes.hingeSide === "left" ? "right" : "left"}` });
  }
  if (v.kind === "row" && v.selected.length > 1 && rowOf(v.selected, v.selected[0].id).length < v.selected.length) {
    out.push({ type: "button", id: "lineUp", label: "Line up the selected cabinets" }, help("The longest row among them stays put; the others butt against its ends in the order they stand, backs in line, on its floor."));
  }
  if (v.kind === "row" && overRow) {
    out.push(...overRowFields(overRow, overSel, overSelCount));
    if (v.selected.length === 1 && heightKind(v.selected[0].sizes) === "base")
      out.push({ type: "button", id: "overSpice", label: `Spice rack above ${v.selected[0].name}` });
  }
  // An upper hangs on the wall: no ladder base block at all.
  if (v.kind === "row" && !v.floor.length) {
    out.push({ type: "note", id: "noBase", text: NO_BASE, tone: "info" });
    return out;
  }
  if (v.kind === "row" && v.base) {
    // A frame that does not reach every cabinet of the row (or two frames): what is wrong, and the one fix.
    const note = ladderNote(v.ladder);
    if (note) {
      out.push({ type: "note", id: "baseOff", text: note.text, ...(note.more ? { more: note.more } : {}), tone: "warning" });
      if (note.fit) out.push({ type: "button", id: "fitBase", label: "Fit the ladder to the row", primary: true });
      for (const j of note.join ?? []) out.push({ type: "button", id: `joinBase_${j.keep}`, label: j.label, primary: (note.join ?? []).length === 1 });
    }
    out.push({ type: "button", id: "selectBase", label: `Select ${frameName(v.base.node)}` });
    return out;
  }
  // The button and what it makes first, the sizes to change under them: the button was under fifteen fields.
  out.push(heading("Ladder base"));
  if (v.kind === "row") out.push({ type: "button", id: "makeBase", label: "Put the row on a ladder base", primary: true });
  else out.push({ type: "button", id: "refit", label: "Fit to the row again" });
  out.push({ type: "button", id: "previewBase", label: "Show it in the model" });
  out.push({ type: "note", id: "baseStatus", text: "" });
  out.push(...baseFields(baseSizes));
  if (typeof OffscreenCanvas !== "undefined") out.push({ type: "image", id: "ladderPic", src: BLANK_PNG, alt: "The base frame from above, dimensioned", width: 320 });
  out.push({ type: "table", id: "ladderLayout", columns: ["Ladder", "Length", "Sleeper centres from its left end"], rows: [], align: ["left", "right", "left"] });
  out.push(heading("Cut list"), { type: "table", id: "baseCuts", columns: ["Part", "Qty", "Length", "Width", "Thick"], rows: [], align: ["left", "right", "right", "right", "right"] });
  out.push({ type: "note", id: "baseTotal", text: "" });
  out.push({ type: "table", id: "baseNotes", columns: ["Step", "How"], rows: [], align: ["left", "left"] });
  return out;
}

/** The material of a base frame's plywood strips: the row's first cabinet's carcass material
 * (a project sheet when it names one). @param {Placed[]} row */
const rowCarcass = (row) => stockMaterial("carcass", row[0]?.sizes?.stock).name;

/** The project's laminate facing for a base frame whose front rails are faced (none otherwise), with how this document writes a length.
 * @param {BaseSizes} b */
const facingOf = (b) => (b.skin === "facing" && project?.facing ? { ...project.facing, say: f, thick: (/** @type {number} */ m) => exactThickness(m, metric()) } : null);

/** The stock a base frame's toe-kick skin is cut from: the row's first cabinet's carcass, door or
 * back plywood (its measured thickness), or none. @param {Placed[]} row @param {BaseSizes} b */
const skinOf = (row, b) => {
  if (b.skin === "none" || b.skin === "facing" || !row[0]) return undefined;
  const s0 = row[0].sizes;
  const of = b.skin === "back" ? MATERIALS.back : stockMaterial(b.skin === "doors" ? "doors" : "carcass", s0.stock, s0.doorStock);
  return { thickness: b.skin === "back" ? s0.backThickness : b.skin === "doors" ? doorCore(s0) : s0.thickness, material: of.name, of };
};

/** Each cabinet's top above the floor once on the frame (a toe kick comes off its box). @param {Placed[]} row @param {BaseSizes} b */
const topsOnFrame = (row, b) => {
  /** @type {Map<number, number>} the first exact top of each, by the half millimetre */
  const tops = new Map();
  for (const c of row) {
    const top = b.height + c.sizes.height - (c.sizes.base === "toekick" ? c.sizes.toeKick : 0);
    if (!tops.has(Math.round(top / TOUCH))) tops.set(Math.round(top / TOUCH), top);
  }
  return [...tops.values()];
};

/** Fill in the row line, the plan's status and its cut list. */
async function explainRows() {
  const v = rowView;
  plannedNow = null;
  if (v.kind === "none") return;
  /** @type {Record<string, Record<string, unknown>>} */
  const fields = {};
  const row = v.row;
  /** The cabinets a ladder base is for: the floor part of the row (an upper has none). */
  const lr = ladderRow(v);
  if (!row.length) fields.row = { text: `No cabinets stand on ${v.kind === "base" ? (v.base.node.name ?? "this frame") : "it"} now.`, tone: "warning" };
  else {
    const lay = rowLayout(row);
    const on = v.kind === "row" && v.base ? ` · on ${frameName(v.base.node)}` : "";
    fields.row = { text: `Row of ${row.length}: ${row.map((c) => c.name).join(", ")} · ${said(lay.length)} long, ${said(lay.depth)} deep${on}`, tone: "info" };
    if (v.kind === "row" && v.base) {
      const note = ladderNote(v.ladder);
      if (note) fields.baseOff = { text: note.text, more: note.more ?? "" };
    }
    const x0 = lay.items.length ? lay.items[0].x0 : 0;
    const word = { cabinet: "Cabinet", panel: "End panel", filler: "Filler", opening: "Opening" };
    // The table is there only when something stands beside a cabinet (rowsBody).
    if (hasPieces(row)) fields.rowItems = { rows: lay.items.map((it) => [it.label, it.kind === "cabinet" ? word.cabinet : `${word[it.kind]}, ${it.side} of ${row[it.cab].name}`, said(it.x0 - x0), said(it.x1 - it.x0)]) };
  }
  {
    const warn = row.length ? checksAround(row, (await placed()).list, metric(), said) : [];
    // KCMA's least toe space, against a frame with a skin: the draft frame, or the row's existing frame.
    const bs = v.kind === "row" && v.base ? v.base.sizes : baseSizes;
    const skin = skinOf(lr, bs);
    if (skin) {
      const m = metric();
      const h = m ? KCMA.height.mm * MM : KCMA.height.in * IN;
      const d = m ? KCMA.depth.mm * MM : KCMA.depth.in * IN;
      if (bs.height < h - 1e-6) warn.push(`The frame is ${said(bs.height)} tall: KCMA A161.1 (the Kitchen Cabinet Manufacturers Association's cabinet standard) asks a toe kick to be at least ${m ? `${KCMA.height.mm} mm` : `${KCMA.height.in} in`} high.`);
      if (bs.setback - skin.thickness < d - 1e-6 && bs.setback - skin.thickness > 0) warn.push(`With the skin on, the toe space is ${said(bs.setback - skin.thickness)} deep: KCMA A161.1 (the Kitchen Cabinet Manufacturers Association's cabinet standard) asks for at least ${m ? `${KCMA.depth.mm} mm` : `${KCMA.depth.in} in`}.`);
    }
    fields.rowChecks = warn.length ? { text: warn.join(" "), tone: "warning" } : { text: "" };
    if (v.kind === "row" && overRow) fields.overRow = overRow.error === undefined ? { text: overRow.line, tone: "info" } : { text: overRow.error, tone: overRow.there ? "info" : "warning" };
    for (const f of rowFixes) fields[`blind_${f.id}_${f.side}`] = { label: blindFixLabel(f.name, f.side) };
    if (v.kind === "row" && fill)
      for (const e of fill.ends) {
        fields[`fill_${e.side}`] = { text: e.line };
        for (const o of e.offers) {
          fields[`fill_${e.side}_${o.id}`] = { label: o.label };
          if (o.help) fields[`fillhelp_${e.side}_${o.id}`] = { text: o.help };
        }
        if (e.why) fields[`fillwhy_${e.side}`] = { text: e.why };
      }
  }
  if (!(v.kind === "row" && (v.base || !v.floor.length))) {
    /** @type {ReturnType<typeof planBase> | null} */
    let p = null;
    /** Why planning failed outright (a row the plan's checks did not foresee), or null. */
    let broke = null;
    try {
      if (lr.length) p = planBase(lr, baseSizes, rowCarcass(lr), skinOf(lr, baseSizes), facingOf(baseSizes));
    } catch (e) {
      broke = `A base frame cannot be planned for this row: ${e instanceof Error ? e.message : String(e)}`;
    }
    /** @type {Record<string, unknown>} */
    let status;
    if (broke) status = { text: broke, tone: "warning" };
    else if (!p) status = { text: "Select the row's cabinets to make a frame for them.", tone: "warning" };
    else if (p.error) status = { text: p.error, tone: "warning" };
    else {
      const kicks = lr.filter((c) => c.sizes.base === "toekick");
      const tops = topsOnFrame(lr, baseSizes).map((t) => said(t));
      const parts = [`${p.ladders} ${p.ladders === 1 ? "ladder" : "ladders"}, ${p.sleepers} sleepers, ${said(baseSizes.height)} tall.`];
      if (kicks.length) parts.push(`${kicks.length === lr.length ? "The cabinets' toe kicks come off" : `${kicks.map((c) => c.name).join(", ")} ${kicks.length === 1 ? "loses its" : "lose their"} toe kick${kicks.length === 1 ? "" : "s"}`}: each box is its kick shorter and stays where it is.`);
      parts.push(`Tops at ${tops.join(", ")} above the floor.`);
      // Rails a 4 x 4 bed cannot take go to the track saw; their dados would be hand work.
      const bed = cncLength(metric());
      const long = baseSizes.stock !== "lumber" && p.layout.ladders.some((l) => l.x1 - l.x0 > bed + 1e-9);
      if (long) parts.push(`Rails over ${said(bed)} are cut on the track saw (Nesting › Track saw what won't fit)${baseSizes.joints === "dado" ? ", and their dados by hand (CNC files lists them)" : ""}.`);
      if (v.kind === "base") {
        const stale = fingerprint(lr) !== v.base.kept.fit;
        const held = baseHeld.get(v.base.id);
        fields.refit = { disabled: !stale && !held };
        status = held ? { text: held, tone: "warning" } : stale ? { text: "The row has changed since this frame was made: Fit to the row again.", tone: "warning" } : { text: `${parts.join(" ")} Changes apply as you make them (Ctrl+Z undoes each).`, tone: "info" };
      } else status = { text: parts.join(" "), tone: "info" };
    }
    if (v.kind === "row") fields.makeBase = { disabled: !p || !!p.error };
    fields.baseStatus = status;
    const cuts = p && !p.error ? cutRows(p.parts) : [];
    fields.baseCuts = { rows: cuts.map((r) => [r.name, r.qty, said(r.length), said(r.width), stock(r.thickness)]) };
    const pieces = cuts.reduce((n, r) => n + r.qty, 0);
    const run = cuts.reduce((n, r) => n + r.qty * r.length, 0);
    fields.baseTotal = { text: cuts.length ? `${pieces} pieces, ${said(run)} of ${said(baseSizes.height)} ${baseSizes.stock === "plywood" ? `strips of ${stock(baseSizes.thickness)} plywood` : `by ${stock(baseSizes.thickness)} lumber`}. They are in the Cut list too, as Base front rail, Base back rail and Base sleeper.` : "" };
    fields.baseNotes = { rows: p && !p.error ? p.notes : [] };
    fields.ladderLayout = { rows: p && !p.error ? p.layout.ladders.map((l) => [l.tag, said(l.x1 - l.x0), l.sleepers.map((x) => said(x + p.layout.thickness / 2 - l.x0)).join(", ")]) : [] };
    if (typeof OffscreenCanvas !== "undefined") {
      const src = p && !p.error ? await pictureOf(p.layout, p.length) : BLANK_PNG;
      if (src) fields.ladderPic = { src };
    }
    plannedNow = p && !p.error ? p : null;
  }
  await send(rowsPanel, fields);
}

/** A 1 x 1 white PNG: the picture's place before there is a frame to draw. */
const BLANK_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
/** The last picture drawn, by what it shows, so an unchanged plan is not drawn again. */
let picture = { key: "", src: BLANK_PNG };

/** The frame from above, dimensioned, as a PNG data URL (twice the size it shows, for a sharp
 * picture; half that when it would be over the panel's 256 KB). Null when it cannot be drawn.
 * @param {import("./row.js").Layout} layout @param {number} length */
async function pictureOf(layout, length) {
  const key = JSON.stringify([layout, length, units.system()]);
  if (key === picture.key) return picture.src;
  for (const scale of [2, 1]) {
    try {
      const pic = ladderPicture(layout, length, f, 640);
      // The panel takes no image over 2048 px a side: a narrow, deep row (a 12 in cabinet is 1157 px tall at 640 wide) is drawn smaller.
      const k = Math.min(scale, 2040 / Math.max(pic.width, pic.height));
      const canvas = new OffscreenCanvas(Math.ceil(pic.width * k), Math.ceil(pic.height * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.scale(k, k);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, pic.width, pic.height);
      for (const r of pic.rects) {
        if (r.kind === "outline") {
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = "#8a8a8a";
          ctx.lineWidth = 1;
          ctx.strokeRect(r.x, r.y, r.w, r.h);
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = r.kind === "rail" ? "#d9b98c" : "#e8d3b0";
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeStyle = "#5a4630";
          ctx.lineWidth = 1;
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
      }
      ctx.strokeStyle = "#333333";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const l of pic.lines) {
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
      }
      ctx.stroke();
      ctx.fillStyle = "#1a1a1a";
      for (const t of pic.texts) {
        ctx.font = `${t.size}px sans-serif`;
        ctx.textAlign = t.align;
        ctx.fillText(t.text, t.x, t.y);
      }
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const src = `data:image/png;base64,${btoa(bin)}`;
      if (src.length > 250_000 && scale > 1) continue;
      picture = { key, src };
      return src;
    } catch {
      return null;
    }
  }
  return null;
}

let rowsShown = "";
async function rowsRefresh() {
  const b = rowsBody();
  const ids = idsOf(b) + JSON.stringify(gapFixes) + JSON.stringify(diffsNow) + JSON.stringify([clashesNow, uncheckedNow]) + JSON.stringify(floorNow.map((o) => [o.base.id, o.drop, o.cabs.length]));
  if (ids !== rowsShown) {
    rowsShown = ids;
    lastSent.delete("rows");
    await rowsPanel.setBody(b);
  }
  await explainRows();
  await showPreview();
}

/** The cabinets in the model that differ from the project (differ.js); none without a project. @param {Snapshot} snap */
async function projectDiffs(snap, uppers = new Set()) {
  if (!snap.project) return [];
  const { list } = await placed(snap);
  return list.flatMap((c) => {
    const lines = differences(c.sizes, snap.project, (m) => exactThickness(m, c.metric), said, c.metric).filter((l) => l.fix !== "height" || !(uppers.has(c.id) || hungHigher(c.sizes, c.world.translation[2], snap.project)));
    return lines.length ? [{ id: c.id, name: c.name, lines }] : [];
  });
}

/**
 * Settle a difference from the project on one cabinet: rebuild only it, in one undo step. "kick"
 * takes the toe kick off as a ladder base does (the box the kick shorter, kept where it stood);
 * "facing" sets its edge banding to the project's laminate; "blind" makes it blind at `side`,
 * its blind width what the warning of a cabinet standing round the corner in front of it names
 * (blindrow.js blindFixes, read again now); "pulls" sets its pulls to the project's (pulls.js).
 * A rebuild the planner refuses changes nothing and says why.
 * "hinge" puts its hinges on the other side; "sheets" draws it for its sheets as the project measures them now (remeasured.js).
 * @param {number} id @param {"kick" | "facing" | "stock" | "height" | "pulls" | "shared" | "shop" | "sheets" | "hinge" | "blind"} fix @param {"left" | "right"} [side] the end, for "blind"
 * @param {(name: string, why: string) => void} [refused] told of a refusal in place of a message: for one button over several cabinets
 */
async function fixCabinet(id, fix, side, refused) {
  await flushEdit();
  return exclusive(async () => {
    const snap = await snapshot();
    const node = snap.byId.get(id);
    const f0 = node ? focusOf(snap, node) : null;
    const proj = snap.project;
    if (!node || !f0 || !f0.sizes || (!proj && fix !== "blind" && fix !== "hinge")) return;
    const name = node.name ?? f0.sizes.name;
    if (openPath(snap).some((n) => n.id === id)) return void (await ui.notify(`Leave ${name} first (Esc): it is rebuilt from outside.`, { kind: "warning" }));
    if (fix === "facing" && !proj?.facing) return void (await ui.notify("The project has no laminate facing.", { kind: "warning" }));
    /** @type {Sizes} */
    let s;
    if (fix === "blind") {
      const { list } = await placed(snap);
      const need = blindFixes(rowOf(list, id), list).find((x) => x.id === id && x.side === side);
      if (!need) return;
      s = { ...f0.sizes, blind: need.side, blindWidth: need.width };
    } else if (fix === "height") {
      // Its kind's height from the project's heights, as the base takes it (no toe kick under a ladder base).
      const want = projectHeight(proj, heightKind(f0.sizes));
      if (want === null) return;
      s = { ...f0.sizes, height: want };
    } else if (fix === "pulls") s = { ...f0.sizes, ...pullPatch(f0.sizes, proj?.pulls ?? null), ownPulls: false };
    else if (fix === "shared") s = { ...f0.sizes, ...sharedPatch(f0.sizes, proj?.shared), ownShared: false };
    else if (fix === "stock") s = dealerStock(f0.sizes,proj);
    else if (fix === "shop") s = { ...f0.sizes, ...shopPatch(proj) };
    else if (fix === "sheets") s = remeasured(f0.sizes, proj).sizes;
    else if (fix === "hinge") s = { ...f0.sizes, hingeSide: f0.sizes.hingeSide === "left" ? "right" : "left" };
    else s = fix === "kick" ? withoutKick(f0.sizes) : withFacing(f0.sizes, /** @type {import("./project.js").ProjectFacing} */ (proj?.facing));
    if (s === f0.sizes) return;
    const planned = planCabinet(/** @type {Sizes} */ (s), f0.metric);
    if (planned.error) return void (refused ? refused(name, planned.error) : await ui.notify(`${name}: ${planned.error}`, { kind: "warning" }));
    await generateNow("update", /** @type {Sizes} */ (s), id, false, { rowShift: 0, ...(fix === "kick" ? { lift: f0.sizes.toeKick } : {}) });
  });
}

/** The base frame the fields show (its id), or null for a new frame's. */
let editingBase = /** @type {number | null} */ (null);
/** The selection moved or the model changed: show the row or the base frame it is in. */
async function rowsSync(/** @type {Snapshot} */ snap) {
  if (!rowsReady) return;
  const gaps = roomHolds === "runs" ? await openings(snap) : [];
  gapFixes = await openingFixes(snap, gaps);
  diffsNow = await projectDiffs(snap, new Set(gaps.flatMap((a) => a.uppers)));
  ({ clashes: clashesNow, unchecked: uncheckedNow } = await clashesOf(snap));
  floorNow = Object.keys(snap.bases).length ? offFloor(await placedBases(snap.byId, snap), (await placed(snap)).list) : [];
  rowView = await rowFocus(snap);
  rowFixes = rowView.kind === "none" || !rowView.row.length ? [] : blindFixes(rowView.row, (await placed(snap)).list);
  fill = rowView.kind === "row" ? await fillFor(snap, rowView.row) : null;
  overRow = rowView.kind === "row" ? await overRowFor(snap, rowView.row) : null;
  // Two or more of the row's cabinets selected, but not all of them: the same offer for those only ("Uppers over these").
  const picked = rowView.kind === "row" ? selectedOf(rowView.row, new Set(rowView.selected.map((c) => c.id))) : [];
  overSel = rowView.kind === "row" && picked.length >= 2 && picked.length < rowView.row.length ? await overRowFor(snap, picked) : null;
  overSelCount = picked.length;
  const isBase = rowView.kind === "base" ? rowView.base.id : null;
  // Another frame (a frame rebuilt for a change made here keeps what is typed meanwhile).
  if (isBase !== editingBase) {
    // A change still waiting for the frame the fields showed is made to that frame now.
    if (pendingBase && pendingBase.id !== isBase) void flushBase();
    editingBase = isBase;
    baseSizes = rowView.kind === "base" ? rowView.base.sizes : baseDraft;
    rowsShown = "";
  }
  // The fields and the drawing show the sheet the frame will be made on.
  if (rowView.kind === "row" && !rowView.base) {
    const on = onRowSheet(baseSizes, rowView.floor);
    if (on !== baseSizes) rowsShown = "";
    baseSizes = on;
  }
  await rowsRefresh();
}

/** Panel values into base frame sizes; picking lumber or plywood starts its thickness, length and joints over. @param {string} id @param {Record<string, unknown>} values */
function readBase(id, values) {
  /** @type {Record<string, unknown>} */
  const v = {};
  for (const k of Object.keys(baseSizes)) if (k in values) v[k] = values[k];
  let next = normalizeBase({ ...baseSizes, .../** @type {Partial<BaseSizes>} */ (v) }, metric());
  if (id === "stock") {
    const d = next.stock === "lumber" ? lumberDefaults(metric()) : next.stock === "saw" ? { ...normalizeBase(null, metric()), ...sawStripDefaults(metric()) } : normalizeBase(null, metric());
    // Plywood starts at the row's carcass stock.
    const first = ladderRow(rowView)[0];
    const carcass = first ? first.sizes.thickness : d.thickness;
    next = { ...next, thickness: next.stock === "lumber" ? d.thickness : carcass, maxLength: d.maxLength, joints: d.joints };
  }
  return next;
}

const rowsPanel = await ui.registerPanel({
  id: "rows",
  title: "Rows and base frames",
  body: rowsBody(),
  onChange: (id, values) => {
    const depth = /^overDepth_(uppers|base)$/.exec(id);
    if (depth) return setOverDepth(/** @type {"uppers" | "base"} */ (depth[1]), values[id]);
    baseSizes = readBase(id, values);
    if (["stock", "joints"].includes(id)) rowsShown = "";
    if (editingBase !== null) liveBase();
    else {
      baseDraft = baseSizes;
      void storage.app.set("base", baseDraft);
    }
    return rowsRefresh();
  },
  onAction: (id) =>
    press(async () => {
      const v = rowView;
      const show = gapFixes.find((x) => x.overlap && id === `showFrames_${x.id}_${x.side}`);
      if (show) return model.select([{ kind: "instance", id: show.id }]);
      if (id.startsWith("panFromBlind_")) return convertBlind(id);
      if (id.startsWith("fitOpening_")) {
        await flushEdit();
        return exclusive(async () => {
          const snap = await snapshot();
          const x = (await openingFixes(snap, await openings(snap))).find((q) => id === `fitOpening_${q.id}_${q.side}`);
          const cab = x && (await placed(snap)).list.find((p) => p.id === x.id);
          if (!x || !cab) return syncOnce();
          const sizes = { ...cab.sizes, [x.side === "right" ? "openRightWidth" : "openLeftWidth"]: x.gap.width };
          return generateNow("update", sizes, cab.id, false, { rowShift: 0, fitOpening: true });
        });
      }
      const blind = /^blind_(\d+)_(left|right)$/.exec(id);
      if (blind) return fixCabinet(Number(blind[1]), "blind", /** @type {"left" | "right"} */ (blind[2]));
      // Shop sizes on every cabinet the list holds without it: one cabinet after another, each its own undo step.
      if (id === "fixall_shop" || id === "fixall_facing" || id === "fixall_stock") {
        const what = id === "fixall_shop" ? "shop" : id==="fixall_stock" ? "stock" : "facing";
        for (const d of diffsNow.filter((x) => x.lines.some((l) => l.fix === what))) await fixCabinet(d.id, what);
        return;
      }
      // Every cabinet drawn for a sheet that measures something else now. What the new sheet cannot be built from is said once.
      if (id === "fixall_sheets") {
        /** @type {Map<string, string[]>} */
        const not = new Map();
        const old = diffsNow.filter((x) => x.lines.some((l) => l.fix === "sheets"));
        for (const d of old) await fixCabinet(d.id, "sheets", undefined, (name, why) => not.set(why, [...(not.get(why) ?? []), name]));
        const done = old.length - [...not.values()].flat().length;
        if (done && old.length > 1) await ui.notify(`${done} ${done === 1 ? "cabinet" : "cabinets"} redrawn for your sheets. Each is one undo step.`);
        for (const [why, names] of not) await ui.notify(`${names.length === 1 ? `${names[0]} is` : `${names.length} cabinets are`} as before: ${why}`, { kind: "warning" });
        return;
      }
      // One difference on several cabinets: each cabinet's own fix, in turn.
      const several = /^fixsame_(\d+)_(kick|facing|height|pulls|shared)$/.exec(id);
      if (several) {
        const g = grouped(diffsNow, (l) => l.fix === several[2]).find((x) => x.cabs[0].id === Number(several[1]));
        for (const c of g?.cabs ?? []) await fixCabinet(c.id, /** @type {"kick" | "facing" | "height" | "pulls" | "shared"} */ (several[2]));
        return;
      }
      const fix = /^fix_(\d+)_(kick|facing|height|pulls|shared|shop)$/.exec(id);
      if (fix) return fixCabinet(Number(fix[1]), /** @type {"kick" | "facing" | "height" | "pulls" | "shared" | "shop"} */ (fix[2]));
      if (id === "overGo_selected" && v.kind === "row" && overSel && overSel.error === undefined) {
        await flushEdit();
        const mode = overSel.mode;
        return exclusive(() => overRowNow(mode, "picked"));
      }
      if (id === "overSpice" && v.kind === "row") {
        await flushEdit();
        return exclusive(() => overRowNow("uppers", "spice"));
      }
      const over = /^overGo_(uppers|base)$/.exec(id);
      if (over && v.kind === "row") {
        await flushEdit();
        return exclusive(() => overRowNow(/** @type {"uppers" | "base"} */ (over[1])));
      }
      const hinge = /^hinge_(\d+)$/.exec(id);
      if (hinge) return fixCabinet(Number(hinge[1]), "hinge");
      const fl = /^floor_(\d+)$/.exec(id);
      if (fl) return floorBase(Number(fl[1]));
      if (id === "lineUp" && v.kind === "row") return lineUpCabinets(v.selected.map((c) => c.id));
      const fills = /^fill_(left|right)_(filler|scribe|wider|panel|new)$/.exec(id);
      if (fills && v.kind === "row") return fillRun(/** @type {"left" | "right"} */ (fills[1]), fills[2]);
      if (id === "selectBase" && v.kind === "row" && v.base) return model.select([{ kind: "instance", id: v.base.id }]);
      if (id === "makeBase" && v.kind === "row") return buildBase({ kind: "make", sizes: baseSizes });
      if (id === "fitBase" && v.kind === "row" && v.base && ladderNote(v.ladder)?.fit) return fitLadder(v.base);
      const join = /^joinBase_(\d+)$/.exec(id);
      if (join && v.kind === "row") {
        // The button as it would be drawn now: the frames may have changed since it was.
        const j = ladderNote(v.ladder)?.join?.find((x) => x.keep === Number(join[1]));
        return j ? joinLadders(v.ladder.frames, j.keep) : undefined;
      }
      if (id === "refit" && v.kind === "base") {
        // A change waiting for this frame is made by the refit itself.
        if (pendingBase?.id === v.base.id) {
          pendingBase = null;
          if (baseTimer) clearTimeout(baseTimer);
          baseTimer = null;
        }
        return buildBase({ kind: "refit", id: v.base.id, sizes: baseSizes });
      }
      if (id === "previewBase" && (v.kind === "row" || v.kind === "base")) return ui.activateTool("frame");
    }),
});
rowsShown = idsOf(rowsBody()) + JSON.stringify(diffsNow) + JSON.stringify([clashesNow, uncheckedNow]) + JSON.stringify(floorNow.map((o) => [o.base.id, o.drop, o.cabs.length]));
rowsReady = true;

let baseTimer = /** @type {ReturnType<typeof setTimeout> | null} */ (null);
/** A change made to a base frame's fields, not yet built: bound to its frame (its id follows
 * rebuilds), as a cabinet's. @type {{ id: number, sizes: BaseSizes, doc: number } | null} */
let pendingBase = null;
const queuedBase = /** @type {Set<{ id: number, sizes: BaseSizes, doc: number }>} */ (new Set());
/** Frames not rebuilt for holding what the plugin did not make, with what the panel says. */
const baseHeld = /** @type {Map<number, string>} */ (new Map());
/** Rebuild the base frame the fields show a moment after the last change. Its id is `editingBase`, which a rebuild sets at
 * once: `rowView` still has the old one until the next sync, and a change bound to that was never built. */
function liveBase() {
  if (editingBase === null) return;
  pendingBase = { id: editingBase, sizes: baseSizes, doc: docCount };
  if (baseTimer) clearTimeout(baseTimer);
  baseTimer = setTimeout(() => void flushBase(), 250);
}
/** Build the base frame change waiting now, if any (after whatever is being built). */
function flushBase() {
  if (baseTimer) clearTimeout(baseTimer);
  baseTimer = null;
  const p = pendingBase;
  pendingBase = null;
  if (!p) return Promise.resolve();
  queuedBase.add(p);
  return exclusive(async () => {
    if (p.doc === docCount) await buildBaseNow({ kind: "update", id: p.id, sizes: p.sizes });
  })
    .catch((e) => ui.notify(`Could not update the base frame: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" }))
    .finally(() => queuedBase.delete(p));
}

// --- the frame drawn in the model before it is made -------------------------------------------


/** Draw the planned frame where it will go, and each cabinet where it will stand on it; or
 * nothing when the tool is not active or there is no plan. */
async function showPreview() {
  const tool = previewing;
  if (!tool) return;
  const v = rowView;
  const p = plannedNow;
  const row = ladderRow(v);
  if (!p || (v.kind !== "row" && v.kind !== "base") || !row.length || (v.kind === "row" && v.base)) {
    await tool.setView({ overlay: [], labels: [], status: "Select a cabinet of a row with no base frame (or a base frame) to see its frame here." });
    return;
  }
  const inv0 = invert(row[0].world);
  const bottom = (/** @type {Placed} */ c) => apply(inv0, c.world.translation)[2];
  const floor = v.kind === "base" ? apply(inv0, v.base.world.translation)[2] : Math.min(...row.map(bottom));
  const baseWorld = compose(row[0].world, translation([p.at[0], p.at[1], floor]));
  /** @type {[number, number, number][]} */
  const frame = [];
  for (const b of boxesOf(p.parts)) for (const [a, c] of edgesOf(b)) frame.push(apply(baseWorld, a), apply(baseWorld, c));
  // Each cabinet where it will stand: on the frame, its box its toe kick shorter.
  /** @type {[number, number, number][]} */
  const boxes = [];
  for (const c of row) {
    const h = c.sizes.base === "toekick" ? c.sizes.height - c.sizes.toeKick : c.sizes.height;
    const lift = floor + baseSizes.height - bottom(c);
    const at = compose(translation(applyVector(row[0].world, [0, 0, lift])), c.world);
    for (const [a, b] of edgesOf({ min: [0, 0, 0], max: [c.width, c.depth, h] })) boxes.push(apply(at, a), apply(at, b));
  }
  const labels = p.layout.ladders.map((l) => ({ at: apply(baseWorld, [(l.x0 + l.x1) / 2, p.layout.front, baseSizes.height]), text: `${l.tag}: ${said(l.x1 - l.x0)}, ${l.sleepers.length} sleepers` }));
  await tool.setView({
    overlay: [
      { kind: "segments", points: frame, color: "accent", width: 2 },
      { kind: "segments", points: boxes, color: "preview", dashed: true },
    ],
    labels,
    status: v.kind === "base" ? `${v.base.node.name ?? "The base frame"} as its settings now make it. Change them in Rows and base frames; Esc or another tool to leave.` : `The base frame for ${row.length} ${row.length === 1 ? "cabinet" : "cabinets"}, and where they will stand on it. Click to make it; Esc or another tool to leave.`,
  });
}

await ui.registerTool({
  id: "frame",
  onActivate: async (tool) => {
    previewing = tool;
    await showPreview();
  },
  onDeactivate: async (tool) => {
    previewing = null;
    await tool.setView({ overlay: [], labels: [], status: null });
  },
  onEvent: async (e) => {
    if (e.type !== "click") return;
    const v = rowView;
    if (v.kind === "row" && !v.base && plannedNow) await press(() => buildBase({ kind: "make", sizes: baseSizes }));
  },
});

/**
 * Fill the space left at one end of the selected row, as its panel offers: the end cabinet rebuilt with the change
 * (one undo step; the left end grows left, so the row moves along with it), or, for a new cabinet, the panel's
 * draft width and Where it goes set (nothing is made: Generate does). Offers are read again here, from the model as it is.
 * @param {"left" | "right"} side @param {string} what
 */
async function fillRun(side, what) {
  await flushEdit();
  await exclusive(async () => {
    const snap = await snapshot();
    const v = await rowFocus(snap);
    const now = v.kind === "row" ? await fillFor(snap, v.row) : null;
    const end = now?.ends.find((e) => e.side === side);
    const offer = end?.offers.find((o) => o.id === what);
    if (v.kind !== "row" || !now || !end || !offer) return void (await ui.notify("That no longer fits: the space has changed.", { kind: "warning" }));
    const edge = side === "right" ? v.row[v.row.length - 1] : v.row[0];
    if (offer.id === "new") {
      draft = { ...draft, width: /** @type {number} */ (offer.width) };
      void storage.app.set("sizes", draft);
      place = side;
      keepSetting("place", place);
      lastId = edge.id;
      await storage.document.set(LAST, edge.id);
      await model.select([]);
      await ui.notify(`Where it goes: ${side} of ${edge.name}'s row, the width ${said(/** @type {number} */ (offer.width))}. Generate to add it.`);
      return;
    }
    if (openPath(snap).some((n) => n.id === edge.id)) return void (await ui.notify(`Leave ${edge.name} first (Esc): the change rebuilds it.`, { kind: "warning" }));
    await generateNow("update", /** @type {Sizes} */ (offer.sizes), edge.id, false, { rowShift: offer.shift });
  });
}

/** Butt the selected cabinets into one row: one undo step. @param {number[]} ids */
function lineUpCabinets(ids) {
  return exclusive(() => lineUpNow(ids));
}
/** @param {number[]} ids */
async function lineUpNow(ids) {
  // Where they stand now, not when the button was pressed: one press lines them up once.
  const { list } = await placed(await snapshot());
  const selected = list.filter((c) => ids.includes(c.id));
  if (selected.length < 2) return;
  const moved = lineUp(selected, list);
  if (!moved.size) {
    await ui.notify("They stand in one row already.");
    return;
  }
  const batch = model.batch("Line up cabinets");
  for (const c of selected) {
    const world = moved.get(c.id);
    if (world) batch.transform([{ node: c.id }], moveTo(c, world));
  }
  try {
    await batch.commit();
    await ui.notify(`Lined up ${selected.length} cabinets in one row, backs in line.`);
  } catch (e) {
    await ui.notify(`Could not line them up: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
  }
  await syncOnce();
}

/**
 * Put a row on a base frame (or make its frame again): one batch, one undo step. Each cabinet
 * with a toe kick is rebuilt without it, its box the kick shorter; every cabinet is lifted onto
 * the frame's top; the frame's parts go under them, wrapped into its component.
 * A refit may `drop` other frames of the row: they are deleted in the same batch (a row's ladders made one).
 * @typedef {{ kind: "make", sizes: BaseSizes } | { kind: "refit" | "update", id: number, sizes: BaseSizes, drop?: number[] }} BaseJob
 * @param {BaseJob} job
 */
function buildBase(job) {
  return exclusive(() => buildBaseNow(job));
}

/** "Fit the ladder to the row": the frame made again under its floor part of the row with its own saved settings (the refit
 * job), every cabinet of the row ending on its top. Says how many cabinets it runs under now; a refusal is the refit's own line.
 * @param {PlacedBase} base */
async function fitLadder(base) {
  const made = await buildBase({ kind: "refit", id: base.id, sizes: base.sizes });
  if (made) await ui.notify(`${made.name} now runs under ${made.count} ${made.count === 1 ? "cabinet" : "cabinets"}.`);
}

/** A row on several frames gets one: frame `keep` of them is made again under the whole floor part of the row with its own
 * settings (the refit job), and the others are deleted in the same batch, so one undo step brings them all back.
 * @param {PlacedBase[]} frames the row's frames, as the line names them @param {number} keep */
async function joinLadders(frames, keep) {
  const base = frames[keep];
  const rest = frames.filter((_, k) => k !== keep);
  const made = await buildBase({ kind: "refit", id: base.id, sizes: base.sizes, drop: rest.map((b) => b.id) });
  const gone = rest.map((b) => b.node.name ?? "a base frame");
  if (made) await ui.notify(`${made.name} now runs under ${made.count} ${made.count === 1 ? "cabinet" : "cabinets"}. Removed ${gone.join(", ")}.`);
}

/**
 * A cabinet just generated, not an upper, whose floor part of the row stands on exactly one base frame that does not run
 * under it: that frame is fitted to the row now (the refit job, the frame's own settings). Nothing with no frame or with
 * two (Fit the ladder to the row is offered, or the row says to delete one), and never for an edit of a cabinet. A refusal is
 * the refit's own line; the cabinet stays. Called inside the exclusive section Generate runs in.
 * @param {number} id the new cabinet
 */
async function fitLadderToNew(id) {
  // No base frame kept in the document: nothing to fit, and nothing else is read (as followMove).
  if (!Object.keys(await bases()).length) return;
  const snap = await snapshot();
  const { list } = await placed(snap);
  const floor = floorRow(rowOf(list, id), id);
  const state = ladderState(floor, await placedBases(snap.byId, snap));
  const c = floor.find((x) => x.id === id);
  if (!c || state.frames.length !== 1 || !state.off.some((x) => x.id === id)) return;
  const base = state.frames[0];
  const made = await buildBaseNow({ kind: "refit", id: base.id, sizes: base.sizes });
  if (made) await ui.notify(`${made.name} now runs under ${c.name}.`);
}

/** After Generate made cabinet `id`. A row already on a ladder base has it fitted (`fitLadderToNew`). On a project whose cabinets
 * stand on a ladder base (Project setup), a floor cabinet whose row has none gets one at once, as **Put the row on a ladder base**
 * makes it (docs/ONE-FLOW.md, F4), and the cabinet is selected again so the panel still edits it. An upper never gets one; a project
 * with toe kicks, and a row with a toe kick in it, are left as they were. Inside the exclusive section. @param {number} id @param {string} name */
async function ladderForNew(id, name) {
  const snap = await snapshot();
  if (snap.project?.base !== "frame") return fitLadderToNew(id);
  const v = await rowFocus(snap);
  if (v.kind !== "row" || !v.floor.some((c) => c.id === id)) return;
  // A toe kick in the row was chosen for it: making the ladder would rebuild that cabinet without it, which is the button's to do.
  if (v.base || v.floor.some((c) => c.sizes.base === "toekick")) return fitLadderToNew(id);
  const made = await buildBaseNow({ kind: "make", sizes: ladderFor(baseDraft, snap.project) });
  if (!made) return;
  // The frame was selected as it was made: back to the cabinet (rebuilt without a kick, it has a new id, which `lastId` follows).
  if (lastId != null) await model.select([{ kind: "instance", id: lastId }]);
  await syncOnce();
  await ui.notify(`Made ${name} on ${made.name}. ${name} is selected, so changes now apply to it; New cabinet starts the next one.`);
}

/** @param {BaseJob} job @returns {Promise<{ name: string, count: number } | void>} the frame as it was made; nothing when it was not */
async function buildBaseNow(job) {
  let b = job.sizes;
  // The row and its frame as they are now, not when the change was asked for: a second press
  // finds the frame made, and a change waiting for a frame rebuilt since finds its new id.
  const snap = await snapshot();
  const { list, byId } = await placed(snap);
  /** @type {PlacedBase | null} */
  let old = null;
  /** @type {Placed[]} */
  let row = [];
  if (job.kind === "make") {
    const v = await rowFocus(snap);
    if (v.kind !== "row" || v.base) return;
    row = v.floor;
    if (!row.length) return void (await ui.notify(NO_BASE, { kind: "warning" }));
    b = onRowSheet(b, row);
  } else {
    const all = await placedBases(byId, snap);
    old = all.find((x) => x.id === job.id) ?? null;
    if (!old) return;
    // A frame going in the same step (Make it one ladder) leaves its cabinets to this one.
    const going = job.kind === "refit" ? (job.drop ?? []) : [];
    row = ladderRowOf(old, list, all.filter((x) => !going.includes(x.id)));
  }
  if (!row.length) return;
  /** @param {string} text */
  const refuse = async (text) => {
    await ui.notify(text, { kind: "warning" });
    // The fields go back to what the frame is.
    if (old && editingBase === old.id) {
      baseSizes = old.sizes;
      rowsShown = "";
    }
    await syncOnce();
  };
  // Made in the open context, a frame inside one of ours would go with it at its next rebuild.
  const holder = openPath(snap).find((n) => focusOf(snap, n) || baseOf(snap, n));
  if (holder) return refuse(`Leave ${holder.name ?? holder.label} first (Esc): a base frame cannot be made or changed inside a cabinet or a base frame.`);
  // The row's other frames, to go in the same batch: each still under a cabinet of this row, and holding nothing made by hand.
  /** @type {PlacedBase[]} */
  const dropped = [];
  if (job.kind === "refit" && job.drop?.length) {
    const all = await placedBases(byId, snap);
    for (const d of job.drop) {
      const x = all.find((y) => y.id === d);
      if (!x || x.id === old?.id || !row.some((c) => standsOn(x, c))) return refuse("The row's ladders have changed: select a cabinet of the row again.");
      const extra = await strangersIn(snap, x.kept, x.id, true);
      if (extra.length) return refuse(holdsText(x.node.name ?? "A base frame", extra, "delete that frame yourself"));
      dropped.push(x);
    }
  }
  const p = planBase(row, b, rowCarcass(row), skinOf(row, b), facingOf(b));
  if (p.error) return refuse(p.error);
  const ctxId = snap.context;
  const kicks = row.filter((c) => c.sizes.base === "toekick");
  const nested = kicks.find((c) => c.node.parent !== ctxId);
  if (nested) return refuse(`${nested.name} has a toe kick and is inside a group: open the group, or take it out, to rebuild it without its kick.`);
  for (const c of kicks) {
    if (!rigid(worldOf(byId, c.id))) return refuse(`${c.name} was scaled or mirrored by hand, so it cannot be rebuilt without its toe kick: undo that first.`);
    const extra = await strangersIn(snap, c.kept, c.owner, true);
    if (extra.length) return refuse(holdsText(c.name, extra, "make it with no toe kick yourself"));
  }
  if (old && job.kind === "update") {
    const extra = await strangersIn(snap, old.kept, old.id, true);
    if (extra.length) {
      const text = holdsText(old.node.name ?? "This base frame", extra, "press Fit to the row again to rebuild it anyway");
      baseHeld.set(old.id, text);
      await ui.notify(text, { kind: "warning" });
      await syncOnce();
      return;
    }
  }
  const ctx = await contextFrame();
  const inv0 = invert(row[0].world);
  const bottom = (/** @type {Placed} */ c) => apply(inv0, c.world.translation)[2];
  // The floor, in the first cabinet's axes: under the old frame, else where the cabinets stand.
  const floor = old ? apply(inv0, old.world.translation)[2] : Math.min(...row.map(bottom));
  const baseWorld = compose(row[0].world, translation([p.at[0], p.at[1], floor]));
  const batch = model.batch(old ? "Update base frame" : "Base frame");
  const add = await materialsToAdd();
  /** @type {{ c: Placed, s: Sizes, frame: Frame, ref: import("sawhorse").Ref }[]} */
  const rebuilt = [];
  for (const c of row) {
    const up = applyVector(row[0].world, [0, 0, floor + b.height - bottom(c)]);
    if (c.sizes.base === "toekick") {
      const s = { ...withoutKick(c.sizes), name: c.name };
      // Planned in the cabinet's own units, as an edit of it would be.
      const planned = planCabinet(s, c.metric);
      if (planned.error) return refuse(`${c.name} without its toe kick: ${planned.error}`);
      // Its origin goes from the floor to the frame's top: the box stays put when the frame is its kick tall.
      const frame = compose(invert(ctx), compose(translation(up), c.world));
      const parts = assemblyParts(planned, s);
      const items = addParts(batch, parts, frame, add(sheetsOf(s)));
      hideAgain(batch, c.node.id, snap, items, parts);
      const ref = batch.makeComponent(items, `${s.name} ${f(s.width)} x ${f(s.height)} x ${f(s.depth)}`);
      batch.rename({ node: ref.node }, c.name);
      carryOver(batch, ref, c.node);
      rebuilt.push({ c, s, frame, ref });
    } else if (Math.abs(up[0]) + Math.abs(up[1]) + Math.abs(up[2]) > 1e-9) batch.transform([{ node: c.id }], slide(c.parent, up));
  }
  // A new frame is numbered after the frames in the model, with a name not in use.
  const frames = await placedBases(byId, snap);
  const name = old ? frameName(old.node) : freeName(`Base frame ${frames.length + 1}`, new Set(frames.map(x => frameName(x.node))));
  const frame = compose(invert(ctx), baseWorld);
  const skin = skinOf(row, b);
  const items = addParts(batch, p.parts, frame, add([...(b.stock === "lumber" ? [BASE_LUMBER] : [stockMaterial("carcass", row[0]?.sizes.stock)]), ...(skin ? [skin.of] : [])]));
  const ref = batch.makeComponent(items, `${name} ${f(p.length)}`);
  batch.rename({ node: ref.node }, name);
  if (old) carryOver(batch, ref, old.node);
  // The old frame and the old cabinets go last (as in generate).
  if (old) batch.delete({ node: old.id });
  for (const d of dropped) batch.delete({ node: d.id });
  for (const r of rebuilt) batch.delete({ node: r.c.id });
  // A cabinet rebuilt without its kick gets a component of its own: its copies not in this
  // row keep the old one, and go on as cabinets with the settings it had.
  const rebuiltIds = new Set(rebuilt.map((r) => r.c.id));
  const adopt = rebuilt.flatMap((r) => (r.c.owner === r.c.id && r.c.node.definition != null ? (snap.copies.get(r.c.node.definition) ?? []).filter((x) => !rebuiltIds.has(x)).map((x) => /** @type {[number, Kept]} */ ([x, r.c.kept])) : []));
  const reselect = !!old && (await selectedIn(snap, old.id));
  /** @type {import("sawhorse").BatchResult} */
  let result;
  try {
    result = await batch.commit();
  } catch (e) {
    await ui.notify(`Could not ${old ? "update" : "make"} the base frame: ${e instanceof Error ? e.message : String(e)}`, { kind: "error" });
    if (old && editingBase === old.id) {
      baseSizes = old.sizes;
      rowsShown = "";
    }
    await syncOnce();
    return;
  }
  const id = /** @type {number} */ (result.value(ref.node));
  // A new frame is selected (it says so); a rebuilt one again only if it was selected as it was
  // rebuilt, and nothing else is selected since (at once, as a cabinet).
  if (!old || (reselect && (await model.selection()).every((it) => it.kind === "instance" && it.id === old?.id))) await model.select([{ kind: "instance", id }], { ifEmpty: !!old });
  const kids = childrenOf(await model.nodes());
  const last = await storage.document.get(LAST);
  /** @type {[number, Kept][]} */
  const keepList = [];
  for (const r of rebuilt) {
    const id = /** @type {number} */ (result.value(r.ref.node));
    keepList.push([id, entry(r.s, r.c.metric, r.frame, kids.get(id) ?? [])]);
    retarget(r.c.id, id);
    if (last === r.c.id) await storage.document.set(LAST, id);
    if (lastId === r.c.id) lastId = id;
  }
  for (const [x, was] of adopt) {
    const { p: _p, n: _n, k: _k, ...rest } = was;
    if (kids.has(x)) keepList.push([x, { ...rest, ...stampOf(kids.get(x) ?? []) }]);
  }
  if (keepList.length) await rememberOrWarn(rebuilt.map((r) => r.c.name).join(", ") || "The cabinet", keepList, rebuilt.map((r) => r.c.id));
  try {
    await rememberBase(id, { sizes: b, frame, length: p.length, depth: p.depth, fit: fingerprint(row), ...stampOf(kids.get(id) ?? []) }, [...(old ? [old.id] : []), ...dropped.map((d) => d.id)]);
  } catch (e) {
    await ui.notify(`${name} is made, but its settings could not be kept in the document (${e instanceof Error ? e.message : String(e)}): it will not be edited as a base frame.`, { kind: "warning" });
  }
  for (const d of dropped) {
    baseHeld.delete(d.id);
    if (editingBase === d.id) editingBase = null;
  }
  if (old) {
    baseHeld.delete(old.id);
    // A change typed while this one was built goes to the new frame, and the fields keep it.
    for (const q of [pendingBase, ...queuedBase]) if (q && q.id === old.id) q.id = id;
    if (editingBase === old.id) editingBase = id;
  }
  await syncOnce();
  if (!old) await ui.notify(`Made ${name} under ${row.length} ${row.length === 1 ? "cabinet" : "cabinets"}: ${p.ladders} ${p.ladders === 1 ? "ladder" : "ladders"}, ${p.sleepers} sleepers. It is selected: its cut list is in Rows and base frames, and changes apply to it.`);
  return { name, count: row.length };
}

await plugin.answer("run-offers", async (data) => runOffers(data, { draft, project: await projectNow(), metric: metric() }));
await plugin.answer("make-on-run", (data) => makeOnRun(data));
await plugin.answer("void-offers", async (data) => voidOffers(data, { draft, project: await projectNow(), metric: metric(), say: (m) => said(m).replace(/^~\s*/, "") }));
await plugin.answer("make-void", (data) => makeVoid(data));
await plugin.answer("voids", () => listVoids());
await plugin.answer("laminated", () => saves.read(async () => (await placed()).list.flatMap(c => {
  const out = standOut(c.sizes);
  return out ? [[c.id, ...out]] : [];
})));

await ui.registerCommand({
  id: "generate",
  run: () =>
    press(async () => {
      await flushEdit();
      return generate("new", sizes);
    }),
});
events.on("selectionChanged", () => sync());
events.on("documentChanged", () => sync());
events.on("documentOpened", () => {
  // Ids start over in another document: nothing of this one's is carried into it.
  docCount++;
  proposal = null;
  reviewOpen = false;
  rowKey = "";
  verified.clear();
  pending = null;
  pendingBase = null;
  if (timer) clearTimeout(timer);
  if (baseTimer) clearTimeout(baseTimer);
  timer = baseTimer = null;
  lastId = null;
  editing = null;
  editingKey = null;
  // The cabinet that was selected in the document before is not the next new one: without this the panel kept its settings,
  // its sheets with them, and the first cabinet of a new file was drawn on the last file's sheets.
  kept = why = replace = null;
  sizes = draft;
  shown = "";
  presetId = "";
  editingBase = null;
  baseSizes = baseDraft;
  rowsShown = "";
  baseHeld.clear();
  picks = {};
  // This document's own place, filler and fridge depth (the app's for one that has none).
  return loadPlacing().then(() => sync());
});
// Lengths in the summaries and the rows panel are in the document's units: say them again.
events.on("unitsChanged", () => {
  shown = "";
  rowsShown = "";
  lastSent.clear();
  return sync();
});
/** @param {Snapshot} snap @param {number[]} nodes */
function withChildren(snap, nodes) {
  const all = new Set();
  const stack = [...nodes];
  while (stack.length) {
    const id = /** @type {number} */ (stack.pop());
    if (all.has(id)) continue;
    all.add(id);
    for (const k of snap.kids.get(id) ?? []) stack.push(k);
  }
  return all;
}

/** Only frames supporting a deleted cabinet change. Split at holes, keep separate bases independent.
 * @param {number[]} nodes @param {import("sawhorse").FollowBatch} batch */
async function followDelete(nodes, batch) {
  if (!Object.keys(await bases()).length) return null;
  const snap = await snapshot();
  const gone = withChildren(snap, nodes);
  const { list } = await placed(snap);
  if (!list.some((c) => gone.has(c.id))) return null;
  const frames = await placedBases(snap.byId, snap);
  /** @type {ReturnType<typeof planFollow>["rebuild"]} */
  const rebuild = [];
  for (const { base, rows } of framesAfterDelete(list, frames, gone)) {
    const name = base.node.name ?? base.node.label;
    if (base.node.locked || base.node.parent !== snap.context) throw new Error(`Unlock ${name} and delete from the same group.`);
    const extra = await strangersIn(snap, base.kept, base.id, true);
    if (extra.length) throw new Error(holdsText(name, extra, "separate the frame from the row first"));
    if (!rows.length) batch.delete({ node: base.id });
    for (const row of rows) rebuild.push({ cabs: row, old: { base, world: base.world } });
  }
  return rebuild.length ? rebuildLadders(batch, frames, rebuild, undefined, gone) : null;
}

// A transform the person commits (Move, Rotate ...) carries the base frames under the cabinets it
// moves: they go with them, in the same undo step (the app asks followers before it applies one,
// see docs/PLUGINS.md "Following a transform"). A frame under cabinets that did not move is refit
// to what is left; a cabinet that lands flush with a frame joins it, else it gets a frame of its own.
/** @param {import("sawhorse").TransformMove} move @param {import("sawhorse").FollowBatch} batch the follower adds to it; the app commits it with the transform */
async function followMove(move, batch) {
  // No base frame kept in the document: nothing to follow, and nothing else is read (a document
  // without frames pays one storage read per committed move, not the whole snapshot).
  if (!Object.keys(await bases()).length) return null;
  const snap = await snapshot();
  const bases_ = await placedBases(snap.byId, snap);
  if (!bases_.length) return null;
  const { list: cabs } = await placed(snap);
  // What moves: the nodes the transform names and everything inside them (a cabinet in a moved group moves too).
  const moved = withChildren(snap, move.nodes);
  // The transform is in the moved nodes' parent's axes (the open context's).
  const axes = worldOf(snap.byId, snap.byId.get(move.nodes[0])?.parent);
  const xform = /** @type {Frame} */ (move.transform);
  const plan = planFollow({ cabs, bases: bases_, moved, xform, axes });
  if (plan.refused) throw new Error(plan.refused);
  if (!plan.translate.length && !plan.rebuild.length) return null;
  // A frame can be moved or made again only where the kernel lets a batch work: directly in the open context, unlocked. One
  // in a closed group under a cabinet outside it is refused with the way round, so the cabinet is never carried off alone.
  const reach = (/** @type {PlacedBase} */ f) => {
    if (f.node.locked) return `${f.node.name ?? "A base frame"} is locked: unlock it first, or move the cabinet with it.`;
    if ((f.node.parent ?? null) !== (snap.context ?? null)) return `${f.node.name ?? "A base frame"} is inside ${snap.byId.get(/** @type {number} */ (f.node.parent))?.label ?? "a group"}: open that group and move the cabinet there, or move the group.`;
    return null;
  };
  for (const id of plan.translate) {
    const f = /** @type {PlacedBase} */ (bases_.find((x) => x.id === id));
    const why = reach(f);
    if (why) throw new Error(why);
    batch.transform([{ node: id }], /** @type {import("sawhorse").Transform} */ (followXform(f, xform, axes)));
  }
  for (const r of plan.rebuild) {
    const why = r.old ? reach(r.old.base) : null;
    if (why) throw new Error(why);
  }
  return rebuildLadders(batch, bases_, plan.rebuild);
}

/** Rebuild each affected ladder under the cabinets it supported BEFORE the width change.
 * Keep neighbouring independent frames independent. Never overwrite hand work or a locked frame.
 * @param {Snapshot} snap @param {Placed[]} list @param {number} id @param {Sizes} sizes @param {Frame} frame
 * @param {Map<number, Frame>} moved @param {import("sawhorse").Batch} batch @param {Awaited<ReturnType<typeof materialsToAdd>>} need */
async function resizeFrames(snap, list, id, sizes, frame, moved, batch, need) {
  const bases = await placedBases(snap.byId, snap);
  /** @type {ReturnType<typeof planFollow>["rebuild"]} */
  const rebuild = [];
  const floor = list.filter((c) => heightKind(c.sizes) !== "wall");
  for (const base of bases) {
    const old = floor.filter((c) => standsOn(base, c));
    if (!old.some((c) => c.id === id || moved.has(c.id))) continue;
    const name = base.node.name ?? base.node.label;
    if (base.node.locked || base.node.parent !== snap.context) throw new Error(`Unlock ${name} and edit the cabinet from the same group.`);
    if (old.some((c) => bases.some((b) => b !== base && standsOn(b, c)))) throw new Error("Overlapping base frames. Select the row and join its ladders first.");
    const extra = await strangersIn(snap, base.kept, base.id, true);
    if (extra.length) throw new Error(holdsText(name, extra, "move the added parts out before resizing"));
    const after = old.map((c) => c.id === id
      ? { ...c, width: sizes.width, depth: sizes.depth, height: sizes.height, sizes, ends: trimEnds(sizes), world: compose(c.parent, frame) }
      : { ...c, world: moved.get(c.id) ?? c.world });
    const row = rowOf(after, after[0].id);
    if (row.length !== old.length) throw new Error(`Separate the rows on ${name} before resizing.`);
    rebuild.push({ cabs: row, old: { base, world: base.world } });
  }
  return rebuild.length ? rebuildLadders(batch, bases, rebuild, need) : null;
}

/** Shared by Move and live cabinet edits. Frame parts and the box are committed together.
 * @param {import("sawhorse").FollowBatch} batch @param {PlacedBase[]} bases_
 * @param {ReturnType<typeof planFollow>["rebuild"]} rebuild @param {Awaited<ReturnType<typeof materialsToAdd>>} [add] */
async function rebuildLadders(batch, bases_, rebuild, add, deleted = new Set()) {
  const materials = add ?? await materialsToAdd();
  const ctx = await contextFrame();
  /** @type {{ ref: import("sawhorse").Ref, name: string, frame: Frame, b: BaseSizes, p: ReturnType<typeof planBase>, row: Placed[], was: PlacedBase | null }[]} */
  const made = [];
  const taken = new Set(bases_.map(x => frameName(x.node)));
  const replaced = new Set();
  for (const r of rebuild) {
    const row = /** @type {Placed[]} */ (r.cabs);
    const old = r.old;
    const b = old ? old.base.sizes : onRowSheet(baseDraft, row);
    const p = planBase(row, b, rowCarcass(row), skinOf(row, b), facingOf(b));
    if (p.error) throw new Error(p.error);
    // A refit frame keeps its height above the floor, as an update does. A cabinet's own new frame
    // goes under it, on the floor: a cabinet that stood on a frame keeps its height (its bottom a
    // frame high); one that stood on the floor is lifted onto the frame, as Make does. Never below the floor.
    const inv0 = invert(row[0].world);
    let floor;
    if (old) floor = apply(inv0, old.world.translation)[2];
    else {
      const zc = Math.min(...row.map((c) => c.world.translation[2]));
      const zf = zc - b.height >= -TOUCH ? zc - b.height : 0;
      floor = zf - row[0].world.translation[2];
      for (const c of row) {
        const lift = zf + b.height - c.world.translation[2];
        if (Math.abs(lift) > 1e-9) batch.transform([{ node: c.id }], slide(c.parent, [0, 0, lift]));
      }
    }
    const baseWorld = compose(row[0].world, translation([p.at[0], p.at[1], floor]));
    const frame = compose(invert(ctx), baseWorld);
    const skin = skinOf(row, b);
    const items = addParts(batch, p.parts, frame, materials([...(b.stock === "lumber" ? [BASE_LUMBER] : [stockMaterial("carcass", row[0]?.sizes.stock)]), ...(skin ? [skin.of] : [])]));
    // The first frame a frame is refit to keeps its name; the rest (a split) are numbered after the frames.
    /** @type {string} */
    let name;
    if (old && !made.some((m) => m.was?.id === old.base.id)) name = frameName(old.base.node);
    else name = freeName(`Base frame ${bases_.length + made.length + 1}`, taken);
    taken.add(name);
    const ref = batch.makeComponent(items, `${name} ${f(p.length)}`);
    batch.rename({ node: ref.node }, name);
    if (old) {
      carryOver(batch, ref, old.base.node);
      replaced.add(old.base.id);
    }
    made.push({ ref, name, frame, b, p, row, was: old?.base ?? null });
  }
  for (const id of replaced) if (!deleted.has(id)) batch.delete({ node: id });
  if (!made.length) return null;
  // What the document keeps once the step is applied: each new frame's settings, by its new id.
  return async (/** @type {import("sawhorse").BatchResult} */ result) => {
    const kids = childrenOf(await model.nodes());
    for (const m of made) {
      const id = /** @type {number} */ (result.value(m.ref.node));
      try {
        await rememberBase(id, { sizes: m.b, frame: m.frame, length: m.p.length, depth: m.p.depth, fit: fingerprint(m.row), ...stampOf(kids.get(id) ?? []) }, [...replaced]);
      } catch (e) {
        await ui.notify(`${m.name} is made, but its settings could not be kept in the document (${e instanceof Error ? e.message : String(e)}): it will not be edited as a base frame.`, { kind: "warning" });
      }
    }
    if (!add) await syncOnce();
  };
}
await model.followTransforms(followMove);
await model.followDeletes(followDelete);
await sync();
