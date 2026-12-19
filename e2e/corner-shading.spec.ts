import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { at, ready, type V3 } from "./helpers";

// Corner shading: an open box is darker in its corners than in the middle of its floor once the view is still, a hover does not
// drop it, an orbit does, and View > Corner Shading turns it off for good on this device. The test machine draws without a
// graphics chip, where the app leaves it off: the hook asks for it.

const IN = 0.0254;
type State = { on: boolean; passes: number; finished: boolean };
const corners = (page: Page, on?: boolean) => page.evaluate((v) => (window as unknown as { __sawhorse: { corners(on?: boolean): State } }).__sawhorse.corners(v), on);
const pixel = async (page: Page, p: V3) => {
  const [x, y] = await at(page, p, 0, 0);
  const box = (await page.locator("#cv").boundingBox())!;
  const rgb = await page.evaluate(([a, b]) => (window as unknown as { __sawhorse: { pixel(x: number, y: number): number[] } }).__sawhorse.pixel(a, b), [x - box.x, y - box.y] as const);
  return rgb[0] + rgb[1] + rgb[2];
};

/** A 30 x 18 x 5 in tray with 1 in walls, open at the top, in one closed solid. */
function tray(): unknown[] {
  const ring = (a: number, z: number) => [[a, a, z], [30 - a, a, z], [30 - a, 18 - a, z], [a, 18 - a, z]].map((p) => p.map((v) => v * IN));
  const positions = [...ring(0, 0), ...ring(0, 5), ...ring(1, 5), ...ring(1, 1)];
  const faces: number[][][] = [[[3, 2, 1, 0]], [[4, 5, 6, 7], [11, 10, 9, 8]], [[12, 13, 14, 15]]];
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    faces.push([[k, n, 4 + n, 4 + k]], [[12 + n, 12 + k, 8 + k, 8 + n]]);
  }
  return [{ op: "import", items: [{ name: "Tray", positions, faces, merge_coplanar: false }] }];
}

async function look(page: Page, view: string) {
  await page.locator(".views button", { hasText: view }).click();
  await page.keyboard.press("Shift+Z");
  await page.waitForTimeout(400);
}

async function open(page: Page) {
  const pkg = path.join("src", "wasm", "pkg");
  const mod = await import(pathToFileURL(path.resolve(pkg, "sawhorse_wasm.js")).href);
  mod.initSync({ module: readFileSync(path.join(pkg, "sawhorse_wasm_bg.wasm")) });
  const doc = mod.document_replay(JSON.stringify(tray()));
  const shz: Uint8Array = doc.save_shz("frac-in", new Uint8Array());
  doc.free();
  await page.getByTestId("file-input").setInputFiles({ name: "tray.shz", mimeType: "application/vnd.sawhorse.shz", buffer: Buffer.from(shz) });
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects", "1", { timeout: 15_000 });
  await expect(page.locator("main.vp")).toHaveAttribute("data-watertight", "true");
  await look(page, "Iso");
}

// The middle of the floor, and the floor against the far wall.
const floor: V3 = [15, 10, 1];
const corner: V3 = [15, 16.6, 1];
const outside: V3 = [15, -6, 0];

test("the inside of an open box goes darker toward its corners once the view is still, and the menu turns it off", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  await open(page);

  // Left alone on a machine without a graphics chip: one flat tone.
  expect((await corners(page)).passes).toBe(0);
  const flat = await pixel(page, floor);
  expect(await pixel(page, corner)).toBe(flat);
  const ground = await pixel(page, outside);

  await corners(page, true);
  await expect.poll(async () => (await corners(page)).finished, { timeout: 60_000 }).toBe(true);
  const [middle, deep] = [await pixel(page, floor), await pixel(page, corner)];
  expect(deep).toBeLessThan(middle - 60);
  expect(middle).toBeGreaterThan(flat * 0.8);
  // Never black, and what is not the model keeps its colour.
  expect(deep).toBeGreaterThan(flat * 0.2);
  expect(await pixel(page, outside)).toBe(ground);

  // A hover draws again with the shading still there; turning the view drops it until the view is still again.
  const [x, y] = await at(page, floor, 0, 0);
  await page.mouse.move(x, y);
  await page.mouse.move(x + 30, y + 12, { steps: 3 });
  await page.waitForTimeout(150);
  expect((await corners(page)).finished).toBe(true);
  // Lit as the thing under the pointer, and as deep as before beside the middle of the floor.
  expect((await pixel(page, floor)) - (await pixel(page, corner))).toBeGreaterThan(40);
  await page.mouse.move(...(await at(page, outside, 0, 0)));
  await expect.poll(() => pixel(page, corner)).toBe(deep);
  expect((await corners(page)).finished).toBe(true);
  await page.locator(".views button", { hasText: "Front" }).click();
  expect((await corners(page)).finished).toBe(false);
  await expect.poll(async () => (await corners(page)).finished, { timeout: 60_000 }).toBe(true);

  const item = page.getByRole("menuitemcheckbox", { name: /Corner Shading$/ });
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(item).toHaveAttribute("aria-checked", "true");
  await item.click();
  await expect.poll(async () => (await corners(page)).on).toBe(false);
  await look(page, "Iso");
  expect(await pixel(page, corner)).toBe(flat);

  // It stays off the next time.
  await page.reload();
  await expect(page.locator("main.vp")).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(item).toHaveAttribute("aria-checked", "false");
});
