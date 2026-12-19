// Every sheet the app offers is cut (the owner, 2026-12-16: "there shouldn't be a world where a stock item can't be cut").
// Each starting cabinet, in a new file, on each set of sheets, with the router and the spindle, through every check the
// "Carbide Create files" button makes, to a .c2d for every sheet. Where a check refuses, its own button must put it right: the
// buttons pressed are part of what is tested, so a refusal with no way on fails here and not in the shop.
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, normalize, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { PAN } from "../../plugins/cabinet-generator/panbase.js";
import { SPECIAL_UPPERS } from "../../plugins/cabinet-generator/specialuppers.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { waysOut } from "../../plugins/cabinet-generator/waysout.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import { START_OPTIONS } from "../c2d/options";
import { newFileOp } from "../cam/newFile";
import { applyToShop, cabinetDraft, orderedRunner, setupProblem, shopSetup, switchHead, type Head, type ProjectSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop, type Shop } from "../cam/store";
import type { DocState, FaceInfo, KernelOp, Nesting, Placement, V3 } from "../kernel/types";
import { planBits } from "./bitPlan";
import { sheetC2d } from "./c2dJob";
import { newDoc } from "./cabinetNest.testkit";
import { cutProblems, nestProblems, routerShare, routerSheetProblems, type NestProblem } from "./cnc";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import { measureNest } from "./measure";
import { patchSettings } from "./settingsQueue";
import { renestPatch } from "./spacingFix";
import { lastCheck, leadProblems } from "./sheetGate";
import { edgeUses } from "./tabEdges";
import { cncDxfOptions } from "./tool-layers";
import { bitFixes, cncToolProblems, stoppedBits, withBit } from "./tool-preflight";

const IN = 0.0254;
const CABINETS = [...PRESETS, PAN, ...SPECIAL_UPPERS].map((x) => x.id);
const HEADS: Head[] = ["router", "spindle"];
const sheets = (carcass: number, box: number, back: number) => ({ thickness: { carcass: carcass * IN, box: box * IN, back: back * IN } });
const setupFor = (head: Head, to: Partial<ProjectSetup> = {}): ProjectSetup => ({ ...switchHead(shopSetup(), head), ...to });

interface Cut {
  /** The buttons pressed on the way, in order. */
  pressed: string[];
  /** What is still refused, with no button for it. Empty: every sheet has its file. */
  left: string[];
  files: number;
}

/** What "Generate" and then "Carbide Create files" do, every button a refusal offers pressed. `kept`: Project setup as it was applied, or null. */
async function cut(id: string, metric: boolean, kept: ProjectSetup | null, start: Shop): Promise<Cut> {
  const pressed: string[] = [];
  const d = await newDoc();
  const nest = () => JSON.parse(d.nest("{}")) as Nesting;
  let shop = start;
  d.apply_op(JSON.stringify(newFileOp(nest().library, kept, shop, metric)));

  const draft = kept ? { ...cabinetDraft(kept, shop.tools), ...orderedRunner(null, metric) } : {};
  let s = normalize({ ...applyPreset(normalize({ ...defaults(metric), ...draft }, metric), id, metric) }, metric) as Sizes;
  let p = planCabinet(s, metric);
  if (p.error) {
    const way = waysOut(s, metric, (m) => `${m}`)[0];
    if (!way) return { pressed, left: [p.error], files: 0 };
    pressed.push(way.label);
    s = way.sizes;
    p = planCabinet(s, metric);
    if (p.error) return { pressed, left: [p.error], files: 0 };
  }
  d.apply_named_batch(JSON.stringify({ name: "Generate cabinet", ops: [importOp(p.parts, [0, 0, 0], s.name, s.name, Object.values(MATERIALS))] }));
  const st = JSON.parse(d.state_json()) as DocState;

  for (let press = 0; ; press++) {
    const all = nest();
    const n = routerShare(all);
    const bit = profileBit(shop);
    const m = await measureNest(
      {
        faces: async (o: number) => JSON.parse(d.faces_json(o)) as FaceInfo[],
        outline: async (_k: string, o: number, i: number) => JSON.parse(d.outline("face", o, i)) as V3[][],
        cutList: async (o: unknown) => JSON.parse(d.cut_list(JSON.stringify(o))),
      },
      st.graph.objects,
      n,
    );
    const bits = planBits({ n, measured: m, shop, units: "sixteenth", through: START_OPTIONS.through, tabs: true })?.bits ?? null;
    const problems: NestProblem[] = [
      ...leadProblems(all, "sixteenth", bit),
      ...nestProblems(all, "sixteenth", (u) => `${u.name}: ${u.reason}`),
      ...routerSheetProblems(all, "sixteenth"),
      ...cutProblems(n, m, "sixteenth"),
      ...cncToolProblems(n, m, shop, "sixteenth", { profiles: true, bits }),
    ];
    if (problems.length) {
      const fix = bitFixes(problems)[0];
      if (press < 4 && bit && problems.some((x) => x.kind === "spacing")) {
        pressed.push("Re-nest for my bit");
        const { settings } = nest().library;
        d.apply_op(JSON.stringify({ op: "set_nest_settings", settings: patchSettings(settings, renestPatch(bit.diameter, metric, settings.trim)) } as KernelOp));
        continue;
      }
      if (press < 4 && fix) {
        pressed.push(`Use ${fix.names}`);
        shop = fix.set.reduce((x, f) => withBit(x, f.kind, f.id), shop);
        continue;
      }
      return { pressed, left: problems.map((x) => `${x.kind}: ${x.name} ${x.text}`), files: 0 };
    }
    const js = jobSheets(all, m, shop, "sixteenth", "K", () => "C", undefined, bits);
    const dxf = n.pieces.map((_, i) => nestingDxf(n, "lwpolyline", m.features, { piece: i, overcut: true, ...cncDxfOptions(js[i]) }));
    const left = lastCheck(n, dxf.map((text, index) => ({ index, text })), bit!).map((x) => `${x.kind}: ${x.text}`);
    const edges = (q: Placement) => edgeUses(q.name, m.axes?.get(q.tag), IDENTITY);
    let files = 0;
    n.pieces.forEach((pc, i) => {
      const r = sheetC2d({ n, index: i, sheet: js[i], dxf: dxf[i], shop, edges, options: START_OPTIONS });
      if (r.ok) files++;
      else left.push(...r.why.map((w) => `${pc.stock} ${(pc.thickness / IN).toFixed(3)}: ${w}`));
    });
    const fix = left.length ? bitFixes([{ kind: "sheetcheck", tag: "", name: "", text: "", ...stoppedBits(n, m, shop, "sixteenth") }])[0] : undefined;
    if (press < 4 && fix) {
      pressed.push(`Use ${fix.names}`);
      shop = fix.set.reduce((x, f) => withBit(x, f.kind, f.id), shop);
      continue;
    }
    if (files === 0 && !left.length) left.push("no sheet to cut");
    return { pressed, left, files };
  }
}

