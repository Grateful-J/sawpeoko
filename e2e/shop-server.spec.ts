import { markHinges } from "./kitchen";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";
import { start } from "../packages/shop-server/server.mjs";
import { savedFiles } from "./saved-files";
import { answerUnsaved, box } from "./helpers";

// The app from the shop server (packages/shop-server, docs/HOME-ASSISTANT.md) as a phone or the
// shop computer opens it: a plain-http address that is not this computer, so the browser treats
// the page as not secure (no crypto.randomUUID, no Web Crypto). Then through a stand-in for Home
// Assistant's sidebar, which serves the app under a path of its own.
//
// It serves the build the other specs run against: dist-e2e, or PW_DIST for a private build.

const HOST = "sawpeoko.lan";
const TOKEN = "Xs3VtestToken";
const CABINET = "com.sawhorse3d.cabinet-generator";
const requireKernel = !!process.env.REQUIRE_KERNEL;
const root = path.resolve(process.env.PW_DIST || "dist-e2e");

test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`] } });

const servers: Server[] = [];
const data = mkdtempSync(path.join(tmpdir(), "shop-data-"));
let lan = 0;
let cards = 0;
let ingress = 0;
let sidebar = 0;
let signedIngress = 0;

async function freePort() {
  const s = createServer().listen(0, "127.0.0.1");
  await new Promise((done) => s.once("listening", done));
  const port = (s.address() as AddressInfo).port;
  await new Promise((done) => s.close(done));
  return port;
}

test.beforeAll(async () => {
  lan = await freePort();
  // The general standalone server still exercises the plain HTTP client.
  servers.push(...(await start({ root, lan, ingress: 0, from: [], data })));
  cards = await freePort();
  ingress = await freePort();
  // The sidebar's port answers the stand-in below, as the real one answers the Supervisor.
  servers.push(...(await start({ root, lan: cards, ingress, from: ["127.0.0.1"], data, phoneOrigin: `http://${HOST}:${cards}` })));
  // Home Assistant's ingress, as its guide describes it: the browser asks for
  // /api/hassio_ingress/<token>/..., the app gets the rest of the path.
  const prefix = `/api/hassio_ingress/${TOKEN}`;
  const proxy = createServer((req, res) => {
    if (signedIngress && req.url?.startsWith("/local/sawpeoko/")) {
      const name = new URL(req.url, "http://example.test").pathname.split("/").pop()!;
      if (req.method !== "GET" || !/^(card\.html|SHOP-[0-9A-F]{64}\.json)$/.test(name)) return void res.writeHead(404).end();
      const content = readFileSync(path.join(data,"www","sawpeoko",name));
      res.writeHead(200,{"Content-Type":name.endsWith(".html")?"text/html":"application/json","Cache-Control":"public, max-age=2678400"}).end(content);
      return;
    }
    if (signedIngress && req.url?.startsWith("/app/local_sawpeoko/P/")) {
      res.writeHead(200,{"Content-Type":"text/html"}).end('<iframe style="width:380px;height:730px" src="'+prefix+'Signed/"></iframe>');
      return;
    }
    const signed = signedIngress && req.url?.startsWith(prefix + "Signed/");
    const mount = signed ? prefix + "Signed" : prefix;
    if (!req.url?.startsWith(mount + "/")) return void res.writeHead(404).end();
    const up = request({ host: "127.0.0.1", port: signed ? signedIngress : ingress, path: req.url.slice(mount.length), method: req.method, headers: { ...req.headers, "x-forwarded-prefix": prefix } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    up.on("error", () => res.writeHead(502).end());
    req.pipe(up);
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  sidebar = (proxy.address() as AddressInfo).port;
  servers.push(proxy);
});

test.afterAll(() => {
  for (const s of servers) s.close();
  rmSync(data, { recursive: true, force: true });
});

async function open(page: Page, url: string) {
  await page.goto(url);
  const vp = page.locator("main.vp");
  await expect(vp).not.toHaveAttribute("data-kernel", "loading", { timeout: 15_000 });
  if (!requireKernel && (await vp.getAttribute("data-kernel")) === "missing") test.skip(true, "kernel WASM not built");
  await expect(vp).toHaveAttribute("data-kernel", "ready");
}

test("on the network over plain http: the app opens and saves Carbide Create files", async ({ page }) => {
  test.setTimeout(120_000);
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  // io=basic: saves become downloads Playwright can read.
  await open(page, `http://${HOST}:${lan}/?autosave=0&io=basic`);
  const browser = await page.evaluate(() => ({ secure: isSecureContext, subtle: typeof crypto.subtle, id: typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "none" }));
  expect.soft(browser.secure).toBe(false);
  expect.soft(browser.subtle).toBe("undefined");
  expect.soft(browser.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  await page.getByRole("tab", { name: "Kitchen" }).click();
  const plugin = page.locator(`.plugin-row[data-plugin="${CABINET}"]`);
  await plugin.locator('[data-do="enable"]').click();
  await page.getByRole("dialog", { name: "Enable Cabinet generator" }).getByRole("button", { name: "Enable" }).click();
  await expect(plugin).toHaveAttribute("data-status", "running", { timeout: 10_000 });
  const panel = `${CABINET}/cabinet`;
  await page.locator(`[data-panel="${panel}"] [data-field="preset"]`).selectOption("base");
  await markHinges(page);
  await page.locator(`[data-panel="${panel}"] [data-action="generate"]`).click();
  await expect(page.locator("#hint")).toContainText("Made Base", { timeout: 20_000 });
  await page.getByRole("tab", { name: "Cut list" }).click();
  await page.getByRole("button", { name: "Nesting ›" }).click();
  const section = page.getByTestId("nesting");
  await section.getByRole("button", { name: "Stock…" }).click();
  const dlg = page.getByRole("dialog", { name: "Stock" });
  await dlg.getByRole("button", { name: /Use 4 × 4 plywood/ }).click();
  await dlg.getByRole("button", { name: "Done" }).click();
  await section.getByRole("button", { name: "CNC spacing" }).click();
  // The setting is kept in the model: the box is ticked once the kernel has taken it.
  const finish = section.locator('[data-field="finish-saw"]');
  await finish.click();
  await expect(finish).toBeChecked({ timeout: 10_000 });
  await section.locator('[data-action="cnc-setup"]').click();
  const setup = page.getByRole("dialog", { name: "CNC setup" });
  await setup.getByRole("tab", { name: "Bits" }).click();
  await setup.getByRole("combobox", { name: "Outlines" }).selectOption("seed-downcut");
  await setup.getByRole("button", { name: "Done" }).click();
  const row = page.locator('[data-testid="nesting"] > .btnrow');
  await expect(row).not.toHaveAttribute("data-blocked", "true");
  const button = row.getByRole("button", { name: "Carbide Create files" });
  await expect(button).toBeEnabled();

  const n = (await page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never)) as { pieces: { saw?: boolean }[] };
  const sheets = n.pieces.filter((p) => !p.saw).length;
  expect(sheets).toBeGreaterThan(0);
  const files = await savedFiles(page, sheets + 1, async () => {
    await button.click();
    // The sheets' thickness is asked once, with the bit warnings: "Yes, cut" saves.
    await page.getByRole("dialog", { name: "The nesting has problems" }).getByRole("button", { name: "Yes, cut" }).click();
  });
  const c2ds = files.filter((f) => f.name.endsWith(".c2d"));
  expect(c2ds.length).toBe(sheets);
  const dir = mkdtempSync(path.join(tmpdir(), "shop-server-e2e-"));
  try {
    for (const [i, f] of c2ds.entries()) {
      const file = path.join(dir, `${i}.c2d`);
      writeFileSync(file, f.bytes);
      const db = new DatabaseSync(file);
      expect(String(db.prepare("PRAGMA integrity_check").get()!.integrity_check), f.name).toBe("ok");
      expect(Number(db.prepare("SELECT count(*) AS n FROM items WHERE type = 'toolpath'").get()!.n), f.name).toBeGreaterThan(0);
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  expect(failures).toEqual([]);
});

test("in Home Assistant's sidebar: the app opens under the path Home Assistant gives it", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.port === String(sidebar) && !u.pathname.startsWith(`/api/hassio_ingress/${TOKEN}/`)) outside.push(u.pathname);
  });
  await open(page, `http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0`);
  await expect(page.getByRole("tab", { name: "Kitchen" })).toBeVisible();
  expect(outside).toEqual([]);
});

