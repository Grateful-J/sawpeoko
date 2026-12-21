// @vitest-environment node
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyToShop, blankBit, readSetup, setupProblem, shopSetup, stockPlan, switchHead, withProjectBits } from "../cam/project";
import { defaultShop } from "../cam/store";
import { decodeC2d } from "../c2d/model";
import { applyPreset, defaults, importOp, MATERIALS, plan as planCabinet } from "../../plugins/cabinet-generator/cabinet.js";
import type { Nesting } from "../kernel/types";
import { cabinetNest, newDoc, pkg } from "./cabinetNest.testkit";
import { nestLeft } from "../progress/nestLeft";
import { planBits } from "./bitPlan";
import { blankStats, excluded } from "./blanks";
import { routerSheetProblems } from "./cnc";
import { sheetC2d } from "./c2dJob";
import { nestingDxf } from "./dxf";
import { jobSheets } from "./jobsheet";
import { blankProblem, sheetGate } from "./sheetGate";
import { cncDxfOptions } from "./tool-layers";

const inch = .0254;
const bit = { diameter: .25 * inch, name: "Quarter" };
const pref = { x:false, size:45*inch, band:inch/2, error:inch/4 };
const tools = withProjectBits([]);
const setup = {...switchHead(shopSetup(), "router"), blank:pref, thickness:{carcass:.75*inch, box:.5*inch, back:.25*inch}};

it("requires explicit allowances, a smaller target and the widest assigned cutter", () => {
  expect(setupProblem(setup,tools)).toBeNull();
  expect(blankBit(setup,tools)).toBeCloseTo(bit.diameter, 9);
  expect(blankBit(shopSetup(),tools)).toBe(.008);
  const spindle = switchHead(setup,"spindle");
  expect(blankBit({...setup, pocket:spindle.profile},tools)).toBe(.008);
  expect(readSetup(setup).blank).toEqual(pref);
  for (const bad of [{band:0}, {error:NaN}, {size:49*inch}, {size:inch}])
    expect(setupProblem({...setup,blank:{...pref,...bad}},tools)).toBeTruthy();
  expect(setupProblem({...setup,sheet:{width:49*inch,length:48*inch}},tools)).toMatch(/travel/);
  expect(setupProblem(setup,[])).toMatch(/bits/);
});

