import { expect, test } from "@playwright/test";
import { applyProject } from "./project";
import { action, boxed, rows, selectCabinet, solidsNow, topNames, cutRows, fld, generate, panel, pick, q, start, type } from "./kitchen";

for (const style of ["pullout", "open", "door"]) {
  test(`spice rack with storage above · ${style}`, async ({ page }) => {
    await start(page);
    await pick(page, "preset", "spice");
    await expect(fld(page, panel, "spice")).toHaveValue("pullout");
    if (style !== "pullout") await pick(page, "spice", style);
    await type(page, "spiceLevels", "4");
    await type(page, "sec2Count", "2");
    await generate(page, "Spice rack 1");
    const cuts = await cutRows(page);
    expect(q(cuts, "Door")).toBe(style === "door" ? 2 : 1);
    expect(q(cuts, "Shelf")).toBe(style === "open" ? 6 : 3);
    expect(cuts.some(r => r.name.startsWith("Spice "))).toBe(false);
  });
}

for (const end of ["left", "right"]) {
  test(`make a blind ${end} upper`, async ({ page }) => {
    await start(page);
    await pick(page, "preset", "upper-" + end);
    await generate(page, "Corner upper " + end + " 1");
    const cuts = await cutRows(page);
    for (const part of ["Blind panel", "Blind stile", "Door", "Top nailer", "Bottom nailer"]) expect(q(cuts, part)).toBe(1);
  });
}

test("make a spice pull-out directly above one narrow base", async ({ page }) => {
  test.setTimeout(120_000);
  await start(page);
  await pick(page,"preset","base");
  await type(page,"width","13.75");
  await generate(page,"Base 1");
  await applyProject(page,{carcass:"0.752",heights:true});
  await selectCabinet(page,"Base 1");
  await action(page,rows,"overSpice").click();
  await expect(fld(page,panel,"spice")).toHaveValue("pullout");
  await expect.poll(()=>topNames(page)).toEqual(["Base 1","Spice rack 1"]);
  const solids = await solidsNow(page);
  expect(boxed(solids,[0,null,54,null,null,93]).length).toBeGreaterThanOrEqual(1);
  expect(boxed(solids,[null,null,54,13.75,null,93]).length).toBeGreaterThanOrEqual(1);
  expect((await cutRows(page)).some(p=>p.name.startsWith("Spice "))).toBe(false);
});
