// Purchasing only. Run on a disposable document. Half sheets lose half of the
// splitting kerf each. A long part consumes a separate uncut supplier sheet.
import type { CutList, CutRow, KernelOp, Nesting, StockLibrary, StockPiece, WasmDoc } from "../kernel/types";
import { readPiece } from "../../plugins/cabinet-generator/laminate.js";
import { sawDefaults } from "./sheetset";

export const INCH = 0.0254;
const FACE = /^(Door|Left door|Right door|Drawer front)$/;
export function sheetRole(r: CutRow) {
  if (!r.included || !r.qty || !r.sheet || !/^(Cabinet|Door|Drawer front) plywood( · |$)/.test(r.material ?? "")) return null;
  return FACE.test(r.name) ? "Double-faced" : "Baltic birch";
}

export function orderSheets(doc: WasmDoc, rotateFronts: boolean): Nesting {
  const list: CutList = JSON.parse(doc.cut_list("{}"));
  const { settings, stocks }: StockLibrary = JSON.parse(doc.stock_library());
  const saw = settings.overflow ?? sawDefaults(false);
  const width = 48 * INCH, length = 96 * INCH, half = (length - saw.kerf) / 2;
  const trim = Math.max(settings.trim, settings.kerf / 2);
  const ops: KernelOp[] = [];
  const wanted = new Map<string, number>();
  const labels = new Set<string>();
  for (const r of list.rows) {
    const role = sheetRole(r);
    if (!role) continue;
    if (r.scaled || r.stretched || r.not_solid || r.occurrences.length !== r.qty) throw Error(`Check the copies of ${r.name} before ordering.`);
    if (r.bom?.some(b => /^(door face|drawer face)$/.test(readPiece(b.item)?.what ?? "")))
      throw Error("Set the fronts to edges only and update the cabinets first. Their cores still allow for two loose faces.");
    const [thickness,w,h] = r.size;
    const grain = role === "Double-faced" && rotateFronts ? "none" : "length";
    const fits = (a: number,b: number) => a <= half-2*trim+1e-9 && b <= width-2*trim+1e-9;
    const split = ((grain === "none" || r.grain !== "width") && fits(h,w)) || ((grain === "none" || r.grain !== "length") && fits(w,h));
    const name = `${role} · ${Math.round(thickness*1e6)/1000} mm · ${split ? "half" : "whole"}`;
    if (!labels.has(name)) {
      if (stocks.some(s => s.name === name)) throw Error(`Rename existing stock ${name} before estimating.`);
      labels.add(name);
      ops.push({op:"define_stock",stock:{name,kind:"sheet",width,length:split?half:length,thickness,grain},replace:null});
    }
    ops.push({op:"set_stock",part:r.target,stock:name,sheet:true});
    for (const o of r.occurrences) {
      const key = name + JSON.stringify(o.item);
      wanted.set(key,(wanted.get(key) ?? 0)+1);
    }
  }
  if (!wanted.size) throw Error("Add generated cabinet parts to estimate the order.");
  ops.push({op:"set_nest_settings",settings:{...settings, blank:undefined, sheetSize:{width,length:half}, overflow:{...saw,sheetSize:{width,length}},share:true,mix:false}});
  doc.apply_op(JSON.stringify({op:"batch",ops}));
  const nest: Nesting = JSON.parse(doc.nest("{}"));
  nest.pieces = nest.pieces.filter(s => labels.has(s.stock));
  for (const s of nest.pieces) for (const p of s.placements) {
    const key = s.stock + JSON.stringify(p.item);
    wanted.set(key,(wanted.get(key) ?? 0)-1);
  }
  if ([...wanted.values()].some(n => n !== 0)) throw Error("Some cabinet parts could not be placed exactly once. Check oversize parts and matched groups.");
  return nest;
}

export function orderGroups(sheets: StockPiece[]) {
  const groups = new Map<string, StockPiece[]>();
  for (const s of sheets) {
    const name = s.stock.replace(/ · (half|whole)$/, "");
    const group = groups.get(name) ?? [];
    group.push(s);
    groups.set(name,group);
  }
  return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([name,parts])=>{
    const whole = parts.filter(s=>s.stock.endsWith(" · whole")).length;
    const halves = parts.length-whole;
    const split = Math.ceil(halves/2);
    const pieces = parts.flatMap(p=>p.placements);
    return {name,parts,whole,halves,split,buy:whole+split,qty:pieces.length,area:pieces.reduce((a,p)=>a+p.dx*p.dy,0)};
  });
}
