import { expect, test } from "@playwright/test";
import { fld, generate, panel, start } from "./kitchen";

test("check a nested base and step through the installed pieces", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  await page.getByRole("button", { name: "Check assembly…" }).click();
  const check = page.getByRole("dialog", { name: "Check assembly" });
  await expect(check.getByText("Nested parts matched")).toBeVisible();
  await check.getByRole("button", { name: "Assembly", exact: true }).click();
  await expect(check.getByText("Empty room", { exact: true })).toBeVisible();
  await check.getByRole("button", { name: "Bases", exact: true }).click();
  await expect(check.locator(".reading")).toContainText("Base 1");
  const slider = check.getByLabel("Step", { exact: true });
  const before = Number(await slider.inputValue());
  await check.getByRole("button", { name: "Next" }).click();
  await expect(slider).toHaveValue(String(before + 1));
  await check.getByRole("button", { name: "Ladder saw plan" }).click();
  await expect(check.getByText("No ladder boards in this layout.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(check).toHaveCount(0);
});
