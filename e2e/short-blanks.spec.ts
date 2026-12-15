import { expect, test } from "@playwright/test";
import { fld, panel, start } from "./kitchen";
import { generateAny, openProjectSetup } from "./project";

test("preview a short batch, apply it and reopen its settings", async ({page}) => {
  await start(page);
  await page.getByRole("tab", {name:"Kitchen"}).click();
  await fld(page,panel,"preset").selectOption("base");
  await generateAny(page);
  const d = await openProjectSetup(page);
  await d.getByRole("tab",{name:/Stock/}).click();
  await d.getByLabel("Prefer shorter CNC blanks").check();
  await expect(d.locator('[data-field="grain"]')).toHaveValue("free");
  for(const [selector,value] of [['[data-field="t-carcass"]','0.75'],['[data-field="t-box"]','0.5'],['[data-field="t-back"]','0.25'],
    ['[data-field="sheet-width"]','47'],['[aria-label="Hold-down band per edge"]','0.5'],['[aria-label="Placement error per edge"]','0.25']]) {
    const i = d.locator(selector);
    await i.fill(value);
    await i.press("Enter");
  }
  await d.getByRole("tab",{name:/Check/}).click();
  await d.getByRole("button",{name:"Preview batch before applying"}).click();
  await expect(d).toContainText("CNC blanks at Y 45");
  const n = page.getByTestId("nesting");
  await expect(n.locator(".blank-batch")).toHaveCount(0);
  await d.getByRole("button",{name:"Apply",exact:true}).click();
  await expect(d).toBeHidden();
  await n.getByText("Review hold-down space").click();
  await expect(n.getByRole("img",{name:/Stock seen/})).toBeVisible();
  await expect(n).toContainText("Front-right square");
  await openProjectSetup(page);
  await d.getByRole("tab",{name:/Stock/}).click();
  await expect(d.getByLabel("Prefer shorter CNC blanks")).toBeChecked();
  await expect(d.getByLabel("Maximum Y · depth")).toHaveValue(/^47/);
  await d.getByLabel("Prefer shorter CNC blanks").uncheck();
  await d.getByRole("tab",{name:/Check/}).click();
  await d.getByRole("button",{name:"Apply",exact:true}).click();
  await expect(n.locator(".blank-batch")).toHaveCount(0);
});
