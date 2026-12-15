import { expect, test } from "@playwright/test";
import { fld, panel, start } from "./kitchen";
import { generateAny, openProjectSetup } from "./project";

test("set stock, checks and assembly order before the first cabinet, then skip them", async ({ page }) => {
  await start(page);
  await page.getByRole("tab", { name: "Outliner" }).click();
  await page.getByTestId("start-card").getByRole("button", { name: "Project setup", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Project setup" });
  await d.getByLabel("Default cut order").selectOption("lowers");
  await d.getByRole("tab", { name: /Stock/ }).click();
  for (const [field, value] of [["carcass", "0.750"], ["box", "0.5"], ["back", "0.25"]]) {
    const input = d.locator(`[data-field="t-${field}"]`);
    await input.fill(value);
    await input.press("Enter");
  }
  await d.getByText("CNC materials and hold-down").click();
  await d.getByLabel("Parts held by").selectOption("tabs");
  await d.getByLabel("Cut through by (mm)").fill("0.7");
  await d.getByLabel("Job sheet material").selectOption("baltic-birch");
  await expect(d.getByLabel(/^Material for /)).toHaveCount(3);
  await d.getByRole("tab", { name: /Check/ }).click();
  await expect(d.getByRole("group", { name: "Measured thicknesses" })).toContainText("0.750 in");
  await expect(d).toContainText("Add tabs in Carbide Create");
  await d.getByRole("button", { name: "Apply" }).click();
  await expect(d).toBeHidden();
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await fld(page, panel, "preset").selectOption("base");
  await generateAny(page);
  await openProjectSetup(page);
  await expect(d.getByLabel("Default cut order")).toHaveValue("lowers");
  await d.getByRole("tab", { name: /Router/ }).click();
  await expect(d.getByLabel("Job sheet material")).toHaveValue("baltic-birch");
  await d.getByLabel("Parts held by").selectOption("other");
  await d.getByRole("button", { name: "Cancel" }).click();
  const n = page.getByTestId("nesting");
  await expect(n.getByTestId("c2d-hold")).toHaveValue("tabs");
  await expect(n.getByTestId("c2d-through")).toHaveValue("0.7");
  await expect(n.getByLabel("Cut order", { exact: true })).toHaveValue("lowers");
});
