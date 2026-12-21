import { isMetric, type Part, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { gripParts } from "../../plugins/cabinet-generator/handles.js";
import { heightKind } from "../../plugins/cabinet-generator/project.js";
import { apply, compose, invert } from "../../plugins/cabinet-generator/row.js";
import { fitReport } from "../fit/report";
import type { V3 } from "../kernel/types";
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

export function review(input: ReviewInput, bases: unknown, m: MeasuredJob) {
  const n = input.nesting;
  if (!n || n.visible_only) throw Error("Nest the whole job first.");
  const findings: Finding[] = [];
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
  const seen = new Set<string>();
  for (const [p, s] of stock) {
    if (seen.has(p.tag) || p.not_solid || p.strip || Math.abs(p.size[0] - s.thickness) > 1e-5)
      note("Layout", p.name + " #" + p.tag, "Check duplicate tag, solid, glue-up or stock thickness.");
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
    if (valueLine && marked)
      forCabinet("Drilling", "The floor and door have starter marks. If only the front strap matches, hold both sheets. To skip the marks, turn Kit marks off on a copy and rebuild.");
    if (valueLine)
      forCabinet("Hardware", "Match the complete Rev-A-Shelf kit number on the carton or order. The base and slide stamps alone do not confirm the kit.");
    const a = assembly(fact),
      build = buildSteps(a, L);
    if (build.error) forCabinet("Fit", build.error);
    if (!s.hardware) forCabinet("Hardware", "Hardware drilling off. Check every template before assembly.");
    const checks = pullFit([...plan.parts, ...gripParts(plan.grips ?? [])], s);
    const group = (kinds.get(id) ?? heightKind(s)) === "wall" ? "Uppers" : "Bases";
    const add = (step: Omit<Step, "group" | "cabinet">) => steps.push({ ...step, group, cabinet: title, cabinetId: id });
    const parts = plan.parts.filter((p) => !p.bought);
    const { copies } = matchPieces(parts, byOwner.get(id) ?? []);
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
        if (stock.get(q.p)?.saw && bores.length) forPart("Drilling", "Saw part. Transfer the bores by hand.");
        if (p.name === "Drawer sub-front") {
          const through = bores.filter((b) => b.axis === 1 && b.through).length;
          forPart(
            "Face mounting",
            through
              ? "Check the " + through + " through holes against the mounting pattern."
              : "No through holes in box front. After assembly, align the finished face and mark the mounting holes from inside the drawer.",
          );
        }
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
      note("Order", title + " · " + p.name, "Verify the installation order by hand.", p.tag, id);
      add({ title: p.name + " · " + p.label, detail: ["Check installation order by hand."], ids: [p.id], holes: p.holes, tag: p.tag });
    }
    add({
      title: "Hardware and fittings",
      ids: [id],
      holes: placed.flatMap((p) => p.holes),
      detail: [...a.hardware.map((h) => h.qty + " " + h.unit + " · " + h.item + (h.sku ? " · " + h.sku : "")), ...a.hand.map((h) => h.about + " · " + h.text)],
    });
  }
  for (const q of [...orphans, ...[...byOwner.values()].flat()])
    if (!matched.has(q.p.tag))
      note("Manual fit", q.sheet + " #" + q.p.tag + " · " + q.p.name, "Check this piece against the model. No verified assembly match.", q.p.tag);
  const other = roots.filter((n) => !counters.includes(n));
  if (other.length) steps.push({ group: "Other", ids: other.map((a) => a.id), title: "Trim and references", detail: other.map((a) => a.label) });
  const order = ["Room", "Ladders", "Bases", "Counters", "Uppers", "Other"];
  steps.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  return { steps, findings, ladders, holes, joints, matched: matched.size, total: stock.size };
}
