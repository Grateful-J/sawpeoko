// Which stickers an export puts in each sheet's folder: this export's sheets with a file, each part
// that Shop Mode would print, with the reference and scan code Shop Mode gives it.
import { expect, it, vi } from "vitest";
import { LABELS_COMMAND } from "../io/sheetScripts";
import type { CutLog, LogSheet } from "./record";
import { LABELS_PAGE, sheetLabels, sheetTickets } from "./sheetLabels";
import { ticket } from "./tickets";

const drawn = vi.hoisted(() => ({ layout: null as null | { roll: { across: number; feed: number }; idFirst: boolean }, pages: [] as unknown[][] }));
vi.mock("./phones", () => ({ findShop: async () => null, sidebarLink: () => null }));
vi.mock("./b1Label", async (real) => ({ ...(await real<typeof import("./b1Label")>()), lastLayout: () => drawn.layout, renderLabel: (_t: unknown, _u: unknown, _l: unknown, roll: unknown) => roll }));
vi.mock("./printFile", () => ({
  printFile: async (...a: unknown[]) => { drawn.pages.push(a); return new Uint8Array(); },
}));

const batch = "4187e52e-2222-4333-8444-555555555555";
const old = "11111111-2222-4333-8444-555555555555";
const part = (no: number, tag: string, more = {}) => ({ id: `${no}:${tag}`, tag, cab: "C1 · Drawers", name: "Bottom", material: "Birch", at: [0, 0, 100, 100] as [number, number, number, number], shape: { s: [560, 30000, 50000] as [number, number, number] }, ...more });
const sheet = (no: number, b: string, parts: LogSheet["parts"], more: Partial<LogSheet> = {}): LogSheet => ({ no, batch: b, kind: "sheet", stock: "4 x 4 sheet, 1/4", material: "Birch", size: [560, 121920, 121920], file: `S${no} - 5.60 mm.c2d`, parts, ...more });
const plan: CutLog = { id: "job", v: 1, rev: 2, top: 25, first: [], at: new Date(0).toISOString(), sheets: [
  sheet(16, old, [part(16, "318")], { cut: "2026-12-20" }),
  sheet(1, batch, [part(1, "39")], { kind: "board", file: undefined }),
  sheet(24, batch, [part(24, "108b"), part(24, "108c", { bad: 1 })]),
  sheet(25, batch, [part(25, "225"), part(25, "245")]),
] };

it("gives each of this export's sheets with a file the stickers Shop Mode prints for it", () => {
  const got = sheetTickets(plan, batch);
  expect([...got.keys()]).toEqual([24, 25]);
  // The failed piece is not printed; the rest in the order they are on the sheet.
  expect(got.get(24)!.map((t) => t.ref)).toEqual(["4187E52E S24 #108b"]);
  expect(got.get(25)!.map((t) => t.ref)).toEqual(["4187E52E S25 #225", "4187E52E S25 #245"]);
  // The same scan code Shop Mode finds the piece by, and its phone card opens.
  expect(got.get(25)![0].scan).toBe(ticket(plan.sheets[3], plan.sheets[3].parts[0]).scan);
  expect(got.get(25)![0].scan).toMatch(/^SHOP-[0-9A-F]+$/);
  expect(sheetTickets(plan, "22222222-2222-4333-8444-555555555555").size).toBe(0);
});

it("is the page Print labels.command opens", () => {
  expect(LABELS_COMMAND).toContain(`page="$here/${LABELS_PAGE}"`);
});

it("draws each page for both rolls, the chosen one shown, and saves only a roll someone chose", async () => {
  const UNITS = "sixteenth" as const;
  type Draw = (i: number) => { canvas: unknown };
  const rollsOf = () => drawn.pages.map(([roll, , draw, , also]) => [roll, (draw as Draw)(0).canvas, ...(also as { roll: unknown; draw: Draw }[]).map((o) => [o.roll, o.draw(0).canvas])]);
  // Nothing chosen on this computer or the server: the first roll shown, the other there too, nothing to save.
  drawn.pages = [];
  const none = await sheetLabels(plan, batch, UNITS);
  expect(none).toMatchObject({ roll: { across: 40, feed: 20 }, kept: false, chosen: false });
  expect(rollsOf()).toEqual([24, 25].map(() => [{ across: 40, feed: 20 }, { across: 40, feed: 20 }, [{ across: 50, feed: 30 }, { across: 50, feed: 30 }]]));
  // The roll last used in Shop Mode here is shown and saved for the job.
  drawn.pages = [];
  drawn.layout = { roll: { across: 50, feed: 30 }, idFirst: true };
  const kept = await sheetLabels(plan, batch, UNITS);
  expect(kept).toMatchObject({ roll: { across: 50, feed: 30 }, idFirst: true, kept: false, chosen: true });
  expect(rollsOf()[0]).toEqual([{ across: 50, feed: 30 }, { across: 50, feed: 30 }, [{ across: 40, feed: 20 }, { across: 40, feed: 20 }]]);
  drawn.layout = null;
});
