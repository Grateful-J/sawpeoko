import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFlags, flagged, needsLook, readFlags } from "./phoneFlags";

const code = "SHOP-" + "A".repeat(64);
const broken = { state: "Broken", note: "x", at: "2026-12-20T10:00:00.000Z" };

afterEach(() => vi.unstubAllGlobals());

describe("phone flags", () => {
  it("reads the server's reports into a map by label", () => {
    const flags = readFlags({ [code]: broken });
    expect(flags.size).toBe(1);
    expect(flags.get(code)).toEqual(broken);
  });

  it("refuses the whole list when one report is not one the server keeps", () => {
    const bad: unknown[] = [
      null,
      [],
      { nope: broken },
      { [code]: { ...broken, state: "Cut" } },
      { [code]: { ...broken, note: "x".repeat(201) } },
      { [code]: { state: "Broken", note: "x" } },
      { [code]: { ...broken, at: "soon" } },
      { [code]: null },
    ];
    for (const data of bad) expect(() => readFlags(data), JSON.stringify(data)).toThrow("reports");
  });

  it("treats only Broken and Needs re-pass as a piece someone has to look at", () => {
    expect(needsLook({ ...broken, state: "Broken" })).toBe(true);
    expect(needsLook({ ...broken, state: "Needs re-pass" })).toBe(true);
    expect(needsLook({ ...broken, state: "Complete" })).toBe(false);
    expect(needsLook({ ...broken, state: "Open" })).toBe(false);
    expect(needsLook(undefined)).toBe(false);
  });

  it("counts only the flagged labels in the list it is given", () => {
    const other = "SHOP-" + "B".repeat(64);
    const flags = readFlags({ [code]: broken, [other]: { ...broken, state: "Complete" } });
    expect(flagged(flags, [code, other])).toBe(1);
    expect(flagged(flags, [other])).toBe(0);
    expect(flagged(new Map(), [code])).toBe(0);
    expect(flagged(null, [code])).toBe(0);
    expect(flagged(readFlags({ [code]: broken }), [])).toBe(0);
  });

  it("asks the shop server for the job's reports", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ reports: { [code]: broken } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const flags = await fetchFlags("J");
    expect(flags?.size).toBe(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url).endsWith("api/bench")).toBe(true);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ job: "J", action: "refresh" });
  });

  it("returns null when the server keeps none, cannot be reached, or sends reports that do not check", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(await fetchFlags("J")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await fetchFlags("J")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ reports: { [code]: { ...broken, state: "Cut" } } }), { status: 200 })));
    expect(await fetchFlags("J")).toBeNull();
  });
});
