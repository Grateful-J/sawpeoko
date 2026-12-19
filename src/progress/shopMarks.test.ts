// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import worker from "../../shop-sync/worker";
import { blank, confirmSheet, endpoint, heads, identity, readBook, receive, tick, value } from "./shopMarks";
import { markBad, markCut, type CutLog } from "./record";

const now = new Date(0);
const log: CutLog = {
  v: 1, id: "test", rev: 1, at: now.toISOString(), top: 1, first: [],
  sheets: [{ no: 1, kind: "sheet", size: [1800, 120000, 120000], material: null, stock: "Test sheet",
    parts: ["a", "b"].map(tag => ({ id: "1:" + tag, tag, name: "Shelf", material: null, cab: "A1", at: [1, 2, 3, 4], shape: { s: [1800, 100, 200] } })) }],
};
const job = "a".repeat(64), key = "b".repeat(64) + ".0";
const send = (b: ReturnType<typeof blank>, i: number) => ({ job, cursor: i, marks: b.pending });

describe("shop marks", () => {
  it("isolates plans, stock, batches and physical copies, including after reopen", async () => {
    const id = (l: CutLog) => identity(l).then(x => x.keys.get(1));
    const original = await id(log);
    expect(await id(markCut(log, 1, true, now))).toEqual(original);
    expect(await id({ ...log, id: "other" })).not.toEqual(original);
    for (const patch of [{ batch: crypto.randomUUID() }, { stock: "Other" }, { parts: [...log.sheets[0].parts].reverse() }]) {
      expect(await id({ ...log, sheets: [{ ...log.sheets[0], ...patch }] })).not.toEqual(original);
    }
  });
  it("records exactly one complete local sheet and the same failures as manual entry", () => {
    const s = log.sheets[0];
    const cut = confirmSheet(log, s, "gf", now);
    expect(cut).toEqual(markBad(markCut(log, 1, true, now), new Set(["1:b"]), true, now));
    for (const bad of ["g", "f-", "ggf", "g?"]) expect(() => confirmSheet(log, s, bad, now)).toThrow();
    expect(() => confirmSheet(log, { ...s }, "gf", now)).toThrow();
    expect(() => confirmSheet(cut, cut.sheets[0], "gf", now)).toThrow();
  });
  it("survives offline reload, reordered independent edits, retries and correction of a concurrent failure", () => {
    const here = tick(blank(job), key, "g");
    const other = tick(tick(blank(job), key, "f"), key + "1", "g");
    const a = receive(receive(readBook(job, JSON.stringify(here)), send(other, 2)), send(here, 3));
    const b = receive(receive(other, send(here, 1)), send(other, 3));
    for (const copy of [a,b]) {
      expect(copy.pending).toHaveLength(0);
      expect(value(heads(copy), key)).toBe("?");
      expect(value(heads(copy), key + "1")).toBe("g");
    }
    const fixed = tick(a, key, "f");
    expect(value(heads(receive(b, send(fixed, 4))), key)).toBe("f");
    expect(() => receive(a, send(fixed, 3))).toThrow();
    expect(() => receive(a, { ...send(fixed, 4), job: "other" })).toThrow();
    expect(() => receive(a, { ...send(fixed, 4), marks: [{ ...fixed.pending[0], value: "bad" }] })).toThrow();
    expect(() => readBook(job, "{")).toThrow();
    for (const url of ["http://example.org", "https://user@example.org", "https://example.org/part"]) expect(() => endpoint(url)).toThrow();
  });
  it("runs the actual Worker queries against SQLite with authentication, retries and an indexed cursor", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec(readFileSync("shop-sync/schema.sql", "utf8"));
    const origin = "https://example.org", secret = crypto.randomUUID();
    const env = {
      SHOP_KEY: secret, SHOP_ORIGINS: origin, DB: {
        prepare: (sql: string) => ({ bind: (...args: (string | number)[]) => () => ({ results: db.prepare(sql).all(...args) }) }),
        batch: async (stmts: (() => unknown)[]) => stmts.map(f => f()),
      },
    } as unknown as Parameters<typeof worker.fetch>[1];
    const data = send(tick(blank(job), key, "g"), 0);
    const post = (body = data, token: string = secret, from = origin) => worker.fetch(new Request("https://example.org/marks", {
      method: "POST", body: JSON.stringify(body), headers: { Origin: from, Authorization: "Bearer " + token, "Content-Type": "application/json", "Content-Length": String(JSON.stringify(body).length) },
    }), env);
    try {
      expect((await post(data, "wrong")).status).toBe(401);
      expect((await post(data, secret, "https://elsewhere.example")).status).toBe(403);
      expect((await post({ ...data, job: "" })).status).toBe(400);
      for (let i = 0; i < 2; i++) expect(await (await post()).json()).toEqual({ ...data, cursor: 1 });
      expect(await (await post({ ...data, cursor: 1 })).json()).toMatchObject({ marks: [] });
      expect(await (await post({ job: "c".repeat(64), cursor: 0, marks: [] })).json()).toMatchObject({ marks: [] });
    } finally { db.close(); }
  });
});

describe("shop marks over plain http", () => {
  // Worked out a second time without shopMarks.ts.
  const job = createHash("sha256").update(JSON.stringify(["unload-v1", log.id])).digest("hex");

  it("name the job as before", async () => {
    expect((await identity(log)).job).toBe(job);
  });

  it("name it the same where the browser has no Web Crypto", async () => {
    const before = await identity(log);
    vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto), randomUUID: () => "x" });
    try {
      expect(await identity(log)).toEqual(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
