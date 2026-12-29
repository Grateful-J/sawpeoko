import { expect, test, type Page } from "@playwright/test";
import { drawRoom, drawRun, fld, note, openSection, roomPanel, solidsNow, start } from "./kitchen";

// Two runs that leave the corner between them empty: 24 x 24 in of floor behind both tops. The countertop fills it to the walls, its
// area is in the total, and the estimate is worked out from that. (docs/OWNER-DECISIONS.md, 2026-12-29.)

const table = (page: Page) => page.locator(`[data-panel="${roomPanel}"] [data-table="topTable"]`);
/** The slabs, each as its bounds in inches: what lies from the cabinets' top (34 1/2) to 36. */
const slabs = async (page: Page) => (await solidsNow(page)).filter((x) => Math.abs(x.min[2] - 34.5) < 0.01 && Math.abs(x.max[2] - 36) < 0.01).map((s) => [...s.min.slice(0, 2), ...s.max.slice(0, 2)].map((v) => Math.round(v * 100) / 100).join(" "));

test("the countertop fills an empty corner to the walls, and the estimate follows", async ({ page }) => {
  test.setTimeout(90_000);
  await start(page, true);
  await drawRoom(page, 96, 72);
  await drawRun(page, [24, 1, 0], [60, 1, 0], /^36\b/, "48", "A");
  await drawRun(page, [1, 24, 0], [1, 60, 0], /^36\b/, "40", "B");
  await expect.poll(() => slabs(page)).toHaveLength(3);
  expect(await slabs(page)).toContain("0 0 24 24");

  // A is 48 x 25, B 40 x 25, the corner 24 x 24; A and B share one square inch: 1200 + 1000 + 576 - 1 = 2775 sq in, 19.3 sq ft.
  await openSection(page, "tops", roomPanel);
  await expect(table(page)).toContainText("To the walls4.0 sq ft");
  await expect(table(page)).toContainText("Total19.3 sq ft");
  // 15% more to start: 22.2. At $100 a sq ft: 1927 to 2216, to the nearest ten.
  await expect(note(page, roomPanel, "topStone")).toContainText("Stone to allow for: 22.2 sq ft.");
  const price = fld(page, roomPanel, "topPrice");
  await price.fill("100");
  await price.press("Enter");
  await expect(note(page, roomPanel, "topCost")).toContainText("About $1,930 to $2,220 installed at $100 a sq ft.");
  const waste = fld(page, roomPanel, "topWaste");
  await waste.fill("0");
  await waste.press("Enter");
  await expect(note(page, roomPanel, "topCost")).toContainText("About $1,930 installed at $100 a sq ft.");

  // Off: the corner is open again, and the panel says what is not counted. One undo brings it back.
  await fld(page, roomPanel, "topFill").click();
  await expect.poll(() => slabs(page)).toHaveLength(2);
  await expect(note(page, roomPanel, "topGaps")).toContainText("Gaps at the walls are not counted: 4.0 sq ft.");
  await expect(table(page)).toContainText("Total15.3 sq ft");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(() => slabs(page)).toHaveLength(3);
});
