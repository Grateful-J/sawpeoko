import { markHinges } from "./kitchen";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { readPdf } from "../src/cutlist/pdf";
import { unsavedDialog } from "./helpers";
import { savedFiles } from "./saved-files";

// Progress (src/progress), as a person would at the machine: two Base cabinets nested on 4 x 4
// plywood, Carbide Create files saved, a sheet marked cut, a part on it failed, what is left laid
// out and saved under new numbers, the project saved and opened again, and a cabinet's part that
// changed after it was cut.

const CABINET = "com.sawhorse3d.cabinet-generator";
const requireKernel = !!process.env.REQUIRE_KERNEL;
type Nest = { pieces: { index: number; saw?: boolean; kind: string; placements: { tag: string }[] }[] };

async function shop(page: Page) {
  await page.goto("/?autosave=0&io=basic");
  const vp = page.locator("main.vp");
  await expect(vp).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  if (!requireKernel && (await vp.getAttribute("data-kernel")) === "missing") test.skip(true, "kernel WASM not built");
  await expect(vp).toHaveAttribute("data-kernel", "ready");
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const plugin = page.locator(`.plugin-row[data-plugin="${CABINET}"]`);
  await plugin.locator('[data-do="enable"]').click();
  await page.getByRole("dialog", { name: "Enable Cabinet generator" }).getByRole("button", { name: "Enable" }).click();
  await expect(plugin).toHaveAttribute("data-status", "running", { timeout: 10_000 });
  await page.locator(`[data-panel="${CABINET}/cabinet"] [data-field="preset"]`).selectOption("base");
  await markHinges(page);
  await page.locator(`[data-panel="${CABINET}/cabinet"] [data-action="generate"]`).click();
  await expect(page.locator("#hint")).toContainText("Made Base", { timeout: 20_000 });
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  const section = page.getByTestId("nesting");
  await section.getByRole("button", { name: "Stock…" }).click();
  const dlg = page.getByRole("dialog", { name: "Stock" });
  await dlg.getByRole("button", { name: /Use 4 × 4 plywood/ }).click();
  await dlg.getByRole("button", { name: "Done" }).click();
  await section.getByRole("button", { name: "CNC spacing" }).click();
  await section.locator('[data-field="finish-saw"]').click();
  await expect(section.locator('[data-field="finish-saw"]')).toBeChecked({ timeout: 10_000 });
  await section.locator('[data-action="cnc-setup"]').click();
  const setup = page.getByRole("dialog", { name: "CNC setup" });
  await setup.getByRole("tab", { name: "Bits" }).click();
  await setup.getByRole("combobox", { name: "Outlines" }).selectOption("seed-downcut");
  await setup.getByRole("button", { name: "Done" }).click();
  await expect(page.locator('[data-testid="nesting"] > .btnrow')).not.toHaveAttribute("data-blocked", "true");
  return section;
}
const nest = (page: Page) => page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never) as Promise<Nest>;
async function save(page: Page, count: number) {
  return savedFiles(page, count, async () => {
    await page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" }).click();
    const ask = page.getByRole("dialog", { name: "The nesting has problems" });
    // The thickness is asked once ("Yes, cut"); after that only the bit warnings are left.
    await ask.getByRole("button", { name: /^(Yes, cut|Save the Carbide Create files anyway)$/ }).first().click();
  });
}

