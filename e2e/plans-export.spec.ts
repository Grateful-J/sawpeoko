import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { expect, test, type Page } from "@playwright/test";
import { drawRoom, drawRunA, empty, fld, generate, panel, pick, placeAt, start, topNames, type } from "./kitchen";

// File > Export > Build plans (PDF)…: one .zip (a save is a download here) holding the job folder's
// Plans/Install plan.pdf, Plans/Assembly sheets.pdf and Plans/Parts checklist.pdf, for a room with a base run and two cabinets on
// it (the kitchen review-export.spec.ts builds). The PDFs are written uncompressed (src/cutlist/pdf.ts),
// so their text is read straight from the content streams.

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Each page's text strings in drawing order: one per `(…) Tj` operator, so a table cell is one string (octal escapes are WinAnsi bytes). */
function pdfCells(bytes: Uint8Array): string[][] {
  const src = Buffer.from(bytes).toString("latin1");
  const un = (s: string) => s.replace(/\\(\d{3}|.)/g, (_, e: string) => (/^\d{3}$/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e));
  return [...src.matchAll(/<<[^>]*>>\s*stream\n([\s\S]*?)\nendstream/g)]
    .map((m) => m[1])
    .filter((c) => c.includes(" Tj"))
    .map((c) => [...c.matchAll(/\(((?:[^()\\]|\\.)*)\) Tj/g)].map((t) => un(t[1])));
}

/** The text a PDF's pages show, one string per page, the cells joined by spaces. */
const pdfPages = (bytes: Uint8Array): string[] => pdfCells(bytes).map((cells) => cells.join(" "));

async function exportPlans(page: Page) {
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByRole("button", { name: "File", exact: true }).click();
      await page.getByRole("menuitem", { name: "Export", exact: true }).hover();
      await page.getByRole("menuitem", { name: "Build plans (PDF)…", exact: true }).click();
    })(),
  ]);
  return { zip: d.suggestedFilename(), files: unzipSync(new Uint8Array(readFileSync((await d.path())!))) };
}

test("build plans: one .zip with the install plan and the assembly sheets, both PDFs, naming the wall, both cabinets and the diagonal check", async ({ page }) => {
  test.setTimeout(240_000);
  await start(page, true);
  await drawRoom(page);
  await drawRunA(page, "36");
  await fld(page, panel, "preset").selectOption("base");
  await type(page, "width", "12");
  await generate(page, "Base 1");
  await placeAt(page, 30, 12);
  await expect.poll(async () => await topNames(page)).toEqual(["A1 · Base 1"]);
  await empty(page);
  await pick(page, "place", "apart");
  await generate(page, "Base 2");
  await placeAt(page, 18, 12);
  await expect.poll(async () => await topNames(page)).toEqual(["A1 · Base 1", "A2 · Base 2"]);
  // The nest has run (Cut list > Nesting ›), so each piece has its label and sheet for the checklist.
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  await expect(page.getByTestId("nesting")).toBeVisible();
  await expect.poll(async () => (await nestedCount(page))).toBeGreaterThan(0);

  const out = await exportPlans(page);
  const folder = `Untitled ${today()}`;
  expect(out.zip).toBe(`${folder}.zip`);
  expect(Object.keys(out.files)).toEqual([`${folder}/Plans/Install plan.pdf`, `${folder}/Plans/Assembly sheets.pdf`, `${folder}/Plans/Parts checklist.pdf`]);
  const checklist = out.files[`${folder}/Plans/Parts checklist.pdf`];
  expect(Buffer.from(checklist.subarray(0, 4)).toString()).toBe("%PDF");
  const install = out.files[`${folder}/Plans/Install plan.pdf`];
  const assembly = out.files[`${folder}/Plans/Assembly sheets.pdf`];
  expect(Buffer.from(install.subarray(0, 4)).toString()).toBe("%PDF");
  expect(Buffer.from(assembly.subarray(0, 4)).toString()).toBe("%PDF");

  // The install plan (uncompressed content): a page per wall with cabinets (one wall here), "Wall" and both labels and names.
  const ip = pdfPages(install);
  expect(ip.length).toBeGreaterThanOrEqual(1);
  const itext = ip.join("\n");
  expect(itext).toContain("Wall");
  for (const t of ["A1", "A2", "Base 1", "Base 2"]) expect(itext, `install plan has ${t}`).toContain(t);
  // The assembly sheets: a page per cabinet, each with its name and the diagonal both corners should read.
  const ap = pdfPages(assembly);
  expect(ap.length).toBe(2);
  expect(ap[0]).toContain("Base 1");
  expect(ap[1]).toContain("Base 2");
  for (const p of ap) expect(p).toContain("Both diagonals should read the same");
  // 12 in wide, 34 1/2 in tall: the diagonal across the back, sqrt(12^2 + 34.5^2) = 36.527 in (927.8 mm), to the plan's own printed digits.
  expect(ap[0]).toMatch(/Both diagonals should read the same: 9\d\d\.\d mm \(36\.\d{3} in\)/);
  // The status line names the zip.
  // The install plan says what is left over on the run, as the room check does.
  expect(itext).toContain("12 left over");
  await expect(page.getByText(`Saved in ${folder}.zip`, { exact: false }).first()).toBeVisible();

  // The parts checklist: "Left side" of Base 1 has a real nest label, the same tag the assembly sheet's Labels column shows.
  const cells = pdfCells(checklist).flat();
  // A row's cells read: label, part, sheet, size, assembly letter; "Left side" is the part.
  const at = cells.indexOf("Left side");
  expect(at).toBeGreaterThan(0);
  const tag = cells[at - 1];
  // The kernel's tags: a row's number, with a letter when the row has more than one piece ("12a", "12a2" for a strip).
  expect(tag, "the checklist's label for Left side").toMatch(/^\d+[a-z]?\d?$/);
  expect(cells[at + 1], "its sheet").toMatch(/^[SB]\d+$/);
  // The assembly sheet for Base 1 (its first page) shows the same tag in its Labels column.
  const sheet1 = pdfCells(assembly)[0];
  expect(sheet1, "Base 1's sheet has the tag in its Labels column").toContain(tag);
});

/** How many pieces the nest placed (0 when the nest has not run). */
async function nestedCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const n = (await (window as unknown as { __sawhorse: { nest(): Promise<{ totals: { placed: number } }> } }).__sawhorse.nest()) as { totals: { placed: number } };
    return n.totals.placed;
  });
}
