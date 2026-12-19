import type { Sizes } from "./cabinet.js";
import type { Project } from "./project.js";
export interface Difference {
  text: string;
  fix: "kick" | "facing" | "stock" | "height" | "pulls" | "shared" | "shop" | "sheets" | null;
  label?: string;
  kind?: "base" | "wall" | "tall";
  want?: number;
}
export function differences(s: Sizes, project: Project | null, say: (m: number) => string, len?: (m: number) => string, metric?: boolean): Difference[];
export function grouped(list: { id: number; name: string; lines: Difference[] }[], keep?: (l: Difference) => boolean): { line: Difference; cabs: { id: number; name: string }[] }[];
export function who(names: string[]): string;
export function sayBoth(a: number, b: number, metric: boolean): [string, string];
export function hungHigher(s: Sizes, z: number, project: Project | null): boolean;