test("from the sidebar, a job's parts go to phones, and a scanned label opens that part's card", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await open(page, `http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0&io=basic`);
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
  await page.locator('[data-jump-to="progress"]').click();
  const n = (await page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never)) as { pieces: { saw?: boolean; kind: string }[] };
  await expect(section.getByLabel("Save labels and sheet order")).toBeChecked();
  await savedFiles(page, n.pieces.filter((p) => !p.saw && p.kind === "sheet").length + 3, async () => {
    await page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" }).click();
    await page.getByRole("dialog", { name: "The nesting has problems" }).getByRole("button", { name: /^(Yes, cut|Save the Carbide Create files anyway)$/ }).first().click();
  });

  await section.getByRole("button", { name: "B1 Pro & PDF labels", exact:true }).click();
  const mode = page.getByRole("dialog", { name: "Shop Mode" });
  await expect(mode.getByAltText(/Sticker preview/)).toBeVisible();
  await expect(mode).toContainText("HTTPS for direct printing");
  await expect(mode.getByRole("button",{name:"Save for Niimbell"})).toBeVisible();
  await mode.getByLabel("Sheet or board").selectOption("");
  // A rack saved here is the first thing the phone shows.
  const first = mode.locator("details.cuts-now").first();
  await first.locator("summary").click();
  await first.getByLabel("Piece rack").fill("A3");
  await first.getByRole("button", { name: "Save location" }).first().click();
  await expect(mode.getByLabel("Phone address")).toHaveCount(0);
  await expect(mode.getByRole("button", {name:"Send to phones"})).toHaveCount(0);
  await expect(mode.getByRole("button", {name:"Test phone link"})).toBeVisible();
  // Never write a label pointing at a missing card on a failed publish.
  await page.route("**/api/parts", route=>route.fulfill({status:503,body:"Card store offline"}),{times:1});
  await mode.getByRole("button",{name:"Save for Niimbell"}).click();
  await expect(mode).toContainText("Could not save for Niimbell. Card store offline");
  // On plain HTTP the printer is on the computer, outside the sidebar.
  // Download a real job and open it with the network disabled.
  await mode.getByLabel("White roll").selectOption("50");
  await mode.getByLabel("Sticker to reprint").selectOption({index:1});
  const [localJob]=await Promise.all([page.waitForEvent("download"),
    mode.getByRole("button",{name:/Save B1 Pro print job/}).click()]);
  expect(localJob.suggestedFilename()).toMatch(/labels\.html$/);
  const localFile=path.join(data,"job.html");
  await localJob.saveAs(localFile);
  const html=readFileSync(localFile,"utf8");
  expect(html).not.toContain(TOKEN);
  expect(html).not.toContain("hassio_ingress");
  const offline=await browser.newPage({offline:true,viewport:{width:375,height:700}});
  try {
    await offline.goto(pathToFileURL(localFile).href);
    await expect(offline.getByRole("button",{name:"Connect USB"})).toBeVisible();
    await expect(offline.getByRole("button",{name:"Print this sticker"})).toHaveCount(0);
    const options=offline.getByLabel("Sticker to print");
    await expect(options.locator("option")).toHaveCount(await mode.getByLabel("Sticker to reprint").locator("option").count());
    await expect(offline.locator("img")).toHaveJSProperty("naturalWidth",560);
    const firstImage=await offline.locator("img").getAttribute("src");
    await expect(options).toHaveJSProperty("selectedIndex",1);
    await options.selectOption({index:0});
    await expect(offline.locator("img")).not.toHaveAttribute("src",firstImage!);
    await expect(offline.locator("img")).toHaveJSProperty("naturalHeight",354);
  } finally { await offline.close(); }
  const [stickers,published]=await Promise.all([
    page.waitForEvent("download"),page.waitForResponse("**/api/parts"),
    mode.getByRole("button",{name:/Save all .* for Niimbell/}).click(),
  ]);
  expect(published.ok()).toBe(true);
  expect(JSON.parse(readFileSync(await stickers.path(),"utf8"))).toHaveLength((await published.json()).parts);
  await expect(mode.getByRole("button",{name:"Refresh phone cards"})).toBeVisible();
  await mode.getByText("Phone reports",{exact:true}).click();
  await expect(mode.getByAltText("Scan to test this part card")).toBeVisible();
  const pdfCards=page.waitForResponse("**/api/parts");
  const [pdf] = await Promise.all([page.waitForEvent("download"), mode.getByRole("button", { name: /Save Letter PDF/ }).click()]);
  expect((await pdfCards).ok()).toBe(true);
  expect(readFileSync((await pdf.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(mode.getByRole("status").first()).toContainText("each opening its card on a phone");


  await expect(mode.getByAltText(/Sticker preview/)).toBeVisible();
  await expect(mode).toContainText("QR · Phone card");
  await expect(mode.getByRole("button", {name:"Save for Niimbell"})).toBeEnabled();
  await expect(mode.getByRole("button", {name:"Connect Bluetooth"})).toHaveCount(0);
  await mode.getByLabel("White roll").selectOption("50");
  await mode.getByRole("combobox",{name:"Layout",exact:true}).selectOption("id");
  await mode.getByRole("button",{name:"Save roll and layout"}).click();
  await expect(mode).toContainText("Roll and layout saved");

  const kept = JSON.parse(readFileSync(path.join(data, "parts.json"), "utf8")) as { phone: string; jobs: Record<string, { parts: { scan: string; tag: string; role: string; name: string; cab: string; rack?: string }[]; book?: { cabinets: { cab: string; steps: unknown[]; places: { tags: string[]; name: string }[] }[] } }> };
  expect(kept.phone).toBe(`http://${HOST}:${cards}`);
  expect(Object.values(kept.jobs).map((j) => j.book?.cabinets.length)).toEqual([1]);
  const parts = Object.values(kept.jobs).flatMap((j) => j.parts);
  const racked = parts.find((p) => p.rack === "A3")!;
  expect(racked).toBeTruthy();

  // What the QR holds: a keyboard scanner types it into Find a piece.
  const link = `HTTP://${HOST.toUpperCase()}:${cards}/P/${racked.scan}`;
  await mode.getByLabel("Find a piece").fill(link);
  await expect(mode.locator("details.cuts-now")).toHaveCount(1);
  await expect(mode.locator("details.cuts-now summary").first()).toContainText(racked.role);

  // A phone camera opens it on the network port.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const card = await phone.newPage();
    expect((await card.goto(`http://${HOST}:${cards}/`))?.status()).toBe(404);
    expect((await card.goto(`http://${HOST}:${cards}/api/shop`))?.status()).toBe(404);
    expect((await card.goto(`http://${HOST}:${cards}/api/projects`))?.status()).toBe(404);
    const r = await card.goto(link);
    expect(r?.status()).toBe(200);
    await expect(card.locator(".where")).toHaveText("Rack A3");
    // The piece by its own name in the cabinet ("Drawer 2 right"), its cabinet, and its label large.
    const cabinet = Object.values(kept.jobs)[0].book!.cabinets.find((c) => c.cab === racked.cab)!;
    const place = cabinet.places.find((q) => q.tags.includes(racked.tag))!;
    await expect(card.locator("h1")).toHaveText(place.name);
    await expect(card.locator(".sub")).toContainText(racked.cab);
    await expect(card.locator(".tag")).toHaveText("#" + racked.tag);
    await expect(card.locator("time")).toHaveText(/Sent .* UTC/);
    await expect(card.locator(".stamp")).toContainText("Read only");
    // Pictures first: where it goes, then each of its steps, its own label marked. Nothing to run.
    await expect(card.locator("#where svg.pic .over path").first()).toBeVisible();
    await expect(card.locator("#where .mine")).toContainText(racked.tag);
    const steps = card.locator('.rail figure[id^="step-"]');
    await expect(steps).not.toHaveCount(0);
    await expect(steps.first().locator("svg.pic path").first()).toBeAttached();
    await expect(card.locator("script")).toHaveCount(0);
    // The rest is folded: sizes, every step with this piece's marked, the hardware.
    await expect(card.locator("dl")).toBeHidden();
    await card.locator("summary", { hasText: "Label and sheet" }).click();
    await expect(card.locator("dl")).toContainText(racked.role);
    await card.setViewportSize({ width: 320, height: 640 });
    await steps.first().scrollIntoViewIfNeeded();
    await expect(steps.first()).toBeInViewport();
    await card.locator("#assembly > summary").click();
    await expect(card.locator("#assembly figure")).toHaveCount(cabinet.steps.length);
    await expect(card.locator("#assembly .this")).not.toHaveCount(0);
    await card.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    expect(await card.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    await card.setViewportSize({ width: 390, height: 844 });
    await expect(card.locator("form")).toHaveCount(0);
    // Card CSP also blocks script requests. Check the server independently.
    const guest=await phone.request.post(`http://127.0.0.1:${cards}/P/${racked.scan}`,{
      headers:{host:`${HOST}:${cards}`,origin:`http://${HOST}:${cards}`},form:{state:"complete"},
    });
    expect(guest.status()).toBe(403);
    await mode.getByRole("button", {name:"Phone updates"}).click();
    await mode.getByRole("button", {name:"Pair a phone"}).click();
    const pin = await mode.getByLabel("Pairing code").innerText();
    await card.reload();
    await card.getByLabel("Pair for this job").fill(pin);
    await card.getByRole("button",{name:"Pair phone"}).click();
    await expect(card.locator(".stamp")).toContainText("Paired");
    // A piece's picture, its status buttons and its size, all on one phone screen.
    for (const seen of [card.locator("#where svg"), card.getByRole("button", { name: "Needs re-pass" })]) await expect(seen).toBeInViewport({ ratio: 1 });
    await card.setViewportSize({width:320,height:640});
    expect(await card.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    await card.setViewportSize({width:390,height:844});
    await card.locator("summary", { hasText: "Note" }).click();
    for (const state of ["Broken","Needs re-pass","Complete"]) {
      await card.getByLabel("Note for the shop").fill("Look at edge");
      await card.getByRole("button",{name:state}).click();
      await expect(card.locator(".condition")).toContainText(state);
      await expect(card.getByLabel("Note for the shop")).toHaveValue("Look at edge");
      await expect(card.locator("svg.pic").first()).toBeVisible({ visible: state === "Complete" });
      await mode.getByRole("button",{name:"Refresh reports"}).click();
      await expect(mode).toContainText(state==="Complete" ? "1 complete" : "1 needs review");
      if (state!=="Complete") {
        await expect(mode.locator(".shop-phones fieldset")).toContainText(state);
        await expect(card.locator(".rail")).toHaveCount(0);
      } else await expect(card.locator(".rail")).toHaveCount(1);
    }
    await mode.getByRole("button",{name:"Unpair all"}).click();
    await expect(mode).toContainText("All phones unpaired");
    // Restart both HA listeners against the same /data. Keep the ingress proxy running.
    const active = servers.splice(1,2);
    await Promise.all(active.map(s=>new Promise<void>(done=>s.close(()=>done()))));
    servers.push(...await start({root,lan:cards,ingress,from:["127.0.0.1"],data,phoneOrigin:`http://${HOST}:${cards}`}));
    await mode.getByRole("button",{name:"Phone updates"}).click();
    await mode.getByRole("button",{name:"Phone updates"}).click();
    await expect(mode).toContainText("1 complete");
    await mode.getByRole("button",{name:"Report history"}).click();
    const history = mode.getByRole("region",{name:"Report history"});
    for (const text of ["Complete","Needs re-pass","Broken","Look at edge","Rack A3"]) await expect(history).toContainText(text);
    await mode.getByRole("button",{name:"Sheet plan"}).click();
    await mode.getByRole("button",{name:"Parts & labels"}).click();
    await expect(mode.getByLabel("White roll")).toHaveValue("50");
    await expect(mode.getByRole("combobox",{name:"Layout",exact:true})).toHaveValue("id");
    await card.reload();
    await expect(card.locator("form")).toHaveCount(0);
    await expect(card.locator("body")).not.toContainText("Look at edge");
    await expect(card.locator(".condition")).toContainText("Complete");
    await expect(card.locator("#where svg")).toBeVisible();
    const other = parts.find((p) => p.scan !== racked.scan && !p.rack)!;
    await card.goto(`http://${HOST}:${cards}/P/${other.scan}`);
    await expect(card.locator(".where")).toHaveText("No rack saved");
    expect((await card.goto(`http://${HOST}:${cards}/P/SHOP-${"0".repeat(64)}`))?.status()).toBe(404);
    await expect(card.locator("body")).toContainText("Test or refresh");
    await mode.getByRole("button",{name:"Close",exact:true}).click();
    async function projects(pc:Page) {
      await pc.getByRole("button",{name:"File",exact:true}).click();
      await pc.getByRole("menuitem",{name:"Home Assistant projects…"}).click();
      return pc.getByRole("dialog",{name:"Home Assistant projects"});
    }
    const firstPC=await projects(page);
    await firstPC.getByPlaceholder("Project name").fill("Kitchen");
    await firstPC.getByRole("button",{name:"Save to Home Assistant"}).click();
    await expect(firstPC).toBeHidden();
    await open(card,`http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0&io=basic`);
    const list=await projects(card);
    await expect(list).toContainText("Kitchen");
    // A second computer needs only the saved project, with camera links off.
    await card.route("**/api/shop", route=>route.fulfill({json:{fixed:true,send:false,records:true,phone:null,parts:0}}));
    await card.route("**/api/shop", route=>route.abort(), {times:1});
    await list.getByRole("button",{name:"Shop Mode"}).click();
    const printJob=card.getByRole("dialog",{name:"Shop Mode"});
    await expect(printJob.getByRole("button",{name:/Save Letter PDF/})).toBeDisabled();
    await printJob.getByRole("button",{name:"Retry",exact:true}).click();
    await expect(printJob.getByAltText(/Sticker preview/)).toBeVisible({timeout:20000});
    await expect(printJob).toContainText("Kitchen · r1");
    await expect(printJob).not.toContainText("Phone cards are off");
    await expect(printJob.getByRole("button",{name:"Send to phones"})).toHaveCount(0);
    await expect(printJob.getByLabel("White roll")).toHaveValue("50");
    await printJob.getByLabel("Sheet or board").selectOption("");
    await expect(printJob.getByLabel("Sticker to reprint").locator("option")).toHaveCount(parts.length);
    await printJob.getByLabel("Find a piece").fill(link);
    await expect(printJob.getByLabel("Sticker to reprint").locator("option")).toHaveCount(1);
    const [one]=await Promise.all([card.waitForEvent("download"),printJob.getByRole("button",{name:"Save for Niimbell"}).click()]);
    expect(JSON.parse(readFileSync(await one.path(),"utf8")).title).toContain("#"+racked.tag);
    await printJob.getByRole("button",{name:"Close",exact:true}).click();
    await card.unroute("**/api/shop");
    await projects(card);
    await list.getByRole("button",{name:"Assemble"}).click();
    const board=card.getByRole("dialog",{name:"Shared assembly"});
    const lookup = board.getByLabel("Find assembly");
    await lookup.fill("#" + racked.tag);
    await board.getByRole("button", { name: "Installed 0" }).click();
    await board.getByRole("button", { name: "Show matches" }).click();
    await expect(lookup).toHaveValue("#" + racked.tag);
    const hit = board.locator(".production-select").first();
    await expect(hit).toContainText("#" + racked.tag);
    await hit.click();
    await board.getByText("Assembly steps",{exact:true}).click();
    await expect(board.getByRole("list", { name: "Assembly order" })).toContainText("Check it is square");
    await expect(board.getByText(/Rack A3/).first()).toBeVisible();
    // The phone card's pictures: where this piece goes, and each step with the piece marked.
    await expect(board.getByRole("img", { name: /^Where .+ goes$/ }).locator(".mark.mine")).toContainText(racked.tag);
    const order = board.getByRole("list", { name: "Assembly order" });
    expect(await order.locator("li svg").count()).toBeGreaterThan(3);
    await board.getByRole("button", { name: /^Step [0-9]/ }).first().click();
    const marked = board.locator("ol li:focus");
    await expect(marked).toBeInViewport();
    await expect(marked).toContainText("#" + racked.tag);
    expect(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await board.getByText(/^Hardware guides /).click();
    await board.locator(".bench-hardware details summary").first().click();
    await expect(board.locator(".bench-hardware details").first().locator("ol li").first()).toBeVisible();
    await board.getByText(/^Parts and racks /).click();
    await expect(board.getByRole("listitem").filter({ hasText: "Rack A3" }).first()).toBeVisible();
    await board.getByRole("button", { name: "Put on hold" }).click();
    await expect(board.getByText("Assembly steps", { exact: true })).toHaveCount(0);
    await expect(board).toContainText("Resolve the warning or hold");
    await board.getByRole("button", { name: "Release hold" }).click();
    await board.getByLabel("Location or next task").fill("At the bench");
    const save = board.getByRole("button", { name: "Save progress" });
    await expect(save).toBeEnabled();
    await board.locator(".production-select").first().click();
    await expect(board.getByLabel("Location or next task")).toBeHidden();
    await card.keyboard.press("Escape");
    await expect(board).toContainText("Unsaved");
    await board.getByRole("button", { name: "Keep editing" }).click();
    await board.locator(".production-select").first().click();
    await expect(board.getByLabel("Location or next task")).toHaveValue("At the bench");
    await board.locator(".production-select").first().click();
    await card.route("**/api/projects?*", route => route.fulfill({ status: 503, body: "Offline. Try again." }), { times: 1 });
    await save.click();
    await expect(board.getByRole("alert")).toContainText("Offline");
    await expect(board).toContainText("revision 1");
    await expect(save).toBeEnabled();
    await expect(board.locator(".production-select").first()).toContainText("At the bench");
    await save.click();
    await expect(board).toContainText("revision 2");
    await expect(board.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    await board.locator(".production-select").first().click();
    await board.getByLabel("Location or next task").fill("At the bench 2");
    await board.getByRole("button", { name: "Keep note" }).click();
    await board.getByRole("button", { name: "Close", exact: true }).click();
    await expect(board).toContainText("Unsaved");
    await board.getByRole("button", { name: "Keep editing" }).click();
    // Home Assistant received the file, but Wi-Fi dropped the acknowledgement.
    let uploads = 0;
    await card.route("**/api/projects?*", async route => {
      if (route.request().method() !== "PUT") return route.continue();
      uploads++;
      expect((await route.fetch({ url: route.request().url().replace(HOST, "127.0.0.1") })).ok()).toBe(true);
      await route.abort("connectionreset");
    });
    await save.click();
    await expect(board).toContainText("revision 3");
    await expect(board.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    expect(uploads).toBe(1);
    const latest=await projects(page);
    await expect(latest).toContainText("Newer version available");
    await latest.getByRole("button",{name:"Assemble"}).click();
    const review=page.getByRole("dialog",{name:"Shared assembly"});
    await expect(review.getByRole("alert")).toContainText("At the bench 2");
    await review.getByRole("button",{name:/Replace device marks/}).click();
    await expect(review.locator(".production-select").first()).toContainText("At the bench");
  } finally {
    await phone.close();
  }
});

test("from the sidebar, each sheet's folder holds the stickers Shop Mode prints, on the roll last used, and their cards are sent", async ({ page }) => {
  test.setTimeout(180_000);
  // As if Shop Mode on this computer last saved the larger roll, ID first, for another job.
  await page.addInitScript(() => {
    if (!localStorage.getItem("sawpeoko.labelLayout")) localStorage.setItem("sawpeoko.labelLayout", JSON.stringify({ across: 50, idFirst: true }));
  });
  await open(page, `http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0&io=basic`);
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
  await page.locator('[data-jump-to="progress"]').click();
  const n = (await page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never)) as { pieces: { saw?: boolean; kind: string }[] };
  await expect(section.getByLabel("Save labels and sheet order")).toBeChecked();
  type Kept = { jobs: Record<string, { parts: { scan: string; tag: string }[] }> };
  const jobs = (): Kept["jobs"] => (existsSync(path.join(data, "parts.json")) ? (JSON.parse(readFileSync(path.join(data, "parts.json"), "utf8")) as Kept).jobs : {});
  const before = new Set(Object.keys(jobs()));
  const files = await savedFiles(page, n.pieces.filter((p) => !p.saw && p.kind === "sheet").length + 3, async () => {
    await page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" }).click();
    await page.getByRole("dialog", { name: "The nesting has problems" }).getByRole("button", { name: /^(Yes, cut|Save the Carbide Create files anyway)$/ }).first().click();
  });
  // The export sent the cards: no Send to phones first.
  await expect(page.locator("#hint")).toContainText("Phone cards sent.");
  await expect(page.locator("#hint")).not.toContainText("not saved");
  const job = Object.keys(jobs()).find((j) => !before.has(j))!;
  expect(job).toBeTruthy();
  const onServer = new Set(jobs()[job].parts.map((p) => p.tag));
  const c2ds = files.filter((f) => f.name.endsWith(".c2d"));
  expect(c2ds.length).toBeGreaterThan(0);
  const folders = c2ds.map((f) => {
    const dir = f.path.slice(0, -f.name.length);
    const html = files.find((x) => x.path === dir + "Labels - B1 Pro.html")!.bytes.toString("utf8");
    // The list shown first; the same stickers for the other roll wait, hidden, for a printer that has it.
    const [shown, other] = html.split("</select>");
    const rows = [...shown.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => ({ png: m[1], ref: m[2].split(" · ")[0] }));
    expect(files.find((x) => x.path === dir + "Print labels.command")).toBeTruthy();
    // Drawn on the roll Shop Mode last used, and each one a part the server has a card for.
    expect(html).toContain('<body data-roll="50">');
    expect(other).toMatch(/^<select aria-label="Sticker to print" hidden="" data-roll="40" data-width="\d+" data-height="\d+">/);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(onServer.has(r.ref.replace(/^.* #/, "")), r.ref).toBe(true);
    return { no: Number(/ S(\d+) #/.exec(rows[0].ref)![1]), rows };
  });
  // That roll and layout are now the job's on the server, so Shop Mode opens on them.
  const layout = await page.evaluate(async (id) => (await (await fetch(new URL("api/bench", document.baseURI), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ job: id, action: "label" }) })).json()).layout, job);
  expect(layout).toEqual({ across: 50, idFirst: true });
  await page.evaluate(() => localStorage.removeItem("sawpeoko.labelLayout"));
  await section.getByRole("button", { name: "B1 Pro & PDF labels", exact: true }).click();
  const mode = page.getByRole("dialog", { name: "Shop Mode" });
  await expect(mode.getByAltText(/Sticker preview/)).toBeVisible();
  await expect(mode.getByLabel("White roll")).toHaveValue("50");
  await expect(mode.getByRole("combobox", { name: "Layout", exact: true })).toHaveValue("id");
  // Shop Mode's own print job for a sheet: the very same stickers, image for image.
  for (const f of folders.slice(0, 2)) {
    await mode.getByLabel("Sheet or board").selectOption(String(f.no));
    const [saved] = await Promise.all([page.waitForEvent("download"), mode.getByRole("button", { name: /Save B1 Pro print job/ }).click()]);
    const html = readFileSync((await saved.path())!, "utf8");
    const rows = [...html.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => ({ png: m[1], ref: m[2].split(" · ")[0] }));
    expect(rows.map((r) => r.ref)).toEqual(f.rows.map((r) => r.ref));
    expect(rows.map((r) => r.png)).toEqual(f.rows.map((r) => r.png));
  }
});

test("on the network port, Shop Mode says to send from the sidebar", async ({ page }) => {
  await open(page, `http://${HOST}:${lan}/?autosave=0`);
  const shop = await page.evaluate(async () => (await fetch("api/shop")).json());
  expect(shop).toMatchObject({ send: false });
  const refused = await page.evaluate(async () => (await fetch("api/parts", { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
  expect(refused).toBe(403);
});

test("saving on the way to Assemble follows the saved revision and stale rows can be refreshed", async ({ page, browser }) => {
  const url = `http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0&io=basic`;
  const projects = async (p: Page) => {
    await p.getByRole("button", { name: "File", exact: true }).click();
    await p.getByRole("menuitem", { name: "Home Assistant projects…" }).click();
    return p.getByRole("dialog", { name: "Home Assistant projects" });
  };
  await open(page, url);
  const pc = await projects(page);
  await pc.getByPlaceholder("Project name").fill("Shop table");
  await pc.getByRole("button", { name: "Save to Home Assistant" }).click();
  await expect(pc).toBeHidden();
  const phone = await browser.newPage({ viewport: { width: 360, height: 760 } });
  try {
    await open(phone, url);
    const list = await projects(phone);
    await expect(list).toContainText("Shop table");
    const row = list.locator("section").filter({ hasText: "Shop table" });
    await box(page);
    await projects(page);
    await pc.locator("section").filter({ hasText: "Shop table" }).getByRole("button", { name: "Assemble" }).click();
    await answerUnsaved(page, "Save");
    await expect(page.getByRole("dialog", { name: "Shared assembly" })).toContainText("revision 2");

    await row.getByRole("button", { name: "Open" }).click();
    await expect(list.getByRole("alert")).toContainText("Refresh");
    await list.getByRole("button", { name: "Refresh" }).click();
    await expect(row).toContainText("Revision 2");
    await list.getByRole("searchbox").fill("missing");
    await expect(row).toBeHidden();
    await list.getByRole("searchbox").fill("SHOP tab");
    await expect(row).toBeVisible();
    await list.getByPlaceholder("Project name").fill("shop TABLE");
    await expect(list.getByRole("button", { name: "Save to Home Assistant" })).toBeDisabled();
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await row.getByRole("button", { name: "Open" }).click();
    await expect(phone.locator("main.vp")).toHaveAttribute("data-objects", "1");

    await phone.route("**/api/projects", route => route.fulfill({ json: [{ saved: "broken" }] }));
    await projects(phone);
    await expect(list.getByRole("alert")).toContainText("Refresh");
    await expect(row).toHaveCount(0);
    await phone.route("**/api/projects", () => {});
    await list.getByRole("button", { name: "Refresh" }).click();
    await expect(list.getByRole("status")).toContainText("Contacting");
    await list.getByRole("button", { name: "Close" }).click();
    await expect(list).toBeHidden();
  } finally {
    await phone.close();
  }
});

test("back up a shared revision without changing the editor, its unsaved work or the next save", async ({ page, browser }) => {
  test.setTimeout(90000);
  const url = `http://${HOST}:${sidebar}/api/hassio_ingress/${TOKEN}/?autosave=0&io=basic`;
  const name = "Shop backup";
  await open(page, url);
  await box(page);
  const menu = async () => {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Home Assistant projects…" }).click();
  };
  const list = page.getByRole("dialog", { name: "Home Assistant projects" });
  const row = list.locator("section").filter({ hasText: name });
  const backup = row.getByRole("button", { name: "Back up" });
  await menu();
  await list.getByPlaceholder("Project name").fill(name);
  const [created] = await Promise.all([
    page.waitForRequest(r => r.method() === "PUT" && r.url().includes("/api/projects?")),
    list.getByRole("button", { name: "Save to Home Assistant" }).click(),
  ]);
  await expect(list).toBeHidden();
  await box(page, "30,20", "15");
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects", "2");
  await menu();
  await expect(backup).toBeVisible();
  const downloads: string[] = [];
  page.on("download", d => downloads.push(d.suggestedFilename()));
  const path = "**/api/projects?*";
  await page.route(path, r => r.fulfill({ status: 409 }), { times: 1 });
  await backup.click();
  await expect(row.getByRole("alert")).toContainText("Refresh");
  await page.route(path, r => r.fulfill({ contentType: "application/octet-stream", body: Buffer.from("short") }), { times: 1 });
  await backup.click();
  await expect(row.getByRole("alert")).toContainText("Incomplete");
  await page.setViewportSize({ width: 320, height: 720 });
  const [copy] = await Promise.all([page.waitForEvent("download"), backup.click()]);
  expect(downloads).toEqual(["Backup - Shop backup - r1.shz"]);
  const bytes = readFileSync(await copy.path());
  expect(bytes.equals(created.postDataBuffer()!)).toBe(true);
  await expect(row.getByRole("status")).toContainText("downloads");
  expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await list.getByRole("button", { name: "Close" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects", "2");
  await page.keyboard.press("Control+s");
  await expect(page.locator("#hint")).toContainText("revision 2");
  await menu();
  await expect(row).toContainText("Revision 2");
  await page.route(path, () => {});
  await backup.click();
  await expect(row.getByRole("status")).toContainText("Checking");
  await list.getByRole("button", { name: "Close" }).click();
  await expect(list).toBeHidden();

  const fresh = await browser.newPage();
  try {
    await open(fresh, url);
    await fresh.getByTestId("file-input").setInputFiles({ name: copy.suggestedFilename(), mimeType: "application/vnd.sawhorse.shz", buffer: bytes });
    await expect(fresh.locator("main.vp")).toHaveAttribute("data-objects", "1");
  } finally {
    await fresh.close();
  }
  expect(downloads).toHaveLength(1);
});

test("a public scan is read-only and opens the exact editable part in the authenticated HA frame", async ({page}) => {
  const port = signedIngress = await freePort();
  const origin = "http://"+HOST+":"+sidebar;
  servers.push(...await start({ root, lan:0, ingress:port, from:["127.0.0.1"], data:path.join(data,"signed"), panel:true, phoneOrigin:origin, configRoot:data }));
  const scan = "SHOP-"+"A".repeat(64);
  const saved = await page.request.put("http://127.0.0.1:"+port+"/api/parts", {
    headers:{origin},data:{v:1,job:"demo",phone:origin,panel:"/app/local_sawpeoko",parts:[{scan,name:"Pantry door",role:"A2-D",ref:"S15 #190",state:"Planned"}]},
  });
  expect(saved.ok()).toBe(true);
  const url = origin+"/local/sawpeoko/card.html?"+scan;
  await page.goto(url);
  const card = page.frameLocator("iframe");
  await expect(card.getByText("Read only")).toBeVisible();
  await expect(card.locator("form")).toHaveCount(0);
  await expect(card.locator(".tag")).toHaveText("S15 #190");
  await page.getByRole("link",{name:"Edit in Home Assistant"}).click();
  await expect(page).toHaveURL(origin+"/app/local_sawpeoko/P/"+scan);
  await expect(card.getByRole("heading",{name:"Pantry door"})).toBeVisible();
  await expect(card.locator(".tag")).toHaveText("S15 #190");
  await card.getByRole("button",{name:/Complete/}).click();
  await expect(card.getByText("Bench · Complete")).toBeVisible();
  await page.goto(url);
  await expect(card.getByText("Bench · Complete")).toBeVisible();
  await expect(card.locator("form")).toHaveCount(0);
  await page.goto(url+"&extra");
  await expect(page.getByText(/Part unavailable/)).toBeVisible();
  await expect(page.locator("a")).toBeHidden();
});