test("a saved plan is marked off as it is cut, a failed part is laid out again, and the record is in the project", async ({ page }) => {
  test.setTimeout(180_000);
  const section = await shop(page);
  const progress = page.getByTestId("progress");
  await page.locator('[data-jump-to="progress"]').click();
  await expect(progress).toContainText("Save the Carbide Create files in Nesting");
  const n = await nest(page);
  const sheets = n.pieces.filter((p) => !p.saw && p.kind === "sheet");
  const parts = n.pieces.reduce((k, p) => k + p.placements.length, 0);
  // An old-style first export can be followed by a labelled recut.
  await section.getByLabel("Save labels and sheet order").uncheck();
  const first = await save(page, sheets.length + 1);
  const sum = page.getByTestId("cuts-sum");
  await expect(sum).toContainText(`0 of ${parts} parts cut`, { timeout: 20_000 });
  await expect(sum).toContainText(`${n.pieces.length} to go`);
  await expect(sum).toContainText("min left");

  // The next sheet is cut; one part on it failed.
  const next = page.getByTestId("cuts-next");
  const no = Number((await next.locator("b").first().innerText()).match(/\d+/)![0]);
  const on = n.pieces.find((p) => p.index === no)!.placements.length;
  expect(first.some((f) => f.name.startsWith(String(no).padStart(2, "0")))).toBe(true);
  await next.getByRole("button", { name: "It is cut" }).click();
  await expect(sum).toContainText(`${on} of ${parts} parts cut`);
  const just = page.getByTestId("cuts-just");
  const bad = just.locator(".part").first();
  const tag = (await bad.getAttribute("data-part"))!.split(":")[1];
  await bad.click();
  await expect(sum).toContainText(`${on - 1} of ${parts} parts cut`);
  await just.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("cuts-recut")).toContainText("1 part on no sheet yet (1 failed)");

  const queue = page.getByTestId("cuts-recut").getByText("Recut queue (1)");
  await queue.click();
  await expect(page.getByTestId("cuts-recut").getByRole("listitem")).toContainText(`#${tag}`);
  await expect(page.getByTestId("cuts-recut").getByRole("listitem")).toContainText("Failed");

  // The whole job cannot be saved again: it would cut that sheet twice.
  await page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" }).click();
  await expect(page.locator("#hint")).toContainText("already cut");

  // Only the failed part: one sheet, under a number no file has had, with the tag on its label.
  await page.getByTestId("cuts-recut").getByRole("button", { name: /Only these/ }).click();
  const figures = section.locator("figure.nest-piece");
  await expect(figures).toHaveCount(1, { timeout: 20_000 });
  await expect(figures.first()).toHaveAttribute("data-piece", String(n.pieces.length + 1));
  await expect(figures.first().locator("g.part")).toHaveAttribute("data-tag", tag);
  await section.getByLabel("Save labels and sheet order").check();
  const again = await save(page, 4);
  const replacement = JSON.parse(again.find((f) => f.name === "Batch.json")!.bytes.toString());
  expect(replacement.sheets).toHaveLength(1);
  expect(replacement.sheets[0]).toMatchObject({ no: n.pieces.length + 1, parts: [{ tag }] });
  expect(again[0].name.startsWith(`${String(n.pieces.length + 1).padStart(2, "0")} `)).toBe(true);
  await expect(page.getByTestId("cuts-recut")).toHaveCount(0, { timeout: 20_000 });
  await expect(sum).toContainText(`${n.pieces.length} to go`);
  await expect(section).toContainText("All placed parts are cut or on a tracked sheet.");

  // Build plans re-nest the whole model. Paper must still point to the replacement file.
  const plans = await savedFiles(page, 3, () => section.getByRole("button", { name: "Build plans", exact: true }).click());
  const cells = readPdf(plans.find((f) => f.name === "Parts checklist.pdf")!.bytes).text.flat();
  const at = cells.findIndex((c, i) => c === tag && /^S\d+$/.test(cells[i + 2] ?? ""));
  expect(at).toBeGreaterThanOrEqual(0);
  expect(cells[at + 2]).toBe(`S${n.pieces.length + 1}`);
  expect(cells[at + 3]).toBe(replacement.id.slice(0, 8).toUpperCase());
  expect(cells).toContain("No ID");

  // Saved and opened again: the same record. Undo in the model does not un-cut a sheet.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("ControlOrMeta+s")]);
  const bytes = readFileSync(await dl.path());
  await expect(page).toHaveTitle(/^(?!•)/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(sum).toContainText(`1 sheet done`);
  await page.reload();
  await expect(page.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
  await page.setInputFiles('input[type="file"]', { name: "shop.shz", mimeType: "application/zip", buffer: bytes }).catch(async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("ControlOrMeta+o")]);
    await chooser.setFiles({ name: "shop.shz", mimeType: "application/zip", buffer: bytes });
  });
  if (await unsavedDialog(page).isVisible().catch(() => false)) await unsavedDialog(page).getByRole("button", { name: "Discard Changes" }).click();
  await page.getByRole("tab", { name: "Cut list" }).click();
  await expect(sum).toContainText(`${on - 1} of ${parts} parts cut`, { timeout: 30_000 });
  await expect(sum).toContainText(`${n.pieces.length} to go`);
  await progress.getByText(/Remaining sheets \(/).click();
  const remaining = progress.locator("li[data-sheet]");
  await expect(remaining.filter({ hasText: "Batch" })).toHaveCount(1);
  await expect(progress.locator(`li[data-sheet="${n.pieces.length + 1}"]`)).toContainText(replacement.id.slice(0, 8).toUpperCase());
});

