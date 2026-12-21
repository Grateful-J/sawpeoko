// The one button under "4 x 4 sheet, 3/4 is 23/32 in, 1/16 in thicker": the parts are drawn for another sheet than the file has.
// Either the drawn sheets are the ones in Project setup and the file was never set up with them, or the person measured them now.
import { cncSheet, setupProblem, stockPlan, type ProjectSetup } from "../cam/project";
import { profileBit, toolById } from "../cam/shop";
import type { Shop } from "../cam/store";
import type { StockLibrary } from "../kernel/types";
import { asDrawnOps, type NestProblem } from "./cnc";
import { exactU, type Units } from "./format";

/** Thicknesses the nesting calls one sheet (0.1 mm, cnc.ts). */
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-4;

/** Whether `setup`'s sheets are what these parts are drawn for and the file lacks one of them: then Project setup puts it right,
 * with the sheet size and the spacing too. Not when the file has them already: setting it up again would change nothing. */
export function onSetupSheets(lib: StockLibrary, problems: readonly NestProblem[], setup: ProjectSetup): boolean {
  const own = [...Object.values(setup.thickness), ...setup.moreCarcass.map((x) => x.thickness), setup.dealer?.thickness].filter((t): t is number => typeof t === "number");
  const drawn = problems.flatMap((p) => (p.sheet ? [p.sheet.drawn] : []));
  const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6;
  const sheet = lib.settings.blank ? lib.settings.sheetSize : cncSheet(setup);
  if (!sheet) return false;
  const has = (t: number) => lib.stocks.some((x) => x.kind === "sheet" && near(x.thickness, t) && same(x.width, sheet.width) && same(x.length, sheet.length));
  return drawn.length > 0 && drawn.every((t) => own.some((x) => near(x, t))) && drawn.some((t) => !has(t));
}

/** Repair only the open document. Project answers can come from another computer.
 * They do not confirm a measurement or replace this device's shop settings.
 * Read the workholding limits from the queued library, as Project setup does when opened. */
export function repairSheets(lib: StockLibrary, setup: ProjectSetup, shop: Shop, metric: boolean) {
  const { blank, sheetSize } = lib.settings;
  const sheet = blank ? sheetSize : setup.sheet;
  if (!sheet) throw new Error("Set the maximum blank size in Project setup.");
  const { cutout, pocket, narrow, hole } = shop.jobs.tools;
  const current = {
    ...setup, rip48X: blank ? false : setup.rip48X, profile: shop.profileTool, pocket, narrow, hole,
    owned: shop.tools.filter(t => t.confirmedOwned).map(t => t.id),
    cnc: !!blank || setup.cnc, sheet, blank,
  };
  // A separate cutout cutter can be wider than the four bits in Project setup.
  const extra = cutout === null ? 0 : toolById(shop, cutout)?.diameter;
  if (blank && cutout !== null && !extra) throw new Error("Check the cutout bit diameter in CNC setup.");
  const reserve = Math.max(blank?.bit ?? 0, extra ?? 0);
  const problem = setupProblem(current, shop.tools, reserve);
  if (problem) throw new Error(problem);
  return stockPlan(lib, current, metric, profileBit(shop)?.diameter ?? null, shop.tools, reserve).op;
}

/** "Set sheets to 0.78 in and 0.21 in", or null when no sheet can be set (one whose parts are drawn at two thicknesses). */
export function setSheetsLabel(lib: StockLibrary, problems: NestProblem[], units: Units): string | null {
  const { drawn } = asDrawnOps(lib, problems);
  if (!drawn.length) return null;
  const said = drawn.map((t) => exactU(t, units));
  return `Set ${said.length > 1 ? "sheets" : "the sheet"} to ${said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : said[0]}`;
}
