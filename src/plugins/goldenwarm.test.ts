import { describe, expect, it } from "vitest";
import { applyPreset, defaults, normalize, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { bronzePart, fitPull, type Placement } from "../../plugins/cabinet-generator/goldenwarm.js";
import { audit, type Hole } from "../../plugins/cabinet-generator/mesh.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { readPulls as pluginRead } from "../../plugins/cabinet-generator/project.js";
import { pullPatch, pullsDiffer } from "../../plugins/cabinet-generator/pulls.js";
import { readPulls, startPulls } from "../cam/project";

// Test fixture measurements only. The project field has no assumed pilot dimensions.
const goldenwarm = { edgeSetback:.009, edgeDepth:.011, edgeDiameter:.0025 };
// As a project saved before there were styles has it: edge pulls everywhere.
const { style: _style, ...before } = startPulls(false);
const project = {...before, goldenwarm};
const picked = (id:string) => {
  const s = applyPreset(defaults(false),id,false);
  return normalize({...s,...pullPatch(s,project)},false);
};

describe("project edge hardware",()=>{
  it("rejects missing, non-finite, outside-flange and through pilots",()=>{
    for (const bad of [null,{}, {...goldenwarm,edgeDepth:NaN},{...goldenwarm,edgeDiameter:0},{...goldenwarm,edgeSetback:.019}]) {
      const raw = {...project,goldenwarm:bad};
      expect(readPulls(raw)).toBeNull();
      expect(pluginRead(raw)).toBeNull();
    }
    expect(readPulls(project)).toEqual(pluginRead(project));
    const mixed = picked("mixed");
    for(const s of [{...mixed,doorThickness:.017,edgeDepth:.017},{...mixed,frontThickness:.017,edgeDepth:.017},{...mixed,edgeDepth:0}])
      expect(plan(s,false).error).toMatch(/pilot/);
    expect(plan({...mixed,width:.28},false).error).toMatch(/150 mm/);
  });
  it("indexes from the finished edge, drills from behind and keeps the grip centered between holes",()=>{
    const s = picked("mixed");
    for (const side of ["top","bottom","left","right"] as const) {
      const holes:Hole[] = [];
      fitPull(s,[.4,.019,.9],side,"left",[0,0,0],holes,[],[],"Door");
      // A 150 mm pull centered 100 mm in from the right starts at x=225 mm.
      // Equal end margins are (150-128)/2 = 11 mm.
      const expected = {top:[[236,891],[364,891]],bottom:[[236,9],[364,9]],left:[[9,386],[9,514]],right:[[391,386],[391,514]]};
      expect(holes.map(h=>h.center.map(n=>Math.round(n*1000))).sort((a,b)=>a[0]-b[0]||a[1]-b[1])).toEqual(expected[side]);
      for(const h of holes) expect(h).toMatchObject({axis:1,at:.019,inward:-1,radius:.00125,depth:.011});
    }
  });
  it("keeps hardware on the correct edges through saving and makes closed bronze grips",()=>{
    for (const [id,sides] of Object.entries({mixed:["top","top","top"],wall:["bottom","bottom"],tall:["right"],"trash-kit":["top"],"upper-right":["bottom"]})) {
      const s = picked(id);
      const loaded = unpack(pack(s,false),false)!;
      expect(pullsDiffer(loaded,project)).toBeNull();
      const p = plan(loaded,false);
      expect(p.error).toBeNull();
      expect((p.grips as Placement[]).map(g=>g.side)).toEqual(sides);
      for (const g of p.grips as Placement[]) {
        const part = bronzePart(g);
        expect(part.bought).toBe(true);
        expect(audit(part.mesh).problems).toEqual([]);
        expect(part.blank.map(x=>Math.round(x*1000)).sort((a,b)=>a-b)).toEqual([20,40,150]);
      }
    }
    const p = plan(picked("mixed"),false);
    expect(p.grips![0].x+p.grips![1].x).toBeCloseTo(picked("mixed").width,8);
    expect(p.grips![2].x).toBeCloseTo(picked("mixed").width/2,8);
    expect((plan({...picked("tall"),hingeSide:"right"},false).grips![0] as Placement).side).toBe("left");
  });
  it("leaves ordinary cabinets and push-open doors unchanged, including their parts and holes",()=>{
    for (const id of ["base","mixed","drawers","wall","tall"]) {
      const s=applyPreset(defaults(false),id,false);
      expect(JSON.stringify(plan(s,false))).toBe(JSON.stringify(plan(normalize({...s,...goldenwarm},false),false)));
    }
    const push={...applyPreset(defaults(false),"base",false),hingeClose:"push" as const};
    expect(pullPatch(push,project)).toEqual({});
    expect(plan({...push,doorPull:"goldenwarm",...goldenwarm},false)).toEqual(plan(push,false));
  });
});
