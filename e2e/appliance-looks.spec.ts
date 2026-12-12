import { expect, test, type Page } from "@playwright/test";
import { at, point, solids, type, type V3 } from "./helpers";
import { enable, openSection, ROOM, roomPanel } from "./kitchen";

// The appliances drawn as what they are: added to a run from the panel, in the model as closed solids, recoloured in one step.

const requireKernel = !!process.env.REQUIRE_KERNEL;
const action = (page: Page, id: string) => page.locator(`[data-panel="${roomPanel}"] [data-action="${id}"]`);
const field = (page: Page, id: string) => page.locator(`[data-panel="${roomPanel}"] [data-field="${id}"]`);
async function aim(page: Page, p: V3, shows: RegExp) {
  await point(page, p);
  const vcb = page.locator("#vcb");
  if (await vcb.evaluate((el) => el === document.activeElement)) await page.waitForTimeout(400);
  else await expect(vcb).toHaveValue(shows);
}
async function clickPt(page: Page, p: V3) {
  await point(page, p);
  const [x, y] = await at(page, p);
  await page.mouse.click(x, y);
}

test("a range, a dishwasher, a wine fridge and a wine rack are drawn in their parts, and a colour is one undo step", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/?autosave=0&io=basic");
  const vp = page.locator("main.vp");
  await expect(vp).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  if (!requireKernel && (await vp.getAttribute("data-kernel")) === "missing") test.skip(true, "kernel WASM not built");
  await enable(page, ROOM, "Room layout");
  // One wall 96 in long, and a base run 92 in along it.
  await action(page, "paint_wall").click();
  await clickPt(page, [0, 0, 0]);
  await aim(page, [20, 0, 0], /^20\b/);
  await type(page, "96");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await solids(page)).length).toBeGreaterThan(0);
  await openSection(page, "runs", roomPanel);
  await field(page, "runKind").selectOption("base");
  await action(page, "drawRun").click();
  await clickPt(page, [1.5, 1, 0]);
  await aim(page, [30, 1, 0], /\d/);
  await type(page, "92");
  await page.keyboard.press("Escape");

  await openSection(page, "appliances", roomPanel);
  for (const kind of ["range", "dishwasher", "wine", "winerack"]) {
    const before = (await solids(page)).length;
    await field(page, "appKind").selectOption(kind);
    await action(page, "appAdd").click();
    // Each is more than a box, and few enough to stay light.
    await expect.poll(async () => (await solids(page)).length, { timeout: 15_000 }).toBeGreaterThan(before + 1);
    expect((await solids(page)).length - before).toBeLessThanOrEqual(24);
  }
  // The colour picked redraws the same parts, and Undo is one step back.
  await field(page, "appEdit").selectOption({ label: "Range · run A" });
  await expect(field(page, "appFinish")).toHaveValue("white");
  const count = (await solids(page)).length;
  await field(page, "appFinish").selectOption("black");
  await expect(page.locator("#hint")).toContainText("Color");
  expect((await solids(page)).length).toBe(count);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(field(page, "appFinish")).toHaveValue("white");
  if (process.env.SKETCH_SHOTS) {
    for (const v of ["Iso", "Front", "Persp"]) {
      await page.locator(".views button", { hasText: v }).click();
      await page.keyboard.press("Shift+Z");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${process.env.SKETCH_SHOTS}/looks-${v}.png` });
    }
  }
});
