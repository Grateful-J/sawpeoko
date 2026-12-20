// @ts-check
// A tall pull-out: one drawer front with two open levels behind it, reached from both sides. It is the drawer box the trash pull-out has (low
// sides, a tall front and back) with a shelf where that has its bin frame, and a rail along each side of the shelf. The shelf goes in a dado in
// the sub-front and through a slot in the back: a dado in the back would need it turned over, since its rear face has the runners' hook holes.
// Only a cabinet cut to a space asks for one (voidbox.js). Pure geometry: cabinet.js makes the parts. Tested in src/plugins/cabinet-pullout.test.ts.

const IN = 0.0254;
const MM = 0.001;
/** How tall the box's own sides are, low so things are lifted over them. Blum's hooks need 60 mm; the rest is a starting value. @param {boolean} metric */
const sideHigh = (metric) => (metric ? 65 * MM : 2.5 * IN);
/** The least height each of the two levels is worth having; under it there is one. A starting value. */
const LEAST_LEVEL = 5 * IN;
/** The shelf's tongue stops this far short of the box's sides, as the bin frame's does, with `WEB` of wood left at each end of its slot. A starting value. */
const MARGIN = IN;

/** @typedef {{ min: [number, number, number], max: [number, number, number], why?: string, fix?: string }} Prism */
/**
 * What stands in the box. Heights are from the bottom of the box.
 * @param {{ high: number, floor: number, ds: number, gd: number, nl: number, inside: number, bit: number, fit: number, panelGap: number, metric: boolean, down: (m: number) => number }} o
 * `high` the box's height, `floor` the top of its bottom's groove, `ds` its sheet, `gd` how deep its grooves are, `nl` its length, `down` rounds to the shop's step
 * @returns {{ sideH: number, backTop: number, clear: number, shelf: null | { z0: number, size: [number, number, number], prisms: Prism[], y: number, sub: Prism, back: Prism, rail: [number, number, number] } }}
 * `clear` the height of each level, `sub` and `back` the cuts the shelf goes in (the back's from its own bottom edge)
 */
export function pullOutBox({ high, floor, ds, gd, nl, inside, bit, fit, panelGap, metric, down }) {
  const sideH = sideHigh(metric);
  if (high < sideH + IN) throw new Error("The pull-out is too short for a drawer box: make it taller.");
  const z0 = down(floor + (high - floor - ds) / 2);
  const clear = Math.min(z0 - floor, high - z0 - ds);
  if (clear < LEAST_LEVEL) return { sideH, backTop: sideH, clear: high - floor, shelf: null };
  if (!(inside - 2 * MARGIN > 2 * IN)) throw new Error("The pull-out is too narrow for its shelf.");
  // Its lip is as high as the box's sides stand over their bottom.
  const rail = down(ds + sideH - floor);
  const front = gd - panelGap;
  const behind = front + nl - 2 * ds;
  const long = behind + ds;
  const notch = { why: "back corner notched for the shelf's tongue", fix: "no setting removes it: the tongue runs through the back's slot" };
  return {
    sideH, backTop: z0 + rail, clear,
    shelf: {
      z0, size: [inside, long, ds], y: ds - front,
      prisms: [{ min: [0, behind, 0], max: [MARGIN, long, ds], ...notch }, { min: [inside - MARGIN, behind, 0], max: [inside, long, ds], ...notch }],
      sub: { min: [0, ds - gd, z0 - fit / 2], max: [inside, ds, z0 + ds + fit / 2] },
      back: { min: [MARGIN - bit, 0, z0 - fit / 2 - floor], max: [inside - MARGIN + bit, ds, z0 + ds + fit / 2 - floor], why: "slot in the back for the shelf's tongue" },
      rail: [ds, nl, rail],
    },
  };
}
