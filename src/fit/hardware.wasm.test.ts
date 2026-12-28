// The hardware test: small pieces with the holes for the hardware on hand, as Carbide Create files to
// cut in scrap. Each file is read back on its own and every hole is held to the makers' numbers and
// the owner's calipers in tests/fixtures/hardware/owned.json, never to the planner's.
// What was cut and how it went: docs/HARDWARE-TESTS.md.
//
// To write the files: HARDWARE_TEST=<an existing folder> npx vitest run src/fit/hardware.wasm.test.ts
// Needs `npm run wasm`; skipped without the kernel unless REQUIRE_KERNEL is set.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaults, normalize, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { decodeC2d, type C2dModel, type C2dToolpath } from "../c2d/model";
import { V20 } from "../cam/v20Stock";
import { pkg } from "../nesting/cabinetNest.testkit";
import { cutOut } from "../nesting/cutout.testkit";
import { TAB_LEAST } from "../nesting/tabs";
import { SHEETS, testFile, type TestSheet } from "./hardwarePieces.testkit";

const owned = JSON.parse(readFileSync(path.resolve("tests/fixtures/hardware/owned.json"), "utf8"));
const folder = process.env.HARDWARE_TEST;
const built = existsSync(path.join(pkg, "sawhorse_wasm_bg.wasm"));
const run = built || process.env.REQUIRE_KERNEL || folder ? describe : describe.skip;

interface Hole { x: number; y: number; dia: number; deep: number; tp: C2dToolpath }
interface Piece { x0: number; y0: number; x1: number; y1: number; holes: Hole[] }

const box = (pts: number[][]) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });

/** The file's parts, each with the round holes inside its outline: size and place from the shapes, depth from the toolpath that cuts them. */
function parts(m: C2dModel): Piece[] {
  const out: Piece[] = m.shapes.filter((s) => s.layerName.startsWith("PROFILE_THRU")).map((s) => ({ ...box(s.points), holes: [] }));
  for (const s of m.shapes.filter((q) => q.layerName.startsWith("DRILL_"))) {
    const b = box(s.points);
    expect(b.x1 - b.x0, "a round hole").toBeCloseTo(b.y1 - b.y0, 3);
    const tps = m.toolpaths.filter((t) => t.enabled && !t.groupOff && t.layers.includes(s.layer));
    expect(tps.length, `${s.layerName}: cut once`).toBe(1);
    const h = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, dia: b.x1 - b.x0, deep: tps[0].depth!, tp: tps[0] };
    const on = out.filter((p) => h.x > p.x0 && h.x < p.x1 && h.y > p.y0 && h.y < p.y1);
    expect(on.length, "each hole in one part").toBe(1);
    on[0].holes.push(h);
  }
  return out;
}
const pick = (p: Piece, dia: number, deep: number) => p.holes.filter((h) => Math.abs(h.dia - dia) < 0.01 && Math.abs(h.deep - deep) < 0.01).sort((a, b) => a.x - b.x || a.y - b.y);
/** Every hole sorted into the groups asked for, none left over. */
const only = (p: Piece, ...groups: Hole[][]) => expect(p.holes.length).toBe(groups.reduce((n, g) => n + g.length, 0));

const load = (id: TestSheet["id"]) => SHEETS.filter((s) => s.id === id);