test("the project carries a failed part to a clean computer without local recovery", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await shop(page);
  const n = await nest(page);
  await save(page, n.pieces.filter((p) => !p.saw && p.kind === "sheet").length + 1);
  await page.locator('[data-jump-to="progress"]').click();
  const panel = page.getByTestId("progress");
  const saveProject = panel.getByRole("button", { name: "Save project" });
  await expect(saveProject).toBeInViewport();
  await panel.getByText("Why this sheet?").click();
  await expect(panel.getByText(/For the CAM order/)).toBeVisible();
  await panel.getByText(/Remaining sheets \(/).click();
  await expect(panel.locator("[data-sheet] div.cuts-file")).toHaveCount(n.pieces.length);
  await page.getByTestId("cuts-next").getByRole("button", { name: "It is cut" }).click();
  await page.getByTestId("cuts-just").locator(".part").first().click();
  const counts = await page.getByTestId("cuts-sum").innerText();
  const [file] = await Promise.all([page.waitForEvent("download"), saveProject.click()]);
  await expect(saveProject).toHaveCount(0);
  await expect(panel).toContainText("Progress in project");
  await panel.getByText("Undo last mark").click();
  await expect(saveProject).toBeVisible();

  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await expect(other.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
    await other.getByTestId("file-input").setInputFiles({ name: "Shop.shz", mimeType: "application/vnd.sawhorse.shz", buffer: readFileSync(await file.path()) });
    await expect(other.locator("#hint")).toContainText("Opened Shop.shz");
    await other.getByRole("tab", { name: "Cut list" }).click();
    await other.locator('[data-jump-to="progress"]').click();
    await expect(other.getByTestId("cuts-sum")).toHaveText(counts);
    await expect(other.getByTestId("cuts-recut")).toContainText("1 failed");
    await expect(other.getByTestId("progress")).toContainText("Progress in project");

    // Both computers advance one revision from the shared file. Here we undid a failure,
    // while the second computer cut another sheet. The comparison must leave each copy alone.
    await other.getByTestId("cuts-next").getByRole("button", { name: "It is cut" }).click();
    const [second] = await Promise.all([
      other.waitForEvent("download"),
      other.getByRole("button", { name: "Save project" }).click(),
    ]);
    const offline = { name: "Shop copy.shz", mimeType: "application/vnd.sawhorse.shz", buffer: readFileSync(await second.path()) };
    const before = await page.getByTestId("cuts-sum").innerText();
    await panel.getByText("Switch computers").click();
    const compare = async (buffer: Buffer) => {
      const [picker] = await Promise.all([page.waitForEvent("filechooser"), panel.getByRole("button", { name: "Compare progress" }).click()]);
      await picker.setFiles({ ...offline, buffer });
    };
    await compare(offline.buffer);
    await expect(panel).toContainText("other cut, failed #", { timeout: 20_000 });
    await expect(panel).toContainText("here uncut · other cut");
    await expect(page.getByTestId("cuts-sum")).toHaveText(before);
    await expect(saveProject).toBeVisible();
    await compare(Buffer.from("bad file"));
    await expect(panel.getByRole("alert")).toContainText("Could not compare", { timeout: 20_000 });
    await expect(page.getByTestId("cuts-sum")).toHaveText(before);

    // Opening the other branch must surface a conflict with the same-revision local record.
    await Promise.all([page.waitForEvent("download"), saveProject.click()]);
    await expect(saveProject).toHaveCount(0);
    await page.getByTestId("file-input").setInputFiles(offline);
    await expect(panel.getByText("Conflicting marks on this device")).toBeVisible({ timeout: 20_000 });
    await panel.getByText("Conflicting marks on this device").click();
    await expect(panel).toContainText("here cut · other uncut");
  } finally {
    await other.close();
  }
});

