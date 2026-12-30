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

test("Ladders 3D matches the saw diagram, steps either way and isolates picked members", async ({ page }) => {
  test.setTimeout(120_000);
  await ladderModel(page);
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  await page.getByRole("button", { name: "Check assembly…" }).click();
  const check = page.getByRole("dialog", { name: "Check assembly" });
  const button = (name: string) => check.getByRole("button", { name, exact: true });
  await button("Ladder saw plan").click();
  const tags = check.locator(".stick span");
  await expect(tags.first()).toBeVisible();
  const cuts = (await tags.allTextContents()).sort();
  const stick = check.locator(".stick").first();
  await stick.evaluate(el => { el.style.width = "260px"; });
  expect(await stick.locator("span").evaluateAll(parts => parts.every(el => el.getBoundingClientRect().height <= el.parentElement!.getBoundingClientRect().height))).toBe(true);
  await stick.evaluate(el => el.style.removeProperty("width"));
  expect(cuts.filter(t => !t.endsWith("-S"))).toHaveLength(2);
  expect(cuts.filter(t => t.endsWith("-S")).length).toBeGreaterThanOrEqual(2);
  await button("Ladders 3D").click();
  const rows = check.locator(".ladder-row");
  const labels = check.locator(".ladder-label:visible");
  await expect(rows).toHaveCount(cuts.length);
  const backTag = (await rows.first().locator("b").innerText()).slice(1);
  await expect(check.locator(".ladder-heading")).toContainText("LB-" + backTag + " · under ");
  await expect(check.locator('select[aria-label="Ladder"] option').last()).toContainText("LB-" + backTag);
  expect((await rows.locator("b").allTextContents()).sort()).toEqual(cuts);
  await expect(check.getByText(/Inspect red pieces/)).toHaveCount(0);
  await expect(check.getByRole("button", { name: "Walls" })).toHaveCount(0);
  await button("Plan").click();
  await button("Start").click();
  await expect(labels).toHaveCount(0);
  await button("Next").click();
  await expect(labels).toHaveCount(1);
  await expect(check.locator(".ladder-piece")).toContainText("Back rail");
  await button("Next").click();
  await expect(check.locator(".ladder-piece")).toContainText("Centre");
  await expect(check.locator(".ladder-piece")).toContainText("-S");
  await expect(check.locator(".ladder-label.current:visible")).toHaveText(/-S$/);
  await button("Back").click();
  await expect(rows.nth(1)).toBeDisabled();
  await button("Complete").click();
  await button("Fit 3D").click();
  const box = (await labels.first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(button("Isolate (1)")).toBeEnabled();
  await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
  for (const i of [1, 2]) await rows.nth(i).click();
  await button("Isolate (3)").click();
  await expect(rows).toHaveCount(3);
  await button("Labels").click();
  await expect(labels).toHaveCount(0);
  await button("All ladders").click();
  await expect(rows).toHaveCount(cuts.length);
  await check.getByText("Screws & drilling").click();
  await expect(check.getByText(/verified stud/)).toBeVisible();
  for (const text of ["2×4 joints · 2½″ construction", "Ladder to wall · 3″ T25 construction", "Cabinet to wall · 2½″ cabinet screws"])
    await expect(check.getByText(text, { exact: true })).toBeVisible();
  await button("Ladder saw plan").click();
  expect((await tags.allTextContents()).sort()).toEqual(cuts);
});
