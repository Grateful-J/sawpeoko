// A file's own plugin data names the plugins that made it: the ones installed here and off are said so (offPlugins.ts).
import { describe, expect, it } from "vitest";
import { keptIds, offPluginsOf, offPluginsText, onPluginsText, type Listed } from "./offPlugins";

const KITCHEN = "com.sawhorse3d.cabinet-generator";
const ROOMS = "com.sawhorse3d.room-layout";

const list: Listed[] = [
  { id: ROOMS, name: "Room layout", enabled: false },
  { id: KITCHEN, name: "Cabinet generator", enabled: false },
  { id: "x.other", name: "Other", enabled: false },
];

const data = JSON.stringify({
  version: 1,
  plugins: { [KITCHEN]: { cabinets: { n1: {} } }, [ROOMS]: { rooms: { g1: {} } }, "sawpeoko.nesting": { sheets: [1] } },
  cuts: {},
});

describe("offPluginsOf", () => {
  it("names the installed, off plugins the file kept data for, in the list's order", () => {
    expect(offPluginsOf(data, list)).toEqual([
      { id: ROOMS, name: "Room layout" },
      { id: KITCHEN, name: "Cabinet generator" },
    ]);
  });

  it("leaves out a plugin that is on", () => {
    const on = list.map((e) => (e.id === KITCHEN ? { ...e, enabled: true } : e));
    expect(offPluginsOf(data, on)).toEqual([{ id: ROOMS, name: "Room layout" }]);
  });

  it("does not count an empty store, or one whose records are all empty", () => {
    const empty = JSON.stringify({ version: 1, plugins: { [KITCHEN]: {}, [ROOMS]: { rooms: {}, walls: [] } } });
    expect(offPluginsOf(empty, list)).toEqual([]);
  });

  it("does not count what the app's own dialogs keep there: a plugin that never ran did not make the file", () => {
    // Project setup writes the project into both kitchen plugins' stores, and the wall survey into Room layout's (App.tsx).
    // Found by e2e/project-file.spec.ts: a file made with the Cabinet generator alone said Room layout had made parts of it.
    const settingsOnly = JSON.stringify({ version: 1, plugins: { [KITCHEN]: { cabinets: { n1: {} }, project: { v: 1 } }, [ROOMS]: { project: { v: 1, stocks: [1] }, wallSurvey: { walls: [1] } } } });
    expect(offPluginsOf(settingsOnly, list)).toEqual([{ id: KITCHEN, name: "Cabinet generator" }]);
    expect(offPluginsOf(settingsOnly, list.map((e) => (e.id === KITCHEN ? { ...e, enabled: true } : e)))).toEqual([]);
  });

  it("gives nothing, and does not throw, for text that is not that kind of file", () => {
    const bad: (string | null | undefined)[] = [null, undefined, "", "not json", "[]", "null", '{"plugins":[]}', '{"plugins":null}', `{"plugins":{"${KITCHEN}":"text"}}`];
    for (const text of bad) expect(offPluginsOf(text, list)).toEqual([]);
  });

  it("cannot name a plugin through the prototype", () => {
    for (const id of ["toString", "__proto__"]) {
      expect(offPluginsOf('{"plugins":{}}', [{ id, name: "Proto", enabled: false }])).toEqual([]);
    }
  });

  it("does not throw for a file that names __proto__ as a store", () => {
    const hostile = offPluginsOf('{"plugins":{"__proto__":{"a":1}}}', [{ id: "__proto__", name: "Proto", enabled: false }]);
    expect(Array.isArray(hostile)).toBe(true);
  });

  it("takes the name from what is installed, never from the file", () => {
    const evil = JSON.stringify({ plugins: { [KITCHEN]: { name: "Evil", cabinets: { n1: { name: "Evil" } } } } });
    expect(offPluginsOf(evil, list)).toEqual([{ id: KITCHEN, name: "Cabinet generator" }]);
  });
});

describe("keptIds", () => {
  it("lists what the file kept a record or a list for, whether or not it is a plugin here", () => {
    const text = JSON.stringify({ version: 1, plugins: { [KITCHEN]: { cabinets: { n1: {} } }, [ROOMS]: {}, "sawpeoko.nesting": { sheets: [1] }, flags: { on: true, n: 3 }, text: "x", list: [1] } });
    expect(keptIds(text)).toEqual([KITCHEN, "sawpeoko.nesting"]);
  });
  it("gives nothing, and does not throw, for text that is not that kind of file", () => {
    for (const bad of [null, undefined, "", "not json", "[]", "null", "7", '{"plugins":[]}', '{"plugins":null}', '{"plugins":"x"}']) expect(keptIds(bad as string | null | undefined), String(bad)).toEqual([]);
  });
});

describe("offPluginsText", () => {
  it("says one plugin is off", () => {
    expect(offPluginsText([{ name: "Cabinet generator" }])).toBe("Cabinet generator made parts of this file and is off. Turn it on to change what it made.");
  });

  it("says two are off", () => {
    expect(offPluginsText([{ name: "Room layout" }, { name: "Cabinet generator" }])).toBe(
      "Room layout and Cabinet generator made parts of this file and are off. Turn them on to change what they made.",
    );
  });

  it("joins three names with commas and 'and'", () => {
    expect(offPluginsText([{ name: "A" }, { name: "B" }, { name: "C" }])).toBe("A, B and C made parts of this file and are off. Turn them on to change what they made.");
  });
});

describe("onPluginsText", () => {
  it("says who is on now", () => {
    expect(onPluginsText([{ name: "Cabinet generator" }])).toBe("Cabinet generator is on.");
    expect(onPluginsText([{ name: "Cabinet generator" }, { name: "Room layout" }])).toBe("Cabinet generator and Room layout are on.");
  });
});