test("indexed jobs identify the export while preserving the actual CNC files", async ({ page }) => {
  test.setTimeout(180_000);
  const section = await shop(page);
  await page.locator('[data-jump-to="progress"]').click();
  const box = section.getByLabel("Save labels and sheet order");
  await expect(box).toBeChecked();
  await expect(section.getByRole("button", {name:"Test B1 Pro"})).toBeVisible();
  const n = await nest(page);
  const count = n.pieces.filter((p) => !p.saw && p.kind === "sheet").length;
  const cnc = () => savedFiles(page, count + 1, async () => {
    await section.getByRole("button", { name: "CNC files", exact: true }).click();
    await page.getByRole("dialog", { name: "The nesting has problems" }).getByRole("button", { name: /^(Yes, cut|Save the CNC files anyway)$/ }).first().click();
  });
  const ids = new Set<string>();
  // Like cabinetFiles.wasm.test.ts, hold the writer's random IDs steady for a byte
  // comparison. Restore normal randomness for the second indexed save and all DXFs.
  const fixedIds = () => page.evaluate(() => {
    let seq = 0;
    crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}` as ReturnType<Crypto["randomUUID"]>;
  });
  for (const exportJob of [() => save(page, count + 1), cnc]) {
    await box.uncheck();
    if (exportJob !== cnc) await fixedIds();
    const original = await exportJob();
    // The sheets' files and the run sheet or job sheets; a Carbide Create sheet's folder has its page too.
    expect(original.filter((f) => !/\.(pdf|command)$/.test(f.name))).toHaveLength(count + 1);
    for (const extra of [".pdf", "Mark done.command"]) expect(original.filter((f) => f.name.endsWith(extra))).toHaveLength(exportJob === cnc ? 0 : count);
    await box.check();
    for (let i = 0; i < 2; i++) {
      if (exportJob !== cnc) {
        if (!i) await fixedIds();
        else await page.evaluate(() => Reflect.deleteProperty(crypto, "randomUUID"));
      }
      const indexed = await exportJob();
      // The index and Batch.json; a Carbide Create sheet's folder has its stickers and Print labels.command too.
      expect(indexed).toHaveLength(original.length + 2 + (exportJob === cnc ? 0 : 2 * count));
      const index = indexed.find((f) => f.name === "Part index.txt")!.bytes.toString();
      const { id, sheets } = JSON.parse(indexed.find((f) => f.name === "Batch.json")!.bytes.toString());
      const code = id.slice(0, 8).toUpperCase();
      expect(ids.has(id)).toBe(false);
      ids.add(id);
      expect(index).toContain(id);
      expect(index).toContain(original[count].name);
      expect(sheets).toHaveLength(n.pieces.length);
      for (const f of original.slice(0, count)) {
        const saved = indexed.find((x) => x.name === f.name)!;
        if (!i || exportJob === cnc) expect(saved.bytes.equals(f.bytes), f.name).toBe(true);
        // A DXF is in CNC/; a Carbide Create file in its sheet's own folder there.
        const at = exportJob === cnc ? `CNC/${f.name}` : saved.path.slice(saved.path.indexOf("/CNC/") + 1);
        if (exportJob !== cnc) expect(at.split("/")).toEqual(["CNC", expect.stringMatching(/^\d{2,} - /), f.name]);
        expect(saved.path).toContain(` ${code}/${at}`);
        const sheet = sheets.find((s: { path: string }) => s.path === at);
        expect(sheet.sha256).toBe(createHash("sha256").update(saved.bytes).digest("hex"));
        const placed = n.pieces.find((p) => p.index === sheet.no)!;
        expect(sheet.parts.map((q: { tag: string }) => q.tag)).toEqual(placed.placements.map((q) => q.tag));
        expect(index).toContain(`S${sheet.no}  ${at}`);
        if (exportJob === cnc) continue;
        // Beside it, the stickers Shop Mode prints for this sheet: one per part, by batch, sheet and tag.
        const dir = saved.path.slice(0, -f.name.length);
        const page = indexed.find((x) => x.path === dir + "Labels - B1 Pro.html")!.bytes.toString("utf8");
        // The list shown first; the same stickers drawn for the other roll wait, hidden, after it.
        const [shown, ...others] = page.split("</select>").slice(0, -1);
        const titles = [...shown.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1].split(" · ")[0]);
        expect(titles).toEqual(placed.placements.map((q) => `${code} S${sheet.no} #${q.tag}`));
        const roll = /<body data-roll="(\d+)">/.exec(page)![1];
        expect(others.map((o) => /<select[^>]* hidden=""[^>]* data-roll="(\d+)"/.exec(o)?.[1])).toEqual([roll === "50" ? "40" : "50"]);
        expect([...others[0].matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1].split(" · ")[0])).toEqual(titles);
        expect(indexed.find((x) => x.path === dir + "Print labels.command")!.bytes.toString("utf8")).toContain("Labels - B1 Pro.html");
        expect(page).toContain("Connect USB");
      }
      await expect(page.getByTestId("cuts-next")).toContainText(`Batch ${code}`);
      await page.getByRole("button", { name: "Shop Mode", exact:true }).click();
      const mode = page.getByRole("dialog", { name: "Shop Mode" });
      await expect(mode.getByRole("combobox", { name: "Exported run" })).toBeEnabled();
      await mode.getByRole("button", { name: "Mark interrupted" }).click();
      await expect(mode.getByRole("combobox", { name: "Exported run" })).toBeDisabled();
      await mode.getByRole("button", { name: "Parts & labels" }).click();
      await expect(mode).toContainText("Printing paused");
      await expect(mode.getByRole("button", {name:/Save Letter PDF/})).toBeDisabled();
      await expect(mode.getByRole("button", {name:"Save for Niimbell"})).toHaveCount(0);
      await mode.getByRole("button", { name: /clear interruption/ }).click();
      const print = mode.getByRole("button", { name: /Save Letter PDF/ });
      await expect(print).toBeEnabled();
      if (!i && exportJob !== cnc) {
        const [pdf] = await Promise.all([page.waitForEvent("download"), print.click()]);
        const document = readPdf(readFileSync(await pdf.path()));
        expect(document.text.flat().join(" ")).toContain(code);
        // No hardware access. Exercise the driver through the browser chooser dismissal.
        await page.evaluate(() => Object.defineProperty(navigator, "serial", { configurable: true, value: {
          requestPort: async () => { throw new DOMException("Cancelled", "NotFoundError"); },
        }}));
        await mode.getByRole("button", {name:"Close",exact:true}).click();
        await page.getByRole("button",{name:"Shop",exact:true}).click();
        await page.getByRole("menuitem",{name:"Shop Mode",exact:true}).click();
        const scope = mode.getByRole("combobox",{name:"Sheet or board"});
        const selected = await scope.inputValue();
        expect(selected).not.toBe("");
        const onSheet = n.pieces.find(p=>p.index===Number(selected))!;
        await expect(print).toHaveText("Save Letter PDF ("+onSheet.placements.length+")");
        expect(pdf.suggestedFilename()).toContain("Batch "+code);
        await expect(mode.getByLabel("Export folder")).toHaveValue(id);
        await mode.getByRole("button",{name:"Close",exact:true}).click();
        const no=n.pieces[1].index;
        await section.locator('[data-piece="'+no+'"]').getByRole("button",{name:/Labels for/}).click();
        await expect(scope).toHaveValue(String(no));
        // Shop Mode names the file to find on the cutting computer, wherever its folder is now.
        const file=sheets.find((s:{no:number})=>s.no===no).path;
        if(file) await expect(mode).toContainText("CNC file "+file.split("/").pop());
        await mode.getByRole("button", {name:"Check parts",exact:true}).click();
        await expect(mode.getByRole("combobox",{name:"Sheet or board"})).toHaveValue(String(n.pieces[1].index));
        await expect(mode).toContainText("queue failed pieces");
        await mode.getByRole("button", {name:"Sheet plan"}).click();
        await expect(mode.getByLabel("Exported run")).toHaveValue(String(n.pieces[1].index));
        await mode.getByRole("button",{ name:/Labels for/ }).click();
        await expect(scope).toHaveValue(String(n.pieces[1].index));
        await scope.selectOption("");
        const preview = mode.getByAltText(/Sticker preview/);
        await expect(preview).toBeVisible();
        await expect(mode.getByRole("button", { name: "Print this sticker" })).toHaveCount(0);
        await mode.getByRole("button", { name: "Connect USB" }).click();
        await expect(mode).toContainText("No port selected.");
        const first = await preview.getAttribute("src");
        const layout = mode.getByRole("combobox", { name: "Layout", exact: true });
        await expect(layout).toHaveValue("name");
        await layout.selectOption("id");
        await expect(preview).not.toHaveAttribute("src", first!);
        await layout.selectOption("name");
        await expect(preview).toHaveAttribute("src", first!);
        await mode.getByLabel("Sticker to reprint").selectOption({index:1});
        await expect(preview).not.toHaveAttribute("src", first!);
        await mode.getByRole("button", { name: "Previous", exact: true }).click();
        await expect(preview).toHaveAttribute("src", first!);
        await mode.getByRole("button", { name: "Next", exact: true }).click();
        await expect(preview).not.toHaveAttribute("src", first!);
        for (const [roll, width, height] of [[40, 472, 236], [50, 560, 354]]) {
          await mode.getByLabel("White roll").selectOption(String(roll));
          const [file] = await Promise.all([page.waitForEvent("download"), mode.getByRole("button", {name:"Save for Niimbell"}).click()]);
          const label = JSON.parse(readFileSync(await file.path(), "utf8"));
          expect(label.title).toContain(code);
          expect(label.label).toMatchObject({printDirection:"top", size:{width, height}});
          expect(label.canvas.objects[0].src).toMatch(/^data:image\/png;base64,/);
          await expect(preview).toHaveAttribute("src", label.canvas.objects[0].src);
          await expect.poll(() => preview.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([width, height]);
        }
        const [batch] = await Promise.all([page.waitForEvent("download"), mode.getByRole("button",{name:/Save all .* for Niimbell/}).click()]);
        const stickers = JSON.parse(readFileSync(await batch.path(), "utf8"));
        expect(stickers.map((s:{title:string})=>s.title)).toEqual(await mode.locator("details summary .cuts-file").allTextContents());
        const packed = stickers[1].canvas.objects[0].src;
        expect(Buffer.from(packed.split(",")[1],"base64")[24]).toBe(1);
        expect(await preview.evaluate(async (el: HTMLImageElement, src:string) => {
          const saved = new Image();
          saved.src=src;
          await saved.decode();
          const pixels=(img:HTMLImageElement)=>{
            const canvas=window.document.createElement("canvas");
            canvas.width=img.naturalWidth;
            canvas.height=img.naturalHeight;
            canvas.getContext("2d")!.drawImage(img,0,0);
            return canvas.toDataURL();
          };
          return pixels(el)===pixels(saved);
        }, packed)).toBe(true);
        const part = mode.locator("details").first();
        await part.locator("summary").click();
        await part.getByLabel("Piece rack").fill("Rack A");
        await part.getByRole("button", { name: "Save location" }).first().click();
        await mode.getByLabel("Find a piece").fill("Rack A");
        await expect(mode.locator("details")).toHaveCount(1);
        await expect(preview).toHaveAttribute("alt", "Sticker preview · " + await part.locator(".cuts-file").first().innerText());
        await expect(mode.getByRole("button", {name:/Print all/})).toHaveCount(0);
      }
      await mode.getByRole("button", { name: "Close" }).click();
    }
  }
});

