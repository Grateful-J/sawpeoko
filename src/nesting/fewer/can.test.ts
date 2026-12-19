import { describe, expect, it } from "vitest";
import { DocStore } from "../../plugins/store";
import { FEWEST_KEY, FEWEST_STORE, fewestIn } from "./can";

describe("the choice in a project file", () => {
  it("comes back from what the file holds, and a plugin's own stores beside it", () => {
    const doc = new DocStore();
    expect(fewestIn(doc.json())).toBe(false);
    doc.set("some.plugin", "a", 1);
    expect(fewestIn(doc.json())).toBe(false);
    doc.set(FEWEST_STORE, FEWEST_KEY, true);
    expect(fewestIn(doc.json())).toBe(true);
    // Opened and saved again by a version that does not know it: still there.
    const other = new DocStore();
    other.loadJson(doc.json());
    expect(fewestIn(other.json())).toBe(true);
    other.delete(FEWEST_STORE, FEWEST_KEY);
    expect(fewestIn(other.json())).toBe(false);
    expect(other.get("some.plugin", "a")).toBe(1);
  });
  it("is off for anything else a file could say", () => {
    for (const data of [null, undefined, "", "{", `"${FEWEST_STORE}"`, `{"plugins":{"${FEWEST_STORE}":1}}`, `{"plugins":{"${FEWEST_STORE}":{"${FEWEST_KEY}":"yes"}}}`, `{"${FEWEST_STORE}":{"${FEWEST_KEY}":true}}`]) expect(fewestIn(data)).toBe(false);
  });
});
