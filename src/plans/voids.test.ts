// A void filler in the build plans: its own sheet (seen from above, each piece with its letter, the order it goes together in) and its
// own section of the parts checklist, so two fillers' "back 1" are never mixed up. Planned again from what the document keeps.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { packVoid, planMakeVoid } from "../../plugins/cabinet-generator/voidkeep.js";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { askOf, bay, blind, corner, project, type Space } from "../plugins/void.testkit";
import type { PacketNode, ReviewInput } from "../review/packet";
import { checklistSections } from "./checklist";
import { lKitchen } from "./sample.testkit";
import { planFiles, planPages } from "./planFiles";
import { MARGIN, MIN_PT, PAGE, type Shape } from "./shapes";
import { footOf, topView, voidFacts } from "./voids";

const IN = 0.0254;
/** A file's bytes as one short string: a PDF of pictures is slow to compare byte by byte. */
const print = (f: { bytes: Uint8Array }) => createHash("sha256").update(f.bytes).digest("hex");
const AT = { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] as [number, number, number] };
/** The sample kitchen with two fillers in it, as the document holds them. */
function withFillers(spaces: Space[] = [bay, blind], extra: object = {}, stock: object = {}): ReviewInput {
  const input = lKitchen();
  const nodes: PacketNode[] = [...input.nodes];
  const voids: Record<string, unknown> = {};
  spaces.forEach((s, i) => {
    const p = planMakeVoid(askOf(s, extra), { draft: { ...defaults(false), ...stock }, project: project(), metric: false, others: [], fillers: [], taken: new Set() });
    const id = 500 + i * 50;
    const names = p.parts.flatMap((x) => x.copies.map((c) => c.name ?? x.name));
    const node = (n: number, name: string, parent: number | null): PacketNode => ({ id: n, kind: "instance", name, label: name, definition: n, parent, tag: null, visible: true, xform: AT });
    nodes.push(node(id, `Void filler ${i + 1}`, null), ...names.map((n, k) => node(id + 1 + k, n, id)));
    voids[`n${id}`] = { ...packVoid(p.ask, p.from, false), frame: p.frame, p: id + 1, n: names.length };
  });
  return { ...input, nodes, voidStore: voids };
}
const texts = (pages: { shapes: Shape[] }[]) => pages.flatMap((p) => p.shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text"));

describe("a void filler's sheet", () => {
  const input = withFillers();
  const facts = voidFacts(input);

  it("is there for each filler in the model, after the cabinets', with every part, its letter and its build order", () => {
    expect(facts.map((v) => v.name)).toEqual(["Void filler 1", "Void filler 2"]);
    const before = planPages(lKitchen()).assembly.length;
    const pages = planPages(input).assembly.slice(before);
    const said = texts(pages).map((t) => t.s);
    for (const v of facts) {
      expect(said.some((t) => t.includes(v.name))).toBe(true);
      expect(new Set(v.parts.map((p) => p.letter)).size).toBe(v.parts.length);
      for (const p of v.parts) expect(said.join(" "), p.name).toContain(p.name);
    }
    // The order names each piece with the letter the drawing gives it.
    const order = said.join(" ");
    const lay = facts[0].plan.steps[0].pieces[0];
    expect(order).toContain(`Lay back ${lay.slice(-1)} (${facts[0].parts.find((p) => p.name === lay)!.letter}) down`);
    expect(order).toContain("Set it in before the cabinets beside it.");
    for (const n of Array.from({ length: facts[0].plan.steps.length }, (_, i) => `${i + 1}`)) expect(said).toContain(n);
  });

  it("one that hangs says how high, and no floor filler's sheet does", () => {
    const said = (spaces: Space[]) => { const one = withFillers(spaces); return texts(planPages(one).assembly.slice(planPages(lKitchen()).assembly.length)).map((t) => t.s).join(" "); };
    expect(said([corner])).toContain("Its bottom hangs 54 above the floor.");
    expect(said([corner])).not.toContain("Toe kick");
    expect(said([bay])).not.toContain("hangs");
  });

  it("turntables are one circle over the bottom, each with its letter, its bearing and where its middle goes; without one the sheet is as it was", () => {
    const of = (extra: object = {}) => withFillers([corner], extra);
    const spun = of({ inside: ["turntable", "turntable", "shelf"] });
    const [v] = voidFacts(spun);
    const disc = v.parts.find((p) => p.name === "Void turntable")!;
    const shapes = topView(v, { x: MARGIN, y: 80, w: 300, h: 250 });
    const letter = shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text").filter((s) => s.tag === "letter Void turntable");
    expect(letter.map((l) => l.s)).toEqual([disc.letter]);
    // The circle: a line for each of its sides, once for both.
    const [plain] = voidFacts(of());
    const more = shapes.filter((s) => s.k === "line").length - topView(plain, { x: MARGIN, y: 80, w: 300, h: 250 }).filter((s) => s.k === "line").length;
    expect(more).toBe(120);
    const pages = planPages(spun).assembly.slice(planPages(lKitchen()).assembly.length);
    const said = texts(pages).map((t) => t.s).join(" ");
    expect(said).toContain(`Tilt turntable 1 (${disc.letter}) and turntable 2 (${disc.letter}) in through the door opening`);
    expect(said).toContain("Lazy Susan bearing, 6 in square, 5/16 in thick, 500 lb");
    expect(said).toContain("The circle is a turntable.");
    expect(v.hardware.find((h) => h.item.startsWith("Lazy Susan"))!.qty).toBe(2);
    expect(texts(planPages(of()).assembly).map((t) => t.s).join(" ")).not.toMatch(/turntable|circle/i);
    for (const t of texts(pages)) {
      expect(t.y).toBeLessThan(PAGE[1]);
      // A centred line's two ends are on the page's print area: about half its size a letter.
      if (t.align === "center") expect(t.x - (t.s.length * t.size) / 4).toBeGreaterThan(MARGIN - 1);
    }
    const dir = process.env.SAWHORSE_PLANS_OUT;
    if (dir) { mkdirSync(dir, { recursive: true }); for (const f of planFiles(spun)) writeFileSync(`${dir}/turn ${f.name}`, f.bytes); }
  });

  it("slide-out trays are one rectangle between the two strips they run on, each strip with its letter, and how both go in", () => {
    const of = (inside: string[]) => withFillers([corner], { inside }, { drawerThickness: 0.0116 });
    const input = of(["tray", "tray", "turntable"]);
    const [v] = voidFacts(input);
    // A left one and a right one, for each tray.
    const strips = v.parts.filter((p) => p.name === "Runner strip");
    expect(strips.map((p) => p.copies.length)).toEqual([2, 2]);
    const box = { x: MARGIN, y: 80, w: 300, h: 250 };
    const shapes = topView(v, box);
    const of2 = (k: "line" | "text", l: Shape[]) => l.filter((s) => s.k === k);
    const letters = of2("text", shapes) as Extract<Shape, { k: "text" }>[];
    const own = letters.filter((s) => s.tag === "letter Runner strip");
    expect(own.map((s) => s.s)).toEqual(strips.map((p) => p.letter));
    // No two letters on each other.
    letters.forEach((a, i) => letters.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.tag} and ${b.tag}`).toBeGreaterThan(9)));
    // One box and two strips more than with the turntable alone, whatever the number of trays.
    const [alone] = voidFacts(of(["shelf", "shelf", "turntable"]));
    expect(of2("line", shapes).length - of2("line", topView(alone, box)).length).toBe(12);
    const pages = planPages(input).assembly.slice(planPages(lKitchen()).assembly.length);
    const said = texts(pages).map((t) => t.s).join(" ");
    expect(said).toContain("Circle: turntable. Rectangle: tray.");
    expect(said).toContain("each against its post and level with the post's front");
    expect(said).toContain("563H3810B");
    const without = texts(planPages(of(["shelf", "shelf", "turntable"])).assembly).map((t) => t.s).join(" ");
    expect(without).not.toMatch(/slide-out tray|runner strip/i);
    for (const t of texts(pages)) {
      expect(t.y).toBeLessThan(PAGE[1]);
      if (t.align === "center") expect(t.x - (t.s.length * t.size) / 4).toBeGreaterThan(MARGIN - 1);
    }
    const dir = process.env.SAWHORSE_PLANS_OUT;
    if (dir) { mkdirSync(dir, { recursive: true }); for (const f of planFiles(input)) writeFileSync(`${dir}/tray ${f.name}`, f.bytes); }
  });

  it("a pull-out is one rectangle between its two strips, its front lettered with the door over it, and how it goes in", () => {
    const pulling: Space = { ...corner, hang: { ...corner.hang!, pull: 18 } };
    const of = (inside: string[], space = pulling) => withFillers([space], { inside }, { drawerThickness: 0.0116 });
    const box = { x: MARGIN, y: 80, w: 300, h: 250 };
    for (const [inside, under] of [[["pullout", "turntable", "shelf"], "Circle: turntable. Rectangle: pull-out."], [["pullout", "tray", "shelf"], "The rectangle is a pull-out, tray over it."], [["pullout", "shelf", "shelf"], "The rectangle is a pull-out."]] as const) {
      const input = of([...inside]);
      const [v] = voidFacts(input);
      const letter = (n: string) => v.parts.find((p) => p.name === n)!.letter;
      const shapes = topView(v, box);
      const letters = shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text");
      expect(letters.map((l) => l.s)).toContain(`${letter("Door")} over ${letter("Drawer front")}`);
      expect(letters.filter((s) => s.tag === "letter Runner strip")).toHaveLength(2);
      expect(letters.filter((s) => /letter (Drawer|Tray)/.test(s.tag ?? ""))).toEqual([]);
      letters.forEach((a, i) => letters.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.tag} and ${b.tag}`).toBeGreaterThan(9)));
      const pages = planPages(input).assembly.slice(planPages(lKitchen()).assembly.length);
      const said = texts(pages).map((t) => t.s).join(" ");
      expect(said).toContain(under);
      // Every piece is in the parts list, and how the pull-out goes together, in and last its front.
      for (const n of ["Drawer side", "Drawer sub-front", "Drawer back", "Drawer bottom", "Drawer shelf", "Drawer rail", "Drawer front"]) expect(said, n).toContain(n);
      expect(said).toContain("Put the pull-out together on the bench");
      expect(said).toContain("563H3810B");
      for (const t of texts(pages)) expect(t.y).toBeLessThan(PAGE[1]);
      const dir = process.env.SAWHORSE_PLANS_OUT;
      if (dir) { mkdirSync(dir, { recursive: true }); for (const f of planFiles(input)) writeFileSync(`${dir}/pull ${inside[1]} ${f.name}`, f.bytes); }
    }
    const without = texts(planPages(of(["shelf", "shelf", "turntable"], corner)).assembly).map((t) => t.s).join(" ");
    expect(without).not.toMatch(/Put the pull-out together|ectangle|[A-Z] over [A-Z]/);
  });

  it("the view from above: each standing piece where it stands, and every letter inside the box", () => {
    for (const v of facts) {
      const box = { x: MARGIN, y: 80, w: 300, h: 250 };
      const shapes = topView(v, box);
      const letters = shapes.filter((s): s is Extract<Shape, { k: "text" }> => s.k === "text");
      expect(letters.map((l) => l.s).sort()).toEqual(v.parts.filter((p) => !/^Void (top|shelf)/.test(p.name)).map((p) => p.letter).sort());
      for (const s of shapes) for (const [x, y] of s.k === "line" ? [[s.x1, s.y1], [s.x2, s.y2]] : s.k === "text" ? [[s.x, s.y]] : []) {
        expect(x).toBeGreaterThan(box.x - 0.01);
        expect(x).toBeLessThan(box.x + box.w + 0.01);
        expect(y).toBeGreaterThan(box.y - 0.01);
        expect(y).toBeLessThan(box.y + box.h + 4);
      }
    }
    // An upright on the 45 degree wall is drawn on it: its outline's long side runs at 45 degrees.
    const back = facts[0].parts.find((p) => p.name === "Void back 3")!;
    const [a, b] = footOf(back);
    expect(Math.abs(Math.abs(b[0] - a[0]) - Math.abs(b[1] - a[1]))).toBeLessThan(1e-9);
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(back.blank[0], 9);
  });

  it("nothing runs off a page or is too small to read, and the same input is the same bytes", () => {
    for (const t of texts(planPages(input).assembly)) {
      expect(t.size).toBeGreaterThanOrEqual(MIN_PT);
      expect(t.y).toBeLessThan(PAGE[1]);
    }
    expect(planFiles(input).map(print)).toEqual(planFiles(input).map(print));
    const dir = process.env.SAWHORSE_PLANS_OUT;
    if (dir) { mkdirSync(dir, { recursive: true }); for (const f of planFiles(input)) writeFileSync(`${dir}/void ${f.name}`, f.bytes); }
  });

  it("the checklist has a section for each, before the cabinets, with every piece once", () => {
    const sections = checklistSections(input);
    const at = (n: string) => sections.findIndex((s) => s.heading.startsWith(n));
    expect(sections[at("Void filler 1")].heading).toBe("Void filler 1 — set it in before the cabinets beside it");
    expect(at("Void filler 2")).toBeLessThan(sections.findIndex((s) => s.heading.startsWith("A1")));
    for (const v of facts) expect(sections[at(v.name)].rows.map((r) => r.part).sort()).toEqual(v.parts.flatMap((p) => p.copies.map((c) => c.name ?? p.name)).sort());
  });

  it("a kitchen without one, or with what is kept of one that is gone or changed by hand, is printed as before", () => {
    const plain = planFiles(lKitchen()).map(print);
    expect(planFiles({ ...lKitchen(), voidStore: null }).map(print)).toEqual(plain);
    expect(planFiles({ ...lKitchen(), voidStore: input.voidStore }).map(print)).toEqual(plain);
    expect(voidFacts({ ...input, voidStore: { n500: { v: "x" }, n550: 3 } })).toEqual([]);
    expect(voidFacts({ ...input, nodes: input.nodes.filter((n) => n.parent !== 500) }).map((v) => v.id)).toEqual([550]);
    expect(facts[0].plan.info.deep / IN).toBeCloseTo(16, 4);
  });
});
