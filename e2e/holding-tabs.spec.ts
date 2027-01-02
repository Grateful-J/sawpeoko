import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { inflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { empty, fld, generate, markHinges, panel, start } from "./kitchen";
import { openProjectSetup } from "./project";
import { savedFiles } from "./saved-files";

// Holding tabs as a person gets them: Parts held by starts at Tabs, then Carbide
// Create files. Each file is read here with real SQLite: every outline has its tabs, a side's
// front edge has none (the app knows which edge that is), and the run sheet says what to do.

type P2 = [number, number];
interface Shape { points: P2[]; position: P2; layer: { name: string }; tabs?: { pos: P2 }[] }
interface Path { name: string; type: string; ignore_tabs: boolean; tab_height: number; tab_width: number; end_depth: string; ofset_dir: number }

function read(bytes: Buffer): { outlines: { ring: P2[]; tabs: P2[] }[]; paths: Path[]; thickness: number } {
  const dir = mkdtempSync(path.join(tmpdir(), "c2d-e2e-"));
  try {
    const file = path.join(dir, "sheet.c2d");
    writeFileSync(file, bytes);
    const db = new DatabaseSync(file);
    const of = (type: string) => db.prepare("SELECT data FROM items WHERE type = ? ORDER BY id").all(type).map((r) => JSON.parse(inflateSync(r.data as Uint8Array).toString("utf8")) as unknown);
    const shapes = of("element") as Shape[];
    const paths = of("toolpath") as Path[];
    const thickness = Number(db.prepare("SELECT value FROM params WHERE key = 'thickness'").get()!.value);
    db.close();
    const outlines = shapes
      .filter((s) => s.layer.name.startsWith("PROFILE_THRU"))
      .map((s) => ({ ring: s.points.map(([x, y]): P2 => [x + s.position[0], y + s.position[1]]), tabs: (s.tabs ?? []).map((t) => t.pos) }));
    return { outlines, paths, thickness };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far a point is from an edge. */
function off(p: P2, [a, b]: [P2, P2]): number {
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / dist(a, b) ** 2));
  return dist(p, [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
}
const edgesOf = (ring: P2[]) => ring.map((p, i): [P2, P2] => [p, ring[(i + 1) % ring.length]]).filter(([a, b]) => dist(a, b) > 0.01);

test("parts held by tabs: the files come with them, off a side's front edge, and the run sheet says how to take them off", async ({ page }) => {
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
  await dlg.locator('[data-field="head-spindle"]').check();
  await dlg.locator('[data-tab="stock"]').click();
  await typeIn("t-carcass", "0.71875");
  await typeIn("t-back", "0.21875");
  await dlg.locator('[data-tab="head"]').click();
  // Nobody picks it: a person starts with tabs.
  await expect(dlg.getByLabel("Parts held by")).toHaveValue("tabs");
  await dlg.locator('[data-tab="check"]').click();
  await dlg.locator('[data-action="project-apply"]').click();
  await expect(dlg).toHaveCount(0);

  const button = page.locator('[data-testid="nesting"] > .btnrow').getByRole("button", { name: "Carbide Create files" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  const files = await savedFiles(page, 5, () => button.click());
  const sheets = files.filter((f) => f.name.endsWith(".c2d")).map((f) => ({ name: f.name, ...read(f.bytes) }));
  expect(sheets).toHaveLength(4);
  let fronts = 0;
  for (const s of sheets) {
    const cut = s.paths.filter((p) => /Outlines/.test(p.name));
    expect(cut, s.name).toHaveLength(1);
    expect(cut[0], s.name).toMatchObject({ type: "contour", ofset_dir: 1, ignore_tabs: false, tab_width: 12 });
    // The wood left, once what the cut goes past the sheet is off: 3 mm, or 1.5 mm in the 1/4 in back.
    expect(cut[0].tab_height - (Number(cut[0].end_depth) - s.thickness), s.name).toBeCloseTo(s.thickness > 7 ? 3 : 1.5, 2);
    for (const { ring, tabs } of s.outlines) {
      expect(tabs.length, s.name).toBeGreaterThanOrEqual(4);
      const edges = edgesOf(ring);
      for (const t of tabs) expect(Math.min(...edges.map((e) => off(t, e))), s.name).toBeLessThan(0.05);
      // A side has a toe kick notch at its front, so its front edge is the second longest one along its
      // height: shorter than the back edge by the notch.
      if (edges.length !== 6) continue;
      const [back] = [...edges].sort((a, b) => dist(...b) - dist(...a));
      const along = (e: [P2, P2]) => Math.abs((e[1][0] - e[0][0]) * (back[1][1] - back[0][1]) - (e[1][1] - e[0][1]) * (back[1][0] - back[0][0])) < 1;
      const front = edges.filter((e) => e !== back && along(e)).sort((a, b) => dist(...b) - dist(...a))[0];
      fronts++;
      for (const t of tabs) expect(off(t, front), `${s.name}: a tab on a side's front edge`).toBeGreaterThan(1);
    }
  }
  expect(fronts).toBe(2);
  const run = files.find((f) => f.name === "Run sheet.txt")!.bytes.toString("utf8");
  expect(run.match(/^TABS: \d+, each 12 mm wide/gm)).toHaveLength(4);
  expect(run).toContain("Doors and fronts show all round");
});
