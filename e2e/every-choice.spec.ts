// Every choice of every menu and checkbox in the cabinet panel, on every starting cabinet, in a new file: what is refused says why and has
// a button that puts it right, or a length to type (the owner, 2026-12-16: "there shouldn't be a world where a stock item can't be cut").
// About 1,400 choices: 2 to 3 minutes on nine workers, so only when asked:  EVERY_CHOICE=1 npx playwright test e2e/every-choice.spec.ts
// EVERY_CHOICE=mm does it in a metric file.
import { expect, test, type Page } from "@playwright/test";
import { panel, start } from "./kitchen";

const CABINETS = ["base", "blind", "drawers", "sink", "farmhouse", "mixed", "trash", "trash-kit", "wall", "tall", "pantry", "microwave", "open", "pan", "spice", "upper-left", "upper-right"];
/** Refused with nothing to press, and rightly: a bin for a cabinet too shallow for any, and the test pieces, which are not cabinets. */
const RIGHTLY = /^(wall|open|spice|upper-left|upper-right) layout=trash /;
const METRIC = process.env.EVERY_CHOICE === "mm";
test.skip(!process.env.EVERY_CHOICE, "asked for with EVERY_CHOICE=1");
test.describe.configure({ mode: "parallel" });

const P = (page: Page) => page.locator(`[data-panel="${panel}"]`);
const look = (page: Page) =>
  page.evaluate((sel) => {
    const p = document.querySelector(sel)!;
    const generate = p.querySelector<HTMLButtonElement>('button[data-action="generate"]');
    return {
      ok: !!generate && !generate.disabled,
      notes: Array.from(p.querySelectorAll("[data-note]")).map((e) => e.textContent ?? "").join(" / "),
      buttons: Array.from(p.querySelectorAll<HTMLButtonElement>("button[data-action]")).filter((b) => !b.disabled).map((b) => b.dataset.action!),
    };
  }, `[data-panel="${panel}"]`);
/** The panel once it has stopped changing. */
async function still(page: Page) {
  let was = "";
  for (let i = 0, same = 0; i < 80 && same < 3; i++) {
    await page.waitForTimeout(50);
    const now = JSON.stringify(await look(page));
    same = now === was ? same + 1 : 0;
    was = now;
  }
  return look(page);
}

for (const id of CABINETS)
  test(id, async ({ page }) => {
    test.setTimeout(900_000);
    // Start the cabinet plugin in the target units. Switching after startup
    // would keep the ordered runner from the first inch draft.
    if (METRIC) await page.addInitScript(() => localStorage.setItem("sawhorse.units", "mm"));
    await start(page);
    const stuck: string[] = [];
    let tried = 0;
    const field = (f: string) => P(page).locator(`[data-field="${f}"]`);
    const restart = async () => {
      await page.evaluate(() => localStorage.clear());
      await page.goto("about:blank");
      await start(page);
      if (METRIC) await expect(page.locator(".vcb button.units")).toHaveText("mm");
      await field("preset").selectOption(id);
      return still(page);
    };
    const open = async (sec: string) => {
      const h = P(page).locator(`[data-section="${sec}"]`);
      if (!(await h.count())) return false;
      if ((await h.getAttribute("aria-expanded")) !== "true") await h.click();
      await still(page);
      return true;
    };
    const first = await restart();
    expect(first.ok, first.notes).toBe(true);
    const usual = new Set(first.buttons);
    const sections = (await P(page).locator("[data-section]").evaluateAll((a) => a.map((e) => (e as HTMLElement).dataset.section!))).filter((s) => s !== "secTests");
    for (const sec of sections) {
      if (!(await open(sec))) continue;
      const own = new Set((await look(page)).buttons);
      const fields = await P(page).locator("select[data-field], input[type=checkbox][data-field]").evaluateAll((a) =>
        a.map((e) => ({ id: (e as HTMLElement).dataset.field!, now: e instanceof HTMLSelectElement ? e.value : null, all: e instanceof HTMLSelectElement ? Array.from(e.options).map((o) => o.value) : [""] })),
      );
      for (const f of fields.filter((x) => x.id !== "preset"))
        for (const v of f.all.filter((x) => x !== f.now)) {
          if (!(await field(f.id).count()) || !(await field(f.id).isEnabled())) continue;
          if (f.now === null) await field(f.id).click();
          else await field(f.id).selectOption(v);
          tried++;
          const l = await still(page);
          const back = async () => {
            if (!(await field(f.id).count())) return false;
            if (f.now === null) await field(f.id).click();
            else await field(f.id).selectOption(f.now);
            return (await still(page)).ok;
          };
          if (!l.ok) {
            const fixes = l.buttons.filter((b) => !usual.has(b) && !own.has(b));
            const typed = /\btype (it|the|its)\b/i.test(l.notes);
            const said = `${id} ${f.id}=${v} (${sec}): ${l.notes.slice(0, 260)}`;
            if (!fixes.length && !typed) stuck.push(said);
            // The first button does what it says: the cabinet can be made.
            else if (fixes.includes("way_0")) {
              await P(page).locator('[data-action="way_0"]').click();
              const after = await still(page);
              if (!after.ok) stuck.push(`${said} >> still refused after its button: ${after.notes.slice(0, 200)}`);
            }
            await restart();
            await open(sec);
          } else if (!(await back())) {
            await restart();
            await open(sec);
          }
        }
    }
    console.log(`${id}: ${tried} choices`);
    expect(stuck.filter((s) => !RIGHTLY.test(s))).toEqual([]);
  });
