// @vitest-environment node
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPreset, defaults, importOp, MATERIALS, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { newDoc, pkg } from "./cabinetNest.testkit";
import { orderGroups, orderSheets, INCH, sheetRole } from "./sheetOrder";
import type { CutList } from "../kernel/types";

describe.runIf(existsSync(pkg+"/sawhorse_wasm_bg.wasm") || !!process.env.REQUIRE_KERNEL)("4 × 8 purchasing",()=>{
  it("counts each copy once, separates drawer faces, leaves the source untouched and pays for the splitting cut", async()=>{
    const source = await newDoc();
    const s = applyPreset(defaults(false),"mixed",false);
    const {parts,error} = plan(s,false);
    expect(error).toBeNull();
    const op = importOp(parts,[0,0,0],s.name,s.name,Object.values(MATERIALS));
    source.apply_named_batch(JSON.stringify({name:"Base",ops:[op]}));
    const before = source.document_hash();
    const original = source.cut_list("{}");
    const list: CutList = JSON.parse(original);
    const expected = list.rows.filter(r=>r.included && r.sheet && !/^(Back|Drawer box) plywood/.test(r.material??""));
    const copy = await newDoc();
    copy.open_shz(source.save_shz("frac-in",new Uint8Array(),""));
    const n = orderSheets(copy,true);
    expect(source.document_hash()).toBe(before);
    expect(source.cut_list("{}")).toEqual(original);
    const groups=orderGroups(n.pieces);
    expect(groups).toHaveLength(2);
    expect(groups[1].qty).toBe(parts.filter(p=>/door$|^Drawer front$/i.test(p.name)).reduce((n,p)=>n+p.copies.length,0));
    expect(groups.reduce((n,g)=>n+g.qty,0)).toBe(expected.reduce((n,r)=>n+r.qty,0));
    expect(groups.reduce((n,g)=>n+g.area,0)).toBeCloseTo(expected.reduce((n,r)=>n+r.qty*r.size[1]*r.size[2],0),8);
    for(const g of groups) {
      expect(g.buy*2).toBeGreaterThanOrEqual(g.halves);
      expect(g.buy*2-g.halves).toBeLessThan(2);
      for(const p of g.parts) expect(p.length*2 + n.settings.overflow!.kerf).toBeCloseTo(96*INCH,10);
    }
    const door = expected.find(r=>r.name.endsWith("door")||r.name==="Door")!;
    expect(sheetRole({...door,name:"Void right filler"})).toBe("Baltic birch");
    expect(sheetRole({...door,included:false})).toBeNull();
    copy.free(); source.free();
  });
});
