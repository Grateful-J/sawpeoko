// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileFor, onlyFrom, settings, shopHandler, start } from "./server.mjs";

let dir: string, root: string;
const servers: Server[] = [];
const big = "console.log('kernel');\n".repeat(200);

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "shop-server-"));
  root = join(dir, "www");
  mkdirSync(join(root, "assets"), { recursive: true });
  mkdirSync(join(root, "empty"));
  mkdirSync(join(dir, "outside"));
  writeFileSync(join(root, "index.html"), "<!doctype html><title>Sawpeoko</title>");
  writeFileSync(join(root, "assets", "index-abc123.js"), big);
  writeFileSync(join(root, "assets", "kernel-def456.wasm"), Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]));
  writeFileSync(join(root, "assets", "odd.bin"), "odd");
  writeFileSync(join(root, ".env"), "SECRET=1");
  writeFileSync(join(dir, "outside", "secret.txt"), "SECRET=2");
});

afterAll(() => {
  for (const s of servers) s.close();
  rmSync(dir, { recursive: true, force: true });
});

async function serve(handler: Parameters<typeof createServer>[1]) {
  const s = createServer(handler);
  servers.push(s);
  await new Promise<void>((done) => s.listen(0, "127.0.0.1", done));
  return (s.address() as AddressInfo).port;
}

