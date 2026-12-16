import { expect, test } from "@playwright/test";
import { drawRoom, drawRunA, empty, fld, generate, panel, placeAt, start, type } from "./kitchen";

// The kitchen's plan, one row under the side panel's tabs (src/components/PlanStrip.tsx): nothing on a model that is no
// kitchen; then each step with what there is of it, the next one lit, and a click that goes there.

test("the plan row follows the work from the room to the sheets, and goes where it is clicked", async ({ page }) => {
  test.setTimeout(240_000);
  await start(page, true);
  const row = page.getByTestId("plan-strip");
  const step = (id: string) => row.locator(`[data-step=${id}]`);
  await expect(row).toHaveCount(0);
  await drawRoom(page);
  await expect(step("room")).toHaveText("✓ Room");
  await expect(step("cabinet")).toHaveText("Cabinets");
  await drawRunA(page, "36");
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "18");
  await generate(page, "Base 1");
  await placeAt(page, 30, 12);
  await empty(page);
  await expect(step("cabinet")).toHaveText("✓ 1 cabinet");
  await expect(step("sheets")).toHaveText("Sheets");
  // One click opens the cut list at its Nesting section and works the sheets out.
  await step("sheets").click();
  await expect(page.getByTestId("nesting")).toBeInViewport();
  await expect(step("sheets")).toHaveText(/^✓ \d+ sheets?$/);
  // And back to the cabinet's panel.
  await step("cabinet").click();
  await expect(fld(page, panel, "name")).toBeInViewport();
  // Setup opens Project setup.
  await step("setup").click();
  await expect(page.getByRole("dialog", { name: /Project setup/ })).toBeVisible();
});
