// A cabinet renamed in the Outliner: the list, the panel and the next change all use the new name. (It renamed the component behind the
// cabinet, whose name nothing shows: the app said "Renamed" and the old name stayed. The owner's kitchen, 2026-12-16.)
import { expect, test } from "@playwright/test";
import { extentOf, fld, generate, hint, panel, start, topNames, type } from "./kitchen";

test("a cabinet renamed in the Outliner has the new name, and keeps it through a change", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await page.getByRole("tab", { name: "Outliner" }).click();
  const row = (name: string) => page.locator(".outline li").filter({ has: page.getByText(name, { exact: true }) }).first();
  await row("Base 1").locator(".label").first().dblclick();
  const field = page.locator(".outline input.rename");
  await field.fill("Shelves by the fridge");
  await field.press("Enter");
  await expect(hint(page)).toContainText("Renamed to 'Shelves by the fridge'.");
  expect(await topNames(page)).toEqual(["Shelves by the fridge"]);
  await expect(row("Shelves by the fridge")).toBeVisible();

  await page.getByRole("tab", { name: "Kitchen" }).click();
  await expect(fld(page, panel, "name")).toHaveValue("Shelves by the fridge");
  await type(page, "width", "30");
  await expect.poll(async () => (await extentOf(page)).max[0] - (await extentOf(page)).min[0]).toBeGreaterThan(29);
  expect(await topNames(page)).toEqual(["Shelves by the fridge"]);
});
