import { expect, test } from "@playwright/test";
import { action, cab, cutRows, extentOf, fld, generate, hint, note, panel, start, topNames, type } from "./kitchen";

// Found 2026-12-15 by someone making a kitchen for the first time: the cabinet just made stays selected, so picking the
// next one's kind turned the pantry into it. One press has both.

test("picking the next cabinet's kind with the last one selected: one press brings the last one back and has both", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("tall");
  await type(page, "width", "20");
  await generate(page, "Pantry 1");
  /** Every part and its size, whatever its order in the list. */
  const cuts = async () => (await cutRows(page)).map((r) => `${r.qty} ${r.name} ${r.size.map((x) => x.toFixed(5)).join(" x ")}`).sort();
  const was = { cuts: await cuts(), box: await extentOf(page), at: (await cab(page, "Pantry 1")).t };
  // Nothing to say about a cabinet that was not changed.
  await expect(note(page, panel, "became")).toHaveCount(0);

  await fld(page, panel, "preset").selectOption("base");
  await expect(note(page, panel, "became")).toContainText("Pantry 1 is now Base 1.");
  expect(await topNames(page)).toEqual(["Base 1"]);
  // Changed since: the new cabinet has it.
  await type(page, "width", "26");
  await expect.poll(async () => (await extentOf(page)).max[0] - (await extentOf(page)).min[0]).toBeCloseTo(26, 3);

  await action(page, panel, "keepBoth").click();
  await expect(hint(page)).toContainText("Pantry 1 is back. Base 2 is next: Generate adds it.");
  await expect(note(page, panel, "became")).toHaveCount(0);
  expect(await topNames(page)).toEqual(["Pantry 1"]);
  expect(await cuts()).toEqual(was.cuts);
  expect(await extentOf(page)).toEqual(was.box);
  expect((await cab(page, "Pantry 1")).t).toEqual(was.at);

  await expect(fld(page, panel, "name")).toHaveValue("Base 2");
  await generate(page, "Base 2");
  expect(await topNames(page)).toEqual(["Base 2", "Pantry 1"]);
});

test("a kind picked on purpose: undone, or another cabinet selected, there is nothing to bring back", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("tall");
  await generate(page, "Pantry 1");
  await fld(page, panel, "preset").selectOption("base");
  await expect(note(page, panel, "became")).toContainText("Pantry 1 is now Base 1.");
  // Another kind after that: still the pantry it was made as.
  await fld(page, panel, "preset").selectOption("drawers");
  await expect(note(page, panel, "became")).toContainText("Pantry 1 is now Drawer base 1.");
  await page.keyboard.press("Escape");
  await page.locator("main.vp").focus().catch(() => {});
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect.poll(() => topNames(page)).toEqual(["Pantry 1"]);
  await expect(note(page, panel, "became")).toHaveCount(0);
});