run("hardware test files", () => {
  for (const sheet of SHEETS) {
    it(`${sheet.file}: cuts to size, held by tabs, nothing to leave`, async () => {
      const { made } = await testFile(sheet);
      const m = decodeC2d(made.file);
      expect(m.unreadable).toEqual([]);
      expect(made.check.problems).toEqual([]);
      expect([m.width, m.height].map((x) => Math.round(x! * 10) / 10)).toEqual([...sheet.scrap].sort((a, b) => b - a).map((x) => Math.round(x * 254) / 10));
      expect(m.thickness).toBeCloseTo(sheet.thick * 25.4, 3);
      for (const t of m.toolpaths) {
        expect(t.enabled && !t.groupOff, t.name).toBe(true);
        expect(t.stockToLeave, `${t.name}: stock to leave`).toBe(0);
        expect(t.rpm, t.name).toBe(18000);
        // No deeper than 0.5 mm into the board under it, and no hole through.
        expect(t.depth!, t.name).toBeLessThanOrEqual(m.thickness! + 0.5 + 0.001);
      }
      const outline = m.toolpaths[m.toolpaths.length - 1];
      expect(outline.depth!).toBeCloseTo(m.thickness! + 0.5, 3);
      // The 8 mm bit binds in 3/4 in, and its up-cut part is longer than 1/4 in is thick: it cuts the 1/2 in ones.
      expect(outline.toolName).toMatch(sheet.id === "drawer" ? /#214/ : /1\/4 in compression/);
      // Any scrap the file is for: cut through at its thickest, by 0.1 mm at least, and at its
      // thinnest, where the bit goes deeper by the difference, a tab of 1.2 mm or more (TAB_LEAST).
      const [from, to] = sheet.fits.map((x) => x * 25.4);
      expect(outline.depth! - to).toBeGreaterThan(0.1);
      expect(outline.tabHeight! - (outline.depth! - from)).toBeGreaterThanOrEqual(TAB_LEAST);
      const cut = cutOut(m);
      expect(cut.joined.every(Boolean), "every part held").toBe(true);
      expect(cut.eaten.every((k) => k === 0), "no cut in a neighbour").toBe(true);
      expect(cutOut(m, { narrow: true }).joined.every(Boolean), "held on the narrow reading of a tab").toBe(true);
      if (folder) writeFileSync(path.join(folder, `${sheet.file}.c2d`), made.file);
    }, 60_000);
  }

  /** Blum's cups with their screw marks, and the pull's two holes, and nothing else. Gives the cups back. */
  function doorHoles(door: Piece, thickness: number): Hole[] {
    const { hinge, pull } = owned;
    // The cups: along one long edge, wide enough for the measured hinge.
    const cups = pick(door, hinge.hole.cup, hinge.hole.deep);
    expect(cups.length).toBe(2);
    const top = door.y1 - cups[0].y < cups[0].y - door.y0;
    const fromEdge = (h: Hole) => (top ? door.y1 - h.y : h.y - door.y0);
    for (const c of cups) {
      expect(fromEdge(c)).toBeCloseTo(hinge.hole.centreFromEdge, 2);
      expect(c.dia).toBeGreaterThan(hinge.measured.cup);
      expect(c.dia - hinge.measured.cup).toBeLessThan(0.5);
      expect(thickness - c.deep, "wood left under the cup").toBeGreaterThan(5);
    }
    // Each cup's two screw marks: a short spot the drill starts in.
    const marks = pick(door, 4, 2);
    expect(marks.length).toBe(4);
    for (const c of cups) {
      const two = marks.filter((k) => Math.abs(k.x - c.x) < 30);
      expect(two.length).toBe(2);
      expect(two[1].x - two[0].x).toBeCloseTo(hinge.hole.screwsApart, 2);
      expect((two[0].x + two[1].x) / 2).toBeCloseTo(c.x, 2);
      for (const k of two) expect(fromEdge(k)).toBeCloseTo(hinge.hole.screwsFromEdge, 2);
    }
    // The pull, along the other edge or an end.
    const pilots = pick(door, pull.hole.across, pull.hole.deep);
    expect(pilots.length).toBe(2);
    expect(Math.hypot(pilots[1].x - pilots[0].x, pilots[1].y - pilots[0].y)).toBeCloseTo(pull.hole.apart, 2);
    for (const h of pilots) expect(Math.min(h.x - door.x0, door.x1 - h.x, h.y - door.y0, door.y1 - h.y)).toBeCloseTo(pull.hole.fromEdge, 2);
    only(door, cups, marks, pilots);
    return cups;
  }

  for (const sheet of load("hinges")) {
    it(`${sheet.file}: Blum's cups, screws and plates, the pull and the shelf pins`, async () => {
      const m = decodeC2d((await testFile(sheet)).made.file);
      const [door, side] = parts(m).sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0));
      const { plate, pin } = owned;
      const cups = doorHoles(door, m.thickness!);

      // The plates, in the side, and the pins.
      const plates = pick(side, plate.hole.across, plate.hole.deep);
      const pins = pick(side, pin.hole.across, pin.hole.deep);
      expect(plates.length).toBe(4);
      const front = side.y1 - plates[0].y < plates[0].y - side.y0 ? (h: Hole) => side.y1 - h.y : (h: Hole) => h.y - side.y0;
      for (const h of plates) expect(front(h)).toBeCloseTo(plate.hole.fromFront, 2);
      expect(plates[1].x - plates[0].x).toBeCloseTo(plate.hole.apart, 2);
      expect(plates[3].x - plates[2].x).toBeCloseTo(plate.hole.apart, 2);
      for (const h of pins) expect(pin.hole.fromFront.some((d: number) => Math.abs(front(h) - d) < 0.01)).toBe(true);
      expect(pins.length).toBeGreaterThan(4);
      only(side, plates, pins);

      // Each hinge meets its plate: the plates' middles are as far apart as the cups.
      const middles = [(plates[0].x + plates[1].x) / 2, (plates[2].x + plates[3].x) / 2];
      expect(middles[1] - middles[0]).toBeCloseTo(cups[1].x - cups[0].x, 2);
      // And with the door centred on the side's height, they line up.
      expect(middles[0] - side.x0 - (cups[0].x - door.x0)).toBeCloseTo((side.x1 - side.x0 - (door.x1 - door.x0)) / 2, 2);
    }, 60_000);
  }

  for (const sheet of load("door")) {
    it(`${sheet.file}: one door from the dealer's laminated sheet, its cups the full 13 mm, that hangs on file 1's side`, async () => {
      const m = decodeC2d((await testFile(sheet)).made.file);
      const all = parts(m);
      expect(all.length, "the door alone").toBe(1);
      const cups = doorHoles(all[0], m.thickness!);
      // Its cups are as far apart and as far from its ends as the door's in file 1, for the same plates.
      const plain = parts(decodeC2d((await testFile(load("hinges")[0])).made.file)).sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))[0];
      const was = pick(plain, owned.hinge.hole.cup, owned.hinge.hole.deep);
      expect(cups[1].x - cups[0].x).toBeCloseTo(was[1].x - was[0].x, 2);
      expect(all[0].x1 - all[0].x0).toBeCloseTo(plain.x1 - plain.x0, 2);
      expect(cups[0].x - all[0].x0).toBeCloseTo(was[0].x - plain.x0, 2);
    }, 60_000);
  }

  for (const sheet of load("drawer")) {
    it(`${sheet.file}: the runner's hook holes in the back, over the bottom's groove`, async () => {
      const m = decodeC2d((await testFile(sheet)).made.file);
      const ps = parts(m);
      const [back] = ps.filter((p) => p.holes.length);
      const [front] = ps.filter((p) => !p.holes.length);
      const { hook, recess } = owned.runner;
      const holes = pick(back, hook.across, hook.deep);
      expect(holes.length).toBe(2);
      only(back, holes);
      // The back's length is the way the two holes are apart.
      const along = Math.abs(holes[1].x - holes[0].x) > Math.abs(holes[1].y - holes[0].y);
      const [lo, hi] = along ? [back.x0, back.x1] : [back.y0, back.y1];
      const at = holes.map((h) => (along ? h.x : h.y)).sort((a, b) => a - b);
      expect(at[0] - lo).toBeCloseTo(hook.fromEnd, 2);
      expect(hi - at[1]).toBeCloseTo(hook.fromEnd, 2);
      // The bottom's groove in the sub-front starts Blum's 13 up. The back stands on the bottom, so at
      // the groove's top: its holes are 11 above the 13, whatever the bottom's thickness.
      const g = box(m.shapes.find((s) => s.layerName.startsWith("POCKET_"))!.points);
      const under = front.y1 - g.y1 < g.y0 - front.y0;
      const [near, far] = under ? [front.y1 - g.y1, front.y1 - g.y0] : [g.y0 - front.y0, g.y1 - front.y0];
      expect(near).toBeCloseTo(recess, 2);
      for (const h of holes) {
        const up = along ? Math.min(h.y - back.y0, back.y1 - h.y) : Math.min(h.x - back.x0, back.x1 - h.x);
        expect(far + up).toBeCloseTo(recess + hook.aboveRecess, 2);
      }
    }, 60_000);
  }

  it("the laminated door's file starts where the plain 3/4 in files stop", () => {
    expect(load("door")[0].fits[0] - load("hinges")[1].fits[1]).toBeCloseTo(0.001, 6);
  });

  it("the files' ranges leave no gap but the one under 1/2 in, where the 8 mm bit leaves no room for a tab", async () => {
    for (const id of ["hinges", "drawer", "thin"] as const) {
      const all = load(id);
      all.slice(1).forEach((s, i) => expect(s.fits[0] - all[i].fits[1], s.file).toBeCloseTo(0.001, 6));
      for (const s of all) expect(s.thick > s.fits[0] && s.thick < s.fits[1], s.file).toBe(true);
    }
    const thin = { ...load("drawer")[0], file: "0.460", thick: 0.46 };
    await expect(testFile(thin)).rejects.toThrow(/leaves room for tabs only 1\.1 mm thick/);
  }, 60_000);

  it("the app's own rule cuts the 0.210 sheet to the same file as the probe, and still refuses one of 0.200", async () => {
    const probe = SHEETS.find((s) => s.probe)!;
    // All but the zip itself, which is stamped with the time.
    const [own, let_] = [(await testFile(probe, true)).made, (await testFile(probe)).made].map(({ file: _, ...rest }) => rest);
    expect(own).toEqual(let_);
    // Read back from the file: one pass, 5.334 + 0.5 mm deep, past an up-cut part of 5.5 mm at the longest. So the down-cut part cuts the top face.
    const [outline] = own.steps;
    expect(outline.how).toContain("through 5.834 mm");
    expect(outline.passDepth).toBeGreaterThan(5.834);
    await expect(testFile({ ...probe, thick: 0.2 }, true)).rejects.toThrow(/no deeper than the up-cut part/);
  }, 60_000);
});

