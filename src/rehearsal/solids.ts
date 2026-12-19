// Keep the very same faces used by the nester. Only the review retains them,
// and only until the checks finish. No second trip through the kernel.
import type { Part } from "../../plugins/cabinet-generator/cabinet.js";
import { apply, applyVector, invert, type Frame } from "../../plugins/cabinet-generator/row.js";
import type { FaceInfo, Nesting, V3 } from "../kernel/types";
import { measureNest, type Measurer } from "../nesting/measure";

export async function measureJob(k: Measurer, objects: { id: number; parent: number | null }[], n: Nesting) {
  const owners = new Map(objects.map((o) => [o.id, o.parent]));
  const solids = new Map<number, FaceInfo[]>();
  const m = await measureNest(
    {
      faces: async (id) => {
        const faces = await k.faces(id);
        const node = owners.get(id);
        if (node != null) {
          const group = solids.get(node);
          if (group) for (const face of faces) group.push(face);
          else solids.set(node, [...faces]);
        }
        return faces;
      },
      outline: (kind, id, i) => k.outline(kind, id, i),
      cutList: k.cutList?.bind(k),
    },
    objects,
    n,
  );
  return { ...m, solids };
}
export type MeasuredJob = Awaited<ReturnType<typeof measureJob>>;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Compare plane positions and total areas, not the number of faces: importing
// joins coplanar patches. Equal-volume grooves shifted along a panel have
// different side planes. Volume also checks the non-axis-aligned surfaces.
function surface() {
  const planes = [new Map<number, number>(), new Map<number, number>(), new Map<number, number>()];
  let volume = 0;
  function add(p: V3, area: V3) {
    volume += dot(p, area) / 3;
    const size = Math.hypot(...area);
    if (!(size > 0 && Number.isFinite(size))) volume = NaN;
    const axis = area.findIndex((v) => Math.abs(v) >= size * (1 - 1e-10));
    if (axis < 0) return;
    // Plane and area comparison tolerances cover floating point transformations only.
    const key = p[axis];
    const list = planes[axis];
    list.set(key, (list.get(key) ?? 0) + size);
  }
  function sorted(axis: number) {
    const groups: { at: number; area: number }[] = [];
    for (const [at, area] of [...planes[axis]].sort(([a], [b]) => a - b)) {
      const last = groups.at(-1);
      if (last && Math.abs(last.at - at) < 1e-8) last.area += area;
      else groups.push({ at, area });
    }
    return groups;
  }
  return { sorted, add, volume: () => Math.abs(volume) };
}

export function agreesWithPlan(mesh: Part["mesh"], world: Frame, faces: FaceInfo[] | undefined) {
  if (!faces?.length) return false;
  const planned = surface(),
    measured = surface(),
    local = invert(world);
  for (const rings of mesh.faces) {
    const area: V3 = [0, 0, 0];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const v = cross(mesh.positions[ring[i]], mesh.positions[ring[(i + 1) % ring.length]]);
        for (let k = 0; k < 3; k++) area[k] += v[k] / 2;
      }
    planned.add(mesh.positions[rings[0][0]], area);
  }
  for (const f of faces) {
    const normal = applyVector(local, f.normal);
    measured.add(apply(local, f.origin), normal.map((v) => v * f.area) as V3);
  }
  if (!(Math.abs(planned.volume() - measured.volume()) < 1e-11)) return false;
  return [0, 1, 2].every((i) => {
    const a = planned.sorted(i),
      b = measured.sorted(i);
    return a.length === b.length && a.every((v, k) => Math.abs(v.at - b[k].at) < 1e-8 && Math.abs(v.area - b[k].area) < 1e-9);
  });
}
