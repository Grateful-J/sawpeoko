import type { Sizes } from "./cabinet.js";
export function waysOut(s: Sizes, metric: boolean, say: (m: number) => string): { label: string; sizes: Sizes }[];
export function binsThatFit(s: Sizes, metric: boolean): Sizes;
