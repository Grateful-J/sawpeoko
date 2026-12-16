// The owner's lumber ladder through the real kernel: the parts of the base (two 80 in rails, two
// 24 in, two 18 in and thirteen 17 1/4 in sleepers, all 1 1/2 x 3 1/2 in on edge, Base lumber)
// nest on 2x4 x 96 sticks with crosscuts only, and no board goes to the CNC files.
// Hand numbers: 2 x 80 + 2 x 24 + 2 x 18 + 13 x 17.25 = 468.25 in. An 80 in rail leaves under
// 16 in of its stick, shorter than every other part, so each takes a stick: 2. The other 308.25 in
// need at least 4 sticks (308.25 / 96 = 3.2, and one stick holds at most 5 sleepers): 2 + 4 = 6.
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { importOp, type Part } from "../../plugins/cabinet-generator/cabinet.js";
import { partMesh } from "../../plugins/cabinet-generator/mesh.js";
import type { Nesting, StockLibrary } from "../kernel/types";
import { lumberOps, routerShare } from "./cnc";

const pkg = path.resolve(__dirname, "../wasm/pkg");
const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL ? describe : describe.skip;

const IN = 0.0254;

type Doc = {
  apply_op(json: string): string;
  apply_named_batch(json: string): string;
  nest(o: string): string;
};
type Mod = { initSync(o: { module: Buffer }): void; document_new(): Doc };
let loaded: Mod | null = null;
async function doc(): Promise<Doc> {
  if (!loaded) {
    loaded = (await import(/* @vite-ignore */ path.join(pkg, "sawhorse_wasm.js"))) as Mod;
    loaded.initSync({ module: readFileSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) });
  }
  return loaded.document_new();
}

/** One solid 1 1/2 x 3 1/2 in section, `len` long, as a part of its own name with `copies` copies. */
function rail(name: string, len: number, copies: number): Part {
  const size: [number, number, number] = [1.5 * IN, 3.5 * IN, len * IN];
  return {
    name,
    material: "Base lumber",
    blank: size,
    mesh: partMesh(name, size) as unknown as Part["mesh"],
    grain: "length",
    copies: Array.from({ length: copies }, (_, i) => ({ at: [0, i * 0.2, 0] as [number, number, number], name: `${name} ${i + 1}` })),
  };
}

run("the owner's ladder on the kernel: six 2x4s, crosscuts only", () => {
  it("nests all 19 parts on six 2x4 x 96 boards, and none of them is ripped or goes to the router", async () => {
    const d = await doc();
    const parts = [rail("Base front rail", 80, 2), rail("Base back rail", 24, 2), rail("Base sleeper 18", 18, 2), rail("Base sleeper 17 1/4", 17.25, 13)];
    d.apply_named_batch(JSON.stringify({ name: "Ladder", ops: [importOp(parts, [0, 0, 0], "Ladder", "Ladder", [{ name: "Base lumber", color: [214, 184, 140, 255] }])] }));
    const lib0 = (JSON.parse(d.nest("{}")) as Nesting).library as StockLibrary;
    d.apply_op(JSON.stringify({ op: "batch", ops: lumberOps(lib0, false) }));

    const n = JSON.parse(d.nest("{}")) as Nesting;
    expect(n.unplaced).toEqual([]);
    const boards = n.pieces.filter((p) => p.kind === "board");
    // Every Base lumber part is on a 2x4 x 96 board, and there are exactly six boards.
    expect(n.pieces.every((p) => p.kind === "board" && p.stock === "2x4 x 96")).toBe(true);
    expect(boards).toHaveLength(6);
    const placed = boards.flatMap((p) => p.placements.filter((q) => !q.strip));
    expect(placed).toHaveLength(19);
    // Each board's cuts are crosscuts: no rip, and nothing ripped down to a part's width.
    for (const b of boards) {
      expect(b.cuts.filter((c) => c.dir === "rip")).toEqual([]);
      for (const q of b.placements) expect(q.size[1]).toBeCloseTo(b.width, 6);
    }
    // The CNC share holds no board, and no sheet either.
    expect(routerShare(n).pieces.filter((p) => p.kind === "board")).toEqual([]);
    expect(routerShare(n).pieces).toEqual([]);
  });
});
