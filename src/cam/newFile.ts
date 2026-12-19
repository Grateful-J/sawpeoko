// A new file starts on the sheets its first cabinet is drawn for. The cabinet panel takes Project
// setup's thicknesses in every file; the sheets and the nesting are the file's own, and a blank one
// had the stock library's: 4 x 8, 23/32 in, parts 1/8 in apart. One cabinet drawn at 0.780 in was then
// refused at the cut file, by a person who had set everything up.
import { lumberOps } from "../nesting/cnc";
import { applyFromLibrary } from "../nesting/settingsQueue";
import type { EditResult } from "../kernel/client";
import type { KernelOp, StockLibrary } from "../kernel/types";
import { shopSetup, startingSheets, stockPlan, type ProjectSetup } from "./project";
import { profileBit } from "./shop";
import type { Shop } from "./store";

/** The answers a new file starts from: this computer's Project setup, or this shop's starting one; a sheet not measured yet
 * at its starting thickness. */
export function newFileSetup(kept: ProjectSetup | null, metric: boolean): ProjectSetup {
  const s = kept ?? shopSetup();
  const t = startingSheets(metric);
  return { ...s, thickness: { carcass: s.thickness.carcass ?? t.carcass, box: s.thickness.box ?? t.box, back: s.thickness.back ?? t.back } };
}

/** The sheets, the nesting and the ladder's 2x4s of a new file, as one edit of a blank one. */
export function newFileOp(lib: StockLibrary, kept: ProjectSetup | null, shop: Shop, metric: boolean): KernelOp {
  const s = newFileSetup(kept, metric);
  const { op } = stockPlan(lib, s, metric, profileBit(shop)?.diameter ?? null, shop.tools);
  const ladder = s.heights?.ladderStock === "lumber" ? [] : lumberOps(lib, metric);
  return { op: "batch", ops: [...(op.op === "batch" ? op.ops : [op]), ...ladder] };
}

/** The kernel, as far as a new file needs it. */
export interface NewFileKernel {
  stockLibrary(): Promise<StockLibrary>;
  apply(op: KernelOp): Promise<EditResult>;
  saveShz(displayUnits: string, thumbnail: Uint8Array): Promise<Uint8Array>;
  openShz(bytes: Uint8Array): Promise<EditResult>;
}

/** A blank document set up as above. It is saved and opened again, so it starts with nothing to undo: an Undo back to the
 * beginning must not put the wrong sheets back. */
export async function setUpNewFile(k: NewFileKernel, kept: ProjectSetup | null, shop: Shop, units: string, metric: boolean): Promise<EditResult> {
  await applyFromLibrary(k, (lib) => newFileOp(lib, kept, shop, metric));
  return k.openShz(await k.saveShz(units, new Uint8Array()));
}
