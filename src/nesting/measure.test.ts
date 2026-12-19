import { describe, expect, it } from "vitest";
import type { FaceInfo, Nesting, V3 } from "../kernel/types";
import { smallNesting } from "./fixture";
import { measureNest, type Measurer } from "./measure";

const IN = 0.0254;

/** The six faces of a box with its corner at the origin: thickness along x, width y, length z. */
function boxFaces(t: number, w: number, l: number): { info: FaceInfo; ring: V3[] }[] {
  const face = (id: number, normal: V3, ring: V3[]) => ({ info: { id, normal, origin: ring[0] } as FaceInfo, ring });
  return [
    face(0, [-1, 0, 0], [[0, 0, 0], [0, 0, l], [0, w, l], [0, w, 0]]),
    face(1, [1, 0, 0], [[t, 0, 0], [t, w, 0], [t, w, l], [t, 0, l]]),
    face(2, [0, -1, 0], [[0, 0, 0], [t, 0, 0], [t, 0, l], [0, 0, l]]),
    face(3, [0, 1, 0], [[0, w, 0], [0, w, l], [t, w, l], [t, w, 0]]),
    face(4, [0, 0, -1], [[0, 0, 0], [0, w, 0], [t, w, 0], [t, 0, 0]]),
    face(5, [0, 0, 1], [[0, 0, l], [t, 0, l], [t, w, l], [0, w, l]]),
  ];
}

/** A model that holds a plain box for each of `solids` and nothing else. */
function model(solids: Record<number, [number, number, number]>): Measurer {
  return {
    async faces(object) {
      const s = solids[object];
      if (!s) throw new Error(`no solid ${object}`);
      return boxFaces(...s).map((f) => f.info);
    },
    async outline(_part, owner, index) {
      return [boxFaces(...solids[owner])[index].ring];
    },
  };
}

describe("measuring a nesting against the model", () => {
  // The fixture's shelves are nodes 3 and 4, its back panel node 6.
  const n: Nesting = smallNesting();
  const shelf: [number, number, number] = [0.75 * IN, 11 * IN, 34.5 * IN];
  const tags = n.pieces.flatMap((p) => p.placements.map((q) => ({ tag: q.tag, name: q.name, node: "node" in q.item ? q.item.node : -1 })));

  it("a part whose solids are all there is measured, and a plain box is not named", async () => {
    const objects = tags.map((t, i) => ({ id: 100 + i, parent: t.node }));
    const solids = Object.fromEntries(objects.map((o) => [o.id, shelf] as const));
    const m = await measureNest(model(solids), objects, n);
    expect(m.skipped).toEqual([]);
  });

  it("limits outstanding reads and pairs out-of-order rings with the original faces", async () => {
    const objects = [{ id: 100, parent: 3 }];
    const kernel = model({ 100: shelf });
    const baseline = await measureNest(kernel, objects, n);
    const faces = await kernel.faces(100);
    let pending = 0, high = 0;
    const done: number[] = [];
    const result = await measureNest({
      // Enough extra faces with no rings to need several batches.
      faces: async () => [...faces, ...Array.from({ length: 80 }, (_, i) => ({ ...faces[0], id: i + 6 }))],
      async outline(part, owner, index) {
        high = Math.max(high, ++pending);
        if (index === 0) await new Promise(resolve => setTimeout(resolve, 0));
        done.push(index);
        pending--;
        return index < 6 ? kernel.outline(part, owner, index) : [];
      },
    }, objects, n);
    expect(high).toBeGreaterThan(1);
    expect(high).toBeLessThanOrEqual(16);
    expect(done.indexOf(0)).toBeGreaterThan(done.indexOf(1));
    expect(done).toHaveLength(86);
    expect(result).toEqual(baseline);
  });

  it("a rejected face leaves no partial measurements or pending reads for that part", async () => {
    const objects = [{ id: 100, parent: 3 }, { id: 101, parent: 4 }];
    const kernel = model({ 100: shelf, 101: shelf });
    let pending = 0;
    let carried = false;
    const result = await measureNest({
      ...kernel,
      async outline(part, owner, index) {
        if (owner === 101) carried ||= pending > 0;
        if (owner === 100 && index === 1) throw new Error("outline unavailable");
        if (owner === 100) {
          pending++;
          await new Promise(resolve => setTimeout(resolve, 0));
          pending--;
        }
        return kernel.outline(part, owner, index);
      },
    }, objects, n);
    expect(carried).toBe(false);
    expect(pending).toBe(0);
    expect(result.skipped).toContain("Shelf");
    for (const part of tags.filter(t => t.node === 3 || t.node === 4)) {
      expect(result.axes!.has(part.tag)).toBe(part.node === 4);
      expect(result.features.has(part.tag)).toBe(false);
    }
  });

  it("a part whose solids are no longer in the model is named, never passed off as a plain rectangle", async () => {
    // The nesting is older than the model: the second shelf (node 4) has been deleted.
    const kept = tags.filter((t) => t.node !== 4);
    const objects = kept.map((t, i) => ({ id: 100 + i, parent: t.node }));
    const solids = Object.fromEntries(objects.map((o) => [o.id, shelf] as const));
    const m = await measureNest(model(solids), objects, n);
    expect(m.skipped).toEqual(["Shelf"]);
    expect(m.features.has("1b")).toBe(false);
    // Every part gone: every name, once.
    const none = await measureNest(model({}), [], n);
    expect(none.skipped).toEqual([...new Set(tags.map((t) => t.name))]);
  });

  it("a solid the kernel cannot read is named too", async () => {
    const objects = tags.map((t, i) => ({ id: 100 + i, parent: t.node }));
    // The model knows none of them: reading their faces is refused.
    const m = await measureNest(model({}), objects, n);
    expect(m.skipped).toEqual([...new Set(tags.map((t) => t.name))]);
  });
});

describe("which way each blank lies", () => {
  const n: Nesting = smallNesting();
  const shelf: [number, number, number] = [0.75 * IN, 11 * IN, 34.5 * IN];

  it("is told for a plain rectangle too, along the part's width and length; not for one that is gone", async () => {
    const placed = n.pieces.flatMap((p) => p.placements).filter((q) => "node" in q.item && q.item.node === 3);
    const m = await measureNest(model({ 100: shelf }), [{ id: 100, parent: 3 }], n);
    expect(placed.length).toBeGreaterThan(0);
    for (const q of placed) {
      const a = m.axes!.get(q.tag)!;
      // The fixture's box is thick along x, wide along y and long along z.
      const [along, across] = q.turned ? [a.v, a.u] : [a.u, a.v];
      expect(along.map(Math.abs)).toEqual([0, 0, 1]);
      expect(across.map(Math.abs)).toEqual([0, 1, 0]);
    }
    expect([...m.axes!.keys()].sort()).toEqual(placed.map((q) => q.tag).sort());
  });
});
