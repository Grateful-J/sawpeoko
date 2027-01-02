import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { inflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { empty, fld, generate, markHinges, openSection, panel, start } from "./kitchen";
import { openProjectSetup } from "./project";
import { savedFiles } from "./saved-files";

// The VFD spindle, as a person sets it up: Project setup > Router > VFD spindle, measured birch, Apply; then
// Carbide Create files, spaced for the 8 mm bit. Each file is read here with real SQLite.

interface Path { name: string; type: string; stepdown?: number; depth_per_pass?: number; speeds: { feedrate: number; rpm: number }; tool: { name: string } }

function toolpaths(bytes: Buffer): Path[] {
  const dir = mkdtempSync(path.join(tmpdir(), "c2d-e2e-"));
  try {
    const file = path.join(dir, "sheet.c2d");
    writeFileSync(file, bytes);
    const db = new DatabaseSync(file);
    const rows = db.prepare("SELECT data FROM items WHERE type = 'toolpath' ORDER BY id").all();
    db.close();
    return rows.map((r) => JSON.parse(inflateSync(r.data as Uint8Array).toString("utf8")) as Path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("VFD spindle: the 1/4 in cuts 3/4 in sheets though the 8 mm is set for outlines, and the toolpaths keep their programmed speed", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  await fld(page, panel, "preset").selectOption("base");
  await markHinges(page);
  await generate(page, "Base 1");
  await empty(page);

  const dlg = await openProjectSetup(page);
  const typeIn = async (field: string, v: string) => {
    await dlg.locator(`[data-field="${field}"]`).fill(v);
    await dlg.locator(`[data-field="${field}"]`).press("Enter");
  };
  await dlg.locator('[data-tab="head"]').click();
  await expect(dlg.locator('[data-field="head-spindle"]')).toBeChecked();
  await expect(dlg.locator('[data-field="spindle-rpm"]')).toHaveCount(0);
  await dlg.locator('[data-tab="stock"]').click();
  await typeIn("t-carcass", "0.71875");
  await typeIn("t-back", "0.21875");
  await dlg.locator('[data-tab="bits"]').click();
  await expect(dlg.locator('[data-field="auto-bits"]')).toBeChecked();
  await dlg.getByText("Bit overrides").click();
  await expect(dlg.locator('[data-field="bit-profile"]')).toHaveValue("c3d-214-compression-8");
  await expect(dlg.locator('[data-field="bit-pocket"]')).toHaveValue("sharpro-compression-14");
  await dlg.screenshot({ path: test.info().outputPath("bits.png") });

  // Bit changes not counted. The second test counts them.
  await expect(dlg.locator('[data-field="change-minutes"]')).toHaveValue("4");
  await typeIn("change-minutes", "");

  const apply = dlg.locator('[data-action="project-apply"]');
  await dlg.locator('[data-tab="check"]').click();
  await apply.click();
  await expect(dlg).toHaveCount(0);

  const row = page.locator('[data-testid="nesting"] > .btnrow');
  const button = row.getByRole("button", { name: "Carbide Create files" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  // Apply spaced the parts for the 8 mm bit, so nothing is asked: the files and the run sheet are saved.
  await expect(page.getByTestId("nesting")).toContainText("Kerf 25/64 in");
  const files = await savedFiles(page, 5, () => button.click());
  await expect(page.locator("#hint")).toContainText("Toolpaths are set up");
  const c2ds = files.filter((f) => f.name.endsWith(".c2d"));
  expect(c2ds).toHaveLength(4);
  for (const f of c2ds) {
    const paths = toolpaths(f.bytes);
    const outline = paths.filter((p) => /Outlines/.test(p.name));
    expect(outline.length, f.name).toBeGreaterThan(0);
    for (const p of paths) expect(p.speeds.rpm, p.name).toBe(18000);
    // The 8 mm binds in the three 3/4 in sheets, and its up-cut part is longer than the 1/4 in back is thick.
    for (const p of paths) expect(p.tool.name, p.name).not.toMatch(/8 mm/);
    for (const p of outline) {
      expect(p.tool.name, p.name).toMatch(/1\/4 in compression/);
      expect(p.stepdown ?? p.depth_per_pass, p.name).toBe(6.35);
      expect(p.speeds.feedrate, p.name).toBeCloseTo(2834.6, 1);
    }
  }
});

test("minutes for a bit change: the files, the run sheet and the screen all name the bits picked", async ({ page }) => {
  test.setTimeout(180_000);
  await start(page);
  // Drawers: their 1/2 in boxes are the sheets with a choice of outline bit.
  // Use the existing matched drawer option so the fixture has CNC face pilots.
  await page.getByRole("button", { name: "Set up the project" }).click();
  const project = page.getByRole("dialog", { name: "Project setup" });
  await project.locator('[data-field="pulls-on"]').check();
  await project.locator('[data-field="pull-upperDoor"]').selectOption("edge");
  await project.locator('[data-action="pull-same"]').click();
  for (const [key, value] of [["edgeSetback","8 mm"],["edgeDiameter","4 mm"],["edgeDepth","4 mm"]]) {
    const field = project.locator(`[data-field="${key}"]`);
    await field.fill(value);
    await field.press("Enter");
  }
  await project.locator('[data-tab="stock"]').click();
  for (const [key, value] of [["t-carcass", "0.71875"], ["t-box", "0.46875"], ["t-back", "0.21875"]]) {
    const field = project.locator(`[data-field="${key}"]`);
    await field.fill(value);
    await field.press("Enter");
  }
  await project.getByRole("tab", { name: /Check/ }).click();
  await expect(project.locator('[data-action="project-apply"]')).toBeEnabled();
  await project.locator('[data-action="project-apply"]').click();
  await page.getByRole("tab", {name:"Kitchen"}).click();
  await fld(page, panel, "preset").selectOption("drawers");
  await openSection(page, "secHardware");
  await fld(page, panel, "faceMount").click();
  await expect(fld(page, panel, "faceMount")).toBeChecked();
  await generate(page, "Drawer base 1");
  await empty(page);
  const nesting = page.getByTestId("nesting");
  const button = page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" });
  /** Apply the setup with these minutes, save the files, and count the changes in cutting order. */
  const job = async (minutes: string) => {
    const dlg = await openProjectSetup(page);
    const typeIn = async (field: string, v: string) => {
      await dlg.locator(`[data-field="${field}"]`).fill(v);
      await dlg.locator(`[data-field="${field}"]`).press("Enter");
    };
    await dlg.locator('[data-tab="head"]').click();
    await dlg.locator('[data-field="head-spindle"]').check();
    await dlg.locator('[data-tab="stock"]').click();
    await typeIn("t-carcass", "0.71875");
    await typeIn("t-box", "0.46875");
    await typeIn("t-back", "0.21875");
    await dlg.locator('[data-tab="bits"]').click();
    await dlg.locator('[data-field="auto-bits"]').setChecked(!!minutes);
    if (minutes) await typeIn("change-minutes", minutes);
    await dlg.screenshot({ path: test.info().outputPath(`bits-${minutes || "blank"}.png`) });
    await dlg.locator('[data-tab="check"]').click();
    await dlg.locator('[data-action="project-apply"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(nesting).toContainText("Kerf 25/64 in");
    await expect(button).toBeEnabled({ timeout: 20_000 });
    const files = await savedFiles(page, 7, () => button.click());
    const sheets = files.filter((f) => f.name.endsWith(".c2d")).map((f) => ({ name: f.name, paths: toolpaths(f.bytes) }));
    const run = files.find((f) => f.name === "Run sheet.txt")!.bytes.toString("utf8");
    const bits = sheets.flatMap((s) => s.paths.map((p) => p.tool.name));
    return { sheets, run, changes: bits.filter((b, i) => i > 0 && b !== bits[i - 1]).length };
  };
  const blank = await job("");
  expect(blank.run).not.toContain("STILL IN");
  const counted = await job("60");
  expect(counted.changes).toBeLessThan(blank.changes);
  // The screen's job sheet names the outline bit the file has, sheet by sheet.
  for (const [i, s] of counted.sheets.entries()) {
    const outline = s.paths.find((p) => /Outlines/.test(p.name))!.tool.name;
    const view = nesting.locator("figure.nest-piece").nth(i);
    await view.locator('[data-action="job-sheet"]').click();
    await expect(view.getByTestId("job-order")).toBeVisible({ timeout: 20_000 });
    await expect(view.locator(".job-order li").last()).toContainText(outline);
    await view.locator('[data-action="job-sheet"]').click();
  }
  // Blank again: the same files' bits as before.
  const again = await job("");
  expect(again.sheets.map((s) => s.paths.map((p) => [p.name, p.tool.name]))).toEqual(blank.sheets.map((s) => s.paths.map((p) => [p.name, p.tool.name])));
});
