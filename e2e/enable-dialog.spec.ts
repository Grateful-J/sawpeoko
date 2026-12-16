import { expect, test } from "@playwright/test";

// Found 2026-12-15 by someone opening the app for the first time: the question before the cabinet tools are turned on was so
// long that its title was off the top of a laptop's screen.

test("the question before a plugin is turned on fits a small window, short or in full", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.goto("/?autosave=0&io=basic");
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const row = page.locator('.plugin-row[data-plugin="com.sawhorse3d.cabinet-generator"]');
  await row.locator('[data-do="enable"]').click();
  const dialog = page.getByRole("dialog", { name: "Enable Cabinet generator" });
  const fits = async () => {
    const b = (await dialog.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(620);
  };
  await expect(dialog).toContainText("A frameless cabinet for a CNC router.");
  await expect(dialog.locator("li[data-permission]")).toHaveCount(5);
  await expect(dialog.getByText("Enable Cabinet generator?")).toBeInViewport();
  await fits();
  // Nothing to scroll when it is short.
  expect(await dialog.evaluate((d) => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(1);

  await dialog.getByRole("button", { name: "What each one means" }).click();
  await expect(dialog).toContainText("every change is one named undo step");
  await fits();
  // Long now, and scrolls: the buttons stay in reach wherever it is.
  expect(await dialog.evaluate((d) => d.scrollHeight - d.clientHeight)).toBeGreaterThan(50);
  await dialog.evaluate((d) => d.scrollTo(0, 0));
  await expect(dialog.getByRole("button", { name: "Enable", exact: true })).toBeInViewport({ ratio: 1 });
  await dialog.getByRole("button", { name: "Enable", exact: true }).click();
  await expect(row).toHaveAttribute("data-status", "running", { timeout: 10_000 });
});