const shopOf = (s: ProjectSetup) => applyToShop(defaultShop(), s);

describe("nothing set up: every starting cabinet in a new file is cut, with no button to press", () => {
  for (const metric of [false, true])
    for (const head of metric ? (["router"] as const) : HEADS)
      it(`${metric ? "18, 12 and 6 mm" : "23/32, 15/32 and 7/32 in"}, ${head}`, async () => {
        for (const id of CABINETS) {
          const r = await cut(id, metric, null, shopOf(setupFor(head)));
          expect(r, id).toMatchObject({ pressed: [], left: [] });
        }
      }, 120_000);
});

describe("Project setup's sheets as measured", () => {
  const SETS: [string, ReturnType<typeof sheets>][] = [
    ["true to their nominal size", sheets(0.75, 0.5, 0.25)],
    ["the shop's: 0.780, 0.500 and 0.220 in", sheets(0.78, 0.5, 0.22)],
    ["Baltic birch, 18 and 12 mm", sheets(18 / 25.4, 12 / 25.4, 0.22)],
    // 5.33 mm: thinner than the outline bit's up-cut part can be (5.5 mm), and cut deeper than it all the same.
    ["a thin back: 0.780, 0.500 and 0.210 in", sheets(0.78, 0.5, 0.21)],
  ];
  for (const [what, to] of SETS)
    for (const head of HEADS)
      it(`${what}, ${head}`, async () => {
        const s = setupFor(head, to);
        expect(setupProblem(s, shopOf(s).tools)).toBeNull();
        for (const id of CABINETS) expect(await cut(id, false, s, shopOf(s)), id).toMatchObject({ pressed: [], left: [] });
      }, 120_000);

  it("a 0.450 in drawer sheet, too thin for the 563H on hand: one button, and it is cut", async () => {
    for (const head of HEADS) {
      const s = setupFor(head, sheets(0.72, 0.45, 0.22));
      for (const id of CABINETS) {
        const r = await cut(id, false, s, shopOf(s));
        expect(r.left, id).toEqual([]);
        expect(r.pressed.length, `${id}: ${r.pressed.join(", ")}`).toBeLessThanOrEqual(1);
        if (id === "drawers") expect(r.pressed).toEqual(["Use Blum TANDEM 560H runners"]);
      }
    }
  }, 240_000);
});

describe("any bit in the library on any job", () => {
  for (const head of HEADS)
    it(`is cut, or its button puts it right: ${head}`, async () => {
      const s = setupFor(head, sheets(0.75, 0.5, 0.25));
      const tools = shopOf(s).tools;
      const rows: string[] = [];
      // Doors have hinge cups, which the pocket bit may cut though they are holes; drawers have not.
      for (const [id, t] of ["base", "drawers"].flatMap((c) => tools.map((x) => [c, x] as const)))
        for (const job of ["profile", "pocket", "narrow", "hole"]) {
          const r = await cut(id, false, s, withBit(shopOf(s), job, t.id));
          expect(r.pressed.length, `${id}, ${job}: ${t.name}`).toBeLessThanOrEqual(2);
          rows.push(`${r.left.length ? "REFUSED" : "cut"} | ${id} | ${job} | ${t.name} | ${r.pressed.join(" > ")} | ${r.left.join(" / ").slice(0, 300)}`);
        }
      if (process.env.SHOW_BITS) writeFileSync(`${process.env.SHOW_BITS}-${head}.txt`, rows.join("\n"));
      expect(rows.filter((r) => r.startsWith("REFUSED"))).toEqual([]);
    }, 240_000);
});
