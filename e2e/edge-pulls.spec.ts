import { expect, test } from "@playwright/test";
import { action, empty, fld, generate, openSection, panel, solidsNow, start } from "./kitchen";
import { cutRowsM, generateAny, openProjectSetup } from "./project";

test("project hardware changes a selected cabinet on request and the next one at creation", async ({page})=>{
  test.setTimeout(100_000);
  await start(page);
  await fld(page,panel,"preset").selectOption("base");
  await generate(page,"Base 1");
  await empty(page);
  await generateAny(page);
  const pulls = async () => (await solidsNow(page)).filter(s => [150,40,20].every((mm,k)=>Math.abs((s.max[k]-s.min[k])*25.4-mm)<.01)).length;
  expect(await pulls()).toBe(0);
  const dlg = await openProjectSetup(page);
  await dlg.locator('[data-field="pulls-on"]').check();
  await dlg.locator('[data-field="pull-upperDoor"]').selectOption("edge");
  await dlg.locator('[data-action="pull-same"]').click();
  for(const [field,value] of [["edgeSetback","9 mm"],["edgeDiameter","2.5 mm"],["edgeDepth","11 mm"],["t-carcass","0.752"]]){
    if(field==="t-carcass") await dlg.getByRole("tab",{name:/Stock/}).click();
    const input=dlg.locator(`[data-field="${field}"]`);
    await input.fill(value);
    await input.press("Enter");
  }
  await dlg.getByRole("tab",{name:/Check/}).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab",{name:"Kitchen"}).click();
  await expect(action(page,panel,"projectEdge")).toBeVisible();
  expect(await pulls()).toBe(0);
  await action(page,panel,"edgeAll").click();
  await expect.poll(pulls).toBe(2);
  await expect(page.locator("#hint")).toContainText("Undo restores");
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(pulls).toBe(0);
  await action(page,panel,"edgeAll").click();
  await expect.poll(pulls).toBe(2);
  await expect(page.locator("#hint")).toContainText("Undo restores");
  await page.getByRole("tab",{name:"Outliner"}).click();
  await page.locator('.outline li[data-kind="instance"]',{hasText:"Base 1"}).first().locator(".label").first().click();
  await page.getByRole("tab",{name:"Kitchen"}).click();
  await openSection(page,"secFronts");
  await fld(page,panel,"pullsFrom").selectOption("own");
  await fld(page,panel,"doorPull").selectOption("none");
  await expect.poll(pulls).toBe(1);
  await fld(page,panel,"pullsFrom").selectOption("project");
  await expect.poll(pulls).toBe(2);
  await empty(page);
  await fld(page,panel,"preset").selectOption("mixed");
  await openSection(page,"secCuts");
  await expect(page.locator(`[data-panel="${panel}"] [data-table="holes"]`)).toContainText("11 mm blind");
  await generateAny(page);
  await expect.poll(pulls).toBe(5);
  expect((await cutRowsM(page)).some(r=>r.name.includes("Goldenwarm"))).toBe(false);
  await empty(page);
  await page.getByRole("button",{name:"Iso",exact:true}).click();
  await page.keyboard.press("Shift+Z");
  await page.waitForTimeout(350);
  await page.locator("#cv").screenshot({path:test.info().outputPath("front.png")});
});

test("V20+ measurements and matched drawer holes are explicit choices", async ({page}) => {
  await start(page);
  await generateAny(page);
  const dlg = await openProjectSetup(page);
  await dlg.locator('[data-field="pulls-on"]').check();
  await dlg.locator('[data-field="pull-upperDoor"]').selectOption("edge");
  await dlg.locator('[data-action="pull-same"]').click();
  for (const [field,value] of [["edgeSetback","8 mm"],["edgeDiameter","4 mm"],["edgeDepth","4 mm"]]) {
    const input=dlg.locator(`[data-field="${field}"]`);
    await input.fill(value);
    await input.press("Enter");
  }
  await dlg.getByRole("tab",{name:/Stock/}).click();
  await dlg.getByRole("button",{name:/Use V24/}).click();
  await expect(dlg.getByRole("alert").filter({hasText:"11.75 mm"})).toBeVisible();
  await dlg.getByRole("button",{name:/Use V20/}).click();
  await expect(dlg.locator('[data-field="dealer-fronts"]')).toBeChecked();
  await expect(dlg).toContainText("11.40 to about 11.60");
  const box=dlg.locator('[data-field="t-box"]');
  await box.fill("11.60 mm");
  await box.press("Enter");
  await dlg.getByRole("tab",{name:/Check/}).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab",{name:"Kitchen"}).click();
  await empty(page);
  await fld(page,panel,"preset").selectOption("drawers");
  await openSection(page,"secHardware");
  await expect(fld(page,panel,"faceMount")).not.toBeChecked();
  await fld(page,panel,"faceMount").click();
  await expect(fld(page,panel,"faceMount")).toBeChecked();
  for (const [key, value] of [["faceReturn","27 mm"], ["faceGap","3 mm"], ["faceScrew","26 mm"]]) {
    const input = fld(page,panel,key);
    await input.fill(value);
    await input.press("Enter");
  }
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("14.4 mm deep");

  await openSection(page,"secCuts");
  const table=page.locator(`[data-panel="${panel}"] [data-table="holes"]`);
  await expect(table).toContainText("14.4 mm blind");
  await expect(table).toContainText("4 clearance holes from inside");
  await openSection(page,"secHardware");
  const cutoff = fld(page,panel,"facePairBelow");
  await cutoff.fill("300 mm");
  await cutoff.press("Enter");
  await openSection(page,"secCuts");
  await expect(table).toContainText("2 clearance holes from inside. Centered");
  await expect(table).toContainText("2 matching pilots on the back");
});

test("V24 drawer matching starts at the approved fit and keeps a later adjustment", async ({page}) => {
  await start(page);
  await generateAny(page);
  const dlg = await openProjectSetup(page);
  await dlg.locator('[data-field="pulls-on"]').check();
  await dlg.locator('[data-field="pull-upperDoor"]').selectOption("edge");
  await dlg.locator('[data-action="pull-same"]').click();
  for (const [key, value] of [["edgeSetback","8 mm"],["edgeDiameter","4 mm"],["edgeDepth","4 mm"]]) {
    const field = dlg.locator(`[data-field="${key}"]`);
    await field.fill(value);
    await field.press("Enter");
  }
  await dlg.getByRole("tab",{name:/Stock/}).click();
  await dlg.getByRole("button",{name:/Use V24/}).click();
  await dlg.getByRole("tab",{name:/Check/}).click();
  await dlg.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab",{name:"Kitchen"}).click();
  await empty(page);
  await fld(page,panel,"preset").selectOption("drawers");
  await openSection(page,"secHardware");
  await fld(page,panel,"faceMount").click();
  await expect(page.locator(`[data-panel="${panel}"]`)).toContainText("pilot 13.65 mm deep");
  await expect(fld(page,panel,"faceGap")).toHaveValue(/^0/);
  await fld(page,panel,"faceGap").fill("3 mm");
  await fld(page,panel,"faceGap").press("Enter");
  await openSection(page,"secFronts");
  await expect(fld(page,panel,"pullsFrom")).toHaveValue("own");
  await openSection(page,"secCuts");
  const table = page.locator(`[data-panel="${panel}"] [data-table="holes"]`);
  await expect(table).toContainText("13.65 mm blind");
  await expect(table).toContainText("3.175 mm5 mm blind");
  await expect(table).toContainText("Top 23");
});
