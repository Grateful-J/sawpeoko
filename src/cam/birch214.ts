// Owner's 2026-12-26 #214E trial and Carbide Create plunge setting, docs/HARDWARE-TESTS.md.
// Only the full-width outline has been tried. Keep the original tool for every other operation.
import type { StockPiece } from "../kernel/types";
import { SHAPEOKO_5_PRO_4X4 } from "./data";
import { materialFor } from "./jobs";
import { CUSTOM_ROUTER, pushOf, type Shop } from "./store";
import { pastUpcut, type Tool } from "./tools";
import { V24 } from "./v20Stock";

const trial = { pass: .00635, feed: 2126, plunge: 350.52, rpm: 18000, length: 75 } as const;
const same = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-9;

export function birch214(shop: Shop, tool: Tool, name: string, piece: Pick<StockPiece, "stock" | "thickness">, finish: boolean) {
  if (shop.jobs.birch214 !== true || finish || name !== "PROFILE_THRU" || tool.id !== "c3d-214-compression-8"
    || !piece.stock.endsWith(" (Plain birch)") || !same(piece.thickness, V24.carcass)) return null;

  // Only replace the original library estimate. Never discard a different measurement.
  const legacy = same(tool.upcut, .009525) && same(tool.upcutTol, .001);
  const bit = legacy ? { ...tool, upcut: .006, upcutTol: null } : tool;
  let problem: string | null = null;
  if (shop.machine !== SHAPEOKO_5_PRO_4X4.id || shop.router !== CUSTOM_ROUTER || shop.rpm !== trial.rpm || !shop.collets?.some(c => same(c, .008)))
    problem = "Check the Shapeoko 5 Pro, VFD spindle, 8 mm collet and 18,000 RPM for the #214E trial.";
  else if (!bit.confirmedOwned || bit.type !== "compression" || bit.flutes !== 2 || !same(bit.diameter, .008)
    || !same(bit.shank, .008) || !same(bit.cuttingLength, .026) || !same(bit.upcut, .006) || (pastUpcut(bit) ?? Infinity) > trial.pass)
    problem = "Verify the two-flute 8 mm #214E with 26 mm flutes and a 6 mm up-cut before using three passes.";
  else if (pushOf(shop, bit.id, materialFor(shop.jobs, piece.stock)) !== 1)
    problem = "Clear the #214E feed adjustment before using three passes.";
  return { ...trial, bit, problem };
}
