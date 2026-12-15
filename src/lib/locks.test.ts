import { describe, expect, it } from "vitest";
import type { SceneGraph } from "../kernel/types";
import { lockChoice } from "./locks";

const graph = (locked: { node?: boolean; object?: boolean }) =>
  ({
    nodes: [
      { id: 3, name: "Room", locked: locked.node ?? false },
      { id: 4, name: null, locked: false },
    ],
    objects: [{ id: 1, locked: locked.object ?? false }],
  }) as unknown as SceneGraph;

describe("lockChoice", () => {
  it("names the command for what it would do", () => {
    expect(lockChoice(graph({}), [{ node: 3 }])).toEqual({ locked: false, label: "Lock", what: "Room" });
    expect(lockChoice(graph({ node: true }), [{ node: 3 }])).toEqual({ locked: true, label: "Unlock", what: "Room" });
    expect(lockChoice(graph({ object: true }), [{ object: 1 }])).toEqual({ locked: true, label: "Unlock", what: "" });
  });
  it("one locked thing among several: unlocks", () => {
    expect(lockChoice(graph({ node: true }), [{ node: 4 }, { node: 3 }, { object: 1 }])).toEqual({ locked: true, label: "Unlock", what: "3 items" });
    expect(lockChoice(graph({ node: true }), [{ node: 4 }])).toMatchObject({ locked: false, what: "" });
  });
  it("nothing that can be locked: no command", () => {
    expect(lockChoice(graph({}), [])).toBeNull();
    expect(lockChoice(null, [{ node: 3 }])).toBeNull();
  });
});
