import { readFileSync } from "node:fs";
import { readPdf } from "../src/cutlist/pdf";
import { expect, test } from "@playwright/test";
import { at, solids } from "./helpers";
import { fld, generate, markHinges, panel, selectCabinet, start } from "./kitchen";

test("check a nested base and step through the installed pieces", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generate(page, "Base 1");
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  await page.getByRole("button", { name: "Check assembly…" }).click();
  const check = page.getByRole("dialog", { name: "Check assembly" });
  await expect(check.getByText("Nested parts matched")).toBeVisible();
  await expect(check.getByText("No discrepancies found in the checks run")).toBeVisible();
  await expect(check.getByRole("button", { name: "Checklist PDF" })).toHaveCount(0);
  await check.getByRole("button", { name: "Assembly", exact: true }).click();
  await expect(check.getByText("Empty room", { exact: true })).toBeVisible();
  await check.getByRole("button", { name: "Bases", exact: true }).click();
  await expect(check.locator(".reading")).toContainText("Base 1");
  const slider = check.getByLabel("Step", { exact: true });
  const before = Number(await slider.inputValue());
  await check.getByRole("button", { name: "Next" }).click();
  await expect(slider).toHaveValue(String(before + 1));
  await check.getByRole("button", { name: "Play", exact: true }).click();
  const find = check.getByLabel("Find a step");
  await find.fill("no such cabinet");
  await expect(check.getByText("No matching steps")).toBeVisible();
  await expect(check.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await find.fill("empty room");
  await find.press("Enter");
  await expect(slider).toHaveValue("0");
  await expect(find).toHaveValue("");
  await check.getByRole("button", { name: "Ladder saw plan" }).click();
  await expect(check.getByText("No ladder boards in this layout.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(check).toHaveCount(0);
});

test("print drawer findings and prevent an empty checklist", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("drawers");
  await generate(page, "Drawer base");
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  await page.getByRole("button", { name: "Check assembly…" }).click();
  const check = page.getByRole("dialog", { name: "Check assembly" });
  await expect(check.getByRole("button", { name: "Checklist PDF" })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent("download"), check.getByRole("button", { name: "Checklist PDF" }).click()]);
  const lines = readPdf(readFileSync((await pdf.path())!)).text.flat().join(" ");
  expect(lines).toContain("WHOLE JOB");
  expect(lines).toContain("Review only");
  const filter = check.getByLabel("Filter checks");
  await filter.fill("no-matching-part");
  await expect(check.getByRole("button", { name: "Filtered checklist PDF" })).toBeDisabled();
  await check.getByRole("button", { name: "Show all" }).click();
  await filter.fill("Face mounting");
  const faces = check.locator(".review-group").filter({ hasText: "Face mounting" });
  await expect(faces).toHaveCount(1);
  await expect(faces.locator("summary")).toContainText("Drawer base");
  expect(await faces.locator("article").count()).toBeGreaterThan(1);
  await expect(faces.getByRole("checkbox")).toHaveCount(0);
  const [partial] = await Promise.all([page.waitForEvent("download"), check.getByRole("button", { name: "Filtered checklist PDF" }).click()]);
  const subset = readPdf(readFileSync((await partial.path())!)).text.flat().join(" ");
  expect(subset).toContain("FILTERED");
  expect(subset).toContain("No through holes in box front");
  expect(subset).toContain("Match drawer faces");
  expect(subset).not.toContain("After assembly");
  expect(lines).not.toMatch(/Clamp with the pull installed/i);
});

test("a cabinet moved with the Move tool still checks clean, and a part pulled out of place in it does not", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generate(page, "Base 1");
  const least = async () => Math.min(...(await solids(page)).map((s) => s.min[0]));
  const x0 = await least();
  // Move the cabinet 30 in along red, typed: start anywhere, lock the axis, point the way.
  const move = async (d: number) => {
    await page.keyboard.press("m");
    const [x, y] = await at(page, [12, 11.6, 20]);
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.click(x, y);
    await page.keyboard.press("ArrowRight");
    const [x2, y2] = await at(page, [12 + d + 4, 11.6, 20]);
    await page.mouse.move(x2, y2, { steps: 6 });
    await page.keyboard.type(String(d));
    await page.keyboard.press("Enter");
    // Closing the component while the kernel is still applying the move can reject
    // the edit. Verify the target and distance before leaving its editing context.
    const target = d === 30 ? "Base 1" : "Left side";
    await expect(page.locator("#hint")).toContainText(`Moved component '${target}' ${d} in along +red.`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Space");
  };
  await selectCabinet(page, "Base 1");
  await move(30);
  await expect.poll(least).toBeCloseTo(x0 + 30, 3);
  const check = page.getByRole("dialog", { name: "Check assembly" });
  const run = async () => {
    await page.getByRole("tab", { name: "Cut list" }).click();
    // The nest stays open the second time round.
    const open = page.getByRole("button", { name: "Nesting ›" });
    if (await open.count()) await open.click();
    await page.getByRole("button", { name: "Check assembly…" }).click();
    await expect(check.getByText("Nested parts matched")).toBeVisible();
  };
  await run();
  // Every part of the moved cabinet is where its plan has it: nothing to review.
  await expect(check.getByText("No discrepancies found in the checks run")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(check).toHaveCount(0);
  // Open the cabinet and pull one part 2 in out of place: that part is reported, by name.
  const [cx, cy] = await at(page, [12 + 30, 11.6, 20]);
  await page.mouse.dblclick(cx, cy);
  await page.getByRole("tab", { name: "Outliner" }).click();
  const unfold = page.getByRole("button", { name: "Unfold Base 1" });
  if (await unfold.count()) await unfold.click();
  await page.locator(".outline li .label", { hasText: /^Left side$/ }).first().click();
  await move(2);
  await page.keyboard.press("Escape");
  await run();
  await expect(check.getByText("Check part orientation or changed location against its cabinet.").first()).toBeVisible();
  await expect(check.getByText(/Base 1 · Left side/).first()).toBeVisible();
});
