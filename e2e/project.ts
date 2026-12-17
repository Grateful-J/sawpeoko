import { expect, type Page } from "@playwright/test";
import { CABINET } from "./kitchen";

// Helpers for the project-defaults and plans specs: Project setup driven as a person does (Cut list >
// Nesting > Project setup…, its steps, Apply), and the model read back (cut list rows with their
// material, the stock library, the nesting).

export interface ProjectAnswers {
  carcass: string;
  dealer?: string;
  name?: string;
  more?: { name: string; thickness: string }[];
  /** The drawer boxes' sheet. */
  box?: string;
  /** The backs' sheet. */
  back?: string;
  base?: "toekick" | "frame";
  facing?: { thickness: string; name?: string; sheets?: { under: "same" | "none" | { name: string; thickness: string }; plain?: boolean } };
  /** Set the heights, at their starting values. */
  heights?: boolean;
  /** Set the pulls, at their starting values, with the lower doors' hole spacing typed (a length, in the document's units). */
  pulls?: { baseSpacing: string };
}

/** Open Project setup from the Cut list's Nesting section. */
export async function openProjectSetup(page: Page) {
  await page.getByRole("tab", { name: "Cut list" }).click();
  const toggle = page.getByRole("button", { name: /^Nesting [›‹]$/ });
  if ((await toggle.textContent()) === "Nesting ›") await toggle.click();
  await expect(page.getByTestId("nesting")).toBeVisible();
  await page.getByRole("button", { name: "Project setup…" }).click();
  const dlg = page.getByRole("dialog", { name: "Project setup" });
  await expect(dlg).toBeVisible();
  return dlg;
}

/** The model emptied (Select all, Delete), with the Cabinet generator's panel still the one on the Kitchen tab. */
export async function clearModel(page: Page) {
  await page.keyboard.press("Escape");
  await page.locator('button.tool[data-tool="select"]').click();
  const vp = (await page.locator("main.vp").boundingBox())!;
  await page.mouse.click(vp.x + 40, vp.y + vp.height - 60);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect(page.locator("main.vp")).toHaveAttribute("data-objects", "0");
}

/** Fill Project setup's pulls (Hardware), Stock and Cabinets steps, go on to the end and Apply; back on the Kitchen tab. */
export async function applyProject(page: Page, a: ProjectAnswers) {
  const dlg = await openProjectSetup(page);
  if (a.pulls) {
    await dlg.locator('[data-field="pulls-on"]').check();
    const spacing = dlg.locator('[data-field="pull-lowerDoor-spacing"]');
    await spacing.fill(a.pulls.baseSpacing);
    await spacing.press("Enter");
  }
  await dlg.getByRole("tab", { name: /Stock/ }).click();
  const typeIn = async (field: string, v: string) => {
    const i = dlg.locator(`[data-field="${field}"]`);
    await i.fill(v);
    await i.press("Enter");
  };
  await typeIn("t-carcass", a.carcass);
  if(a.dealer) {
    await dlg.locator('[data-field="dealer-fronts"]').check();
    await typeIn("dealer-thickness",a.dealer);
  }
  if (a.name) await dlg.locator('[data-field="carcass-name"]').fill(a.name);
  if (a.box) await typeIn("t-box", a.box);
  if (a.back) await typeIn("t-back", a.back);
  for (const [k, m] of (a.more ?? []).entries()) {
    await dlg.locator('[data-action="carcass-add"]').click();
    await typeIn(`t-carcass-${k + 2}`, m.thickness);
    await dlg.locator(`[data-field="carcass-name-${k + 2}"]`).fill(m.name);
  }
  await dlg.getByRole("tab", { name: /Cabinets/ }).click();
  if (a.base) await dlg.locator(`[data-field="base-${a.base}"]`).check();
  if (a.heights) await dlg.locator('[data-field="heights-on"]').check();
  if (a.facing) {
    await dlg.locator('[data-field="facing-on"]').check();
    if (!a.facing.sheets) await dlg.locator('[data-field="facing-from"]').selectOption("roll");
    await typeIn("facing-thickness", a.facing.thickness);
    if (a.facing.name) await dlg.locator('[data-field="facing-name"]').fill(a.facing.name);
    if (a.facing.sheets) {
      const { under, plain } = a.facing.sheets;
      await dlg.locator('[data-field="facing-from"]').selectOption("sheets");
      await dlg.locator('[data-field="lam-under"]').selectOption(typeof under === "string" ? under : "other");
      if (typeof under !== "string") {
        await dlg.locator('[data-field="lam-under-name"]').fill(under.name);
        await typeIn("lam-under-thickness", under.thickness);
      }
      if (plain) await dlg.locator('[data-field="lam-no-grain"]').check();
    }
  }
  // Next through the steps to the last one, then Apply.
  for (let k = 0; k < 8; k++) {
    if (await dlg.locator('[data-action="project-apply"]').count()) break;
    await dlg.locator('[data-action="project-next"]').click();
  }
  await dlg.locator('[data-action="project-apply"]').click();
  await expect(dlg).toHaveCount(0);
  await page.getByRole("tab", { name: "Kitchen" }).click();
  const row = page.locator(`.plugin-row[data-plugin="${CABINET}"]`);
  await expect(row).toHaveAttribute("data-status", "running", { timeout: 10_000 });
}

export interface CutRowM {
  name: string;
  qty: number;
  size: [number, number, number];
  material?: string | null;
  included: boolean;
}
/** The cut list's included rows with their material, sizes in inches. */
export async function cutRowsM(page: Page) {
  const IN = 0.0254;
  const rows = await page.evaluate(async () => (await (window as unknown as { __sawhorse: { cutList(): Promise<{ rows: unknown[] }> } }).__sawhorse.cutList()).rows);
  return (rows as (CutRowM & Record<string, unknown>)[]).filter((r) => r.included).map((r) => ({ ...r, size: r.size.map((v) => v / IN) as [number, number, number] }));
}

export interface NestM {
  pieces: { index: number; stock: string; material?: string | null; placements: { tag: string; name: string }[] }[];
  unplaced: { tag: string }[];
  library: { stocks: { name: string; thickness: number }[] };
}
export const nestNow = (page: Page): Promise<NestM> => page.evaluate(async () => (await (window as unknown as { __sawhorse: { nest(): Promise<unknown> } }).__sawhorse.nest()) as never);

/** Press Generate and say which cabinet it made: "Made Base 3: ...", and on a ladder base the line that follows it at once
 * ("Made Base 3 on Base frame 1.", "Base frame 1 now runs under Base 3."). */
export async function generateAny(page: Page): Promise<string> {
  const hint = page.locator("#hint");
  const before = (await hint.textContent()) ?? "";
  await page.locator(`[data-panel="${CABINET}/cabinet"] [data-action="generate"]`).click();
  const made = /Made (.+?)(?::| on Base frame \d+\.)|Base frame \d+ now runs under (.+?)\./;
  let name = "";
  await expect
    .poll(async () => {
      const text = (await hint.textContent()) ?? "";
      const m = text === before ? null : made.exec(text);
      return (name = m?.[1] ?? m?.[2] ?? "");
    })
    .not.toBe("");
  return name;
}
