// Shop > Kreg table: the machine's boxes dragged about the plan, what their cables say, and the table in the model.
import { expect, test, type Page } from "@playwright/test";
import { ready } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Kreg table" });
async function open(page: Page) {
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.getByRole("menuitem", { name: "Kreg table…" }).click();
  await expect(dialog(page)).toBeVisible();
}
/** Drag a box on the plan to a place, in inches from the left leg and the front. */
async function drag(page: Page, id: string, x: number, y: number) {
  const grab = await page.locator(`[data-gear="${id}"] .kp-grab`).boundingBox(), plan = page.getByTestId("kreg-plan");
  await page.mouse.move(grab!.x + grab!.width / 2, grab!.y + grab!.height / 2);
  await page.mouse.down();
  const to = await plan.evaluate((el, p) => {
    const m = (el as unknown as SVGSVGElement).getScreenCTM()!;
    return [m.e + p[0] * m.a, m.f + (64 - p[1]) * m.d];
  }, [x, y]);
  await page.mouse.move(to[0], to[1], { steps: 8 });
  await page.mouse.up();
}
const cable = (page: Page, id: string) => page.locator(`[data-cable="${id}"]`);
const tops = (page: Page) => page.evaluate(() => (window as unknown as { __sawhorse: { graph(): { nodes: { label: string; parent: number | null }[] } } }).__sawhorse.graph().nodes.filter((n) => n.parent === null).map((n) => n.label));

test("an E-stop dragged to the front left is refused; on the right side the table goes in the model, once", async ({ page }) => {
  await ready(page);
  await open(page);
  await expect(page.getByTestId("kreg-verdict")).toContainText("This works.");
  for (const id of ["estop", "spindle", "vfd", "motors", "switches"]) await expect(cable(page, id)).toHaveAttribute("data-state", "square");

  await drag(page, "estop", 5, 6);
  await expect(page.getByTestId("kreg-picked")).toContainText("E-stop: its middle 5 in from the left, 6 in back");
  await expect(cable(page, "estop")).toHaveAttribute("data-state", "short");
  await expect(page.getByTestId("kreg-verdict")).toContainText("E-stop cable will not reach");
  await expect(page.getByRole("button", { name: "Put it in the model" })).toBeDisabled();

  await page.getByRole("button", { name: /Right side, behind the leg/ }).click();
  await expect(cable(page, "estop")).toHaveAttribute("data-state", "square");
  await page.getByRole("button", { name: "Put it in the model" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(() => tops(page)).toHaveLength(3);

  // Again, with other drawers: the first one is replaced, and the design comes back as it was left.
  await open(page);
  await expect(page.getByTestId("kreg-picked")).toBeVisible();
  await expect(page.getByRole("button", { name: /Right side, behind the leg/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Layout").selectOption("Drawers only");
  await page.getByRole("button", { name: "Put it in the model" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(() => tops(page)).toHaveLength(2);
  await page.keyboard.press("Control+z");
  await expect.poll(() => tops(page)).toHaveLength(3);
});

test("it fits a phone, and nothing runs off the side", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await ready(page);
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.getByRole("menuitem", { name: "Kreg table…" }).click();
  await expect(dialog(page)).toBeVisible();
  expect(await dialog(page).locator(".cam-panel").first().evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const box = (await dialog(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});
