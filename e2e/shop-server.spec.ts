import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";
import { start } from "../packages/shop-server/server.mjs";
import { savedFiles } from "./saved-files";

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
let lan = 0;
let sidebar = 0;

async function freePort() {
  const s = createServer().listen(0, "127.0.0.1");
  await new Promise((done) => s.once("listening", done));
  const port = (s.address() as AddressInfo).port;
  await new Promise((done) => s.close(done));
  return port;
}

test.beforeAll(async () => {
  lan = await freePort();
  servers.push(...(await start({ root, lan, ingress: 0, from: [], data: mkdtempSync(path.join(tmpdir(), "shop-data-")) })));
  // Home Assistant's ingress, as its guide describes it: the browser asks for
  // /api/hassio_ingress/<token>/..., the app gets the rest of the path.
  const prefix = `/api/hassio_ingress/${TOKEN}`;
  const proxy = createServer((req, res) => {
    if (!req.url?.startsWith(prefix + "/")) return void res.writeHead(404).end();
    const up = request({ host: "127.0.0.1", port: lan, path: req.url.slice(prefix.length), method: req.method, headers: { ...req.headers, "x-forwarded-prefix": prefix } }, (r) => {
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
