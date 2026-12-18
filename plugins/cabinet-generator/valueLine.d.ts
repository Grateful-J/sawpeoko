import type { Sizes } from "./cabinet.js";
import type { Frame } from "./row.js";
import type { V3 } from "./mesh.js";

export function savedMarks(s: Sizes, metric: boolean, world: Frame, faces: { area: number; normal: V3; centroid: V3 }[]): Sizes["valueLineMarks"];
