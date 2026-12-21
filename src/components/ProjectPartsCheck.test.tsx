import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { defaultSetup, drawnCheck, stockPlan } from "../cam/project";
import { thicknessMismatches } from "../nesting/cnc";
import { smallNesting, sheetPiece } from "../nesting/fixture";
import { ProjectPartsCheck } from "./ProjectPartsCheck";

afterEach(cleanup);
const IN = 0.0254;
const setup = { ...defaultSetup(), rip48X: false, trackSaw: true, thickness: { carcass: 0.019, box: null, back: 0.25 * IN } };

it("counts copies and unplaced parts separately, skips lumber and keeps unplaced rows out of matching totals", () => {
  const n = smallNesting();
  const sheet = n.pieces[1];
  sheet.saw = true;
  sheet.placements = Array.from({ length: 10 }, (_, i) => ({ ...sheet.placements[0], copy: i + 1 }));
  n.unplaced.push({ ...n.unplaced[0], sheet: true, name: "Back panel", stock: sheet.stock, size: sheet.placements[0].size });
  const before = JSON.stringify(n);
  const plan = stockPlan(n.library, setup, false, null);
  const rows = drawnCheck(n, setup, plan);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ count: 10, parts: ["Back panel"], status: "ok" });
  expect(rows[1]).toMatchObject({ count: 1, status: "unplaced" });
  render(<ProjectPartsCheck rows={rows} units="sixteenth" />);
  expect(screen.getByRole("heading").textContent).toContain("11 total · 1 to review");
  const list = within(screen.getByRole("list", { name: "Parts by thickness" })).getAllByRole("listitem");
  expect(list[0].textContent).toContain("Unplaced");
  expect(list[1].textContent).toContain("10 parts · 1/4 in");
  expect(JSON.stringify(n)).toBe(before);
});

it("checks the assigned sheet even when another sheet would fit and follows renames", () => {
  const n = smallNesting();
  const s = { ...setup, carcassName: "White", moreCarcass: [{ name: "Oak", thickness: 0.018 }] };
  const stock = (name: string, thickness: number) => ({ ...n.library.stocks[0], name, thickness, width: 48 * IN, length: 48 * IN });
  n.library.stocks = [stock("Plywood", 0.019), stock("4 x 4 sheet, 3/4 (Oak)", 0.018)];
  const plan = stockPlan(n.library, s, false, null);
  n.pieces = [...n.library.stocks, stock("Other", 0.018)].map(st => {
    const p = sheetPiece();
    p.stock = st.name;
    p.placements[0].size[0] = 0.018;
    return p;
  });
  const rows = drawnCheck(n, s, plan);
  expect(rows.map(r => [r.stock, r.status])).toEqual([
    ["4 x 4 sheet, 3/4 (White)", "off"], ["4 x 4 sheet, 3/4 (Oak)", "ok"], ["Other", "none"],
  ]);
  render(<ProjectPartsCheck rows={rows} units="half_mm" />);
  expect(screen.getByText(/1 mm thicker/)).toBeTruthy();
});

it("checks both sides of the inclusive 0.1 mm boundary identically in preview and CNC warnings", () => {
  const n = smallNesting();
  n.pieces = [sheetPiece()];
  const sheet = n.pieces[0];
  for (const t of [6, 12, 18, 19, 20]) {
    sheet.thickness = t / 1000;
    n.library = { ...n.library, stocks: [{ ...n.library.stocks[0], thickness: sheet.thickness }] };
    const s = { ...setup, thickness: { carcass: sheet.thickness, box: null, back: null } };
    const plan = stockPlan(n.library, s, false, null);
    for (const delta of [-101, -100, -99, 0, 99, 100, 101]) {
      sheet.placements[0].size[0] = (t + delta / 1000) / 1000;
      const ok = Math.abs(delta) <= 100;
      expect(thicknessMismatches(n)).toHaveLength(ok ? 0 : 1);
      expect(drawnCheck(n, s, plan)[0].status).toBe(ok ? "ok" : "off");
    }
  }
});

it("does not reassign MDF by thickness, but honors an explicitly named MDF sheet", () => {
  const n = smallNesting();
  const plywood = { ...n.library.stocks[0], name: "4 x 8 sheet, 3/4", thickness: 23 / 32 * IN };
  const mdf = { ...plywood, name: "4 x 8 MDF, 3/4", thickness: 0.75 * IN };
  const library = { ...n.library, stocks: [mdf, plywood] };
  const base = { ...setup, thickness: { carcass: 0.752 * IN, box: null, back: null } };
  const plain = stockPlan(library, base, false, null);
  expect(plain.byStock.has(mdf.name)).toBe(false);
  expect(plain.byStock.get(plywood.name)?.thickness).toBe(0.752 * IN);
  const two = stockPlan(library, { ...base, carcassName: "White", moreCarcass: [{ name: "Plain", thickness: 0.75 * IN }] }, false, null);
  expect(two.byStock.has(mdf.name)).toBe(false);
  const named = stockPlan(library, { ...base, carcassName: "Painted MDF" }, false, null);
  expect(named.byStock.get(mdf.name)?.stock).toContain("Painted MDF");
  expect(named.byStock.has(plywood.name)).toBe(false);
});

it("claims for short CNC blanks only a sheet lying the same way, and still no MDF", () => {
  const n = smallNesting();
  const sheet = (name: string, width: number, length: number) => ({ ...n.library.stocks[0], name, thickness: 0.75 * IN, width: width * IN, length: length * IN });
  const library = { ...n.library, stocks: [sheet("MDF, 3/4", 47, 48), sheet("Turned", 48, 47), sheet("Plywood", 47, 48)] };
  const s = { ...setup, sheet: { width: 47 * IN, length: 48 * IN }, thickness: { carcass: 0.752 * IN, box: null, back: null } };
  const blank = { x: false, size: 45 * IN, band: 0.5 * IN, error: 0.25 * IN };
  const claimed = (b?: typeof blank) => [...stockPlan(library, { ...s, trackSaw: false, blank: b }, false, 0.25 * IN).byStock.keys()];
  expect(claimed(blank)).toEqual(["Plywood"]);
  expect(claimed()).toEqual(["Turned"]);
});
