import type { Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
export interface Remeasured {
  part: "carcass" | "doors" | "drawer boxes" | "back";
  from: number;
  to: number;
}
export const NEAR: number;
export function remeasured(s: Sizes, project: Project | null): { sizes: Sizes; changed: Remeasured[] };
