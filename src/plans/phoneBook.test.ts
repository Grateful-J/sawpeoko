// The assembly a phone shows: the same steps and guides as Assembly sheets.pdf, with each step's nest labels.
import { describe, expect, it } from "vitest";
import { assembly, byLabel } from "./assembly";
import { factsOf } from "./facts";
import { guidesFor } from "./hardwareGuide";
import { nestPieces } from "./nestmatch";
import { phoneBook } from "./phoneBook";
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
    expect(step.tags).toContain(left.p.tag);
    expect(step.text).toContain(`Left side #${left.p.tag}`);
  });

  it("names the guides as the phone shows them, never by page", () => {
    const all = book.cabinets.flatMap((c) => c.steps.map((s) => s.text)).join(" ");
    expect(all).not.toContain("Hardware guide, page");
    for (const g of book.guides) if (all.includes(g.title)) expect(all).toContain(`See "${g.title}" below`);
  });

  it("sends the job's guides, without drawings, and each cabinet names only those", () => {
    expect(book.guides.map((g) => g.id)).toEqual(guidesFor(cabinets.map((c) => c.a), L).map((g) => g.id));
    for (const g of book.guides) expect(Object.keys(g).sort()).toEqual(["id", "right", "screws", "source", "steps", "title", "tools", "what"]);
    const ids = new Set(book.guides.map((g) => g.id));
    for (const c of book.cabinets) for (const id of c.guides) expect(ids.has(id)).toBe(true);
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
