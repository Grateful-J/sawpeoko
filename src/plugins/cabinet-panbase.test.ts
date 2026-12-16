import {createHash} from "node:crypto";
import {expect,it} from "vitest";
import {applyPreset,defaults,plan} from "../../plugins/cabinet-generator/cabinet.js";
import {cookwareFit,panRoom,replaceBlind} from "../../plugins/cabinet-generator/panbase.js";
import {pack,unpack} from "../../plugins/cabinet-generator/keep.js";
import {planCabinet} from "../../plugins/cabinet-generator/trim.js";
const inch=.0254;

it("keeps ordinary base parts, drillings and shop rows byte-identical",()=>{
  const base=applyPreset(defaults(false),"base",false);
  const original=JSON.stringify(plan(base,false));
  expect(createHash("sha256").update(original).digest("hex")).toBe("be480876aff8fbd40e190c840c76d06a6204febd4866c163a5cc5dae9122f035");
  expect(JSON.stringify(plan(applyPreset(applyPreset(base,"pan",false),"base",false),false))).toBe(original);
});

for(const m of [false,true]) {
  const preset=(id:string)=>applyPreset(defaults(m),id,m);
  it(`checks removable pan rack cuts and hinge clearance, metric=${m}`,()=>{
    const s=preset("pan"),r=panRoom(s),t=s.thickness;
    expect(unpack(pack(s,m),m)).toEqual(s);
    const p=plan(s,m);
    expect(p.error).toBeNull();
    const bottom=p.parts.find(x=>x.name==="Pan rack bottom")!;
    const fins=p.parts.find(x=>x.name==="Pan divider")!;
    expect(fins.copies).toHaveLength(3);
    expect(fins.copies[0].at[0]).toBeCloseTo(bottom.copies[0].at[0],9);
    expect(fins.copies[2].at[0]+t).toBeCloseTo(s.width-t,9);
    expect(fins.copies[1].at[0]-fins.copies[0].at[0]-t).toBeCloseTo(r.slot,9);
    expect(bottom.blank[0]+r.pots+2*t+.0225).toBeCloseTo(s.width,9);
    expect(fins.copies[0].at[2]).toBeCloseTo(s.toeKick+2*t,9);
    expect(p.parts.filter(x=>x.name==="Door").flatMap(x=>x.copies)).toHaveLength(1);
    const left=plan({...s,panSide:"left"},m).parts.find(x=>x.name==="Pan rack bottom")!;
    expect(left.copies[0].at[0]-t).toBeCloseTo(.0225,9);
    for(const bad of [{panBay:-1},{panBay:s.width},{panDepth:s.depth},{panHeight:s.sec1High},{panSlots:0},{panSlots:8.5},{panSlots:9},{sec1Count:1}])
      expect(plan({...s,...bad},m).error).toBeTruthy();
    expect(planCabinet({...s,panBay:s.width-3*t-.023,endRight:"laminate",endLaminate:.001},m).error).toMatch(/pots/);
  });
}

it("shortens only the blind end, never offers a sink conversion",()=>{
  const s=defaults(false);
  expect(replaceBlind(applyPreset(s,"sink",false),false)).toBeNull();
  for(const blind of ["left","right"] as const){
    const prev={...applyPreset(s,"blind",false),blind,width:50*inch,blindWidth:26.25*inch,
      base:"none" as const,height:31.8125*inch,thickness:.752*inch};
    const {sizes,rowShift}=replaceBlind(prev,false)!;
    expect(rowShift/inch).toBeCloseTo(blind==="left"?26.25:0,8);
    expect(sizes.width/inch).toBeCloseTo(23.75,8);
    expect(sizes.depth).toBe(prev.depth);
    expect(sizes.height).toBe(prev.height);
    expect(panRoom(sizes).above/inch).toBeCloseTo(10.5565,8);
    expect(panRoom(sizes).slot/inch).toBeCloseTo(2.248,8);
    expect(plan(sizes,false).error).toBeNull();
  }
});

it("checks outside dimensions, total slack and the other pan edge without affecting parts",()=>{
  const s={...applyPreset(defaults(false),"pan",false),width:23.75*inch,thickness:.752*inch};
  const before=JSON.stringify(plan(s,false));
  const m={fitRim:inch,fitPanHigh:12.9*inch,fitPanDeep:17.9*inch,
    fitHandles:14*inch,fitPotHigh:12*inch,fitPotDeep:16*inch,fitGap:.25*inch};
  const check=(patch:Record<string,number>)=>cookwareFit(s,inch,{...m,...patch},v=>(v/inch).toFixed(3));
  expect(check({}).text).toContain("6/6 checked · Pot width is tightest · 0.358");
  expect(check({fitHandles:0}).text).toContain("5/6");
  expect(check({fitPanHigh:19*inch,fitPanDeep:13*inch}).swap).toBe(true);
  expect(check({fitPanHigh:21*inch,fitPanDeep:13*inch}).swap).toBe(false);
  expect(check({fitRim:2*inch}).text).toContain("Rim needs 0.002");
  expect(check({fitPotDeep:s.depth-inch}).text).toContain("Pot depth needs");
  expect(check({fitGap:0,fitPotHigh:s.sec1High}).text).toContain("no clearance");
  expect(JSON.stringify(plan(s,false))).toBe(before);
});
