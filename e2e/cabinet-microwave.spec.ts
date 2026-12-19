import { expect, test } from "@playwright/test";
import { solids } from "./helpers";
import { fld, generate, openSection, panel, start } from "./kitchen";

// A tall cabinet with a built-in microwave, set up as a person would: the starting cabinet, then another microwave.

const shot = async (page: import("@playwright/test").Page, name: string, model = false) => {
  if (!process.env.SKETCH_SHOTS) return;
  if (model) {
    await page.keyboard.press("Shift+Z");
    await page.waitForTimeout(1500);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${process.env.SKETCH_SHOTS}/${name}.png` });
};

test("a tall cabinet with a built-in microwave: built, with the microwave drawn in its opening", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("microwave");
  await openSection(page, "secLayout");
  await expect(fld(page, panel, "sec2In")).toHaveValue("microwave");
  await expect(fld(page, panel, "micro")).toHaveValue("gmbs3068-27");
  // The least height is said once, and nothing asks to be fixed.
  await expect(page.getByText("At least 36 in from the floor. Drawn, never cut.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Make it fit/ })).toHaveCount(0);
  await shot(page, "micro-panel");
  await generate(page, "Microwave 1");
  const all = await solids(page);
  // The frame: 27 in wide, in front of the carcass, its bottom near 36 in up; and a door's edge clear of it above and below.
  const frame = all.filter((x) => Math.abs(x.max[0] - x.min[0] - 27) < 0.01 && x.min[1] < -1.5);
  expect(frame).toHaveLength(1);
  expect(frame[0].min[2]).toBeGreaterThan(35);
  const doors = all.filter((x) => x.max[1] < 0.001 && x.max[2] - x.min[2] > 20);
  expect(doors.length).toBeGreaterThanOrEqual(2);
  for (const d of doors) expect(d.min[2] > frame[0].max[2] || d.max[2] < frame[0].min[2]).toBe(true);
  await shot(page, "micro", true);
  // Bought, not cut: the rails are in the Cut list to be cut; the microwave's rows are left out of it.
  await page.getByRole("tab", { name: "Cut list" }).click();
  const row = (name: string) => page.locator("tr", { hasText: name }).first();
  await expect(row("Microwave rail").getByRole("checkbox").first()).toBeChecked();
  for (const name of ["Microwave case", "Microwave glass", "Microwave window"]) await expect(row(name).getByRole("checkbox").first()).not.toBeChecked();
  await shot(page, "micro-cutlist");
});

test("another microwave: the panel says what it needs, and one button makes the cabinet fit", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("microwave");
  await openSection(page, "secLayout");
  await fld(page, panel, "micro").selectOption("wmbt7030");
  await fld(page, panel, "microFinish").selectOption("black");
  const fix = page.getByRole("button", { name: /Make it fit: 30 in wide/ });
  await expect(fix).toBeVisible();
  await shot(page, "micro-fix");
  await fix.click();
  await expect(fix).toHaveCount(0);
  await expect(fld(page, panel, "microFinish")).toHaveValue("black");
  await generate(page, "Microwave 1");
  const all = await solids(page);
  expect(Math.max(...all.map((x) => x.max[0])) - Math.min(...all.map((x) => x.min[0]))).toBeCloseTo(30, 1);
  await shot(page, "micro-whirlpool", true);
});

test("a finish picked before the new microwave panel arrives survives fitting", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("microwave");
  await openSection(page, "secLayout");
  await expect(fld(page, panel, "microFinish")).toBeVisible();
  // Both models offer black. Make both picks before the worker can redraw the panel.
  await page.locator(`[data-panel="${panel}"]`).evaluate(root => {
    for (const [id, choice] of [["micro", "wmbt7030"], ["microFinish", "black"]]) {
      const field = root.querySelector<HTMLSelectElement>(`[data-field="${id}"]`)!;
      field.value = choice;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  const fit = page.getByRole("button", { name: /Make it fit: 30 in wide/ });
  await fit.click();
  await expect(fit).toHaveCount(0);
  await expect(fld(page, panel, "microFinish")).toHaveValue("black");
  await fld(page, panel, "micro").selectOption("smbi24");
  await expect(fld(page, panel, "microFinish")).toHaveCount(0);
  await fld(page, panel, "micro").selectOption("wmbt7030");
  await expect(fld(page, panel, "microFinish")).toHaveValue("stainless");
});
