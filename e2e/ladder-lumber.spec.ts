import { expect, test, type Page } from "@playwright/test";
import { action, fld, generate, panel, start, topNames } from "./kitchen";
import { applyProject, clearModel } from "./project";

// A lumber ladder cut from a wide board (Base lumber on 8/4 x 6 x 96, its parts 3 1/2 in) is listed in the Nesting section,
// "nest-lumber", with the one fix: Use 2x4s adds the 2x4 x 96 stick and every ladder board reads 2x4 x 96 (one undo step).

/** A ladder-base project (lumber ladder at its starting values) with one base cabinet on it, and no other model. */
async function ladderModel(page: Page) {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await applyProject(page, { carcass: "0.752", base: "frame", heights: true });
  await clearModel(page);
  await fld(page, panel, "preset").selectOption("base");
  await action(page, panel, "generate").click();
  await expect.poll(() => topNames(page), { timeout: 20_000 }).toHaveLength(2);
}

test("a ripped lumber ladder: the Nesting section offers Use 2x4s, and it puts the ladder on 2x4 x 96", async ({ page }) => {
  test.setTimeout(300_000);
  await ladderModel(page);
  // The ladder's rails are Base lumber: the material's stock is the 8/4 x 6 x 96 board, a wide one to rip from.
  // Stock… in the Nesting section, "Stock for Base lumber" (the material's stock, not one row's).
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  const section = page.getByTestId("nesting");
  await expect(section).toBeVisible();
  await section.getByRole("button", { name: "Stock…" }).click();
  const dialog = page.getByRole("dialog", { name: "Stock" });
  await dialog.getByRole("combobox", { name: "Stock for Base lumber" }).selectOption("8/4 x 6 x 96");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);

  const lumber = page.getByTestId("nest-lumber");
  await expect(lumber).toBeVisible();
  await expect(lumber).toContainText("Base lumber is ripped from 8/4 x 6 x 96: buy 2x4s instead.");

  await lumber.getByRole("button", { name: "Use 2x4s" }).click();
  await expect(lumber).toHaveCount(0);
  // Every board the ladder's parts are on reads 2x4 x 96: the stock captions of the boards.
  const boards = section.locator('figure.nest-piece[data-kind="board"] figcaption .stock');
  await expect(boards.first()).toBeVisible();
  const names = await boards.allTextContents();
  expect(names.length).toBeGreaterThan(0);
  expect(names.every((t) => t === "2x4 x 96")).toBe(true);
  // A board's tag is Miter saw, never CNC.
  await expect(section.locator('figure.nest-piece[data-kind="board"] figcaption').first()).toContainText("Miter saw");
});
