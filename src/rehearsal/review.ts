import { FILLER_SCREW } from "../../plugins/cabinet-generator/trimsizes.js";
import { pilotHoles } from "../nesting/jobsheet";
import { pilotKey } from "../nesting/dxf";
import { cabinetStock, installationTrim } from "../nesting/cnc";
import { attachmentIssue, rowIssues } from "../../plugins/cabinet-generator/construction.js";
import { displayParts } from "../../plugins/cabinet-generator/display.js";
import { inventory } from "./construction";
import { stepLines } from "../../plugins/cabinet-generator/voidbox.js";
import { voidFacts } from "../plans/voids";
import { faceFit, isMetric, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { gripParts } from "../../plugins/cabinet-generator/handles.js";
import { heightKind } from "../../plugins/cabinet-generator/project.js";
import { apply, compose, invert, IDENTITY, type Frame } from "../../plugins/cabinet-generator/row.js";
import { fitReport } from "../fit/report";
import type { Placement, V3 } from "../kernel/types";
import { agreesWithPlan, type MeasuredJob } from "./solids";
import { savedMarks } from "../../plugins/cabinet-generator/valueLine.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { assembly, byLabel } from "../plans/assembly";
import { factsOf } from "../plans/facts";
import { frameChecks } from "../plans/frames";
import { matchPieces, nestPieces } from "../plans/nestmatch";
import { buildSteps } from "../plans/steps";
import { lengths } from "../plans/units";
import { installPlan } from "../plans/walls";
import { kindOf } from "../../plugins/room-layout/room.js";
import { asChecked, cabinetsOf, roomCabsOf, voidNodeIds } from "../review/cabinets";
import type { ReviewInput } from "../review/packet";
import { checkBores, localBores } from "./bores";
import { laddersOf } from "./ladders";

export type Step = { group: string; title: string; detail: string[]; ids: number[]; holes?: V3[]; cabinet?: string; cabinetId?: number; tag?: string };
export type Finding = { kind: string; item: string; text: string; tag?: string; cabinetId?: number };
const mm = (x: number) => +(x * 1000).toFixed(2);

// The return on the display mesh is illustrative. A centre behind the box is
// independently testable, even if a particular pull has a different return.
export function pullFit(parts: Part[], s: Sizes) {
  const copies = parts.flatMap((part) => part.copies.map((c) => ({ part, name: c.name, at: c.at })));
  return copies.flatMap(({ part, name, at }) => {
    if (part.name !== "Drawer sub-front" || !name) return [];
    const face = copies.find((c) => c.name === name.replace(/sub-front$/, "front") && c.part.name === "Drawer front");
    if (!face) return [{ name, text: "Check the missing applied face." }];
    if (s.drawerPull !== "goldenwarm") return [];
    const top = face.at[2] - (face.part.offset?.[2] ?? 0) + (face.part.finished ?? face.part.blank)[2];
    const room = top - at[2] - part.blank[2];
    const pilot = s.edgeSetback;
    const covered = pilot != null && room <= pilot + (s.edgeDiameter ?? 0) / 2;
    const contact = parts.some(
      (p) =>
        p.bought &&
        p.name === "Goldenwarm edge pull" &&
        p.copies.some((c) => c.at.every((x, i) => x < at[i] + part.blank[i] - 1e-6 && x + p.blank[i] > at[i] + 1e-6)),
    );
    if (!covered && !contact) return [];
    if (room <= 0) return [{ name, text: "The box reaches the top of the face. Check the drawer design before cutting." }];
    const boxTop = "The box starts " + mm(room) + " mm below the face top.";
    if (pilot != null && room <= pilot)
      return [{ name, text: boxTop + " Pull screw centers are " + mm(pilot) + " mm down. Hold this drawer until the screw heads and rear lip can clear the box." }];
    return [{ name, text: boxTop + " Measure from where the pull rests on the face down to the lowest metal on the back, including the screw head. If it reaches the box, check the design before cutting." }];
  });
}

// Use the saved corner frame, including its rotation, then each angled part's own turn.
export function atPlan(local: Frame, at: V3, turn = IDENTITY.linear) {
  return local.translation.every((v, k) => Math.abs(v - at[k]) <= 1e-5) &&
    local.linear.every((r, j) => r.every((v, k) => Math.abs(v - turn[j][k]) <= 1e-5));
}

type Panel = { name: string; box: boolean; at: V3; thickness: number; bores: ReturnType<typeof localBores> };
export function alignedMounts(box: Panel, face: Panel, depth: number) {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;
  if (!near(box.at[1], face.at[1] + face.thickness)) return false;
  const through = box.bores.filter(b => b.axis === 1 && b.through && near(b.diameter, .00635));
  const pilots = face.bores.filter(b => b.axis === 1 && !b.through && near(b.diameter, .003175) &&
    near(b.depth, depth) && near(b.center[1], face.thickness));
  if (through.length < 2 || through.length !== pilots.length) return false;
  return through.every(b => {
    const matches = pilots.filter(p => [0, 2].every(k => near(b.center[k] + box.at[k], p.center[k] + face.at[k])));
    if (matches.length !== 1) return false;
    pilots.splice(pilots.indexOf(matches[0]), 1);
    return true;
  });
}

export function review(input: ReviewInput, bases: unknown, m: MeasuredJob) {
  const n = input.nesting;
  if (!n) throw Error("Nest the whole job first.");
  const findings: Finding[] = [];
  const checkInventory = inventory(input);
  function note(kind: string, item: string, text: string, tag?: string, cabinetId?: number) {
    findings.push({ kind, item, text, tag, cabinetId });
  }
  const f = factsOf(input),
    L = lengths(input),
    plan = installPlan(input, f);
  const { made } = cabinetsOf(input.nodes, input.definitions, input.cabinetStore, isMetric(input.units));
  const frames = frameChecks(input, f, plan, L);
  const supports = new Map(
    frames.map((frame) => [
      frame.id,
      frame.under.flatMap((u) => {
        const c = made.find((a) => a.id === u.fact?.id);
        return c?.sizes ? [asChecked({ ...c, sizes: c.sizes })] : [];
      }),
    ]),
  );
  const ladders = laddersOf(input, bases, supports, m);
  const ladderChecks = [...ladders.errors];
  const bearing = frames.filter(frame => frame.warning || !frame.under.length).map(frame => frame.label);
  for (const frame of frames) {
    if (frame.warning || !frame.under.length) ladders.errors.push(frame.label + " · " + (frame.warning ?? "Check which cabinets stand on this frame."));
  }
  for (const e of ladders.errors) note("Ladder", "Check frame", e);
  const steps: Step[] = [
    { group: "Room", title: "Empty room", detail: ["Confirm openings, services and finished floor level."], ids: f.group == null ? [] : [f.group] },
  ];
  for (const frame of frames)
    steps.push({
      group: "Ladders",
      title: frame.label,
      ids: [frame.id],
      detail: [frame.heading, frame.warning ?? "Check both diagonals, level and bearing under each cabinet side."],
    });
  const { room, rows, cabinets } = f.packet.fitCheck;
  for (const r of room ?? []) if (r.tone !== "info") note("Room", r.tone, r.text);
  for (const r of rows) note("Row", r.cabinets.join(", "), r.text);
  for (const r of cabinets) note("Trim", r.cabinet, r.text);
  for (const text of f.packet.notes) note("Review", "Model", text);
  if (n.unplaced.length) note("Layout", "Missing stock", n.unplaced.length + " unplaced entries. Resolve them and nest again.");
  for (const item of m.skipped) note("Layout", item, "Unmeasured cuts. Inspect the original solid.");
  for (const item of m.flipped) note("Layout", item, "Cuts on both faces. Check the second setup.");
  const { byOwner, orphans } = nestPieces(input);
  const stock = new Map(n.pieces.flatMap((s) => s.placements.map((p) => [p, s] as const)));
  // A through bore on the solid can become a blind start when the sheet's
  // hole bit is short. Check the same depth conversion the writer uses.
  if (input.shop) for (const piece of n.pieces) {
    if (piece.saw || piece.kind !== "sheet") continue;
    const { depth } = pilotHoles(piece, m, input.shop);
    if (!depth.size) continue;
    for (const p of piece.placements) {
      const f = m.features.get(p.tag);
      if (!f) continue;
      const short = new Set([...f.drills, ...f.flip.drills].filter(h => h.through).map(h => pilotKey(h.diameter)));
      for (const dia of short) {
        const d = depth.get(dia);
        if (d) note("Drilling", p.name, `The ${dia} mm through hole would stop at ${+(d * 1000).toFixed(3)} mm. Choose a verified bit with enough flute reach.`, p.tag);
      }
    }
  }
  for (const group of input.nodes.filter(a => installationTrim(a.name ?? a.label))) {
    if (n.visible_only && !group.visible && !byOwner.has(group.id)) continue;
    for (const child of input.nodes.filter(a => a.parent === group.id)) {
      const tag = byOwner.get(group.id)?.find(({p}) => "node" in p.item && p.item.node === child.id)?.p.tag;
      note("Attachment", child.name ?? child.label, "Link this installation part to its support and provide CNC registration and mounting work.", tag, group.id);
    }
  }
  const { sheetSize: bed, trim, overflow } = n.settings;
  function checkRoute(p: Placement) {
    const sheet = stock.get(p);
    if (sheet?.kind === "board") note("Inventory", p.name, "Put this cabinet part on CNC sheet stock.", p.tag);
    if (sheet?.saw && (!bed || !overflow ||
        (p.size[2] <= Math.max(bed.width, bed.length) - 2 * trim &&
         p.size[1] <= Math.min(bed.width, bed.length) - 2 * trim)))
      note("Inventory", p.name, "Use the CNC for this part or verify why it cannot fit the bed.", p.tag);
  }
  const seen = new Set<string>();
  for (const [p, s] of stock) {
    if (seen.has(p.tag) || p.not_solid || p.strip)
      note("Layout", p.name + " #" + p.tag, "Check duplicate tag, solid or glue-up.");
    // The CNC thickness check has the stock repair action.
    if (Math.abs(p.size[0] - s.thickness) > 1e-5) note("Stock", p.name + " #" + p.tag, "Check stock thickness.");
    seen.add(p.tag);
  }
  const matched = new Set(ladders.sticks.flatMap((s) => s.cuts.map((c) => c.tag)));
  let holes = 0,
    joints = 0;
  const kinds = new Map(roomCabsOf(input.nodes, input.definitions, f.group, made, voidNodeIds(input.voidStore, input.nodes)).map((c) => [c.id, kindOf(c)]));
  const roots = input.nodes.filter((a) => a.parent == null && a.id !== f.group && !ladders.ids.includes(a.id) && !made.some((b) => b.id === a.id));
  const counters = roots.filter((a) => /counter|worktop/i.test(a.label));
  const counter: Step = {
    group: "Counters",
    ids: counters.map((a) => a.id),
    title: "Countertops",
    detail: [counters.map((c) => c.label).join(", ") || "Check the model for countertop surfaces and confirm support, templates and cutouts."],
  };
  steps.push(counter);
  for (const fact of [...f.facts].sort(byLabel)) {
    let plan = fact.plan;
    const { id, title, sizes: s } = fact,
      cab = made.find((a) => a.id === id);
    if (n.visible_only && !cab?.node.visible && !byOwner.has(id)) continue;
    if (!plan || plan.error || !s || !cab) {
      note("Fit", title, plan?.error || "Restore cabinet settings and rebuild.");
      continue;
    }
    const forCabinet = (kind: string, text: string) => note(kind, title, text, undefined, id);
    const children = input.nodes.filter((c) => c.parent === id);
    const valueLine = s.layout === "trash" && s.trashUnit === "rv-4vlwcsc";
    let marked = s.valueLineMarks === "saved" || s.valueLineMarks === "checked";
    if (valueLine && !s.valueLineMarks) {
      const state = savedMarks(
        s,
        fact.metric,
        cab.world,
        children.flatMap((c) => m.solids.get(c.id) ?? []),
      );
      if (state === "saved") {
        const candidate = planCabinet({ ...s, valueLineMarks: state }, fact.metric);
        if (!candidate.error) {
          plan = candidate;
          marked = true;
        }
      }
    }
    const fit = fitReport(title, plan, s);
    joints += fit.joints;
    for (const row of fit.rows) if (row.level === "error" || row.id === "unrecognised") forCabinet("Fit", row.text);
    if (valueLine && marked && s.valueLineMarks !== "checked")
      forCabinet("Drilling", "The floor and door have starter marks. If only the front strap matches, hold both sheets. To skip the marks, turn Kit marks off on a copy and rebuild.");
    if (valueLine && s.valueLineMarks !== "checked")
      forCabinet("Hardware", "Match the complete Rev-A-Shelf kit number on the carton or order. The base and slide stamps alone do not confirm the kit.");
    const a = assembly(fact),
      build = buildSteps(a, L);
    if (build.error) forCabinet("Fit", build.error);
    if (!s.hardware) forCabinet("Hardware", "Hardware drilling off. Enable the required CNC attachment patterns.");
    const checks = pullFit([...plan.parts, ...gripParts(plan.grips ?? [])], s);
    const group = (kinds.get(id) ?? heightKind(s)) === "wall" ? "Uppers" : "Bases";
    const add = (step: Omit<Step, "group" | "cabinet">) => steps.push({ ...step, group, cabinet: title, cabinetId: id });
    const parts = plan.parts.filter((p) => !p.bought);
    const blanks = byOwner.get(id) ?? [];
    const { copies } = matchPieces(parts, blanks);
    for (const why of checkInventory(id, parts, displayParts(plan, s), blanks.map(q => q.p))) forCabinet("Inventory", why);
    for (const why of rowIssues(plan.rows)) forCabinet("Attachment", why);
    const panels: Panel[] = [];
    const strips = parts.filter(p => p.name === "Runner strip").flatMap(p =>
      p.copies.map(c => ({ at: c.at, size: p.blank, name: c.name ?? p.name })));
    const shelves = parts.filter(p => p.name === "Shelf").flatMap(p =>
      p.copies.map(c => ({ at: c.at, size: p.blank, name: c.name ?? p.name })));
    const placed: { name: string; id: number; holes: V3[]; label: string; tag: string }[] = [];
    parts.forEach((p, i) =>
      p.copies.forEach((c, j) => {
        const name = c.name ?? p.name;
        const [q, ...rest] = copies[i][j];
        const node = q && "node" in q.p.item ? q.p.item.node : null;
        const child = children.find((n) => n.id === node);
        const item = title + " · " + name + (q ? " #" + q.p.tag : "");
        if (!q || rest.length || !child || q.copy !== name || matched.has(q.p.tag)) {
          note("Layout", item, "Match one nested blank to this copy by name and size.");
          return;
        }
        const forPart = (kind: string, text: string) => note(kind, item, text, q.p.tag, id);
        checkRoute(q.p);
        const issue = attachmentIssue(p.name, s);
        if (issue) forPart("Attachment", issue);
        const fitCheck = checks.find((c) => c.name === name);
        if (fitCheck) forPart("Pull clearance", fitCheck.text);
        // A node's transform takes its definition to the model, never to its parent (crates/kernel/src/nodes.rs): a part of a
        // cabinet moved with the Move tool already holds the move. The cabinet's transform on top would add it twice and
        // report every part of a moved cabinet as out of place and cut wrong.
        const local = compose(invert(cab.world), child.xform);
        if (
          c.turn ||
          local.translation.some((v, k) => Math.abs(v - c.at[k]) > 1e-5) ||
          local.linear.some((r, j) => r.some((v, k) => Math.abs(v - (j === k ? 1 : 0)) > 1e-5))
        )
          forPart("Fit", "Check part orientation or changed location against its cabinet.");
        if (!agreesWithPlan(p.mesh, child.xform, m.solids.get(child.id)))
          forPart("Joinery", "Saved solid differs from the plan or could not be measured. Check grooves, pockets, holes and outlines before cutting.");
        matched.add(q.p.tag);
        const axes = m.axes?.get(q.p.tag);
        const bores = axes ? localBores(p.blank, cab.world, axes, m.features.get(q.p.tag)) : [];
        if (!axes) forPart("Drilling", "Could not read blank orientation.");
        for (const why of checkBores(p, bores, s)) forPart("Drilling", why);
        // In the installed frame a through bore exits under the strip. Even
        // the centre is covered, independent of the fastener head diameter.
        if (p.name === "Left side" || p.name === "Right side") {
          const left = p.name === "Left side";
          const inside = c.at[0] + (left ? p.blank[0] : 0);
          // A shelf can overlap the screw axis but stand a little clear
          // of the side. Report the actual gap without assuming head height.
          const filler = left ? s.endLeft : s.endRight;
          if (s.fillerHoles && (filler === "filler" || filler === "scribe")) for (const shelf of shelves) {
            const gap = left ? shelf.at[0] - inside : inside - shelf.at[0] - shelf.size[0];
            if (bores.some(b => b.through && b.axis === 0 && Math.abs(b.diameter * 1000 - FILLER_SCREW.dia) < 1e-5 &&
                [1, 2].every(k => {
                  const x = c.at[k] + b.center[k] - shelf.at[k];
                  return x >= 0 && x <= shelf.size[k];
                }))) forPart("Attachment", `${shelf.name} overlaps the filler screw axis. Verify head clearance at a ${+(gap * 1000).toFixed(3)} mm gap.`);
          }
          for (const strip of strips) {
            if (Math.abs(inside - strip.at[0] - (left ? 0 : strip.size[0])) > 1e-6) continue;
            if (bores.some(b => b.through && b.axis === 0 && [1, 2].every(k => {
              const x = c.at[k] + b.center[k] - strip.at[k];
              return x >= 0 && x <= strip.size[k];
            }))) forPart("Attachment", `${strip.name} covers a side screw location. Resolve head clearance before cutting.`);
          }
        }
        if (stock.get(q.p)?.saw && bores.length) forPart("Saw", "Oversize part. Verify the bed limit and the bore locations on the saw work list.");
        if (p.name === "Drawer sub-front" || p.name === "Drawer front")
          panels.push({ name, box: p.name === "Drawer sub-front", at: c.at, thickness: p.blank[1], bores });
        holes += bores.length;
        placed.push({
          name,
          id: child.id,
          tag: q.p.tag,
          label: q.sheet + " #" + q.p.tag,
          holes: bores.map((b) => apply(cab.world, b.center.map((x, k) => x + c.at[k]) as V3)),
        });
      }),
    );
    const mounting = s.faceMount && faceFit(s);
    for (const box of panels.filter(p => p.box)) {
      const faces = panels.filter(p => !p.box && p.name === box.name.replace(/sub-front$/, "front"));
      if (mounting && faces.length === 1 && alignedMounts(box, faces[0], mounting.depth)) continue;
      const through = box.bores.filter(b => b.axis === 1 && b.through).length;
      const part = placed.find(p => p.name === box.name)!;
      note("Face mounting", title + " · " + box.name + " #" + part.tag,
        through ? "Check the " + through + " through holes against the mounting pattern."
          : "No through holes in box front. Turn on Match drawer faces and rebuild.",
        part.tag, id);
    }
    const remaining = new Set(placed);
    for (const step of build.steps) {
      const names = new Set([...step.added, ...(step.each ?? []).flat()].map((p) => p.name));
      const next = [...remaining].filter((p) => names.has(p.name));
      for (const p of next) {
        remaining.delete(p);
        add({ title: p.name + " · " + p.label, detail: [step.title, ...step.text], ids: [p.id], holes: p.holes, tag: p.tag });
      }
      if (!next.length) add({ title: step.title, detail: step.text, ids: [] });
    }
    for (const p of remaining) {
      note("Order", title + " · " + p.name, "Provide an installation step for this part.", p.tag, id);
      add({ title: p.name + " · " + p.label, detail: ["Check installation order by hand."], ids: [p.id], holes: p.holes, tag: p.tag });
    }
    add({
      title: "Hardware and fittings",
      ids: [id],
      holes: placed.flatMap((p) => p.holes),
      detail: [...(valueLine && s.valueLineMarks === "checked" ? ["Kit fit checked · 8 starter marks. Use only the matching full kit."] : []), ...a.hardware.map((h) => h.qty + " " + h.unit + " · " + h.item + (h.sku ? " · " + h.sku : "")), ...a.hand.map((h) => h.about + " · " + h.text)],
    });
  }
  const corners = voidFacts(input);
  for (const v of corners) {
    const root = input.nodes.find(n => n.id === v.id)!;
    if (n.visible_only && !root.visible && !byOwner.has(v.id)) continue;
    const world = compose(root.xform, v.plan.frame);
    const parts = v.parts.filter(p => !p.bought);
    const blanks = byOwner.get(v.id) ?? [];
    for (const why of checkInventory(v.id, parts, v.plan.shown, blanks.map(q => q.p))) note("Inventory", v.name, why, undefined, v.id);
    const { copies } = matchPieces(parts, blanks);
    const labels = new Map<string, string>();
    const points: V3[] = [];
    parts.forEach((p, i) => p.copies.forEach((c, j) => {
      const name = c.name ?? p.name;
      const [q, ...extra] = copies[i][j];
      const node = q && "node" in q.p.item ? q.p.item.node : null;
      const child = input.nodes.find(n => n.parent === v.id && n.id === node);
      const item = v.name + " · " + name;
      if (!child || !q || extra.length || q.copy !== name || matched.has(q.p.tag)) {
        note("Layout", item, "Match one nested blank to this corner part by name and size.", q?.p.tag, v.id);
        return;
      }
      const tag = q.p.tag;
      checkRoute(q.p);
      const issue = attachmentIssue(p.name, v.plan.sizes);
      if (issue) note("Attachment", item, issue, tag, v.id);
      const axes = m.axes?.get(tag);
      const features = m.features.get(tag);
      // A measured, plain rectangular blank has axes but no feature entry.
      if (!axes || !atPlan(compose(invert(world), child.xform), c.at, c.turn) ||
          !agreesWithPlan(p.mesh, child.xform, m.solids.get(child.id))) {
        note("Fit", item, "Check the corner part's location, orientation, shape and drilling against its plan.", tag, v.id);
        return;
      }
      const bores = localBores(p.blank, child.xform, axes, features);
      for (const why of checkBores(p, bores, v.plan.sizes)) note("Drilling", item, why, tag, v.id);
      if (stock.get(q.p)?.saw && bores.length) note("Saw", item, "Oversize part. Verify the bed limit and the bore locations on the saw work list.", tag, v.id);
      points.push(...bores.map(b => apply(child.xform, b.center)));
      holes += bores.length;
      matched.add(tag);
      labels.set(name, q.sheet + " #" + tag);
    }));
    const lines = stepLines(v.plan.steps, v.plan.info, m => L.len(m) + " " + L.short, name => labels.get(name) ?? "");
    steps.push({ group: v.plan.hung === undefined ? "Bases" : "Uppers", title: v.name, cabinet: v.name, cabinetId: v.id,
      ids: [v.id], holes: points, detail: [v.goes, ...lines].filter(Boolean) });
  }
  const unverified = [...orphans, ...[...byOwner.values()].flat()].filter(q => !matched.has(q.p.tag));
  if (cabinetStock(unverified.map(q => q.p.name)))
    note("Inventory", "Unmatched cabinet parts", "Restore the cabinet settings and rebuild before cutting.");
  for (const q of unverified)
    note("Manual fit", q.sheet + " #" + q.p.tag + " · " + q.p.name, "Check this piece against the model. No verified assembly match.", q.p.tag);
  const other = roots.filter((n) => !counters.includes(n) && !corners.some(v => v.id === n.id));
  if (other.length) steps.push({ group: "Other", ids: other.map((a) => a.id), title: "Trim and references", detail: other.map((a) => a.label) });
  const order = ["Room", "Ladders", "Bases", "Counters", "Uppers", "Other"];
  steps.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  return { steps, findings, ladders, ladderChecks, bearing, holes, joints, matched: matched.size, total: stock.size };
}