describe("the hardware against the planner", () => {
  it("a door to be laminated by hand is bored a layer shallower, so a laminated sheet needs the dealer's setting", () => {
    const base = { ...defaults(false), base: "none", nailers: "none", layout: "doors", doors: "one", width: 24 * 0.0254, height: 31 * 0.0254, thickness: 0.72 * 0.0254, frontThickness: 0.78 * 0.0254 };
    const cup = (more: object) => {
      const p = plan(normalize({ ...base, ...more } as Record<string, unknown>, false), false);
      expect(p.error).toBeFalsy();
      return p.rows.filter((r) => r[0] === "Door" && r[1].startsWith("Hinge cup")).map((r) => r[3]);
    };
    const { deep } = owned.hinge.hole;
    const dealer = cup({ dealerFronts: true, doorStock: "Double-faced", doorThickness: 0.78 * 0.0254 });
    expect(dealer.length).toBeGreaterThan(1);
    expect(new Set(dealer)).toEqual(new Set([`${deep} mm`]));
    const glued = cup({ lamName: "Laminate", lamThick: 0.001, lamEdges: true, lamFronts: true });
    expect(new Set(glued)).toEqual(new Set([`${deep - 1} mm`]));
  });
  it("the 21 in runner's screw holes in a side are where the first cabinet's were", () => {
    const p = plan(normalize({ ...defaults(false), layout: "drawers", drawers: 1, runner: 533, depth: 23.25 * 0.0254 } as Record<string, unknown>, false), false);
    expect(p.error).toBeFalsy();
    const { hole } = owned.runner;
    const rows = p.rows.filter((r) => r[1].includes(`at ${hole.fromFront.join(", ")} mm from front`));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.slice(2, 4)).toEqual([`${hole.across} mm`, `${hole.deep} mm`]);
  });
  it("no drawer from 1/2 in sheets that measure 0.45 in: under Blum's 12 mm and the planner's 11.5", () => {
    const p = plan(normalize({ ...defaults(false), layout: "drawers", drawers: 1, runner: 533, drawerThickness: 0.45 * 0.0254 } as Record<string, unknown>, false), false);
    expect(p.error).toBeTruthy();
    expect(p.error).toMatch(/drawer/i);
  });
});


