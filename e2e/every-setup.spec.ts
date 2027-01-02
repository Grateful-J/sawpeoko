// Every choice of Project setup, one at a time, then what it is for: a base cabinet and a drawer base made in that new file, and their
// Carbide Create files saved. A refusal needs a button that puts it right, or a length to type (the owner, 2026-12-16: "there shouldn't
// be a world where a stock item can't be cut"). Minutes on nine workers, so only when asked:
//   EVERY_CHOICE=1 npx playwright test e2e/every-setup.spec.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import { panel, start } from "./kitchen";

test.skip(!process.env.EVERY_CHOICE, "asked for with EVERY_CHOICE=1");
test.describe.configure({ mode: "parallel" });
const SHARDS = 27;

/** A control of one step: its field or its words, and the value picked. */
interface Pick { tab: string; key: string; value: string | null }
interface Control { key: string; now: string | null; all: (string | null)[] }
/** What a person would type for what a choice asks them to measure, in inches. */
const MEASURED: Record<string, string> = { "band-thickness": "0.02", "facing-thickness": "0.036", "dealer-thickness": "0.78", "lam-under-thickness": "0.036" };

/** Apply is off until the person does what the line under it says: a measurement to type, or the bit they just said they do not have. */
const SAYS = /needs the measured|Name the laminate|you measured|Pick a bit you have|check it under Bits, or pick another/;

const controls = (dlg: Locator): Promise<Control[]> =>
  dlg.locator('[role="tabpanel"]').evaluate((panel) => {
    for (const d of Array.from(panel.querySelectorAll("details"))) d.open = true;
    const seen = new Map<string, number>();
    return Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>("select, input[type=checkbox], input[type=radio]")).flatMap((e) => {
      const name = e.dataset.field ?? e.getAttribute("aria-label") ?? e.closest("label")?.textContent?.slice(0, 40) ?? "?";
      const n = seen.get(name) ?? 0;
      seen.set(name, n + 1);
      const key = n ? `${name}#${n}` : name;
      e.dataset.walk = key;
      if (e.disabled) return [];
      if (e instanceof HTMLSelectElement) return [{ key, now: e.value, all: Array.from(e.options).filter((o) => !o.disabled).map((o) => o.value) }];
      return [{ key, now: e.checked ? "on" : "off", all: e.type === "radio" ? ["on"] : ["on", "off"] }];
    });
  });

async function pickOne(dlg: Locator, p: Pick) {
  await dlg.locator(`[data-tab="${p.tab}"]`).click();
  const c = dlg.locator(`[data-walk=${JSON.stringify(p.key)}]`);
  // What the last pick brings up may be a moment behind it.
  await expect.poll(async () => (await controls(dlg), await c.count()), { timeout: 10_000 }).toBeGreaterThan(0);
  if ((await c.evaluate((e) => e.tagName)) === "SELECT") await c.selectOption(p.value);
  else await c.click();
}
/** A new file on a person's own computer, and Project setup open with the sheets' usual sizes in. */
async function fresh(page: Page) {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await start(page);
  await page.getByRole("button", { name: "Set up the project" }).click();
  const dlg = page.getByRole("dialog", { name: "Project setup" });
  await expect(dlg).toBeVisible();
  await dlg.locator('[data-tab="stock"]').click();
  await dlg.getByRole("button", { name: /^Use measured sizes of/ }).click();
  return dlg;
}
/** Every choice, and every one that only shows after another: at most two picks. */
async function everyPick(dlg: Locator): Promise<Pick[][]> {
  const out: Pick[][] = [];
  const tabs = await dlg.locator("[data-tab]").evaluateAll((a) => a.map((e) => (e as HTMLElement).dataset.tab!));
  for (const tab of tabs.filter((t) => t !== "check")) {
    await dlg.locator(`[data-tab="${tab}"]`).click();
    for (const c of await controls(dlg)) for (const value of c.all) if (value !== c.now) out.push([{ tab, key: c.key, value }]);
  }
  return out;
}
const keysOf = async (dlg: Locator, tab: string) => (await dlg.locator(`[data-tab="${tab}"]`).count()) ? (await dlg.locator(`[data-tab="${tab}"]`).click(), await controls(dlg)) : [];

async function measure(dlg: Locator) {
  for (const [label, v] of [["Hold-down band per edge", "0.5"], ["Placement error per edge", "0.25"]]) {
    const i = dlg.getByLabel(label);
    if ((await i.count()) && !(await i.inputValue())) {
      await i.fill(v);
      await i.press("Enter");
    }
  }
  for (const [field, v] of Object.entries(MEASURED)) {
    const i = dlg.locator(`[data-field="${field}"]`);
    if ((await i.count()) && !(await i.inputValue())) {
      await i.fill(v);
      await i.press("Enter");
    }
  }
}

