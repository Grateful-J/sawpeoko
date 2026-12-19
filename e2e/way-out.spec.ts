import { expect, test } from "@playwright/test";
import { action, extentOf, fld, generate, note, openSection, panel, start, topNames, type } from "./kitchen";

// A cabinet that cannot be built said why, and left a beginner to find the setting. The changes that cure it are buttons
// under the reason, each tried by the planner first (plugins/cabinet-generator/waysout.js).

test("a new cabinet that cannot be built: one press makes it one that can, and it is made", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("farmhouse");
  await expect(action(page, panel, "way_0")).toHaveCount(0);
  await type(page, "width", "30");
  await expect(note(page, panel, "status")).toHaveText("This sink needs a base cabinet at least 36 in wide; this one is 30 in.");
  await expect(action(page, panel, "generate")).toBeDisabled();
  await expect(action(page, panel, "way_0")).toHaveText("Make it 36 in wide");
  await action(page, panel, "way_0").click();
  await expect(fld(page, panel, "width")).toHaveValue(/^36/);
  await expect(action(page, panel, "way_0")).toHaveCount(0);
  await generate(page, "Sink base 1");
  const box = await extentOf(page);
  expect(box.max[0] - box.min[0]).toBeCloseTo(36, 3);
});

test("a cabinet in the model keeps its last good build until a way out is pressed, and one undo takes that back", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("microwave");
  await generate(page, "Microwave 1");
  const wide = async () => { const b = await extentOf(page); return b.max[0] - b.min[0]; };
  const was = await wide();
  await type(page, "width", "20");
  await expect(note(page, panel, "status")).toContainText("The cabinet keeps its last good build.");
  expect(await wide()).toBeCloseTo(was, 6);
  await expect(action(page, panel, "way_0")).toHaveText("Make it 27 1/2 in wide");
  await action(page, panel, "way_0").click();
  await expect.poll(wide).toBeCloseTo(27.5, 3);
  await expect(action(page, panel, "way_0")).toHaveCount(0);
  await page.locator("main.vp").focus().catch(() => {});
  await page.keyboard.press("Control+z");
  await expect.poll(wide).toBeCloseTo(was, 3);
  expect((await topNames(page)).length).toBe(1);
});

test("the shallow open preset keeps its size until both runner depth and hinge position are accepted", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("open");
  await openSection(page, "secLayout");
  await fld(page, panel, "layout").selectOption("mixed");
  await expect(note(page, panel, "status")).toContainText("557 mm");
  await expect(action(page, panel, "generate")).toBeDisabled();
  const fix = action(page, panel, "way_0");
  await expect(fix).toHaveText("Make it 23 in deep, hinges 3 1/4 in from the door's ends");
  await openSection(page, "secSize");
  await expect(fld(page, panel, "depth")).toHaveValue(/^12\b/);
  await fix.click();
  await expect(fld(page, panel, "depth")).toHaveValue(/^23\b/);
  await expect(fix).toHaveCount(0);
  await expect(action(page, panel, "generate")).toBeEnabled();
});