// Just the two mating pieces, no box or runners. A separate opt-in probe folder keeps
// this trial out of the earlier hardware-board files. The repeat reading is provisional.
run("V20+ drawer front probe", () => {
  it("cuts clearance through the box and drills the matching blind pilots only from the back", async () => {
    const s = normalize({
      base: "none", layout: "drawers", drawers: 1, drawerFronts: "equal", runner: 533,
      width: .254, height: .2032, depth: .59055, thickness: V20.carcass, drawerThickness: V20.boxRecheck,
      backThickness: V20.back, frontThickness: V20.front, doorThickness: V20.front, dealerFronts: true,
      doorStock: "Double-faced", drawerPull: "goldenwarm", edgeSetback: .008,
      edgeDiameter: .004, edgeDepth: .004, faceMount: true, band: false,
    }, false);
    const p = plan(s, false);
    expect(p.error).toBeNull();
    for (const box of [true, false]) {
      const part = p.parts.find(x => x.name === (box ? "Drawer sub-front" : "Drawer front"))!;
      const file = box ? "Box front 11.60 mm" : "Applied face 19.80 mm";
      const sheet: TestSheet = {
        id: box ? "drawer" : "door", file, thick: part.blank[1] / .0254, scrap: [12, 14],
        fits: [part.blank[1] / .0254, part.blank[1] / .0254], ...(!box && { faced: true }),
      };
      if (!box) {
        // The next standard screw at 12 + 19.8 needs a 16.575 mm pilot.
        // The selected 15 mm cutter must stop this file at export.
        const deep = plan({ ...s, drawerThickness: .012 }, false);
        expect(deep.error).toBeNull();
        const front = deep.parts.find(x=>x.name==="Drawer front")!;
        await expect(testFile(sheet, true, { part: front, quarterProfile: false })).rejects.toThrow(/flutes|cutting length/);
      }
      const { made } = await testFile(sheet, true, { part, quarterProfile: box });
      const m = decodeC2d(made.file);
      expect(made.check.problems).toEqual([]);
      expect(m.unreadable).toEqual([]);
      expect(m.thickness).toBeCloseTo(box ? 11.6 : 19.8, 4);
      const [piece] = parts(m);
      const mounts = box ? pick(piece, 6.35, 12.1) : pick(piece, 3.175, 13.8);
      expect(mounts).toHaveLength(2);
      // 254 cabinet less two 18.45 sides and 42 runner deduction. The pair spans half that width.
      const [a, b] = mounts;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(87.55, 2);
      if (box) {
        expect(a.x + b.x).toBeCloseTo(piece.x0 + piece.x1, 2);
        expect(a.y + b.y).toBeCloseTo(piece.y0 + piece.y1, 2);
      }
      for (const {tp} of mounts) {
        expect(tp.toolDiameter).toBeCloseTo(3.175, 3);
        expect(tp.type).toBe(box ? "pocket_toolpath" : "drilling_toolpath");
      }
      const pulls = pick(piece, 4, 4);
      expect(pulls).toHaveLength(box ? 0 : 2);
      only(piece, mounts, pulls);
      const folder = process.env.V20_PROBE;
      if (folder) writeFileSync(path.join(folder, file + ".c2d"), made.file);
    }
  }, 60000);
});
