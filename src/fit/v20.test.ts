import { expect, it } from "vitest";
import { normalize, plan, type Part } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { withProjectBits, cabinetDraft, defaultSetup, readSetup, setupProblem } from "../cam/project";
import { V20, v20Stock, v24Stock } from "../cam/v20Stock";

const setup = () => readSetup({ ...defaultSetup(), ...v20Stock(defaultSetup()) });
const cabinet = (patch: object) => normalize({
  ...cabinetDraft(setup(), []), base: "none", shelves: 0, width: .4572, height: .7953375, depth: .59,
  hingeMarks: true, doors: "one", shopStep: .0254 / 32, band: true, band1Size: "custom",
  band1Thick: .001, band1Name: "Sheet", lamThick: .001, lamName: "Sheet", lamEdges: true, ...patch,
}, false);
const drawer = (patch: object = {}) => cabinet({
  drawerThickness: V20.boxRecheck, layout: "drawers", drawers: 3, drawerFronts: "equal", runner: 533,
  drawerPull: "goldenwarm", edgeSetback: .008, edgeDiameter: .004, edgeDepth: .004, faceMount: true, ...patch,
});

// Read mouths at their assembled positions straight from the cut mesh, in mm.
function holes(p: Part, at: number[], axis: 0 | 1, face: number) {
  return p.mesh.faces.flatMap(f => f.slice(1)).flatMap(ring => {
    const pts = ring.map(i => p.mesh.positions[i]);
    if (!pts.every(a => Math.abs(a[axis] - face) < 1e-7)) return [];
    const mid = (i: number) => (at[i] + (Math.min(...pts.map(a => a[i])) + Math.max(...pts.map(a => a[i]))) / 2) * 1000;
    const zs = pts.map(a => a[2]);
    return [{ x: mid(1-axis), z: mid(2), d: +((Math.max(...zs) - Math.min(...zs)) * 1000).toFixed(3) }];
  });
}

it("retains the two independent readings and leaves loose laminate unguessed", () => {
  const s = setup();
  expect(s.thickness).toEqual({carcass:.01845, box:.01140, back:.0054});
  expect(s.dealer?.thickness).toBe(.0198);
  expect(s.facing).toBeNull();
  expect(setupProblem(s, withProjectBits([]))).toBeNull();
  for (const thickness of [.001,.00105,.002]) {
    const f = v20Stock({...s, facing:{name:"Sheet",thickness}}).facing;
    expect(f?.thickness).toBe(thickness === .002 ? null : thickness);
  }
  expect(plan(drawer({drawerThickness:s.thickness.box}),false).error).toMatch(/drawer sides/);
});

for (const k of [5, 6.5]) for (const t of V20.laminate) for (const hingeSide of ["left","right"]) {
  it(`matches the ${hingeSide} plate at K=${k} to both cup and screw marks with ${t*1000} mm edges`, () => {
    const s = cabinet({layout:"doors",hingeSide,cupDistance:k/1000,band1Thick:t,lamThick:t,doorPull:"none"});
    const p = plan(s,false);
    expect(p.error).toBeNull();
    const door = p.parts.find(x=>x.name==="Door")!;
    const left = hingeSide==="left";
    const side = p.parts.find(x=>x.name===(left?"Left side":"Right side"))!;
    const at = door.copies[0].at;
    expect(door.blank[1]).toBe(.0198);
    expect(side.blank[0]).toBe(.01845);
    expect(door.offset![0]).toBeCloseTo(t,7);
    const edge = (at[0]-door.offset![0]+(left?0:door.finished![0]))*1000;
    const all = holes(door,at,1,.0198);
    const plates = holes(side,side.copies[0].at,0,left ? .01845 : 0).filter(h=>h.d===5);
    const cups = all.filter(h=>h.d===35);
    const adjustment = (left ? .01845*1000-edge : edge-(s.width-.01845)*1000) - (11+k);
    expect(Math.abs(adjustment)).toBeLessThan(2);
    const hardware = p.parts.flatMap(x=>x.bom??[]).map(b=>b.sku);
    expect(hardware).toContain("71B3550");
    expect(hardware).toContain("173L8100");
    expect(cups.length).toBeGreaterThanOrEqual(2);
    expect(plates).toHaveLength(2*cups.length);
    for (const cup of cups) {
      expect(Math.abs(cup.x-edge)).toBeCloseTo(17.5+k,5);
      for (const sign of [-1,1]) {
        expect(all.some(m=>m.d===4 && Math.abs(Math.abs(m.x-edge)-(27+k))<.001 && Math.abs(m.z-cup.z-sign*22.5)<.001)).toBe(true);
        expect(plates.some(m=>Math.abs(m.x-37)<.001 && Math.abs(m.z-cup.z-sign*16)<.001)).toBe(true);
      }
    }
    expect(door.mesh.positions.some(x=>Math.abs(x[1]-.0068)<1e-8)).toBe(true);
    expect(side.mesh.positions.some(x=>Math.abs(x[0]-(left ? .00695 : .0115))<1e-8)).toBe(true);
    expect(plan({...s,gap:.0015},false).error).toMatch(/gap/);
  });
}

