// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sha256Hex } from "../lib/sha256";
import { readShared, sharedList, writeShared } from "./sharedProjects";

const bytes = new Uint8Array(64);
const project = {
  name: "Kitchen",
  version: "61f23752-9981-43d8-82ac-3974f94e5bb2",
  rev: 2,
  hash: sha256Hex(bytes),
  saved: "2026-12-18T00:00:00.000Z",
  size: bytes.length,
};
const get = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("document", { baseURI: "https://shop.invalid/ingress/" });
  vi.stubGlobal("fetch", get);
});
afterEach(() => {
  get.mockReset();
  vi.unstubAllGlobals();
});

it.each([
  { version: [project.version] },
  { version: "-".repeat(36) },
  { hash: [project.hash] },
  { name: ".hidden" },
  { name: "Trailing " },
  { name: "B\u202e1" },
  { saved: "tomorrow" },
  { rev: 1.2 },
  { size: 64 * 1024 * 1024 },
])("rejects unusable list details with a recovery message %j", async (bad) => {
  get.mockResolvedValueOnce(Response.json([{ ...project, ...bad }]));
  await expect(sharedList()).rejects.toThrow("Refresh");
});

it("rejects ambiguous names and reused versions", async () => {
  for (const other of [
    { ...project, name: "kitchen", version: "2" + project.version.slice(1) },
    { ...project, name: "Bath" },
  ]) {
    get.mockResolvedValueOnce(Response.json([project, other]));
    await expect(sharedList()).rejects.toThrow("Refresh");
  }
});

it("suggests refreshing a stale open and preserving work on a stale save", async () => {
  get.mockResolvedValueOnce(new Response("Save As", { status: 409 }));
  await expect(readShared(project)).rejects.toThrow("Refresh");
  get.mockResolvedValueOnce(new Response("Save As", { status: 409 }));
  await expect(writeShared(project, bytes)).rejects.toThrow("Save As");
});

it("rejects incomplete or oversized data and an unchanged revision token", async () => {
  for (const body of [bytes.slice(1), new Uint8Array(65), bytes.slice().fill(1)]) {
    get.mockResolvedValueOnce(new Response(body, { headers: { "Content-Type": "application/octet-stream" } }));
    await expect(readShared(project)).rejects.toThrow("Refresh");
  }
  get.mockResolvedValueOnce(Response.json({ ...project, rev: 3 }));
  await expect(writeShared(project, bytes)).rejects.toThrow("verified");
});

it("opens the advertised copy and reports the server's verified save", async () => {
  get.mockResolvedValueOnce(Response.json([project]));
  const [selected] = await sharedList();
  get.mockResolvedValueOnce(new Response(bytes, { headers: { "Content-Type": "application/octet-stream" } }));
  expect(await readShared(selected)).toEqual({ name: "Kitchen.shz", bytes });
  const next = { ...project, rev: 3, version: "2" + project.version.slice(1) };
  get.mockResolvedValueOnce(Response.json(next));
  expect(await writeShared(selected, bytes)).toEqual(next);
  expect(String(get.mock.calls[2][0])).toContain("/ingress/api/projects?name=Kitchen&version=" + project.version);
});

const next = { ...project, rev: 3, version: "2" + project.version.slice(1) };
const archive = (data = bytes) => new Response(data, { headers: { "Content-Type": "application/octet-stream" } });

it.each([new TypeError("network disconnected"), new DOMException("slow", "TimeoutError")])(
  "checks the stored bytes after a missing save reply without sending a second PUT (%s)",
  async (problem) => {
    get
      .mockRejectedValueOnce(problem)
      .mockResolvedValueOnce(Response.json([next]))
      .mockResolvedValueOnce(archive());
    expect(await writeShared(project, bytes)).toEqual(next);
    expect(get.mock.calls.map(([, opts]) => opts?.method ?? "GET")).toEqual(["PUT", "GET", "GET"]);
    expect(String(get.mock.calls[2][0])).toContain("version=" + next.version);
  },
);

it.each([{ name: "Other" }, { rev: 4 }, { version: project.version }, { size: 65 }, { hash: "0".repeat(64) }])(
  "never attributes a different shared save to this device %j",
  async (other) => {
    get.mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(Response.json([{ ...next, ...other }]));
    await expect(writeShared(project, bytes)).rejects.toThrow("Save As");
    expect(get).toHaveBeenCalledTimes(2);
  },
);

it("keeps edits unsaved when the stored bytes are damaged or unavailable", async () => {
  for (const bad of [archive(bytes.slice().fill(3)), new Response(null, { status: 409 })]) {
    get
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(Response.json([next]))
      .mockResolvedValueOnce(bad);
    await expect(writeShared(project, bytes)).rejects.toThrow("Save As");
  }
});

it("recovers a first save if the connection dropped during the reply", async () => {
  const first = { ...next, rev: 1 };
  const body = new ReadableStream({ start: (c) => c.error(new TypeError("interrupted")) });
  get
    .mockResolvedValueOnce(new Response(body, { headers: { "Content-Type": "application/json" } }))
    .mockResolvedValueOnce(Response.json([first]))
    .mockResolvedValueOnce(archive());
  expect(await writeShared(first.name, bytes)).toEqual(first);
});

it("preserves explicit cancellation and sends no follow-up request", async () => {
  const caller = new AbortController();
  get.mockImplementationOnce(async (_, opts) => {
    caller.abort();
    opts?.signal?.throwIfAborted();
    throw new Error("missing signal");
  });
  await expect(writeShared(project, bytes, caller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(get).toHaveBeenCalledTimes(1);
});

it("places a deadline on list and upload even without an external signal", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  try {
    get.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json(next));
    await sharedList();
    await writeShared(project, bytes);
    expect(timeout.mock.calls).toEqual([[15000], [90000]]);
    for (const [, opts] of get.mock.calls) expect(opts?.signal).toBeInstanceOf(AbortSignal);
  } finally {
    timeout.mockRestore();
  }
});

it("bounds oversized error pages and gives an actionable connection error", async () => {
  get.mockResolvedValueOnce(new Response("a".repeat(10000), { status: 503 }));
  await expect(sharedList()).rejects.toThrow("Home Assistant");
});

it("never checks for a success when the server already refused the save", async () => {
  const body = new ReadableStream({ start: (c) => c.error(new TypeError("interrupted")) });
  get.mockResolvedValueOnce(new Response(body, { status: 409, headers: { "Content-Type": "text/plain" } }));
  await expect(writeShared(project, bytes)).rejects.toThrow("Save As");
  expect(get).toHaveBeenCalledTimes(1);
});

it("stops checking when the user cancels during verification", async () => {
  const caller = new AbortController();
  get
    .mockRejectedValueOnce(new TypeError("connection"))
    .mockResolvedValueOnce(Response.json([next]))
    .mockImplementationOnce(async () => {
      caller.abort();
      return archive();
    });
  await expect(writeShared(project, bytes, caller.signal)).rejects.toMatchObject({ name: "AbortError" });
});

it("keeps short plain errors without a content type and hides HTML", async () => {
  const encode = (text: string) => new Response(new TextEncoder().encode(text), { status: 503 });
  get.mockResolvedValueOnce(encode("Offline.")).mockResolvedValueOnce(encode("<html>sign in</html>"));
  await expect(sharedList()).rejects.toThrow("Offline.");
  await expect(sharedList()).rejects.toThrow("Home Assistant");
});
