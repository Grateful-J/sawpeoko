// Every catalogue cabinet, alone in a kitchen with every one of its parts placed, has a phone card that shows each part in a step
// and in a place, with a picture for each step and each place, and words that never say "By hand".
import { describe, expect, it } from "vitest";
import type { Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { catalogueIds, oneCabinet } from "./catalogue.testkit";
import { factsOf } from "./facts";
import { nestPieces } from "./nestmatch";
import { phoneBook } from "./phoneBook";

const IN = 0.0254;

interface Case {
  label: string;
  id: string;
  over: Partial<Sizes>;
}

const withOver = (id: string, over: Record<string, unknown>): Case => ({ label: `${id} ${JSON.stringify(over)}`, id, over: over as Partial<Sizes> });

/** Every catalogue id as it is, then the variants that change its end, trash kit, toe kick or fillers. */
const CASES: Case[] = [
  ...catalogueIds().map((id): Case => ({ label: id, id, over: {} })),
  withOver("pan", {}),
  withOver("trash-kit", { trashUnit: "rv-4vlwcsc" }),
  withOver("base", { endLeft: "panel" }),
  withOver("base", { endRight: "filler", fillerRight: 3 * IN, fillerHoles: true }),
  withOver("base", { kickSkin: "carcass" }),
  withOver("wall", { endLeft: "panel" }),
];

describe("phone coverage of every catalogue cabinet", () => {
  it.each(CASES)("$label: every part is in a step and a place, every step and place has a picture", ({ label, id, over }) => {
    const { input, error } = oneCabinet(id, over);
    expect(error, label).toBeNull();
    const { book } = phoneBook(input);
    const c = book.cabinets[0];
    expect(c, label).toBeDefined();
    const fact = factsOf(input).facts[0];
    const placed = nestPieces(input).byOwner.get(fact.id) ?? [];
    const copies = fact.plan!.parts.reduce((n, p) => n + p.copies.length, 0);

    const stepTags = c.steps.flatMap((s) => s.tags);
    const placeTags = new Set((c.places ?? []).flatMap((p) => p.tags));
    for (const q of placed) expect(stepTags, `${label}: ${q.p.name} is in no step`).toContain(q.p.tag);
    expect(placed.length, label).toBe(copies);
    for (const s of c.steps) expect(s.pic, `${label}: step "${s.title}" has no picture`).not.toBeUndefined();
    for (const q of placed) expect(placeTags.has(q.p.tag), `${label}: ${q.p.name} has no place`).toBe(true);
    for (const p of c.places ?? []) expect(p.pic, `${label}: place "${p.name}" has no picture`).not.toBeUndefined();
    expect(c.whole, `${label}: no whole picture`).not.toBeUndefined();
    for (const s of c.steps) expect(s.text, `${label}: step "${s.title}" says By hand`).not.toContain("By hand");
  });

  it("a toe kick skin's step says how it is fixed", () => {
    const c = phoneBook(oneCabinet("base", { kickSkin: "carcass" } as Partial<Sizes>).input).book.cabinets[0];
    expect(c.steps.find((s) => s.title === "Toe kick skin")?.text).toBe("In front of the toe kick: glue it, and pin or screw it from behind. Scribe it to the floor as needed.");
  });
});
