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