test("two unload lists resolve offline marks before a local confirmation queues a recut", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await shop(page);
  const n = await nest(page);
  await save(page, n.pieces.filter((p) => !p.saw && p.kind === "sheet").length + 1);
  await page.locator('[data-jump-to="progress"]').click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save project" }).click()]);
  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await expect(other.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
    await other.getByTestId("file-input").setInputFiles({ name: "Shop.shz", mimeType: "application/vnd.sawhorse.shz", buffer: readFileSync(await file.path()) });
    await expect(other.locator("#hint")).toContainText("Opened Shop.shz");
    await other.getByRole("tab", { name: "Cut list" }).click();
    await other.locator('[data-jump-to="progress"]').click();
    const history = new Map<string, unknown>();
    const origin = "https://shop.example";
    const key = crypto.randomUUID();
    for (const p of [page, other]) {
      await p.route(origin + "/marks", async route => {
        const { job, cursor, marks } = route.request().postDataJSON();
        for (const mark of marks) history.set(mark.id, mark);
        await route.fulfill({ json: { job, cursor: history.size, marks: [...history.values()].slice(cursor) } });
      });
      await p.getByRole("button", { name: "Check parts after cutting" }).click();
      await expect(p.getByTestId("unload")).toContainText("Shop sync · Share live checks");
    }
    const here = page.getByTestId("unload");
    const there = other.getByTestId("unload");
    await here.getByRole("button", { name:"Failed", exact:true }).first().click();
    await there.getByRole("button", { name:"Good", exact:true }).first().click();
    expect(history.size).toBe(0);
    await page.getByText("Close part checks").click();
    await page.getByRole("button",{name:"Check parts after cutting"}).click();
    await expect(here.getByRole("button", { name:"Failed", exact:true }).first()).toHaveAttribute("aria-pressed", "true");
    for (const panel of [here, there]) {
      await panel.getByText(/Shop sync/).click();
      await panel.getByText("Set up a Cloudflare Worker").click();
      await expect(panel.getByText("wrangler secret put SHOP_KEY")).toBeVisible();
      await panel.getByLabel("Worker URL").fill(origin);
      await panel.getByLabel("Shop key").fill(key);
      await panel.getByRole("button", { name: "Connect" }).click();
      await expect(panel).toContainText("Last sync");
    }
    await expect(there).toContainText("Marks disagree", { timeout: 12000 });
    await expect(there.getByRole("button", { name: /Confirm reviewed/ })).toBeDisabled();
    await there.getByRole("button", { name:"Failed", exact:true }).first().click();
    for (const b of (await there.getByRole("button", { name:"Good", exact:true }).all()).slice(1)) await b.click();
    await expect(other.getByTestId("cuts-recut")).toHaveCount(0);
    await there.getByRole("button", { name: "Confirm sheet" }).click();
    await expect(other.getByTestId("cuts-recut")).toContainText("1 failed");
    await expect(here).toContainText("Confirmed elsewhere", { timeout: 18000 });
    await expect(page.getByTestId("cuts-recut")).toHaveCount(0);
    await here.getByRole("button", { name: "Confirm sheet" }).click();
    await expect(page.getByTestId("cuts-recut")).toContainText("1 failed");
    await page.getByText("Undo last mark").click();
    await expect(page.getByTestId("cuts-recut")).toHaveCount(0);
    await here.getByText("Withdraw shared confirmation").click();
    await expect(here.getByText("Withdraw shared confirmation")).toHaveCount(0);
    await expect(there).toContainText("Shared confirmation withdrawn", { timeout: 18000 });
    await expect(other.getByTestId("cuts-recut")).toContainText("1 failed");
    await here.getByText("Disconnect").click();
    await expect(here).toContainText("Shop sync · Share live checks");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(key);
  } finally { await other.close(); }
});

