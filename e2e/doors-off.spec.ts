import { expect, test, type Page } from "@playwright/test";
import { action, cutRows, fld, generate, hint, openSection, panel, pick, q, selectCabinet, start, type } from "./kitchen";

// The Outliner's Doors off, and doors that stay off while a cabinet is changed.
type GNode = { id: number; name: string | null; label: string; parent: number | null; hidden: boolean };
const FRONT = /^(Door|Left door|Right door|Drawer \d+ front|Cabinet pull|Goldenwarm edge pull)$/;
const nodes = (page: Page) => page.evaluate(() => (window as unknown as { __sawhorse: { graph(): { nodes: GNode[] } } }).__sawhorse.graph().nodes);
/** The parts hidden in the model now, by name, sorted. */
const hidden = async (page: Page) => (await nodes(page)).filter((n) => n.hidden).map((n) => n.label).sort();
const fronts = async (page: Page) => (await nodes(page)).filter((n) => n.parent !== null && FRONT.test(n.label)).map((n) => n.label).sort();
const outliner = (page: Page) => page.getByRole("tab", { name: "Outliner" }).click();
const kitchen = (page: Page) => page.getByRole("tab", { name: "Kitchen" }).click();

test("Doors off hides every front and keeps them in the cut list; a cabinet changed after that keeps its doors off", async ({ page }) => {
  await start(page);
  await outliner(page);
  // Nothing with a door yet: no button.
  await expect(page.getByRole("button", { name: "Doors off" })).toHaveCount(0);
  await kitchen(page);
  await pick(page, "preset", "base");
  await pick(page, "layout", "doors");
  await generate(page, "Base 1");
  const all = await fronts(page);
  expect(all).toContain("Door");
  const before = q(await cutRows(page), "Door");
  await outliner(page);
  await page.getByRole("button", { name: "Doors off" }).click();
  await expect(hint(page)).toContainText("Doors off. The cut list still counts them.");
  expect(await hidden(page)).toEqual(all);
  expect(q(await cutRows(page), "Door")).toBe(before);
  // Narrower (still one door), then two doors: both stay off, and nothing else is hidden.
  await selectCabinet(page, "Base 1");
  await type(page, "width", "22");
  await expect(hint(page)).toContainText("Update cabinet");
  expect(await hidden(page)).toEqual(await fronts(page));
  await openSection(page, "secLayout");
  await fld(page, panel, "doors").selectOption("two");
  await expect.poll(() => fronts(page)).toContain("Left door");
  expect(await hidden(page)).toEqual(await fronts(page));
  // One press shows them; one Undo takes them off again.
  await outliner(page);
  await page.getByRole("button", { name: "Doors on" }).click();
  await expect(page.getByRole("button", { name: "Doors off" })).toBeVisible();
  expect(await hidden(page)).toEqual([]);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await hidden(page)).length).toBeGreaterThan(0);
});

test("a door hidden by its own eye stays hidden through a change; right-click takes one cabinet's doors off", async ({ page }) => {
  await start(page);
  await pick(page, "preset", "base");
  await pick(page, "layout", "doors");
  await generate(page, "Base 1");
  await action(page, panel, "generate").click();
  await expect(hint(page)).toContainText("Made Base 2");
  await outliner(page);
  await page.getByRole("button", { name: "Unfold Base 1" }).click();
  await page.getByRole("button", { name: "Hide Door", exact: true }).first().click();
  await expect.poll(() => hidden(page)).toEqual(["Door"]);
  await selectCabinet(page, "Base 1");
  await type(page, "width", "21");
  await expect(hint(page)).toContainText("Update cabinet");
  expect(await hidden(page)).toEqual(["Door"]);
  const one = (await fronts(page)).length / 2;
  await outliner(page);
  await page.locator('.outline li[data-kind="instance"]', { hasText: "Base 2" }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Doors Off" }).click();
  await expect.poll(async () => (await hidden(page)).length).toBe(1 + one);
});
