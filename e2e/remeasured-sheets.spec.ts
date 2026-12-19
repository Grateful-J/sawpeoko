import { expect, test } from "@playwright/test";
import { action, empty, fld, graph, hint, panel, rows, start } from "./kitchen";
import { applyProject, clearModel, cutRowsM, generateAny } from "./project";

// A sheet measured again after its cabinets were made (2026-12-16): the Kitchen tab says which cabinets were drawn for the
// old number, and one button draws them for the new one. Before, each had to be opened and changed by hand.

test("a drawer sheet measured again: the cabinets drawn for the old one are one line and one button; a sheet the runners refuse changes nothing", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  await generateAny(page);
  await applyProject(page, { carcass: "0.709", box: "0.52" });
  await clearModel(page);
  // Two with boxes on runners, and one with doors only.
  for (const id of ["drawers", "pantry", "base"]) {
    await empty(page);
    await fld(page, panel, "preset").selectOption(id);
    await generateAny(page);
  }
  const boxes = async () => [...new Set((await cutRowsM(page)).filter((r) => /^(Drawer (side|back|sub-front)|Tray (side|back|front))$/.test(r.name)).map((r) => Number(r.size[0].toFixed(3))))];
  expect(await boxes()).toEqual([0.52]);
  const others = async () => (await cutRowsM(page)).filter((r) => !/^(Drawer|Tray) /.test(r.name)).map((r) => `${r.qty} ${r.name} ${r.size.map((x) => x.toFixed(4)).join(" x ")}`).sort();
  const was = await others();
  const line = page.locator(`[data-panel="${rows}"] [data-note^="diff_sheets"]`);
  const all = action(page, rows, "fixall_sheets");

  await applyProject(page, { carcass: "0.709", box: "0.5" });
  await expect(line.filter({ hasText: "drawer boxes" })).toHaveText(/^2 cabinets: drawer boxes drawn for 0\.520 in, the sheet is 1\/2 in/);
  await all.click();
  await expect(line.filter({ hasText: "drawer boxes" })).toHaveCount(0, { timeout: 30_000 });
  expect(await boxes()).toEqual([0.5]);
  // Nothing else of the cabinets moved.
  expect(await others()).toEqual(was);

  // Blum's runners do not take 0.45 in: said once, and the cabinets stay as they are.
  await applyProject(page, { carcass: "0.709", box: "0.45" });
  await expect(line.filter({ hasText: "drawer boxes" })).toHaveText(/^2 cabinets: drawer boxes drawn for 1\/2 in, the sheet is 0\.450 in/);
  const ids = (await graph(page)).nodes.map((n) => n.id);
  await all.click();
  await expect(hint(page)).toContainText(/2 cabinets are as before: .*12 to 16 mm/, { timeout: 30_000 });
  expect((await graph(page)).nodes.map((n) => n.id)).toEqual(ids);
  expect(await boxes()).toEqual([0.5]);
  await expect(all).toBeVisible();
});