test("the production board checks physical work separately and travels with the saved project", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await shop(page);
  const n = await nest(page);
  await page.locator('[data-jump-to="progress"]').click();
  const progress = page.getByTestId("progress");
  const board = page.getByTestId("production");
  await progress.getByText("Track this layout without saving files").click();
  await progress.getByText("Production board").click();
  await expect(board).toContainText("Waiting for cuts");
  await board.getByRole("button", { name: "To pack 1" }).click();
  await board.locator(".production-select").first().click();
  await board.getByText(/Hardware bag ·/).click();
  const bag = board.locator(".production-bag");
  await bag.getByRole("button", { name: /^Pack one / }).first().click();
  await expect(bag).toContainText("1 packed");
  await progress.getByText("Undo last mark").click();
  await expect(bag).not.toContainText("1 packed");
  for (const box of await bag.getByRole("checkbox").all()) await box.check();
  await expect(board).toContainText("Hardware packed");
  await expect(board.getByRole("button", { name: "To pack 0" })).toBeVisible();
  await expect(board.getByRole("button", { name: "Finish prep" })).toBeDisabled();
  await board.getByLabel("Location or next task").fill("Rack B");
  await board.getByText("Keep note").click();
  await board.getByText("Put on hold").click();
  await expect(board).toContainText("On hold");
  await progress.getByText("Undo last mark").click();
  await expect(board).toContainText("Waiting for cuts");
  await progress.getByText("Close production").click();
  for (const _ of n.pieces) {
    await page.getByTestId("cuts-next").getByText("It is cut").click();
    await page.getByTestId("cuts-just").getByText("All good").click();
  }
  const totals = await page.getByTestId("cuts-sum").innerText();
  await progress.getByText("Production board").click();
  await board.locator(".production-select").first().click();
  const edges = board.locator("summary").filter({ hasText: "Edge prep" });
  if (await edges.count()) {
    await edges.click();
    for (const input of await edges.locator("..").getByRole("checkbox").all()) await input.check();
  }
  for (const name of ["Finish prep", "Confirm dry fit", "Confirm assembly", "Confirm test fit", "Mark installed"]) {
    await board.getByRole("button", { name, exact: true }).click();
  }
  await expect(board.getByRole("button", { name: "Installed 1" })).toBeVisible();
  await board.getByText("Back one step").click();
  await expect(board.getByRole("button", { name: "Mark installed", exact: true })).toBeEnabled();
  await expect(page.getByTestId("cuts-sum")).toHaveText(totals);
  const [download] = await Promise.all([page.waitForEvent("download"), progress.getByRole("button", { name: "Save project" }).click()]);
  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await expect(other.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
    await other.getByTestId("file-input").setInputFiles({ name: "Bench.shz", mimeType: "application/vnd.sawhorse.shz", buffer: readFileSync(await download.path()) });
    await expect(other.locator("#hint")).toContainText("Opened Bench.shz");
    await other.getByRole("tab", { name: "Cut list" }).click();
    await other.locator('[data-jump-to="progress"]').click();
    await other.getByTestId("progress").getByText("Production board").click();
    const fresh = other.getByTestId("production");
    await expect(fresh).toContainText("Rack B");
    await expect(fresh).toContainText("Test fitted");
    await expect(fresh).toContainText("Hardware packed");
    await expect(fresh).toContainText("1/1 bags packed");
    await expect(other.getByTestId("cuts-sum")).toHaveText(totals);
    expect(await fresh.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  } finally { await other.close(); }
});

