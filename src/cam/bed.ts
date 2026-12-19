// Where the bed's T-tracks lie under a sheet: measured once at the machine and kept on this device.
// Nothing is assumed. Until both tracks are measured, and agree with the maker's spacing, Sawhorse
// gives no screw holes (src/nesting/holdDown.ts).

/** Between the middles of two T-tracks, mm: Carbide 3D, Shapeoko 5 Pro, 4.04 in
 * (docs/research/hold-down-sources.md). */
export const TRACK_PITCH = 102.6;
/** How far off the maker's spacing a measured one may be, mm a space: a rounded inch reading passes,
 * a track counted wrong or read at its edge does not. */
const OFF = 0.5;

export interface Bed {
  /** From the sheet's left edge (X zero) to the middle of the first and of the last track under it, mm. */
  first: number;
  last: number;
  /** Between two tracks as measured. */
  pitch: number;
}

/** What Project setup keeps: the holes on or off, and the two measurements as typed (null: none). */
export interface BedSetup {
  on: boolean;
  first: number | null;
  last: number | null;
}
export const NO_BED: BedSetup = { on: false, first: null, last: null };

/** The bed from its two measurements, or what is wrong with them. */
export function bedOf(first: number | null, last: number | null): { ok: true; bed: Bed } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (first === null || last === null || !Number.isFinite(first) || !Number.isFinite(last)) return no("Measure to the middle of the first and the last T-track.");
  // The first track under the sheet is less than a whole space from its edge.
  if (first < 0 || first > TRACK_PITCH) return no("The first T-track is 0 to 4.04 in (102.6 mm) from the sheet's left edge. Measure again.");
  const spaces = Math.round((last - first) / TRACK_PITCH);
  if (spaces < 1) return no("The last T-track must be to the right of the first. Measure again.");
  const pitch = (last - first) / spaces;
  if (Math.abs(pitch - TRACK_PITCH) > OFF) return no("Those two are not a whole number of T-track spaces apart (4.04 in, 102.6 mm each). Measure again.");
  return { ok: true, bed: { first, last, pitch } };
}

const KEY = "sawhorse.cam.bed";

/** Settings from anything (a stored value, junk): what cannot be read is off, or not measured. */
export function readBed(v: unknown): BedSetup {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  const mm = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  const b = { on: o.on === true, first: mm(o.first), last: mm(o.last) };
  return { ...b, on: b.on && bedOf(b.first, b.last).ok };
}

export function loadBed(): BedSetup {
  try {
    return readBed(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return { ...NO_BED };
  }
}

/** False: this device keeps nothing, so the setting could not be saved. */
export function saveBed(b: BedSetup): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
    return true;
  } catch {
    return false;
  }
}
