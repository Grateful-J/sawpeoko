import { expect, test } from "@playwright/test";
import { buildShz, openShz } from "./shz";

// Parts drawn for a sheet that is in Stock at another thickness (found 2026-12-15 on the owner's kitchen: every drawer
// drawn 0.520 in, the sheet set to 0.450 in, 92 parts on no stock and a line for each). One question, asked once.

const IN = 0.0254;

test("parts drawn at another thickness than their sheet is set to: one question, one press puts them on sheets, and it can be undone", async ({ page }) => {
  test.setTimeout(90_000);
  const shz = await buildShz((apply) => {
    for (const [i, name] of ["Drawer side", "Drawer side", "Drawer back"].entries()) {
      const x = i * 12 * IN;
      const drawn = apply({ op: "draw", target: { on: "plane", origin: [0, 0, 0], normal: [0, 0, 1] }, points: [[x, 0, 0], [x + 8 * IN, 0, 0], [x + 8 * IN, 20 * IN, 0], [x, 20 * IN, 0]], closed: true });
      const made = apply({ op: "extrude", sketch: drawn.sketch, region: drawn.inside, distance: 0.57 * IN });
      const comp = apply({ op: "make_component", items: [{ object: made.object }], name }) as { instance: number };
      apply({ op: "set_stock", part: { node: comp.instance }, stock: "Drawer box plywood", sheet: true });
    }
  });
  await openShz(page, shz, 3, "drawers.shz");
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  const section = page.getByTestId("nesting");
  await section.getByRole("button", { name: "Stock…" }).click();
  const dlg = page.getByRole("dialog", { name: "Stock" });
  await dlg.getByRole("button", { name: /Use 4 × 4 plywood/ }).click();
  await dlg.getByRole("button", { name: "Done" }).click();

  const box = page.getByTestId("nest-unplaced");
  await expect(box).toContainText("3 parts on no stock");
  const asked = box.getByTestId("missing-sheet");
  await expect(asked).toHaveCount(1);
  await expect(asked).toContainText(/They are drawn 0\.57 in thick\. Your 47 X by 48 Y in sheet, 1\/2 is set to .+ in\. What does it measure\?/);
  // The track saw has no such sheet either: not offered.
  await expect(box.getByRole("button", { name: /track saw/ })).toHaveCount(0);

  // It measures something else: Project setup, on the step with the sheets.
  await asked.getByRole("button", { name: "Something else…" }).click();
  const setup = page.getByRole("dialog", { name: "Project setup" });
  await expect(setup.getByRole("tab", { name: /Stock/ })).toHaveAttribute("aria-selected", "true");
  await setup.getByRole("button", { name: "Cancel" }).click();
  await expect(setup).toHaveCount(0);

  // It measures what they are drawn at.
  await asked.getByRole("button", { name: "0.57 in" }).click();
  await expect(box).toHaveCount(0);
  await expect(page.locator("#hint")).toContainText("set to 0.57 in");
  const n = (await page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never)) as { totals: { placed: number; unplaced: number }; pieces: { stock: string; thickness: number }[] };
  expect([n.totals.placed, n.totals.unplaced]).toEqual([3, 0]);
  expect(n.pieces.map((p) => p.stock)).toEqual(["47 X by 48 Y in sheet, 1/2"]);

  await page.keyboard.press("Control+z");
  await expect(box).toContainText("3 parts on no stock");
});