/** What stops a person after these picks, or "". */
async function walk(page: Page, dlg: Locator, picks: Pick[]): Promise<string> {
  for (const p of picks) {
    await pickOne(dlg, p);
    await measure(dlg);
  }
  await dlg.locator('[data-tab="check"]').click();
  const apply = dlg.locator('[data-action="project-apply"]');
  if (!(await apply.isEnabled()) && SAYS.test(await dlg.innerText())) return "";
  if (!(await apply.isEnabled())) return `Apply is off: ${(await dlg.innerText()).split("\n").slice(-8).join(" / ")}`;
  await apply.click();
  await expect(dlg).toHaveCount(0);
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const P = page.locator(`[data-panel="${panel}"]`);
  for (const preset of ["base", "drawers"]) {
    await P.locator('[data-field="preset"]').selectOption(preset);
    await page.waitForTimeout(300);
    const go = P.locator('[data-action="generate"]');
    const way = P.locator('[data-action="way_0"]');
    if (!(await go.isEnabled()) && (await way.count())) {
      await way.click();
      await expect(go).toBeEnabled();
    }
    if (!(await go.isEnabled())) return `${preset} is refused: ${(await P.locator("[data-note]").allInnerTexts()).join(" / ").slice(0, 300)} [${(await P.locator("button[data-action]:enabled").allInnerTexts()).join(", ")}]`;
    const hint = page.locator("#hint");
    await go.click();
    await expect.poll(() => hint.textContent(), { timeout: 20_000 }).toMatch(/Made |Base frame \d+ now runs under/);
    await page.waitForTimeout(400);
    // Empty space: the next one is a new cabinet.
    await page.keyboard.press("Escape");
    await page.locator('button.tool[data-tool="select"]').click();
    const vp = (await page.locator("main.vp").boundingBox())!;
    await page.mouse.click(vp.x + 40, vp.y + vp.height - 60);
    await page.waitForTimeout(300);
  }
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  const button = page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" });
  // No CNC: the cutting diagrams are what is made.
  if (picks.some((p) => p.key === "cnc")) return (await expect(page.getByTestId("nesting").locator("svg").first()).toBeVisible({ timeout: 20_000 }), "");
  await expect(button).toBeEnabled({ timeout: 20_000 });
  const ask = page.getByRole("dialog", { name: "The nesting has problems" });
  for (let round = 0; round < 4; round++) {
    let saved = false;
    const on = () => (saved = true);
    page.once("download", on);
    await button.click();
    await expect.poll(async () => saved || (await ask.count()) > 0, { timeout: 40_000 }).toBe(true).catch(() => undefined);
    page.off("download", on);
    if (saved) return "";
    if (!(await ask.count())) return `no files and no reason: ${await page.locator("#hint").textContent()}`;
    const says = (await ask.locator("li").allInnerTexts()).filter((t) => !t.startsWith("Cut from"));
    const buttons = await ask.locator(".btnrow button").allInnerTexts();
    // An unsupported drawer attachment cannot be fixed by approving a sheet.
    // The separate matched drawer fixture exercises the successful CNC save.
    if (says.some(t => t.includes("Match drawer faces"))) {
      await expect(ask.getByRole("button", { name: "Check assembly" })).toBeVisible();
      await expect(ask.getByRole("button", { name: /anyway|Yes, cut/ })).toHaveCount(0);
      return "";
    }
    const yes = ask.getByRole("button", { name: "Yes, cut" });
    if (!says.length && (await yes.count())) {
      const down = page.waitForEvent("download", { timeout: 40_000 });
      await yes.click();
      return (await down.catch(() => null)) ? "" : `Yes, cut saved nothing: ${await page.locator("#hint").textContent()}`;
    }
    // The way out it offers is taken, and the files asked for again.
    const fix = buttons.find((b) => !/^(CNC setup…|Stock…|Save .* anyway|Cancel)$/.test(b));
    if (fix && round < 3) {
      await ask.getByRole("button", { name: fix, exact: true }).click();
      await expect(ask).toHaveCount(0);
      await page.waitForTimeout(1_000);
      await expect(button).toBeEnabled({ timeout: 20_000 });
      continue;
    }
    return `${(await ask.locator("header").innerText()).trim()}: ${says.join(" / ").slice(0, 500)} [${buttons.join(", ")}]`;
  }
  return "still asking after four answers";
}

for (let shard = 0; shard < SHARDS; shard++)
  test(`Project setup, part ${shard + 1} of ${SHARDS}`, async ({ browser }) => {
    test.setTimeout(1_200_000);
    const stuck: string[] = [];
    let tried = 0;
    const visit = async (work: (page: Page, dlg: Locator) => Promise<void>) => {
      const context = await browser.newContext({ acceptDownloads: true });
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      try {
        await work(page, await fresh(page));
      } finally {
        await context.close();
      }
    };
    let mine: Pick[][] = [];
    let before = new Map<string, Set<string>>();
    await visit(async (_, dlg) => {
      mine = (await everyPick(dlg)).filter((_, i) => i % SHARDS === shard);
      before = new Map();
      for (const tab of ["shop", "head", "stock", "bits", "cabinets"]) before.set(tab, new Set((await keysOf(dlg, tab)).map((c) => c.key)));
    });
    for (let n = 0; n < mine.length; n++) {
      const picks = mine[n];
      const said = picks.map((p) => `${p.tab}/${p.key}=${p.value}`).join(" + ");
      // What this choice brings up is walked too.
      if (picks.length === 1)
        await visit(async (_, dlg) => {
          await pickOne(dlg, picks[0]);
          for (const tab of before.keys())
            for (const c of await keysOf(dlg, tab)) if (!before.get(tab)!.has(c.key)) for (const value of c.all) if (value !== c.now) mine.push([picks[0], { tab, key: c.key, value }]);
        });
      await visit(async (page, dlg) => {
        tried++;
        const why = await walk(page, dlg, picks).catch((e: Error) => `the walk broke: ${e.message.split("\n").slice(0, 3).join(" ")}`);
        if (why) stuck.push(`${said}: ${why}`);
      });
    }
    console.log(`part ${shard + 1}: ${tried} choices`);
    expect(stuck).toEqual([]);
  });
