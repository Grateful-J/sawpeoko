import { test, expect } from "@playwright/test";
import { fld, panel, start } from "./kitchen";
import { generateAny, nestNow, openProjectSetup } from "./project";

test("Check totals every sheet part in the current layout and reports changes beside its sheet", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generateAny(page);
  const d = await openProjectSetup(page);
  const n = await nestNow(page);
  const parts = n.pieces.flatMap(p => p.placements);
  expect(parts.length).toBeGreaterThan(1);
  expect(n.unplaced).toHaveLength(0);
  await d.getByRole("tab", { name: /Stock/ }).click();
  for (const [id, value] of [["carcass", "0.752"], ["back", "0.21875"]]) {
    const input = d.locator(`[data-field="t-${id}"]`);
    await input.fill(value);
    await input.press("Enter");
  }
  await d.getByRole("tab", { name: /Check/ }).click();
  const check = d.getByRole("region", { name: "Parts in the model" });
  await expect(check.getByRole("heading")).toContainText(`${parts.length} total`);
  await expect(check.getByText(/thicker/).first()).toBeVisible();
  await expect(d.getByRole("list", { name: "Sheet changes" })).not.toContainText("MDF");
  await check.screenshot({ path: test.info().outputPath("model.png") });
  await page.setViewportSize({ width: 390, height: 700 });
  expect(await check.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await d.getByRole("button", { name: "Cancel" }).click();
  expect(await nestNow(page)).toEqual(n);
});
