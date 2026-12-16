import { expect, test, type Page } from "@playwright/test";
import { floorShown, point, type as typeKeys, type V3 } from "./helpers";
import { boxed, clickPt, cutRows, fld, hint, note, openRoomSection, q, roomAction, roomPanel, solidsNow, start, topNames } from "./kitchen";

// The whole flow of a void filler in the app: an angled corner between two runs, clicked with the Void tool and made from the block at
// the top of the Room panel; its neighbour changed and the filler refitted with the one button; changed from the same block; undone; and
// still known when the file is opened again. The shapes themselves are held in src/plugins/cabinet-void.test.ts and room-voidspace.test.ts.

const tool = (page: Page, id: string) => page.locator(`button.tool[data-tool$="${id}"]`);
/** The countertops over the corner: from the outside corner (24, 96) to (2.787, 74.787), on a 34 1/2 in base. */
const cornerTops = async (page: Page) => boxed(await solidsNow(page), [24 - 30 * Math.SQRT1_2, 96 - 30 * Math.SQRT1_2, 34.5, 24, 96, null]).length;

async function aim(page: Page, p: V3) {
  await point(page, p);
  await expect(page.locator("#vcb")).not.toHaveValue("");
}

test("click an odd corner, make the cabinet that fills it, refit it when a run changes, and find it again in the file", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page, true);
  // Along the top, 45 degrees across the corner, and down: (96, 96), (24, 96), (2.79, 74.79), (2.79, 2.79).
  await roomAction(page, "paint_wall").click();
  await floorShown(page);
  await clickPt(page, [96, 96, 0]);
  for (const [to, len] of [[[60, 96, 0], "72"], [[12, 84, 0], "30"], [[2.79, 40, 0], "72"]] as [V3, string][]) {
    await aim(page, to);
    await typeKeys(page, len);
  }
  await page.keyboard.press("Escape");
  await openRoomSection(page, "runs");
  await fld(page, roomPanel, "runDepth").fill("12");
  await fld(page, roomPanel, "runDepth").press("Enter");
  for (const wall of ["0", "2"]) {
    await fld(page, roomPanel, "alongKey").selectOption(wall);
    await roomAction(page, "runAlong").click();
    await expect(fld(page, roomPanel, "editRun").locator("option", { hasText: wall === "0" ? "Run A" : "Run B" })).toHaveCount(1);
  }
  const before = await cutRows(page);

  await tool(page, "void").click();
  // Open floor is no space: the reason, and nothing to make.
  await clickPt(page, [60, 40, 0]);
  await expect(hint(page)).toContainText("open on a side");
  await expect(roomAction(page, "voidMake")).toHaveCount(0);
  await point(page, [16, 83, 0]);
  await expect(hint(page)).toContainText("Click to cut a cabinet to this space");
  await clickPt(page, [16, 83, 0]);
  await expect(note(page, roomPanel, "voidHead")).toContainText("Void filler · 13 in front, 8 1/2 in deep");
  await expect(note(page, roomPanel, "voidSays")).toContainText("1 door");
  await roomAction(page, "voidMake").click();
  await expect(hint(page)).toContainText("Made Void filler 1.");
  expect(await topNames(page)).toContain("Void filler 1");
  const made = await cutRows(page);
  for (const [name, n] of [["Void bottom", 1], ["Void top", 1], ["Void shelf", 1], ["Door", 1]] as const) expect(q(made, name), name).toBe(n);
  expect(made.filter((r) => !/^Void|^Door$|^Toe kick$/.test(r.name))).toEqual(before);
  await expect.poll(() => cornerTops(page)).toBe(1);
  await page.screenshot({ path: test.info().outputPath("made.png") });

  // Selected as it is made, the same block changes it, in place and in one step.
  await expect(roomAction(page, "voidMake")).toHaveText("Update it");
  await fld(page, roomPanel, "voidShelves").selectOption("2");
  await expect(roomAction(page, "voidMake")).toBeEnabled();
  await roomAction(page, "voidMake").click();
  await expect(hint(page)).toContainText("Updated Void filler 1.");
  expect(q(await cutRows(page), "Void shelf")).toBe(2);
  expect((await topNames(page)).filter((n) => n.startsWith("Void"))).toEqual(["Void filler 1"]);

  // A run beside it deeper: said, with the button that fits it again, its shelves kept.
  await openRoomSection(page, "runs");
  await fld(page, roomPanel, "editRun").selectOption("A");
  await fld(page, roomPanel, "runEditDepth").fill("15");
  await fld(page, roomPanel, "runEditDepth").press("Enter");
  const stale = page.locator(`[data-panel="${roomPanel}"]`).getByText("Void filler 1 does not fit its space any more.");
  await expect(stale).toBeVisible();
  const was = (await cutRows(page)).find((r) => r.name === "Void bottom")!.size;
  await page.locator(`[data-panel="${roomPanel}"]`).getByRole("button", { name: "Refit Void filler 1" }).click();
  await expect(stale).toHaveCount(0);
  const now = await cutRows(page);
  expect(now.find((r) => r.name === "Void bottom")!.size).not.toEqual(was);
  expect(q(now, "Void shelf")).toBe(2);

  // Saved and opened again it is still a filler: selected, its block comes back with what it was made with.
  const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const bytes = (await import("node:fs")).readFileSync(await file.path());
  await page.goto("/?autosave=0&io=basic");
  await expect(page.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
  await page.getByTestId("file-input").setInputFiles({ name: "bay.shz", mimeType: "application/octet-stream", buffer: bytes });
  await expect.poll(async () => (await topNames(page)).includes("Void filler 1")).toBe(true);
  expect(await cutRows(page)).toEqual(now);
  await page.getByRole("tab", { name: "Outliner" }).click();
  await page.locator('.outline li[data-kind="instance"]', { hasText: "Void filler 1" }).first().locator(".label").first().click();
  await page.getByRole("tab", { name: "Kitchen" }).click();
  await expect(note(page, roomPanel, "voidHead")).toContainText("Void filler 1 ·");
  await expect(fld(page, roomPanel, "voidShelves")).toHaveValue("2");
});