const run = existsSync(path.join(pkg,"sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? describe : describe.skip;
run("CNC blank preference", () => {
  it("stores the machine axes, reserve and rotation with the model, and can clear the preference", async () => {
    const d = await newDoc();
    const lib = () => JSON.parse(d.stock_library());
    const apply = (s:ReturnType<typeof shopSetup>) => d.apply_op(JSON.stringify(stockPlan(lib(),s,false,bit.diameter,tools).op));
    const sheet = {length:48*inch, width:47*inch};
    apply({...setup,sheet,rip48X:false});
    const bytes = d.save_shz("frac-in",new Uint8Array(),"");
    d.open_shz(bytes);
    const {settings,stocks} = lib();
    expect(settings.blank).toEqual({...pref,bit:bit.diameter});
    const touched = stocks.filter((s:typeof sheet)=>s.width===sheet.width && s.length===sheet.length);
    expect(touched).toHaveLength(3);
    for(const s of touched) expect(s.grain).toBe("none");
    for (const bad of [{band:-1}, {size:48*inch}, {bit:0}])
      expect(()=>d.apply_op(JSON.stringify({op:"set_nest_settings",settings:{...settings,blank:{...settings.blank,...bad}}}))).toThrow();
    apply({...setup,rip48X:false,blank:undefined});
    expect(lib().settings.blank).toBeUndefined();
  });

  for(const x of [false,true]) it("resizes "+(x?"X":"Y")+" through checked DXF and Create without adding stock", async () => {
    const blank = {...pref, x, bit:bit.diameter};
    const {all,n,measured} = await cabinetNest("base",false,{blank,finishSaw:true});
    const full = await cabinetNest("base",false,{trim:inch,finishSaw:true});
    expect(n.pieces.length).toBe(full.n.pieces.length);
    expect(n.unplaced).toHaveLength(0);
    const stats = blankStats(all)!;
    expect(stats.short).toBeGreaterThan(0);
    expect(stats.groups.flat().length).toBe(n.pieces.length);
    expect(routerSheetProblems(n,"sixteenth")).toEqual([]);
    const shop = {...defaultShop(),profileTool:"seed-downcut"};
    const jobs = jobSheets(all,measured,shop,"sixteenth","Test",()=>"Base");
    for(const [index,p] of n.pieces.entries()) {
      expect((x?p.width:p.length)/inch).toBeCloseTo(48);
      expect(p.trim/inch).toBeCloseTo(1);
      for(const r of excluded(p,bit.diameter,pref.error))
        expect(Math.min(r.x,r.y,p.length-r.x-r.w,p.width-r.y-r.h)/inch).toBeGreaterThan(.499999);
      const gaps = [[0,0],[p.length,0],[0,p.width],[p.length,p.width]].map(([a,b])=>
        Math.min(...p.placements.map(q=>Math.max(q.x-a,a-q.x-q.dx,q.y-b,b-q.y-q.dy))));
      expect(gaps[3]).toBeCloseTo(Math.max(...gaps),8);
      const sheet = jobs[index];
      expect(sheet.stock).toContain("Blank X");
      const dxf = nestingDxf(n,"lwpolyline",measured.features,{piece:index,overcut:true,...cncDxfOptions(sheet)});
      expect(sheetGate(n,[{index,text:dxf}],bit)).toEqual([]);
      const res = sheetC2d({n,index,sheet,dxf,shop,options:{hold:"skin",through:.5,chips:true}});
      if(!res.ok) throw Error(res.why.join(", "));
      const model = decodeC2d(res.sheet.file);
      expect(model.width).toBeCloseTo(1000*p.length,3);
      expect(model.height).toBeCloseTo(1000*p.width,3);
    }
    expect(sheetGate(n,[],{...bit,diameter:.008})).toHaveLength(1);
    const first = jobs[0];
    const dxf = nestingDxf(n,"lwpolyline",measured.features,{piece:0,overcut:true,...cncDxfOptions(first)});
    const sheet = {...first,layers:first.layers.map(l=>l.cut && l.tool ? {...l,tool:{...l.tool,diameter:.008}} : l)};
    const refused = sheetC2d({n,index:0,sheet,dxf,shop,options:{hold:"skin",through:.5,chips:true}});
    expect(!refused.ok && refused.why.join()).toMatch(/reserve room/);
    n.pieces[0].placements[0].y = inch/2;
    expect(sheetGate(n,[],bit)).toHaveLength(1);
  });

  it("holds its edge room with the 8 mm bit and the bits picked to save changes", async () => {
    const s = {...switchHead(setup,"spindle"), changeMinutes:4};
    const shop = applyToShop(defaultShop(),s);
    const wide = blankBit(s,shop.tools);
    expect(wide).toBe(.008);
    const {all,n,measured} = await cabinetNest("drawers",false,{blank:{...pref,bit:wide},kerf:25/64*inch});
    const {bits} = planBits({n,measured,shop,units:"sixteenth",through:.5})!;
    const jobs = jobSheets(all,measured,shop,"sixteenth","Test",()=>"Base",undefined,bits);
    // Worked out here, not with the app's reserve: band, error and the whole bit, in mm.
    const edge = 12.7+6.35+8;
    for(const [index,p] of n.pieces.entries()) {
      const dxf = nestingDxf(n,"lwpolyline",measured.features,{piece:index,overcut:true,...cncDxfOptions(jobs[index])});
      expect(sheetGate(n,[{index,text:dxf}],{diameter:wide,name:"8 mm"})).toEqual([]);
      const res = sheetC2d({n,index,sheet:jobs[index],dxf,shop,options:{hold:"other",through:.5,chips:true}});
      if(!res.ok) throw Error(res.why.join(", "));
      const file = decodeC2d(res.sheet.file);
      expect([file.width,file.height].map(v=>v!.toFixed(2))).toEqual([p.length,p.width].map(v=>(1000*v).toFixed(2)));
      for(const q of p.placements)
        expect(1000*Math.min(q.x,q.y,p.length-q.x-q.dx,p.width-q.y-q.dy)).toBeGreaterThan(edge-1e-6);
    }
  });

  it("lays out what is left on the same blanks", async () => {
    const d = await newDoc();
    const cab = planCabinet(applyPreset(defaults(false),"base",false),false);
    d.apply_named_batch(JSON.stringify({name:"Base",ops:[importOp(cab.parts,[0,0,0],"Base","Base",Object.values(MATERIALS))]}));
    d.apply_op(JSON.stringify(stockPlan(JSON.parse(d.stock_library()),setup,false,bit.diameter,tools).op));
    const whole: Nesting = JSON.parse(d.nest("{}"));
    const rest = whole.pieces.slice(1).flatMap(p=>p.placements).map(q=>q.item);
    const copy = await newDoc();
    copy.open_shz(d.save_shz("frac-in",new Uint8Array(),""));
    const left = nestLeft(copy,{},rest);
    expect(left.settings.blank).toEqual(whole.settings.blank);
    expect(blankStats(left)!.short).toBeGreaterThan(0);
    expect(routerSheetProblems(left,"sixteenth")).toEqual([]);
    expect(blankProblem(left,bit)).toBeNull();
  });

  it("plans one uniform size when the preferred depth equals the maximum", async () => {
    const {all} = await cabinetNest("base",false,{blank:{...pref,bit:bit.diameter,size:48*inch}});
    expect(blankStats(all)?.percent).toBe(100);
  });

  it("keeps full-size exceptions and preserves the original nest when disabled", async () => {
    const plain = await cabinetNest("base",false);
    const disabled = await cabinetNest("base",false,{blank:undefined});
    expect(JSON.stringify(disabled.all)).toBe(JSON.stringify(plain.all));
    const {all} = await cabinetNest("base",false,{blank:{...pref,bit:bit.diameter,size:4*inch}});
    expect(blankStats(all)?.short).toBe(0);
    expect(all.unplaced).toHaveLength(0);
    all.settings.sheetSize = {width:47*inch,length:48*inch};
    expect(routerSheetProblems(all,"sixteenth").length).toBeGreaterThan(0);
  });
});
