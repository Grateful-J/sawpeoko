export type Look = "bar" | "arch" | "knob" | "cup";
export type Place = "upperDoor" | "upperDrawer" | "lowerDoor" | "lowerDrawer";
export type PullFinish = "champagne" | "black" | "nickel" | "chrome" | "bronze";
/** What a place takes: a drawn style, the Goldenwarm edge pull, or holes that are drilled and not drawn. */
export type PlacePick = Look | "edge" | "holes";
export interface PullStyle extends Record<Place, PlacePick> {
  finish: PullFinish;
}
export const LOOKS: Record<Look, string>;
export const DOOR_LOOKS: Look[];
export const DRAWER_LOOKS: Look[];
export const PULL_FINISHES: Record<PullFinish, { label: string; color: [number, number, number, number] }>;
export const PLACES: Place[];
export function isDoorPlace(p: Place): boolean;
export function readStyle(raw: unknown, pilot: boolean): PullStyle | null;
export function styleOf(pulls: { style?: PullStyle; goldenwarm?: unknown }): PullStyle;