test("a confirmed pilot replaces the uncut plan only after every piece is checked", async ({ page, browser }) => {
  page.setDefaultTimeout(15_000);
  test.setTimeout(120_000);
  const section = await shop(page);
  await page.locator('[data-jump-to="progress"]').click();
  const n = await nest(page);
  await section.getByLabel("Save labels and sheet order").check();
  await save(page, n.pieces.filter(p => !p.saw && p.kind === "sheet").length + 3);
  for (const _s of n.pieces) {
    await page.getByTestId("cuts-next").getByRole("button", { name: "It is cut" }).click();
    await page.getByTestId("cuts-just").getByRole("button", { name: "All good" }).click();
  }
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save project" }).click()]);
  const target = await browser.newPage({baseURL:page.url()});
  target.setDefaultTimeout(15_000);
  try {
    await shop(target);
    await target.locator('[data-jump-to="progress"]').click();
    await target.getByRole("button", {name:"Track this layout without saving files"}).click();
    await target.getByRole("button",{name:"Shop Mode",exact:true}).click();
    const mode=target.getByRole("dialog",{name:"Shop Mode"});
    await mode.getByRole("button",{name:"Remnants"}).click();
    await mode.getByLabel("ID",{exact:true}).fill("R1");
    await mode.getByRole("combobox",{name:"Material"}).selectOption({index:1});
    await mode.getByRole("textbox",{name:"Thickness",exact:true}).fill("0.75");
    await mode.getByRole("textbox",{name:"Length",exact:true}).fill("21");
    await mode.getByRole("textbox",{name:"Width",exact:true}).fill("11");
    await mode.getByRole("combobox",{name:"Grain"}).selectOption("length");
    await mode.getByRole("textbox",{name:"Rack",exact:true}).fill("A1");
    await mode.getByRole("button",{name:"Add remnant"}).click();
    await mode.getByRole("button",{name:"Mark consumed"}).click();
    await expect(mode.getByText(/R1 · A1 · Consumed/)).toBeVisible();
    await mode.getByRole("button",{name:"Pilot"}).click();
    const [picker]=await Promise.all([target.waitForEvent("filechooser"),mode.getByRole("button",{name:"Choose pilot project"}).click()]);
    await picker.setFiles({name:"pilot.shz",mimeType:"application/octet-stream",buffer:readFileSync(await file.path())});
    const confirm=mode.getByRole("button",{name:/Import .* pieces/});
    await expect(confirm).toBeDisabled({timeout:20_000});
    const boxes=mode.getByRole("checkbox");
    await expect(boxes).toHaveCount(n.pieces.reduce((count,s)=>count+s.placements.length,1));
    for(const box of await boxes.all()) await box.check();
    await confirm.click();
    await expect(target.getByTestId("progress")).toContainText("Every part is cut");
    await target.getByRole("button",{name:"Undo last mark"}).click();
    await expect(target.getByTestId("cuts-sum")).toContainText("0 of");
  } finally { await target.close(); }
});
