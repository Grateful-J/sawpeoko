export interface Prism { min: [number, number, number]; max: [number, number, number]; why?: string; fix?: string }
/** What stands in a tall pull-out's box, heights from its bottom. `clear` the height of each level. */
export function pullOutBox(o: { high: number; floor: number; ds: number; gd: number; nl: number; inside: number; bit: number; fit: number; panelGap: number; metric: boolean; down: (m: number) => number }): {
  sideH: number; backTop: number; clear: number;
  shelf: null | { z0: number; size: [number, number, number]; prisms: Prism[]; y: number; sub: Prism; back: Prism; rail: [number, number, number] };
};
