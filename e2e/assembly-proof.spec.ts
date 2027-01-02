import { expect, test } from "@playwright/test";
import { fld, markHinges, note, panel, start } from "./kitchen";
import { generateAny } from "./project";

test("no way past missing runner-strip attachments in a machine export", async ({ page }) => {
  await start(page);
  await fld(page, panel, "preset").selectOption("pantry");
  await markHinges(page, true);
  await expect(note(page, panel, "cutHold")).toContainText("runner strip");
  await generateAny(page);
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  const row = page.locator('[data-testid="nesting"] > .btnrow');
  const files: string[] = [];
  page.on("download", d => files.push(d.suggestedFilename()));
  const dialog = page.getByRole("dialog", { name: "The nesting has problems" });
  for (const name of ["DXF", "CNC files", "Carbide Create files"]) {
    await row.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toContainText("The slide holes only mount the runner");
    await expect(dialog.getByRole("button", { name: /anyway|Yes, cut/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel" }).click();
  }
  expect(files).toEqual([]);
});
