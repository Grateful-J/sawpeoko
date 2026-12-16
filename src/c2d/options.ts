// What the person tells the checker that the file cannot say: how the parts are held, how far a
// through cut goes past the bottom, and whether the sheet's face chips easily. Kept on this
// device (options-store.ts); a missing or odd value is the shop's default.

export const HOLDS = ["unsaid", "tabs", "skin", "other"] as const;
export type Hold = (typeof HOLDS)[number];

export interface CheckOptions {
  /** How the parts are held when the outline frees them. "unsaid": the person does not say. */
  hold: Hold;
  /** How far a through cut goes past the bottom of the sheet, mm (default 0.5; allowed 0.3 to 3). */
  through: number;
  /** The sheet's face chips easily (melamine, laminate, veneer). Default false. */
  chips: boolean;
}

/** The shortest and longest "through" allowed (mm). */
export const THROUGH_MIN = 0.3;
export const THROUGH_MAX = 3;

/** What a check assumes when its caller says nothing. */
export const DEFAULT_OPTIONS: CheckOptions = { hold: "unsaid", through: 0.5, chips: false };
/** What a person starts with: parts held by tabs (the owner's choice, 2026-12-15). */
export const START_OPTIONS: CheckOptions = { ...DEFAULT_OPTIONS, hold: "tabs" };

/** A number held to the allowed range for "through". */
export const clampThrough = (n: number): number => Math.min(THROUGH_MAX, Math.max(THROUGH_MIN, n));

/** Options from anything (a stored value, junk): each field that is missing or out of range is the one a person starts with. */
export function readOptions(v: unknown): CheckOptions {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  const through = typeof o.through === "number" && Number.isFinite(o.through) && o.through >= THROUGH_MIN && o.through <= THROUGH_MAX ? o.through : START_OPTIONS.through;
  return {
    hold: HOLDS.find((h) => h === o.hold) ?? START_OPTIONS.hold,
    through,
    chips: typeof o.chips === "boolean" ? o.chips : START_OPTIONS.chips,
  };
}
