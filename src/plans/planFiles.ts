// The plans, made from the same input as the review file: Plans/Install plan.pdf (one page per
// wall, an elevation to scale with its dimensions and table), Plans/Assembly sheets.pdf (first the hardware
// guide, a page for each kind of hardware the cabinets take; then one page per cabinet: its front view, parts,
// hardware and the planner's own rows to do by hand, then its steps, a picture each, naming the guide's pages)
// and Plans/Parts checklist.pdf (every piece to tick off, in the order to assemble).
// Pure and read only: nothing here changes a cabinet or touches the model.
import type { ReviewInput } from "../review/packet";
import { assembly, byLabel } from "./assembly";
import { assemblyPages } from "./assemblyPages";
import type { LogSheet } from "../progress/record";
import { buildChecklist } from "./checklist";
import { frameChecks } from "./frames";
import { guidesFor } from "./hardwareGuide";
import { hardwarePages } from "./hardwarePages";
import type { GuideRefs } from "./steps";
import { matchPieces, nestPieces } from "./nestmatch";
import { factsOf } from "./facts";
import { installPages } from "./installPages";
import { footers, framed, TOP } from "./pageframe";
import { pagesToPdf } from "./pdf";
import { MARGIN, text, type Page } from "./shapes";
import { lengths } from "./units";
import { installPlan } from "./walls";
import { voidFacts, voidPages } from "./voids";

export { recordedSheets } from "./recordedSheets";

export const INSTALL_NAME = "Install plan.pdf";
export const ASSEMBLY_NAME = "Assembly sheets.pdf";
export const CHECKLIST_NAME = "Parts checklist.pdf";

export interface PlanPages {
  install: Page[];
  assembly: Page[];
  checklist: Page[];
  warning: string | null;
}

/** The pages of both documents, before they are written (the numbers can be read from these). */
export function planPages(input: ReviewInput, sheets?: ReadonlyMap<string, string>, recorded?: readonly LogSheet[]): PlanPages {
  const f = factsOf(input);
  const L = lengths(input);
  const plan = installPlan(input, f);
  const where = new Map<number, string>();
  for (const w of plan.walls) for (const c of w.cabinets) where.set(c.fact.id, `run ${c.run}, ${w.title}`);
  // The base frames: each header names its cabinets, and a stale frame is said on the install plan and the checklist.
  const frames = frameChecks(input, f, plan, L);
  const install = installPages(plan, input.title, input.now, L, frames);
  const placed = nestPieces(input).byOwner;
  const cabinets = [...f.facts].sort(byLabel).map((fact) => ({ fact, a: assembly(fact) }));
  // The hardware guide first, so its page numbers are known to every cabinet's steps.
  const guide = hardwarePages(guidesFor(cabinets.map((c) => c.a), L), input.title, input.now);
  const refs: GuideRefs = Object.fromEntries([...guide.first].map(([id, i]) => [id, `Hardware guide, page ${i + 1}`]));
  const assemblies = [
    ...guide.pages,
    ...cabinets.flatMap(({ fact, a }) => {
      const pieces = input.nesting ? matchPieces(a.parts, placed.get(fact.id) ?? []).copies : undefined;
      return assemblyPages(a, where.get(fact.id) ?? "on no run", input.title, input.now, L, pieces, refs);
    }),
  ];
  // The void fillers after the cabinets, each with its view from above and its build order.
  for (const v of voidFacts(input)) assemblies.push(...voidPages(v, input.title, input.now, L, input.nesting ? matchPieces(v.parts, placed.get(v.id) ?? []).copies : undefined));
  // A document with no cabinet still gets a page that says so (a PDF has at least one page).
  if (!assemblies.length) {
    const p = framed(input.title, "No cabinets", "Assembly sheets.", input.now);
    p.shapes.push(text(MARGIN, TOP + 14, "There are no cabinets of the Cabinet generator in this document, so there is no sheet to make.", { size: 10 }));
    assemblies.push(p);
  }
  const { pages: checklist, warning } = buildChecklist(input, f, plan, frames, sheets, recorded);
  footers(install, L, warning);
  footers(assemblies, L, warning);
  footers(checklist, L);
  return { install, assembly: assemblies, checklist, warning };
}

/** The three PDFs, named and kinded for `saveJob` (src/io/jobFolder.ts): they go in "Plans". */
export function planFiles(input: ReviewInput, sheets?: ReadonlyMap<string, string>): { kind: "plan"; name: string; bytes: Uint8Array }[] {
  return buildPlans(input, sheets).files;
}

export function buildPlans(input: ReviewInput, sheets?: ReadonlyMap<string, string>, recorded?: readonly LogSheet[]) {
  const p = planPages(input, sheets, recorded);
  const files: { kind: "plan"; name: string; bytes: Uint8Array }[] = [
    { kind: "plan", name: INSTALL_NAME, bytes: pagesToPdf(`${input.title} install plan`, p.install) },
    { kind: "plan", name: ASSEMBLY_NAME, bytes: pagesToPdf(`${input.title} assembly sheets`, p.assembly) },
    { kind: "plan", name: CHECKLIST_NAME, bytes: pagesToPdf(`${input.title} parts checklist`, p.checklist) },
  ];
  return { files, warning: p.warning };
}