for (const width of [.4572,.8128,.9144]) for (const t of V20.laminate) {
  it(`aligns all three drawers across ${width*1000} mm with ${t*1000} mm edges`, () => {
    const s = drawer({width,band1Thick:t,lamThick:t});
    const p = plan(s,false);
    expect(p.error).toBeNull();
    expect(unpack(pack(s,false),false)).toEqual(s);
    const parts = p.parts.flatMap(part=>part.copies.map(c=>({part,...c})));
    for (const i of [1,2,3]) {
      const box = parts.find(c=>c.name===`Drawer ${i} sub-front`)!;
      const face = parts.find(c=>c.name===`Drawer ${i} front`)!;
      const top = face.at[2]+face.part.blank[2]+t;
      expect(top-box.at[2]-box.part.blank[2]).toBeGreaterThanOrEqual(.025-1e-8);
      const back = holes(face.part,face.at,1,.0198);
      const pilots = back.filter(h=>h.d===3.175);
      const pull = back.filter(h=>h.d===4);
      expect(pull).toHaveLength(2);
      for (const h of pull) expect(1000*top-h.z).toBeCloseTo(8,5);
      expect(pilots).toHaveLength(4);
      expect(holes(face.part,face.at,1,0)).toEqual([]);
      expect(face.part.mesh.positions.some(x=>Math.abs(x[1]-.006)<1e-8)).toBe(true);
      for (const y of [0,.0116]) {
        const through = holes(box.part,box.at,1,y);
        expect(through).toHaveLength(pilots.length);
        for (const h of through) {
          expect(h.d).toBe(6.35);
          expect(pilots.some(k=>Math.hypot(k.x-h.x,k.z-h.z)<.001)).toBe(true);
          expect(h.z-1000*box.at[2]).toBeGreaterThan(38);
          expect(1000*top-h.z).toBeGreaterThan(49);
        }
      }
    }
  });
}

it("refuses unsafe mountings and keeps the original geometry when disabled", () => {
  for (const patch of [{hardware:false},{drawerThickness:.012,faceScrew:.0254},{frontThickness:.015},{width:.23},{drawerCorner:"step"},{height:.3}]) {
    const p=plan(drawer(patch),false);
    expect(p.error,JSON.stringify(patch)).toBeTruthy();
    expect(p.parts).toEqual([]);
  }
  const narrowPair = plan(drawer({width:.385,drawerTwoAt:.3}),false);
  expect(narrowPair.error).toMatch(/box side/);
  const paired = plan(drawer({width:.8128, drawerTwoAt:.6}),false);
  expect(paired.error).toBeNull();
  expect(paired.grips).toHaveLength(6);
  const old=drawer({faceMount:undefined});
  expect(plan(drawer({faceMount:false}),false)).toEqual(plan(old,false));
  expect("faceMount" in old).toBe(false);
});

it("uses measured pull reach, extra gap and screw length on the saved cabinet", () => {
  const s = drawer({faceReturn:.027, faceGap:.003, faceScrew:.026, drawerThickness:.012, shopStep:0});
  const saved = unpack(pack(s,false),false)!;
  const p = plan(saved,false);
  expect(p.error).toBeNull();
  const parts = p.parts.flatMap(part=>part.copies.map(c=>({part,...c})));
  for (const face of parts.filter(c=>c.part.name==="Drawer front")) {
    const box=parts.find(c=>c.name===face.name!.replace(" front"," sub-front"))!;
    const top=face.at[2]-face.part.offset![2]+face.part.finished![2];
    expect(top-box.at[2]-box.part.blank[2]).toBeCloseTo(.030,7);
    expect(face.part.mesh.positions.some(x=>Math.abs(x[1]-.0058)<1e-8)).toBe(true);
  }
  const thicker = plan(drawer({drawerThickness:.014,frontThickness:.0198}),false);
  expect(thicker.error).toBeNull();
  expect(thicker.rows.some(r=>r[1].includes("28.575 mm") && r[3]==="14.575 mm blind")).toBe(true);
  for (const patch of [{faceScrew:.028575},{faceScrew:-1},{faceReturn:.009},{faceReturn:NaN},{faceGap:NaN},{faceGap:-1},{faceScrew:"bad"}]) {
    expect(plan(drawer(patch),false).error,JSON.stringify(patch)).toBeTruthy();
  }
});

function mountingPattern(p: ReturnType<typeof plan>, n: number) {
  expect(p.error).toBeNull();
  const parts = p.parts.flatMap(part => part.copies.map(c => ({part, ...c})));
  const box = parts.find(c => c.name === `Drawer ${n} sub-front`)!;
  const face = parts.find(c => c.name === `Drawer ${n} front`)!;
  const pilots = holes(face.part, face.at, 1, face.part.blank[1]).filter(h => h.d === 3.175);
  for (const y of [0, box.part.blank[1]]) {
    const through = holes(box.part, box.at, 1, y);
    expect(through).toHaveLength(pilots.length);
    for (const h of through) {
      expect(h.d).toBe(6.35);
      expect(pilots.some(k => Math.hypot(k.x - h.x, k.z - h.z) < .001)).toBe(true);
    }
  }
  const [w,,h] = box.part.blank;
  const offsets = pilots.map(k => ({
    x: k.x - 1000 * (box.at[0] + w / 2), z: k.z - 1000 * (box.at[2] + h / 2),
  })).sort((a,b) => a.x - b.x);
  return { w, h, offsets };
}

