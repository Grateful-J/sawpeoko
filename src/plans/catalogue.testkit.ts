// Test helper: every catalogue entry (cabinet.js PRESETS, then specialuppers.js SPECIAL_UPPERS) built as ONE cabinet in a
// kitchen, with every copy of every part of its plan placed in one sheet, so the phone book can be checked for each.
// Not imported by the app.
import { applyPreset, defaults, PRESETS, type Sizes } from "../../plugins/cabinet-generator/cabinet.js";
import { heightKind } from "../../plugins/cabinet-generator/project.js";
import { SPECIAL_UPPERS } from "../../plugins/cabinet-generator/specialuppers.js";
import { kitchen, room12x10, run } from "../review/kitchen.testkit";
import type { ReviewInput } from "../review/packet";
import { factsOf } from "./facts";
import { nestingOf, piece, placement } from "./sample.testkit";

/** Every catalogue id: the starting points, then the special uppers. */
export function catalogueIds(): string[] {
  return [...PRESETS.map((p) => p.id), ...SPECIAL_UPPERS.map((u) => u.id)];
}

/** One cabinet from catalogue entry `id`, every part copy placed on one sheet. `error` says why the plan refused it. */
export function oneCabinet(id: string, over: Partial<Sizes> = {}): { input: ReviewInput; sizes: Sizes; error: string | null } {
  const sizes: Sizes = { ...applyPreset(defaults(false), id, false), ...over, name: "Cab " + id };
  const hangs = heightKind(sizes) === "wall";
  const rm = room12x10();
  const r = hangs ? run("C", 0, 24, 144, "wall") : run("A", 0, 24, 144);
  rm.runs = [r];
  let input: ReviewInput;
  try {
    input = kitchen(rm, [{ sizes, run: r, t: 0 }]);
  } catch (e) {
    return { input: kitchen(rm, []), sizes, error: e instanceof Error ? e.message : String(e) };
  }
  const f = factsOf(input);
  const objects: { id: number; parent: number | null }[] = [];
  const sheet: ReturnType<typeof placement>[] = [];
  let objectId = 10000;
  // One cut-list row per planner part, its copies as pieces 1, 2 ... of it (as nestedKitchen does).
  let row = 0;
  for (const fact of f.facts)
    for (const part of fact.plan && !fact.plan.error ? fact.plan.parts : []) {
      row++;
      part.copies.forEach((_, j) => {
        objects.push({ id: objectId, parent: fact.id });
        sheet.push(placement(`${row}${String.fromCharCode(97 + j)}`, part.name, objectId, part.blank, { row: row - 1, copy: j + 1 }));
        objectId++;
      });
    }
  const nesting = nestingOf([piece(1, "sheet", sheet)]);
  return { input: { ...input, objects, nesting }, sizes, error: null };
}
