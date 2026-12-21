import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { start } from "./kitchen";
import { generateAny } from "./project";

// A kitchen file opened in a browser where the plugin that made it is off (a second person's, or a new profile): the status
// line says so, with one button that turns it on after showing what it asks for. Found 2026-12-20 with the owner's kitchen:
// the model opened and nothing said why its cabinets could not be changed. The plugins that come with the app are listed
// on first need, so this is the case of a browser that has never shown the Kitchen tab.

test("a file whose plugin is off says so, and one button turns it on", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await start(page);
  await generateAny(page);
  const [d] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
  const saved = readFileSync((await d.path())!);

  // Another browser: nothing enabled, the Kitchen tab never shown.
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await fresh.goto("/?autosave=0&io=basic");
  await expect(fresh.locator("main.vp")).toHaveAttribute("data-kernel", "ready", { timeout: 15_000 });
  await fresh.getByTestId("file-input").setInputFiles({ name: "Kitchen.shz", mimeType: "application/vnd.sawhorse.shz", buffer: saved });
  const hint = fresh.locator("#hint");
  await expect(hint).toContainText("Cabinet generator made parts of this file and is off. Turn it on to change what it made.", { timeout: 20_000 });
  // Room layout made nothing in it (Project setup's answers in its store do not count): it is not named.
  await expect(hint).not.toContainText("Room layout");

  await hint.getByRole("button", { name: "Turn on Cabinet generator" }).click();
  await fresh.getByRole("dialog", { name: "Enable Cabinet generator" }).getByRole("button", { name: "Enable" }).click();
  await expect(hint).toContainText("Cabinet generator is on.", { timeout: 15_000 });
  await expect(fresh.locator('.plugin-row[data-plugin="com.sawhorse3d.cabinet-generator"]')).toHaveAttribute("data-status", "running");

  // Opened again with it on: nothing about plugins.
  await fresh.getByTestId("file-input").setInputFiles({ name: "Kitchen.shz", mimeType: "application/vnd.sawhorse.shz", buffer: saved });
  const discard = fresh.locator("dialog.unsaved-dialog button", { hasText: "Discard" });
  if (await discard.isVisible({ timeout: 3000 }).catch(() => false)) await discard.click();
  await expect(hint).toContainText("Opened Kitchen.shz", { timeout: 15_000 });
  await other.close();
});
