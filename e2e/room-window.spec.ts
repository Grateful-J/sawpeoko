import { expect, test } from "@playwright/test";
import { floorShown, point, type as typeKeys } from "./helpers";
import { boxed, clickPt, cutRows, fld, generate, note, openRoomSection, panel, roomAction, roomPanel, solidsNow, start, tops } from "./kitchen";

test("measure a window on an existing wall, then center the sink from the same corner", async ({ page }) => {
  test.setTimeout(150_000);
  await start(page, true);
  const field = (id: string) => fld(page, roomPanel, id);
  await roomAction(page, "paint_wall").click();
  await floorShown(page);
  await clickPt(page, [0, 0, 0]);
  await point(page, [60, 0, 0]);
  await expect(page.locator("#vcb")).toHaveValue(/^60\b/);
  await typeKeys(page, "144");
  await page.keyboard.press("Escape");
  await roomAction(page, "raise").click();
  await expect(roomAction(page, "unraise")).toBeVisible();
  await fld(page, panel, "preset").selectOption("farmhouse");
  await generate(page, "Sink base 1");
  const before = await cutRows(page);
  expect(before.length).toBeGreaterThan(0);

  await openRoomSection(page, "room");
  await field("editWall").selectOption("0");
  await roomAction(page, "measureWindow").click();
  await field("windowCorner").selectOption("right");
  await expect(note(page, roomPanel, "windowCenter")).toContainText("67 in from right");
  await field("windowSill").fill("52");
  await field("windowSill").press("Enter");
  await expect(roomAction(page, "addWindow")).toBeDisabled();
  await field("windowSill").fill("40");
  await field("windowSill").press("Enter");
  await expect(note(page, roomPanel, "windowCenter")).toContainText("top 86 in");
  await roomAction(page, "addWindow").click();
  await expect(field("editOpening")).toHaveValue("1");
  const parts = await solidsNow(page);
  expect(boxed(parts, [44, null, 0, 90, 0, 40])).toHaveLength(1);
  expect(boxed(parts, [44, null, 86, 90, 0, 96])).toHaveLength(1);
  expect(await cutRows(page)).toEqual(before);

  const [sink] = (await tops(page)).filter((c) => (c.name ?? c.label).includes("Sink base"));
  await field("sinkBase").selectOption(String(sink.id));
  await roomAction(page, "centerSink").click();
  await expect(note(page, roomPanel, "sinkCentered")).toContainText("sink is centered");
  // Verify the actual apron solid. The generator can build the parts offset from the instance origin.
  const placed = await solidsNow(page);
  const aprons = placed.filter((s) => Math.abs(s.max[1] - 25.5) < 0.001 && s.max[2] < 34.6);
  expect(aprons).toHaveLength(1);
  expect((aprons[0].min[0] + aprons[0].max[0]) / 2).toBeCloseTo(67, 3);
  expect(boxed(placed, [49, 0, 0, 49 + 23 / 32, 23.25, 34.5])).toHaveLength(1);
  expect(boxed(placed, [85 - 23 / 32, 0, 0, 85, 23.25, 34.5])).toHaveLength(1);
  // Reading from the other end leaves the opening and sink where they are.
  await field("windowCorner").selectOption("left");
  await expect(note(page, roomPanel, "windowCenter")).toContainText("77 in from left");
  await expect(note(page, roomPanel, "sinkCentered")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await tops(page)).find((c) => c.id === sink.id)?.xform).toEqual(sink.xform);
  expect(boxed(await solidsNow(page), [44, null, 86, 90, 0, 96])).toHaveLength(1);
});
