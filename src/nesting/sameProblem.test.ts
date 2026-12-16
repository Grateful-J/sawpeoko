import { describe, expect, it } from "vitest";
import type { NestProblem } from "./cnc";
import { sameProblem, sheetsOf, spans } from "./sameProblem";

const p = (name: string, text: string, over: Partial<NestProblem> = {}): NestProblem => ({ kind: "sheetcheck", tag: "", name, text, ...over });

describe("problems said once", () => {
  it("seven sheets refused for one reason are one group; a sheet with another reason keeps its own", () => {
    const list = [3, 4, 5, 9, 11, 12, 20].map((n) => p(`Sheet ${n} of 26`, "the bit is too long"));
    const g = sameProblem([...list.slice(0, 2), p("Sheet 4 of 26", "the score is too deep"), ...list.slice(2)]);
    expect(g.map((x) => [x.text, x.items.length])).toEqual([["the bit is too long", 7], ["the score is too deep", 1]]);
    expect(sheetsOf(g[0].items)).toBe("Sheets 3 to 5, 9, 11, 12, 20 of 26");
    expect(sheetsOf(g[1].items)).toBeNull();
  });

  it("loses nothing: every problem's name is in exactly one group of its own text", () => {
    const list = [p("Side", "x", { tag: "1a" }), p("Side", "x", { tag: "1b" }), p("Side", "y", { tag: "1a" }), p("Side", "x", { tag: "1a", detail: "more" }), p("Side", "x", { tag: "1a", kind: "material" })];
    const g = sameProblem(list);
    expect(g).toHaveLength(4);
    for (const q of list) expect(g.filter((x) => x.kind === q.kind && x.text === q.text && x.detail === q.detail && x.items.some((i) => i.tag === q.tag && i.name === q.name))).toHaveLength(1);
  });

  it("the same sheet and words twice is one", () => {
    expect(sameProblem([p("Sheet 1 of 2", "x"), p("Sheet 1 of 2", "x")])[0].items).toHaveLength(1);
  });

  it("sheets and boards mixed, or another count, are named one by one", () => {
    expect(sheetsOf([{ tag: "", name: "Sheet 1 of 4" }, { tag: "", name: "Board 1 of 4" }])).toBeNull();
    expect(sheetsOf([{ tag: "", name: "Sheet 1 of 4" }, { tag: "", name: "Sheet 2 of 5" }])).toBeNull();
    expect(sheetsOf([{ tag: "1a", name: "Sheet 1 of 4" }, { tag: "", name: "Sheet 2 of 4" }])).toBeNull();
  });

  it("numbers run together from three on", () => {
    expect(spans([1, 2])).toBe("1, 2");
    expect(spans([3, 1, 2, 7, 5, 5])).toBe("1 to 3, 5, 7");
    expect(spans([])).toBe("");
  });
});
