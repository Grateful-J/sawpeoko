import { expect, test } from "@playwright/test";
import { action, empty, extentOf, fld, generate, hint, near, panel, pick, selectCabinet, start, topNames } from "./kitchen";

// Generate never makes a cabinet inside one already in the model. The row of Base 1 ends 2 in short of Base 2 (made apart, so
// the two are rows of their own): right of Base 1 there is no room for another 24 in.
test("a new cabinet that would stand in another is refused, naming it, and the same one goes on the free side", async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await generate(page, "Base 1");
  await empty(page);
  await pick(page, "place", "apart");
  await generate(page, "Base 2");
  near((await extentOf(page)).max[0], 50);
  await selectCabinet(page, "Base 1");
  await pick(page, "place", "right");
  await action(page, panel, "generate").click();
  await expect(page.getByText(/Base 2 already stands where .* would go/).first()).toBeVisible();
  expect(await topNames(page)).toEqual(["Base 1", "Base 2"]);
  await pick(page, "place", "left");
  await action(page, panel, "generate").click();
  await expect(hint(page)).toContainText("Made Base 3");
  expect(await topNames(page)).toEqual(["Base 1", "Base 2", "Base 3"]);
});
