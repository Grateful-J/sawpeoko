import type { Sizes } from "./cabinet.js";
/** What a project says once for every cabinet; a field that is absent is left to each one. */
export interface Shared { front?: "overlay" | "inset"; gap?: number; hingeClose?: "soft" | "self"; shelfType?: "adjustable" | "fixed"; hingeMarks?: boolean }
export const SHARED: { front: Record<"overlay" | "inset", string>; hingeClose: Record<"soft" | "self", string>; shelfType: Record<"adjustable" | "fixed", string>; hingeMarks: Record<"on" | "off", string> };
export const GAP_MAX: number;
export const SHARED_KEYS: readonly ["front", "gap", "hingeClose", "shelfType", "hingeMarks"];
export function readShared(raw: unknown): Shared | null;
export function withMarks(shared: Shared | null): Shared;
export function sharedPatch(s: Sizes, shared: Shared | null | undefined): Partial<Sizes>;
export function sharedDiffers(s: Sizes, shared: Shared | null | undefined): string | null;
export function markShared(s: Sizes, shared: Shared | null | undefined): Sizes;
