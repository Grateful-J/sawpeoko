/** Pulls the app knows by name, for Project setup > Cabinets > pulls ("Use a saved pull" > "Known pulls").
 * Pure data: nothing here is read back from a project, and nothing is stored in one. Picking an edge pull opens the project pilot settings. Every number cites docs/research/pulls-sources.md. */

const MM = 0.001;

export interface KnownPull {
  id: string;
  name: string;
  maker: string;
  /** Hole spacing, metres. */
  spacing: number;
  /** The pull hole to set, metres; absent when the sources do not give one. */
  hole?: number;
  /** How it mounts: over the front's top edge ("edge"), or through the front's face ("face"). */
  mount: "edge" | "face";
  /** One short line shown under the rule. */
  note: string;
}

export const KNOWN_PULLS: readonly KnownPull[] = [
  {
    id: "goldenwarm-ls7030-128-bronze",
    name: "Goldenwarm edge pull 128 mm, champagne bronze (LS7030)",
    maker: "Goldenwarm",
    // 5'' (128 mm) hole centers: docs/research/pulls-sources.md, "Hole centers used" (maker's page).
    spacing: 128 * MM,
    mount: "edge",
    note: "Rear blind pilots only. Measure the centerline setback, pilot diameter and depth in Project setup.",
  },
];

/** A known pull by its id, or undefined. */
export function knownPull(id: string): KnownPull | undefined {
  return KNOWN_PULLS.find((k) => k.id === id);
}
