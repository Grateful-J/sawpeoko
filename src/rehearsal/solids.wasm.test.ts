// @vitest-environment node
import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { defaults, plan, importOp, MATERIALS } from "../../plugins/cabinet-generator/cabinet.js";
import { partMesh } from "../../plugins/cabinet-generator/mesh.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import { newDoc, pkg } from "../nesting/cabinetNest.testkit";
import { agreesWithPlan } from "./solids";

it.skipIf(!existsSync(pkg + "/sawhorse_wasm_bg.wasm") && !process.env.REQUIRE_KERNEL)(
  "rejects a missing dado or an equal-volume dado moved on the same blank",
  async () => {
    const mesh = (x?: number) => partMesh("Fixture", [0.4, 0.2, 0.018], x === undefined ? [] : [{ min: [x, 0, 0.012], max: [x + 0.01, 0.2, 0.018] }]);
    const part = plan(defaults(false), false).parts[0];
    const doc = await newDoc();
    const op = importOp([{ ...part, mesh: mesh(0.04), copies: [{ at: [0, 0, 0] }] }], [0, 0, 0], "Fixture", "Fixture", Object.values(MATERIALS));
    doc.apply_named_batch(JSON.stringify({ name: "Dado", ops: [op] }));
    const graph = JSON.parse(doc.state_json()).graph;
    const faces = JSON.parse(doc.faces_json(graph.objects[0].id));
    expect(agreesWithPlan(mesh(0.04), IDENTITY, faces)).toBe(true);
    expect(agreesWithPlan(mesh(0.05), IDENTITY, faces)).toBe(false);
    expect(agreesWithPlan(mesh(), IDENTITY, faces)).toBe(false);
    expect(agreesWithPlan(mesh(0.04), IDENTITY, undefined)).toBe(false);
  },
);
