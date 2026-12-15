import { expect, test } from "@playwright/test";
import { at } from "./helpers";
import { drawRoom, graph, hint, start } from "./kitchen";

// Lock and Unlock from where the person is looking: the button over the view, the Edit menu, the right-click menu and Ctrl+L
// (src/lib/locks.ts), on the one thing that is locked from the start: the room.

test("the locked room says Unlock over the view, in both menus and on Ctrl+L, and each is one undo step", async ({ page }) => {
  await start(page, true);
  await drawRoom(page, 120, 60);
  const button = page.locator(".vp .hud button");
  const locked = async () => (await graph(page)).nodes.find((n) => n.name === "Room") as unknown as { locked: boolean };
  // Nothing selected: no button.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(button).toHaveCount(0);

  await page.getByRole("tab", { name: "Outliner" }).click();
  await page.locator('.outline li[data-kind="group"]', { hasText: "Room" }).first().locator(".label").first().click();
  await expect(button).toHaveText("Locked · Unlock Room");
  await button.click();
  await expect(hint(page)).toContainText("Unlocked Room.");
  await expect(button).toHaveText("Lock");
  expect((await locked()).locked).toBe(false);

  await page.keyboard.press("Control+l");
  await expect(hint(page)).toContainText("Locked Room. Select it and press Ctrl+L to unlock.");
  expect((await locked()).locked).toBe(true);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await locked()).locked).toBe(false);
  await page.keyboard.press("Control+y");
  await expect.poll(async () => (await locked()).locked).toBe(true);

  // The Edit menu and the view's right-click menu name it the same way.
  await page.locator('.outline li[data-kind="group"]', { hasText: "Room" }).first().locator(".label").first().click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^Lock/ })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: /^Unlock/ })).toBeEnabled();
  await page.keyboard.press("Escape");
  const [x, y] = await at(page, [60, 0, 96], 1, -1);
  await page.mouse.click(x, y, { button: "right" });
  await expect(page.getByTestId("view-menu")).toBeVisible();
  await page.getByTestId("view-menu").getByRole("menuitem", { name: /^Unlock/ }).click();
  await expect.poll(async () => (await locked()).locked).toBe(false);
});