/** A raw request: the path goes out exactly as written, as an attacker would send it. */
function get(port: number, path: string, o: { method?: string; headers?: Record<string, string> } = {}) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }>((done, fail) => {
    const r = request({ host: "127.0.0.1", port, path, method: o.method ?? "GET", headers: o.headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    r.on("error", fail);
    r.end();
  });
}

describe("shop server", () => {
  it("serves the app, its kernel and its scripts with the right types", async () => {
    const port = await serve(shopHandler(root));
    const page = await get(port, "/");
    expect(page.status).toBe(200);
    expect(page.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(page.headers["cache-control"]).toBe("no-cache");
    expect(page.body.toString()).toContain("Sawpeoko");
    expect((await get(port, "/index.html?x=1")).status).toBe(200);
    const wasm = await get(port, "/assets/kernel-def456.wasm");
    expect(wasm.headers["content-type"]).toBe("application/wasm");
    expect(wasm.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect((await get(port, "/assets/odd.bin")).headers["content-type"]).toBe("application/octet-stream");
    expect(page.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("gzips text for a browser that asks, and sends it plain to one that does not", async () => {
    const port = await serve(shopHandler(root));
    const zipped = await get(port, "/assets/index-abc123.js", { headers: { "accept-encoding": "gzip, deflate, br" } });
    expect(zipped.headers["content-encoding"]).toBe("gzip");
    expect(zipped.headers.vary).toBe("Accept-Encoding");
    expect(gunzipSync(zipped.body).toString()).toBe(big);
    expect(Number(zipped.headers["content-length"])).toBe(zipped.body.length);
    const again = await get(port, "/assets/index-abc123.js", { headers: { "accept-encoding": "gzip" } });
    expect(again.body.equals(zipped.body)).toBe(true);
    const plain = await get(port, "/assets/index-abc123.js");
    expect(plain.headers["content-encoding"]).toBeUndefined();
    expect(plain.body.toString()).toBe(big);
  });

  it("answers a repeat visit with 304, and HEAD with no body", async () => {
    const port = await serve(shopHandler(root));
    const first = await get(port, "/");
    const etag = String(first.headers.etag);
    expect((await get(port, "/", { headers: { "if-none-match": etag } })).status).toBe(304);
    const head = await get(port, "/assets/index-abc123.js", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.body.length).toBe(0);
    expect(Number(head.headers["content-length"])).toBe(big.length);
  });

  it("revalidates the sidebar after a same-size upgrade with identical ZIP timestamps", async () => {
    async function release(name:string) {
      const folder=join(dir,name);
      mkdirSync(folder);
      const index=join(folder,"index.html");
      writeFileSync(index, '<script src="./assets/'+name+'.js"></script>');
      utimesSync(index,946684800,946684800);
      return serve(shopHandler(folder));
    }
    const first=await get(await release("old"),"/");
    const current=await release("new");
    const next=await get(current,"/",{headers:{"if-none-match":String(first.headers.etag)}});
    expect(next.status).toBe(200);
    expect(next.body.toString()).toContain("new.js");
    expect((await get(current,"/",{headers:{"if-none-match":String(next.headers.etag)}})).status).toBe(304);
  });

  it("only reads", async () => {
    const port = await serve(shopHandler(root));
    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      const r = await get(port, "/index.html", { method });
      expect(r.status).toBe(405);
      expect(r.headers.allow).toBe("GET, HEAD");
    }
  });

  it("never serves a file outside the app or a hidden one", async () => {
    const port = await serve(shopHandler(root));
    const tries = [
      "/../outside/secret.txt", "/%2e%2e/outside/secret.txt", "/assets/..%2f..%2foutside%2fsecret.txt",
      "/%2e%2e%5coutside%5csecret.txt", "/..\\outside\\secret.txt", "/.env", "/%2eenv", "/assets/%00",
      "/%E0%A4%A", "//../outside/secret.txt", "/empty", "/missing.js", "/assets/",
    ];
    for (const path of tries) {
      const r = await get(port, path);
      expect([path, r.status]).toEqual([path, 404]);
      expect(r.body.toString()).not.toContain("SECRET");
    }
  });

  it("names files only inside the app", () => {
    expect(fileFor(root, "/assets/index-abc123.js")).toBe(join(root, "assets", "index-abc123.js"));
    expect(fileFor(root, "/")).toBe(root);
    for (const p of ["/../x", "/a/../../x", "/.git/config", "/a%5cb", "relative", "/%zz"]) expect([p, fileFor(root, p)]).toEqual([p, null]);
  });

  it("lets only Home Assistant through the sidebar port", async () => {
    const refused = await get(await serve(onlyFrom(["172.30.32.2"], shopHandler(root))), "/");
    expect(refused.status).toBe(403);
    expect(refused.body.toString()).not.toContain("Sawpeoko");
    expect((await get(await serve(onlyFrom(["127.0.0.1"], shopHandler(root))), "/")).status).toBe(200);
  });
});

describe("shop server settings", () => {
  it("defaults to 8080 for the network and 8099 for Home Assistant, from the Supervisor only", () => {
    const s = settings({ SAWPEOKO_ROOT: root });
    expect(s).toMatchObject({ root, lan: 8080, ingress: 8099, from: ["172.30.32.2"] });
    expect(s.data).toMatch(/data$/);
    expect(settings({ SAWPEOKO_ROOT: root, SAWPEOKO_INGRESS_PORT: "0", SAWPEOKO_INGRESS_FROM: "" }).ingress).toBe(0);
  });

  it("refuses settings that cannot work, with one line each", () => {
    for (const env of [
      { SAWPEOKO_PORT: "http" }, { SAWPEOKO_PORT: "70000" }, { SAWPEOKO_PORT: "-1" }, { SAWPEOKO_PORT: "80.5" },
      { SAWPEOKO_PORT: "0", SAWPEOKO_INGRESS_PORT: "0" }, { SAWPEOKO_PORT: "8099" }, { SAWPEOKO_INGRESS_FROM: " , " },
    ]) expect(() => settings({ SAWPEOKO_ROOT: root, ...env })).toThrow(/^SAWPEOKO_/);
  });

  it("will not start without a built app", async () => {
    await expect(start({ root: join(dir, "outside"), lan: 0, ingress: 0, from: [], data: join(dir, "data") })).rejects.toThrow("No built app");
  });

  it("starts both ports and serves the app on each", async () => {
    const pick = async () => {
      const s = createServer().listen(0);
      await new Promise((d) => s.once("listening", d));
      const p = (s.address() as AddressInfo).port;
      await new Promise((d) => s.close(d));
      return p;
    };
    const [a, b] = [await pick(), await pick()];
    const started = await start({ root, lan: a, ingress: b, from: ["127.0.0.1"], data: join(dir, "data") });
    servers.push(...started);
    expect((await get(a, "/")).status).toBe(200);
    expect((await get(b, "/")).status).toBe(200);
  });
});
