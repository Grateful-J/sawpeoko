import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { solidProblem } from "./solids.testkit.js";
const base = {...applyPreset(defaults(false),"sink",false),height:.7953375,base:"none",width:.9144,depth:.6096,bowl:"kguw2-33mbl",thickness:.0183,backThickness:.0056};
const upper = {...applyPreset(defaults(false),"wall",false),width:.762,depth:.284988,back:false,nailers:"none",otr:true,thickness:.0183};
function build(x:Record<string,unknown>){
  return plan(unpack(pack(normalize(x,false),false),false)!,false);
}
it("keeps the sink back perimeter intact and opens both faces",()=>{
 const p=build({...base,sinkAccess:true});
 expect(p.error).toBeNull();
 const b=p.parts.find(q=>q.name==="Back")!;
 expect(solidProblem(b.mesh)).toBeNull();
 const [w,t,h]=b.blank;
 for(const y of [0,t]){
   const inside=b.mesh.positions.filter(([x,v,z])=>Math.abs(v-y)<1e-8 && x>0 && x<w && z>0 && z<h);
   expect(inside).toHaveLength(4);
   for(const [x,,z] of inside){
     expect(Math.min(x,w-x)).toBeCloseTo(.053975,7);
     expect(Math.min(z,h-z)).toBeCloseTo(.053975,7);
   }
 }
 expect((w-.10795)*(h-.10795)/(w*h)).toBeCloseTo(.756,3);
});
it("centers the microwave notch on the cabinet, preserving both tongues",()=>{
 const p=build({...upper,otrAccess:true});
 expect(p.error).toBeNull();
 const b=p.parts.find(q=>q.name==="Bottom")!;
 expect(solidProblem(b.mesh)).toBeNull();
 const [w,d,t]=b.blank;
 for(const z of [0,t])for(const x of [.1778,.5842])for(const y of [d-.1651,d]){
   expect(b.mesh.positions.some(([a,v,c])=>Math.abs(a+b.copies[0].at[0]-x)<1e-8&&Math.abs(v-y)<1e-8&&Math.abs(c-z)<1e-8)).toBe(true);
 }
 expect(w).toBeGreaterThan(.4064);
});
it("rejects incompatible service panels and leaves ordinary cabinets untouched",()=>{
 for(const patch of [{...base,sinkAccess:true,back:false},{...base,sinkAccess:true,bowl:"none"},{...base,sinkAccess:true,backMount:"butt"},{...upper,otrAccess:true,back:true},{...upper,otrAccess:true,otr:false},{...upper,otrAccess:true,width:.6},{...upper,otrAccess:true,depth:.15}]){
   const p=plan(normalize(patch as Record<string,unknown>,false),false);
   expect(p.error).toBeTruthy();
   expect(p.parts).toEqual([]);
 }
 for(const x of [base,upper]) expect(build({...x,sinkAccess:false,otrAccess:false})).toEqual(build(x));
});

it("does not transfer service cuts to a new cabinet or preset", () => {
  for (const settings of [{ ...base, sinkAccess: true }, { ...upper, otrAccess: true }]) {
    const current = normalize(settings as Record<string, unknown>, false);
    for (const next of [nextDraft(current, null, false), applyPreset(current, "base", false)]) {
      expect(next.sinkAccess).toBeUndefined();
      expect(next.otrAccess).toBeUndefined();
    }
  }
});

it("keeps full case depth and the rear cut on a front-banded shop grid", () => {
  const grid = { shopStep: .00079375, band: true, band1Size: "custom", band1Thick: .001016 };
  for (const cabinet of [base, { ...base, bowl: "none" }, { ...upper, otrAccess: true }]) {
    const p = build({ ...cabinet, ...grid, exactDepth: !("otrAccess" in cabinet) });
    expect(p.error).toBeNull();
    const bottom = p.parts.find(q => q.name === "Bottom")!;
    expect(bottom.blank[1] + .001016).toBeCloseTo(cabinet.depth, 8);
    if ("otrAccess" in cabinet) {
      expect(bottom.mesh.positions.some(([, y]) => Math.abs(bottom.blank[1] - y - .1651) < 1e-8)).toBe(true);
    }
  }
});
