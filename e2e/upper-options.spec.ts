import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import type { CutList } from "../src/kernel/types";
import { openShz } from "./shz";

const folder = "examples/upper-cabinets/";
for (const [option, objects, hinges, shelves, parts] of [
  ["A", 28, 6, 4, 22], ["B", 30, 9, 4, 23], ["C", 31, 3, 5, 25], ["D", 32, 12, 4, 24],
] as const) {
  test(`upper example ${option} opens with its two boxes and no other kitchen parts`, async ({ page }) => {
    const file = `pair-${option}.shz`;
    await openShz(page, readFileSync(folder + file), objects, file);
    const list = await page.evaluate(() => (window as unknown as { __sawhorse: { cutList(): Promise<CutList> } }).__sawhorse.cutList());
    const rows = list.rows.filter(r => r.included);
    const count = (name: string) => rows.filter(r => r.name === name).reduce((n, r) => n + r.qty, 0);
    expect(rows.every(r => !r.not_solid && !r.uncounted)).toBe(true);
    expect(rows.reduce((n, r) => n + r.qty, 0)).toBe(parts);
    expect(count("Shelf")).toBe(shelves);
    expect(count("Left side")).toBe(2);
    expect(count("Right side")).toBe(2);
    expect(count("Blind panel")).toBe(option === "C" ? 1 : 0);
    for (const sku of ["71B3550", "173L8100"]) {
      expect(rows.reduce((n, r) => n + r.qty * (r.bom?.find(b => b.sku === sku)?.qty ?? 0), 0)).toBe(hinges);
    }
  });
}

test("upper comparison distinguishes the original swing, a crossing pair and short doors", async ({ page }) => {
  await page.goto(pathToFileURL(folder + "compare.html").href);
  const result = page.locator("#result");
  await page.getByRole("button", { name: "Existing" }).click();
  await expect(result).toContainText("enters the proposed cabinet");
  await page.getByRole("button", { name: "B · Single" }).click();
  await page.getByRole("button", { name: "Test both doors" }).click();
  await expect(result).toContainText("Door paths cross");
  await page.getByRole("button", { name: "D · Paired" }).click();
  await expect(result).toContainText("No front lines cross");
  await expect(page.locator("#model")).toHaveAttribute("href", "pair-D.shz");
  await page.getByRole("button", { name: "C · Open" }).click();
  await expect(page.locator("#count")).toHaveText("3");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
