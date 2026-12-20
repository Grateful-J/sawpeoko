// The assembly a phone shows: the same steps and guides as Assembly sheets.pdf, with each step's nest labels.
import { describe, expect, it } from "vitest";
import { assembly, byLabel } from "./assembly";
import { factsOf } from "./facts";
import { guidesFor } from "./hardwareGuide";
import { nestPieces } from "./nestmatch";
import { phoneBook } from "./phoneBook";
import { PIC_H, PIC_W } from "./phonePictures";
import { lKitchen, nestedKitchen } from "./sample.testkit";
import { buildSteps } from "./steps";
import { lengths } from "./units";

// The shop server's checks (packages/shop-server/parts.mjs): what it would refuse.
const TAG = /^[A-Za-z0-9.+-]{1,24}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

describe("phoneBook", () => {
  const input = nestedKitchen();
  const L = lengths(input);
  const { book, tags } = phoneBook(input);
  const cabinets = [...factsOf(input).facts].sort(byLabel).map((fact) => ({ fact, a: assembly(fact) }));
  const placed = nestPieces(input).byOwner;

  it("has every planned cabinet, by the name the nest gives it, with the steps of the paper in their order", () => {
    const planned = cabinets.filter((c) => !c.a.error);
    expect(book.cabinets.length).toBe(planned.length);
    planned.forEach(({ fact, a }, i) => {
      const owner = (placed.get(fact.id) ?? []).find((q) => q.owner)?.owner?.name ?? fact.title;
      expect(book.cabinets[i].cab).toBe(owner);
      expect(book.cabinets[i].steps.map((s) => s.title)).toEqual(buildSteps(a, L).steps.map((s) => s.title));
    });
  });

  it("every placed piece of a cabinet is in the tags, under that cabinet, and in one of its steps", () => {
    for (const [i, { fact }] of cabinets.filter((c) => !c.a.error).entries()) {
      const cab = book.cabinets[i];
      const inSteps = new Set(cab.steps.flatMap((s) => s.tags));
      for (const q of placed.get(fact.id) ?? []) {
        expect(tags.get(q.p.tag)).toEqual({ cab: cab.cab, name: q.p.name });
        expect(inSteps.has(q.p.tag), `${cab.cab}: ${q.p.name} ${q.p.tag} is in a step`).toBe(true);
      }
    }
  });

  it("a step's labels are those of the pieces it puts in: the left side's step has the left side's", () => {
    const first = book.cabinets[0];
    const left = (placed.get(cabinets[0].fact.id) ?? []).find((q) => q.p.name === "Left side")!;
    const step = first.steps.find((s) => s.title.startsWith("Left side"))!;
    expect(step.tags).toEqual([left.p.tag]);
    expect(step.marks!.map(([, , label]) => label)).toEqual([left.p.tag]);
  });

  it("every step has the paper's picture, on the sheet the box draws, and no label leaves it", () => {
    for (const c of book.cabinets) {
      expect(c.pics!.length).toBe(new Set(c.pics!.map((p) => p.join())).size);
      for (const s of c.steps) {
        expect(c.pics![s.pic!].length, `${c.cab}: ${s.title}`).toBeGreaterThan(0);
        for (const [x, y] of s.marks ?? []) {
          expect(x >= 0 && x <= PIC_W && y >= 0 && y <= PIC_H, `${c.cab}: ${s.title}`).toBe(true);
        }
      }
      for (const shape of c.pics!.flat()) {
        const at = /^[a-o]M(-?\d+)[ ]?(-?\d+)/.exec(shape)!;
        expect(Number(at[1]) >= 0 && Number(at[1]) <= PIC_W && Number(at[2]) >= 0 && Number(at[2]) <= PIC_H, shape).toBe(true);
      }
    }
  });

  it("places every placed piece in its whole cabinet, once, by its own copy's name", () => {
    for (const [i, { fact, a }] of cabinets.filter((c) => !c.a.error).entries()) {
      const { places, whole, pics } = book.cabinets[i];
      expect(pics![whole!].length).toBeGreaterThan(0);
      expect(places!.flatMap((q) => q.tags).sort()).toEqual((placed.get(fact.id) ?? []).map((q) => q.p.tag).sort());
      expect(places!.map((q) => q.name).sort()).toEqual(a.parts.flatMap((p) => p.copies.map((c) => c.name)).sort());
    }
    // Worked out a second way: the drawers' right sides stand one over another, the first the lowest, all past the box's middle.
    const drawers = book.cabinets.find((c) => c.places!.some((q) => q.name === "Drawer 3 right"))!;
    const [one, two, three] = [1, 2, 3].map((n) => drawers.places!.find((q) => q.name === `Drawer ${n} right`)!.at);
    expect(one[1]).toBeGreaterThan(two[1]);
    expect(two[1]).toBeGreaterThan(three[1]);
    expect(one[0]).toBe(three[0]);
    expect(one[0]).toBeGreaterThan(drawers.places!.find((q) => q.name === "Drawer 1 left")!.at[0]);
  });

  it("shows what goes on a side, a door and a drawer's back, and nothing on a plain piece", () => {
    const at = (name: string) => book.cabinets.flatMap((c) => c.places!.filter((q) => q.name === name && q.fit).map((q) => ({ c, fit: q.fit! })));
    const [drawerSide] = at("Left side").filter(({ c }) => c.places!.some((q) => q.name === "Drawer 1 left"));
    expect(drawerSide.fit.says).toBe("3 runners");
    expect(drawerSide.fit.guides).toEqual(["runners"]);
    expect(drawerSide.fit.marks.map((m) => m[2])).toEqual(["front", "runners"]);
    // The left side's inside has the cabinet's front at its left: its word stands left of the piece.
    expect(drawerSide.fit.marks[0][0]).toBeLessThan(PIC_W / 2);
    const right = drawerSide.c.places!.find((q) => q.name === "Right side")!.fit!;
    expect(right.marks[0][0]).toBeGreaterThan(PIC_W / 2);
    expect(at("Drawer 1 back")[0].fit.says).toBe("2 runner hooks");
    expect(at("Door")[0].fit.says).toMatch(/2 hinges/);
    for (const name of ["Toe kick", "Drawer 1 bottom", "Shelf"]) expect(at(name), name).toEqual([]);
  });

  it("draws the plates and the runners in the step that screws them on", () => {
    for (const c of book.cabinets) {
      const step = c.steps.find((s) => s.title === "Screw the hardware on")!;
      const sides = c.places!.filter((q) => /(left|right) side$/i.test(q.name) && q.fit).map((q) => q.fit!.says);
      const want = sides.reduce((n, says) => n + [...says.matchAll(/(\d+) (?:hinge plates?|runners?)/gi)].reduce((m, x) => m + Number(x[1]), 0), 0);
      expect(want).toBeGreaterThan(0);
      expect(c.pics![step.pic!].filter((shape) => shape[0] === "f"), c.cab).toHaveLength(want);
    }
  });

  it("fits a kitchen five times this one in one send", () => {
    expect(JSON.stringify(book).length * 5).toBeLessThan(3.5 * 1024 * 1024);
  });

  it("names the guides a step needs beside its words, never by page or token", () => {
    const steps = book.cabinets.flatMap((c) => c.steps.map((s) => ({ s, c })));
    for (const { s, c } of steps) {
      expect(s.text).not.toMatch(/Hardware guide, page|\[\[|\]\]|:\s*$/);
      for (const id of s.guides ?? []) expect(c.guides).toContain(id);
    }
    const fit = steps.find(({ s }) => s.title === "Screw the hardware on" && s.text.startsWith("Runners"))!.s;
    expect(fit.guides).toEqual(["runners", "locks"]);
    expect(fit.text).toBe("Runners to the sides, in the holes already drilled. Locking devices under each drawer's front.");
  });

  it("sends the job's guides, the ones the paper draws with their drawings, and each cabinet names only those", () => {
    const paper = guidesFor(cabinets.map((c) => c.a), L);
    expect(book.guides.map((g) => g.id)).toEqual(paper.map((g) => g.id));
    for (const [i, g] of book.guides.entries()) {
      const { drawing, ...words } = g;
      expect(Object.keys(words).sort()).toEqual(["id", "right", "screws", "source", "steps", "title", "tools", "what"]);
      expect(!!drawing).toBe(!!paper[i].drawing);
      if (!drawing) continue;
      for (const s of drawing.pic) expect(s).toMatch(/^[a-o]M[MLlhvz\d -]{3,8000}$/);
      const numbers = drawing.marks.map(([, , t]) => t).filter((t) => /^\d+$/.test(t));
      expect(numbers).toEqual(drawing.key.map((_, n) => String(n + 1)));
      for (const [x, y] of drawing.marks) expect(x >= 0 && x <= PIC_W && y >= 0 && y <= PIC_H).toBe(true);
    }
    const ids = new Set(book.guides.map((g) => g.id));
    for (const c of book.cabinets) for (const id of c.guides) expect(ids.has(id)).toBe(true);
  });

  it("shows a piece's banded edges and laminate, and nothing for one with neither", () => {
    expect(book.cabinets.some((c) => c.places?.some((p) => p.trim))).toBe(false);
    const banded = phoneBook(nestedKitchen({ band: true, endLeft: "laminate", endLaminate: 0.0009 })).book;
    const [base2] = banded.cabinets.filter((c) => c.cab === "Base 2");
    const says = Object.fromEntries(base2.places!.flatMap((p) => (p.trim ? [[p.name, p.trim.says]] : [])));
    expect(says["Left side"]).toEqual(["Edge band on the front edge", "After assembly: laminate the outer face"]);
    expect(says["Right side"]).toEqual(["Edge band on the front edge"]);
    expect(says.Back).toBeUndefined();
    for (const p of base2.places!) if (p.trim) expect(base2.pics![p.trim.pic].some((s) => s.startsWith("g"))).toBe(true);
  });

  it("shows the locking devices on the two pieces they lie against, and the wrong screw as wrong", () => {
    const places = book.cabinets.flatMap((c) => c.places ?? []);
    const how = places.filter((p) => p.how);
    expect(how.length).toBeGreaterThan(0);
    for (const p of how) expect([p.how, / (sub-front|bottom)$/.test(p.name)]).toEqual([["locks"], true]);
    for (const p of places) if (/^Drawer \d+ (sub-front|bottom)$/.test(p.name)) expect(p.how).toEqual(["locks"]);
    const { drawing } = book.guides.find((g) => g.id === "locks")!;
    expect(drawing!.wrong.map((n) => drawing!.key[n - 1])).toEqual(["Not this: never a screw up into the bottom"]);
  });

  it("never sends a line the shop server would refuse", () => {
    for (const c of book.cabinets) {
      expect(c.cab.length).toBeLessThanOrEqual(200);
      for (const s of c.steps) {
        expect(s.title.length).toBeLessThanOrEqual(200);
        expect(s.text.length).toBeLessThanOrEqual(1200);
        expect(CONTROL.test(s.title + s.text)).toBe(false);
        expect(s.tags.length).toBeLessThanOrEqual(200);
        for (const t of s.tags) expect(t).toMatch(TAG);
      }
    }
    for (const g of book.guides)
      for (const line of [g.title, g.what, g.source, ...g.tools, ...g.screws, ...g.steps, ...g.right]) {
        expect(line.length).toBeLessThanOrEqual(1200);
        expect(CONTROL.test(line)).toBe(false);
      }
  });

  it("passes the shop server's own check, kept as it was sent", async () => {
    // The shop server is plain JavaScript, outside the app's type check.
    const server = "../../packages/shop-server/parts.mjs";
    const { bookable } = (await import(/* @vite-ignore */ server)) as { bookable: (b: unknown) => unknown };
    expect(bookable(JSON.parse(JSON.stringify(book)))).toEqual(book);
  });

  it("withholds the steps of a cabinet missing a nested part", () => {
    const single = nestedKitchen();
    const owner = cabinets[0].fact.id;
    const missing = nestPieces(single).byOwner.get(owner)![0];
    for (const sheet of single.nesting!.pieces) sheet.placements = sheet.placements.filter(p=>p.tag !== missing.p.tag);
    const updated = phoneBook(single);
    expect(updated.book.cabinets.map(c=>c.cab)).not.toContain(book.cabinets[0].cab);
    expect(updated.tags.has(missing.p.tag)).toBe(false);
  });

  it("without a nest the steps are there and carry no labels", () => {
    const plain = phoneBook(lKitchen());
    expect(plain.book.cabinets.length).toBeGreaterThan(0);
    expect(plain.tags.size).toBe(0);
    for (const c of plain.book.cabinets) for (const s of c.steps) expect(s.tags).toEqual([]);
  });
});
