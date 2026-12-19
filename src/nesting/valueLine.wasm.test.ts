// @vitest-environment node
import { existsSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { applyPreset, defaults, flatImportOp, MATERIALS, normalize } from "../../plugins/cabinet-generator/cabinet.js";
import { pack, unpack } from "../../plugins/cabinet-generator/keep.js";
import { nextDraft } from "../../plugins/cabinet-generator/nextdraft.js";
import { planCabinet } from "../../plugins/cabinet-generator/trim.js";
import { savedMarks } from "../../plugins/cabinet-generator/valueLine.js";
import type { Frame } from "../../plugins/cabinet-generator/row.js";
import type { DocState, FaceInfo } from "../kernel/types";
import { newDoc, pkg } from "./cabinetNest.testkit";

const run = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) || process.env.REQUIRE_KERNEL ? it : it.skip;
run("rebuilds exactly eight existing Value Line marks, never inferring them from a pull or shared hinge setting", async () => {
  const old = normalize({ ...applyPreset(defaults(false), "trash-value", false), hingeMarks: true,
    endRight: "laminate", endLaminate: .001016, drawerPull: "goldenwarm", edgeSetback: .008, edgeDiameter: .004, edgeDepth: .004 }, false);
  const frame: Frame = { linear: [[0,-1,0],[1,0,0],[0,0,1]], translation: [1, 2, .0889] };
  for (const checked of [true, false]) {
    const s = checked ? normalize({ ...old, valueLineMarks: "checked" }, false) : old;
    const plan = planCabinet(s, false);
    expect(plan.error).toBeNull();
    const doc = await newDoc();
    try {
      doc.apply_named_batch(JSON.stringify({name: "Waste unit", ops: [flatImportOp(plan.parts, frame, Object.values(MATERIALS))]}));
      const state: DocState = JSON.parse(doc.state_json());
      const faces: FaceInfo[] = state.graph.objects.flatMap(o => JSON.parse(doc.faces_json(o.id)));
      const marks = savedMarks(old, false, frame, faces);
      expect(marks).toBe(checked ? "saved" : undefined);
      const recovered = unpack(pack({ ...old, valueLineMarks: marks }, false), false)!;
      expect(planCabinet(recovered, false).parts).toEqual(plan.parts);
      expect(nextDraft(recovered, null, false).valueLineMarks).toBeUndefined();
      if (checked) {
        const floor = faces.find(f => f.normal[2] > .999 && f.area > .000012 && f.area < .000013);
        expect(floor).toBeDefined();
        expect(savedMarks(old, false, frame, faces.filter(f => f !== floor))).toBe("review");
        floor!.centroid[0] += .001;
        expect(savedMarks(old, false, frame, faces)).toBe("review");
      }
    } finally { doc.free(); }
  }
});