for (const band of V20.laminate) {
  it(`centers the shallow pair, keeps four on deeper fronts and honors the width boundary at ${band} m edges`, () => {
    const graduated = (width: number) => drawer({ width, drawerFronts:"graduated", top:"stretchers", fit:.000381,
      endLeft:"laminate", endLaminate:band, band1Thick:band, lamThick:band });
    const s = graduated(.8128);
    const p = plan(s,false);
    const fronts = [1,2,3].map(n => mountingPattern(p,n));
    expect(fronts.map(f=>f.offsets.length)).toEqual([4,4,2]);
    const top = fronts[2];
    expect(top.h).toBeLessThan(.1524);
    expect(top.offsets.map(k=>+k.x.toFixed(3))).toEqual([-152.4,152.4]);
    for (const k of top.offsets) expect(k.z).toBeCloseTo(0,5);
    for (const f of fronts.slice(0,2)) for (const k of f.offsets)
      expect(f.w * 500 - Math.abs(k.x)).toBeCloseTo(38.1,5);
    const narrow = mountingPattern(plan(graduated(.4572),false),3);
    for (const k of narrow.offsets) {
      expect(Math.abs(k.x)).toBeCloseTo(narrow.w * 250,5);
      expect(k.z).toBeCloseTo(0,5);
    }
    expect(mountingPattern(plan(graduated(.9144),false),3).offsets).toHaveLength(4);
    expect(mountingPattern(plan(graduated(.9143),false),3).offsets).toHaveLength(2);
    const cutoff = drawer({...s,facePairBelow:top.h});
    expect(mountingPattern(plan(unpack(pack(cutoff,false),false)!,false),3).offsets).toHaveLength(4);
    expect(mountingPattern(plan(drawer({...s,facePairBelow:top.h+.0001}),false),3).offsets).toHaveLength(2);
  });
}

it("keeps saved rows and refuses bad height readings and interference with the groove", () => {
  const s = drawer({width:.9144});
  const old = pack(s,false);
  delete old.d!.facePairBelow;
  const saved = unpack(old,false)!;
  expect(mountingPattern(plan(saved,false),1).offsets).toHaveLength(8);
  expect(unpack(pack(saved,false),false)).toEqual(saved);
  const pinched = plan(drawer({drawers:1, height:.14, faceReturn:.055}),false);
  expect(pinched.error).toMatch(/washer heads.*groove/);
  expect(pinched.parts).toEqual([]);
  for (const facePairBelow of [0,-.002,NaN,"six"]) {
    const p=plan(drawer({facePairBelow}),false);
    expect(p.error).toMatch(/height/i);
    expect(p.parts).toEqual([]);
  }
});

it("meets the pull and keeps the 1 inch screw only on the approved V24 stack", () => {
  const patch = {drawerThickness:.01175, frontThickness:.0204, thickness:.0183, backThickness:.0056,
    faceGap:0, faceReturn:.020, faceScrew:.0254, edgeDiameter:.003175, edgeDepth:.005};
  for (const t of V20.laminate) {
    const saved = unpack(pack(drawer({...patch, lamThick:t, band1Thick:t}),false),false)!;
    const p = plan(saved,false);
    expect(p.error).toBeNull();
    const parts = p.parts.flatMap(part=>part.copies.map(c=>({part,...c})));
    const face = parts.find(c=>c.name==="Drawer 1 front")!;
    const box = parts.find(c=>c.name==="Drawer 1 sub-front")!;
    const top = face.at[2]-face.part.offset![2]+face.part.finished![2];
    expect(top-box.at[2]-box.part.blank[2]).toBeCloseTo(.020,8);
    const pilots = holes(face.part,face.at,1,.0204).filter(h=>Math.abs(h.z-top*1000+8)<.001);
    expect(pilots.map(h=>h.d)).toEqual([3.175,3.175]);
    expect(Math.abs(pilots[1].x-pilots[0].x)).toBeCloseTo(128,5);
    for (const floor of [.0154,.00675]) expect(face.part.mesh.positions.some(x=>Math.abs(x[1]-floor)<1e-8)).toBe(true);
  }
  for (const delta of [{faceGap:NaN},{faceGap:-.001},{drawerThickness:.01176},{frontThickness:.02041},{faceScrew:.02539}])
    expect(plan(drawer({...patch,...delta}),false).error).toBeTruthy();
});

it("stores V24 separately from the older measured sheets", () => {
  const s = readSetup({...setup(), ...v24Stock(setup())});
  expect(s.thickness).toEqual({carcass:.01830, box:.01175, back:.00560});
  expect(s.dealer?.thickness).toBe(.02040);
  expect(setupProblem(s, withProjectBits([]))).toBeNull();
  expect(v20Stock(s).thickness).toEqual(setup().thickness);
});
