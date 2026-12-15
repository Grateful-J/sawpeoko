import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OPTIONS, START_OPTIONS, clampThrough, readOptions } from "./options";
import { loadOptions, OPTIONS_KEY, saveOptions } from "./options-store";

describe("check options", () => {
  it("a person starts with tabs, 0.5 mm through, no chipping; a check nobody told anything assumes nothing about the hold", () => {
    expect(START_OPTIONS).toEqual({ hold: "tabs", through: 0.5, chips: false });
    expect(DEFAULT_OPTIONS).toEqual({ hold: "unsaid", through: 0.5, chips: false });
  });
  it("anything that is not an object is the start", () => {
    for (const v of [undefined, null, 5, "tabs", true]) expect(readOptions(v), String(v)).toEqual(START_OPTIONS);
  });
  it("a good value is kept, at the ends of the range too", () => {
    expect(readOptions({ hold: "skin", through: 1.2, chips: true })).toEqual({ hold: "skin", through: 1.2, chips: true });
    expect(readOptions({ through: 0.3 }).through).toBe(0.3);
    expect(readOptions({ through: 3 }).through).toBe(3);
    for (const hold of ["unsaid", "tabs", "skin", "other"]) expect(readOptions({ hold }).hold).toBe(hold);
  });
  it("a field out of range or of the wrong kind is the default's, field by field", () => {
    expect(readOptions({ hold: "glue", through: 0.29, chips: "yes" })).toEqual(START_OPTIONS);
    expect(readOptions({ hold: "tabs", through: 3.01, chips: true })).toEqual({ hold: "tabs", through: 0.5, chips: true });
    for (const through of [NaN, Infinity, -1, 0, "1", null]) expect(readOptions({ through }).through, String(through)).toBe(0.5);
  });
  it("partial input fills in the rest", () => {
    expect(readOptions({ chips: true })).toEqual({ hold: "tabs", through: 0.5, chips: true });
    expect(readOptions({ hold: "other" })).toEqual({ hold: "other", through: 0.5, chips: false });
  });
  it("clampThrough holds a number to 0.3 to 3", () => {
    expect([clampThrough(0), clampThrough(0.7), clampThrough(10)]).toEqual([0.3, 0.7, 3]);
  });
});

describe("check options kept on this device", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });
  it("nothing kept is tabs; what is saved comes back, every answer to the hold too", () => {
    expect(loadOptions()).toEqual(START_OPTIONS);
    for (const hold of ["unsaid", "tabs", "skin", "other"] as const) {
      saveOptions({ hold, through: 1, chips: true });
      expect(loadOptions()).toEqual({ hold, through: 1, chips: true });
    }
  });
  it("a \"Not said\" saved before tabs were the start is no answer: tabs, the other settings as they were", () => {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify({ hold: "unsaid", through: 0.8, chips: true }));
    expect(loadOptions()).toEqual({ hold: "tabs", through: 0.8, chips: true });
    // What a person did pick then is kept.
    for (const hold of ["skin", "other", "tabs"]) {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify({ hold, through: 0.8, chips: true }));
      expect(loadOptions()).toEqual({ hold, through: 0.8, chips: true });
    }
  });
  it("damaged storage is the start, and a bad field is only that field", () => {
    for (const bad of ["{not json", "null", "5"]) {
      localStorage.setItem(OPTIONS_KEY, bad);
      expect(loadOptions(), bad).toEqual(START_OPTIONS);
    }
    localStorage.setItem(OPTIONS_KEY, JSON.stringify({ hold: "skin", through: 99 }));
    expect(loadOptions()).toEqual({ hold: "skin", through: 0.5, chips: false });
  });
  it("blocked storage neither throws nor stops the defaults", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadOptions()).toEqual(START_OPTIONS);
    expect(() => saveOptions({ ...START_OPTIONS, chips: true })).not.toThrow();
  });
});
