import { expect, test } from "@playwright/test";
import { drawRoom, start } from "./kitchen";

test("wall locations survive changing the tape origin and reopening the saved room",async({page})=>{
  await start(page,true);
  await drawRoom(page,60,36);
  const open=async()=>{
    await page.getByRole("navigation",{name:"Menu"}).getByRole("button",{name:"Shop",exact:true}).click();
    await page.getByRole("menuitem",{name:"Project setup…"}).click();
    await page.getByRole("button",{name:"Wall measurements…"}).click();
  };
  await open();
  const d=page.getByRole("dialog",{name:"Wall measurements"});
  await d.getByText("+ Round vent").click();
  for(const [name,value] of [["Diameter","7 1/2"],["Across","36"],["Vertical","73.5"]]){
    const input=d.getByLabel(name,{exact:true});
    await input.fill(value);
    await input.press("Enter");
  }
  await expect(d).toContainText("77.25 in up");
  await d.getByLabel("Across from").selectOption({label:"Right corner"});
  await expect(d.getByLabel("Across",{exact:true})).toHaveValue("24");
  await d.getByLabel("Vertical to").selectOption({label:"Top"});
  await expect(d.getByLabel("Vertical",{exact:true})).toHaveValue("81");
  await d.getByText("Update measurements").click();
  await page.getByRole("button",{name:"Cancel",exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent("download"),page.keyboard.press("Control+s")]);
  await page.goto("/?autosave=0&io=basic");
  await expect(page.locator("main.vp")).toHaveAttribute("data-kernel","ready");
  await page.getByTestId("file-input").setInputFiles({name:"Survey.shz",mimeType:"application/vnd.sawhorse.shz",buffer:await (await import("node:fs/promises")).readFile(await download.path())});
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects",/[1-9]/);
  await open();
  await expect(d).toContainText("36 in from left");
  await expect(d.getByLabel("Vertical",{exact:true})).toHaveValue("81");
  await d.getByLabel("Diameter").fill("99");
  await d.getByLabel("Diameter").press("Enter");
  await expect(d.getByText("Update measurements")).toBeDisabled();
});
