import { expect, test, type Page } from "@playwright/test";
import { at, type V3 } from "./helpers";
import { empty, extentOf, fld, panel, rows, start, type } from "./kitchen";
import { applyProject, generateAny } from "./project";

// Found in the owner's kitchen on 2026-12-15: the cabinet over the refrigerator was listed as "not the project's height", with
// one button to make it 39 in tall from where it hangs. An upper hung higher than the others has its own height.

/** Move what is selected straight up by `d` inches, typed, as move.spec does. */
async function lift(page: Page, from: V3, d: string) {
  await page.keyboard.press("m");
  const [x, y] = await at(page, from);
  await page.mouse.move(x, y, { steps: 3 });
  await page.mouse.click(x, y);
  await page.keyboard.press("ArrowUp");
  const [x2, y2] = await at(page, [from[0], from[1], from[2] + 6]);
  await page.mouse.move(x2, y2, { steps: 6 });
  await page.keyboard.type(d);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
}

test("an upper of another height is listed where the uppers hang, and not when it hangs higher, over something", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.709", heights: true });
  await empty(page);
  await fld(page, panel, "preset").selectOption("wall");
  await type(page, "height", "20");
  await generateAny(page);
  const line = page.locator(`[data-panel="${rows}"] [data-note^="diff_"]`).filter({ hasText: "tall, the project's" });
  const top = async () => (await extentOf(page)).max[2];
  expect(await top()).toBeCloseTo(74, 3);
  await expect(line).toHaveText(/^Wall \d: 20 in tall, the project's wall cabinets are 39 in/);
  await expect(page.locator(`[data-panel="${rows}"] [data-action$="_height"]`)).toHaveText("Make it 39 in tall");

  // Over a refrigerator: 73 in up, its top where the others' is. 39 in from there would be 112 in, under a 96 in ceiling.
  const box = await extentOf(page);
  await lift(page, [box.max[0], box.max[1], 74], "19");
  await expect.poll(top).toBeCloseTo(93, 3);
  await expect(line).toHaveCount(0);
  await expect(page.locator(`[data-panel="${rows}"] [data-action$="_height"]`)).toHaveCount(0);
});
