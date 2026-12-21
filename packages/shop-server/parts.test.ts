// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cardHtml, MOST_JOBS, MOST_PARTS, partsStore, sendable, StoreUnavailable } from "./parts.mjs";
import { homeAssistantSettings, phoneAccess, settings, shopHandler } from "./server.mjs";
import { defaults } from "../../plugins/cabinet-generator/cabinet.js";
import { packVoid, planMakeVoid } from "../../plugins/cabinet-generator/voidkeep.js";
import { askOf, bay, blind, project } from "../../src/plugins/void.testkit";
import type { Placement } from "../../src/kernel/types";
import type { PacketNode } from "../../src/review/packet";
import { phoneBook } from "../../src/plans/phoneBook";
import { lKitchen, nestingOf, piece, placement } from "../../src/plans/sample.testkit";
import { voidFacts } from "../../src/plans/voids";

let dir: string, root: string;
vi.mock("node:fs/promises", { spy: true });
const servers: Server[] = [];
const code = (n: number) => "SHOP-" + n.toString(16).toUpperCase().padStart(64, "0");
const part = (n: number, extra: Record<string, unknown> = {}) => ({ scan: code(n), role: "I1-LS", name: "Left side", cab: "I1 · Single", rack: "A3", ...extra });
const job = (parts: unknown[], more: Record<string, unknown> = {}) => ({ v: 1, job: "Kitchen", phone: "http://homeassistant.local:8765", parts, ...more });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "shop-parts-"));
  root = join(dir, "www");
  mkdirSync(root);
  writeFileSync(join(root, "index.html"), "<!doctype html><title>Sawpeoko</title>");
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
function call(port: number, method: string, path: string, body?: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, string | string[] | undefined>; text: string }>((done, fail) => {
    const r = request({ host: "127.0.0.1", port, path, method, headers: body === undefined ? headers : { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)), ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    r.on("error", fail);
    r.end(body);
  });
}
function ports(data: string) {
  const parts = partsStore(data);
  return Promise.all([serve(shopHandler(root, { parts })), serve(shopHandler(root, { parts, send: true }))]);
}

describe("part cards", () => {
  it("are sent from the sidebar's port and read on the network's", async () => {
    const [lan, sidebar] = await ports(join(dir, "a"));
    expect(JSON.parse((await call(lan, "GET", "/api/shop")).text)).toEqual({ send: false, phone: null, parts: 0 });
    expect(JSON.parse((await call(sidebar, "GET", "/api/shop")).text)).toEqual({ send: true, phone: null, parts: 0 });
    const refused = await call(lan, "PUT", "/api/parts", JSON.stringify(job([part(1)])));
    expect([refused.status, refused.text.trim()]).toEqual([403, "Send from Sawpeoko in Home Assistant's sidebar."]);
    expect((await call(lan, "GET", "/P/" + code(1))).status).toBe(404);
    const sent = await call(sidebar, "PUT", "/api/parts", JSON.stringify(job([part(1), part(2, { name: "Right side", rack: undefined })])));
    expect([sent.status, JSON.parse(sent.text)]).toEqual([200, { parts: 2 }]);
    expect(JSON.parse((await call(lan, "GET", "/api/shop")).text)).toEqual({ send: false, phone: "http://homeassistant.local:8765", parts: 2 });
    const card = await call(lan, "GET", "/P/" + code(1));
    expect(card.status).toBe(200);
    expect(card.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(card.text).toContain("Rack A3");
    expect(card.text).toContain("I1-LS");
    expect(card.text).toContain("I1 · Single");
    // A phone camera may hand the link over in lower case.
    expect((await call(lan, "GET", "/p/" + code(1).toLowerCase())).status).toBe(200);
    expect((await call(lan, "GET", "/P/" + code(2))).text).toContain("No rack saved");
    const missing = await call(lan, "GET", "/P/" + code(3));
    expect([missing.status, missing.text.includes("Test or refresh")]).toEqual([404, true]);
    for (const path of ["/P/", "/P", "/P/SHOP-12", "/P/%3Cscript%3E"]) expect((await call(lan, "GET", path)).status).toBe(404);
    expect((await call(lan, "POST", "/P/" + code(1))).status).toBe(405);
  });

  it("never runs what a part is named", async () => {
    const [lan, sidebar] = await ports(join(dir, "b"));
    const name = `<script>alert(1)</script>"'&`;
    await call(sidebar, "PUT", "/api/parts", JSON.stringify(job([part(7, { name, rack: "<img src=x onerror=alert(1)>" })])));
    const card = (await call(lan, "GET", "/P/" + code(7))).text;
    expect(card).not.toContain("<script>alert");
    expect(card).not.toContain("<img");
    expect(card).toContain("&#60;script&#62;alert(1)&#60;/script&#62;&#34;&#39;&#38;");
  });

  it("refuses a send that cannot be kept, with one line saying what to change", async () => {
    const [, sidebar] = await ports(join(dir, "c"));
    const cases: [unknown, RegExp][] = [
      [job([]), /no parts/],
      [job([part(1)], { v: 2 }), /needs an update/],
      [job([part(1)], { job: "" }), /no name/],
      [job([part(1)], { phone: "http://homeassistant.local:8765/path" }), /http:\/\/name:port/],
      [job([part(1)], { phone: "ftp://box" }), /http:\/\/name:port/],
      [job([part(1)], { phone: "http://ho_me:8765" }), /http:\/\/name:port/],
      [job([{ ...part(1), scan: "SHOP-abc" }]), /Save labels and sheet order/],
      [job([part(1), part(1)]), /Two parts/],
      [job([{ ...part(1), name: "" }]), /no name/],
      [job([{ ...part(1), role: undefined }]), /no role/],
      [job([{ ...part(1), cab: "x".repeat(201) }]), /cab/],
      [job([{ ...part(1), face: "a\nb" }]), /face/],
      [job([{ ...part(1), band: 4 }]), /band/],
      [job([{ ...part(1), map: { w: 1, h: 1, x: -1, y: 0, pw: 1, ph: 1 } }]), /place on the sheet/],
      [job([{ ...part(1), map: { w: 0, h: 1, x: 0, y: 0, pw: 1, ph: 1 } }]), /place on the sheet/],
      [job(Array.from({ length: MOST_PARTS + 1 }, (_, i) => part(i))), /one batch at a time/],
      [[], /Send a job/],
    ];
    for (const [input, line] of cases) {
      const r = await call(sidebar, "PUT", "/api/parts", JSON.stringify(input));
      expect([r.status, r.text], JSON.stringify(input).slice(0, 80)).toEqual([r.status === 413 ? 413 : 400, expect.stringMatching(line)]);
    }
    expect((await call(sidebar, "PUT", "/api/parts", "{nope")).status).toBe(400);
    expect((await call(sidebar, "PUT", "/api/parts", JSON.stringify(job([part(1)])), { "content-type": "text/plain" })).status).toBe(415);
    expect((await call(sidebar, "GET", "/api/parts")).status).toBe(405);
    expect(JSON.parse((await call(sidebar, "GET", "/api/shop")).text).parts).toBe(0);
  });

  it("tells an unpaired phone on the shop network where the code comes from, and nothing else", async () => {
    const store = partsStore(join(dir, "how-to-pair"));
    await store.send(job([part(1, { state: "Planned" })]));
    const p = (await store.find(code(1)))!;
    expect(cardHtml(p)).not.toContain("Report this piece");
    expect(cardHtml(p, "", "", true)).toContain("Report this piece");
    expect(cardHtml(p, "edit", "", true)).not.toContain("Report this piece");
  });

  it("keeps only the fields it knows", () => {
    const s = sendable(job([{ ...part(1), extra: "<b>", map: { w: 2, h: 1, x: 0, y: 0, pw: 1, ph: 1, z: 9 } }]));
    expect(s.parts[0]).toEqual({ ...part(1), map: { w: 2, h: 1, x: 0, y: 0, pw: 1, ph: 1 } });
  });

  it("are kept on disk, a job's new send replaces its old one, and the oldest jobs go first", async () => {
    const data = join(dir, "d");
    const store = partsStore(data);
    await store.send(job([part(1), part(2)]), new Date(1000));
    await store.send(job([part(3)]), new Date(2000));
    await store.send(job([part(4)], { job: "Bath" }), new Date(3000));
    const again = partsStore(data);
    expect(await again.find(code(1))).toBeNull();
    expect(await again.find(code(3))).toMatchObject({ role: "I1-LS", sent: new Date(2000).toISOString() });
    expect((await again.shop()).parts).toBe(2);
    for (let i = 0; i < MOST_JOBS + 2; i++) await again.send(job([part(100 + i)], { job: "J" + i }), new Date(10_000 + i));
    const kept = JSON.parse(readFileSync(join(data, "parts.json"), "utf8"));
    expect(Object.keys(kept.jobs)).toHaveLength(MOST_JOBS);
    expect(kept.jobs.Kitchen).toBeUndefined();
    expect(await again.find(code(100 + MOST_JOBS + 1))).not.toBeNull();
  });

  it("refuses a send too big to keep before it removes a guest card, and removes the old cards when it is kept", async () => {
    const data = join(dir, "order");
    const removed: string[] = [];
    const cards = { async write() {}, async remove(scan: string) { removed.push(scan); } };
    // Room for one small job, not for forty parts.
    const store = partsStore(data, cards, 4000);
    const panel = "/abc_sawpeoko";
    await store.send(job([part(1)]), new Date(1000), panel);
    await expect(store.send(job(Array.from({ length: 40 }, (_, i) => part(10 + i))), new Date(2000), panel)).rejects.toThrow(/card store is full/);
    expect(removed).toEqual([]);
    expect(await store.find(code(1))).not.toBeNull();
    expect(readFileSync(join(data, "parts.json"), "utf8")).toContain(code(1));
    await store.send(job([part(2)]), new Date(3000), panel);
    expect(removed).toEqual([code(1)]);
    expect(await store.find(code(1))).toBeNull();
    expect(await store.find(code(2))).not.toBeNull();
  });

  it("sends wait their turn, so none is lost", async () => {
    const store = partsStore(join(dir, "e"));
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.send(job([part(i)], { job: "J" + i }))));
    expect((await partsStore(join(dir, "e")).shop()).parts).toBe(20);
  });

  it("shares the first read across lookups and sends", async () => {
    const data = join(dir, "cold");
    await partsStore(data).send(job([part(1)]));
    const store = partsStore(data);
    vi.mocked(readFile).mockClear();
    await Promise.all([store.shop(), store.find(code(1)), store.send(job([part(2)], { job: "Bath" }))]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect((await store.shop()).parts).toBe(2);
    expect((await partsStore(data).shop()).parts).toBe(2);
  });

  it("preserves unreadable and unsupported stores and refuses further writes", async () => {
    const data = join(dir, "f");
    mkdirSync(data);
    const path = join(data, "parts.json");
    for (const raw of ["{broken", '{"v":2,"jobs":{}}', '{"v":1,"jobs":[]}', JSON.stringify({
      v: 1, phone: "http://shop", jobs: { Kitchen: { sent: "unknown", parts: [part(1)] } },
    })]) {
      writeFileSync(path, raw);
      const [lan, sidebar] = await ports(data);
      expect((await call(lan, "GET", "/P/" + code(1))).status).toBe(503);
      expect((await call(sidebar, "PUT", "/api/parts", JSON.stringify(job([part(2)])))).status).toBe(503);
      expect(readFileSync(path, "utf8")).toBe(raw);
    }
  });

  it("refuses to put another job on a printed label, even on concurrent sends", async () => {
    const data = join(dir, "conflict");
    const store = partsStore(data);
    await store.send(job([part(1)]));
    const other = job([part(1, { rack: "B" })], { job: "Bath" });
    await expect(store.send(other)).rejects.toThrow(/another job/);
    expect((await partsStore(data).find(code(1)))?.rack).toBe("A3");
    const results = await Promise.allSettled(["A", "B"].map(j => store.send(job([part(2)], { job: j }))));
    expect(results.map(r => r.status)).toEqual(["fulfilled", "rejected"]);
  });

  it("hides ambiguous old cards while keeping unrelated labels available", async () => {
    const data = join(dir, "legacy");
    mkdirSync(data);
    const sent = new Date(1000).toISOString();
    writeFileSync(join(data, "parts.json"), JSON.stringify({
      v: 1, phone: "http://shop", jobs: {
        Kitchen: { sent, parts: [part(1), part(2)] }, Bath: { sent, parts: [part(1, { rack: "B" })] },
      },
    }));
    const store = partsStore(data);
    expect(await store.find(code(1))).toBeNull();
    expect((await store.find(code(2)))?.rack).toBe("A3");
    await store.send(job([part(2)]));
    expect((await store.find(code(1)))?.rack).toBe("B");
  });
});

const book = () => ({
  cabinets: [
    { cab: "I1 · Single", steps: [
      { title: "Fix the back", text: "Nail the back on.", tags: ["1a"] },
      { title: "Set the shelf", text: "Slide the shelf in.", tags: ["2a", "2b"] },
      { title: "Check square", text: "Measure both diagonals.", tags: [] },
    ], guides: ["runners"] },
    { cab: "I2 · Double", steps: [{ title: "Hang it", text: "Hang on the wall rail.", tags: ["9"] }], guides: ["runners"] },
  ],
  guides: [{ id: "runners", title: "Drawer runners", what: "Side-mount runners.", tools: ["Drill"], screws: ["#8 x 3/4 in"], steps: ["Mark the height."], right: ["Drawer front is off."], source: "Maker's guide, page 4" }],
});
const refusal = (b: unknown) => () => sendable(job([part(1)], { book: b }));

describe("assembly books", () => {
  it("keeps a valid book exactly and drops unknown keys at every level", () => {
    expect(sendable(job([part(1)], { book: book() })).book).toEqual(book());
    const dirty = book() as Record<string, unknown>;
    dirty.extra = 1;
    (dirty.cabinets as Record<string, unknown>[])[0].extra = 1;
    ((dirty.cabinets as { steps: Record<string, unknown>[] }[])[0].steps)[0].extra = 1;
    (dirty.guides as Record<string, unknown>[])[0].extra = 1;
    expect(sendable(job([part(1)], { book: dirty })).book).toEqual(book());
  });

  it("keeps a part's tag", () => {
    expect(sendable(job([part(1, { tag: "2b" })])).parts[0].tag).toBe("2b");
  });

  it("refuses a book that cannot be shown, with one line saying what to change", () => {
    const withCab = (f: (b: ReturnType<typeof book>) => void) => { const b = book(); f(b); return b; };
    expect(refusal([])).toThrow(/not a book of steps/);
    expect(refusal({ guides: [] })).toThrow(/not a book of steps/);
    expect(refusal({ cabinets: Array.from({ length: 501 }, () => book().cabinets[0]), guides: [] })).toThrow(/Too many cabinets in the assembly \(500 at most\)/);
    expect(refusal(withCab(b => { b.cabinets[0].cab = "I1\n·"; })), "newline").toThrow(/cabinet name/);
    expect(refusal(withCab(b => { b.cabinets[0].steps[0].text = "x".repeat(1201); })), "long text").toThrow(/step's text/);
    expect(refusal(withCab(b => { b.cabinets[0].steps[1].tags = ["1a b"]; })), "space tag").toThrow(/step's label is not a label/);
    expect(refusal(withCab(b => { b.cabinets[0].steps[1].tags = ["<x>"]; })), "markup tag").toThrow(/step's label is not a label/);
    expect(refusal(withCab(b => { b.guides[0].id = "Runners"; })), "capital id").toThrow(/id is not a short lower-case word/);
    expect(refusal(withCab(b => { b.guides.push({ ...b.guides[0] }); })), "same id").toThrow(/Two hardware guides have the id runners/);
    expect(refusal(withCab(b => { b.cabinets[0].guides = ["pins"]; })), "unsent guide").toThrow(/names a hardware guide that was not sent/);
    expect(refusal(withCab(b => { b.guides[0].tools = [5] as unknown as string[]; })), "number line").toThrow(/line in a hardware guide's tools/);
  });

  it("accepts the cabinets cut to a space, their pieces nested, with their steps and pictures", () => {
    // Two fillers as the sheets' fixture has them (voids.test.ts), each part's copies on one sheet, owned by their filler.
    const AT = { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] as [number, number, number] };
    const base = lKitchen();
    const nodes: PacketNode[] = [...base.nodes];
    const voidStore: Record<string, unknown> = {};
    [bay, blind].forEach((s, i) => {
      const p = planMakeVoid(askOf(s, {}), { draft: defaults(false), project: project(), metric: false, others: [], fillers: [], taken: new Set() });
      const id = 500 + i * 50;
      const names = p.parts.flatMap((x) => x.copies.map((c) => c.name ?? x.name));
      const node = (n: number, name: string, parent: number | null): PacketNode => ({ id: n, kind: "instance", name, label: name, definition: n, parent, tag: null, visible: true, xform: AT });
      nodes.push(node(id, `Void filler ${i + 1}`, null), ...names.map((n, k) => node(id + 1 + k, n, id)));
      voidStore[`n${id}`] = { ...packVoid(p.ask, p.from, false), frame: p.frame, p: id + 1, n: names.length };
    });
    const input = { ...base, nodes, voidStore };
    const objects: { id: number; parent: number | null }[] = [];
    const sheet: Placement[] = [];
    let id = 10000;
    let row = 0;
    for (const v of voidFacts(input)) for (const part of v.parts) {
      row++;
      part.copies.forEach((_, j) => {
        objects.push({ id, parent: v.id });
        sheet.push(placement(`${row}${String.fromCharCode(97 + j)}`, part.name, id, part.blank as [number, number, number], { row: row - 1, copy: j + 1 }));
        id++;
      });
    }
    const { book } = phoneBook({ ...input, objects, nesting: nestingOf([piece(1, "sheet", sheet)]) });
    expect(book.cabinets.map((c) => c.cab)).toEqual(["Void filler 1", "Void filler 2"]);
    expect(book.cabinets.every((c) => c.places && c.places.length > 0 && c.whole !== undefined)).toBe(true);
    expect(sendable(job([part(1)], { book })).book).toEqual(book);
  });

  it("sends without a book work, and the card has no assembly", async () => {
    const store = partsStore(join(dir, "no-book"));
    await store.send(job([part(1)]));
    const html = cardHtml((await store.find(code(1)))!);
    expect(html).toContain("No steps sent for this piece");
    expect(html).not.toContain('id="assembly"');
  });

  it("shows the cabinet's steps, marks the step that uses the part, and the guides", async () => {
    const store = partsStore(join(dir, "card-2b"));
    await store.send(job([part(1, { tag: "2b" })], { book: book() }));
    const html = cardHtml((await store.find(code(1)))!);
    expect(html).toContain("All 3 steps · I1 · Single");
    expect(html).toContain('<figure id="step-2">');
    expect(html).toContain('<figure class="this">');
    expect(html.match(/class="this"/g)).toHaveLength(1);
    expect(html).toContain("Step 2 of 3");
    expect(html).toContain("<summary>Drawer runners</summary>");
    // An older send has no pictures: its steps are the words they were.
    expect(html).toContain("<b>Set the shelf</b><p>Slide the shelf in.</p>");
    expect(html).not.toContain('class="pic"');
  });

  it("keeps an old label readable without showing a clipped rectangle", async () => {
    const store = partsStore(join(dir, "map"));
    for (const x of [40, 81]) {
      await store.send(job([part(1,{map: {w:100,h:100,x,y:0,pw:20,ph:50}})]));
      const html = cardHtml((await store.find(code(1)))!);
      expect(html.includes("<svg")).toBe(x === 40);
      expect(html.includes("Check placement on the saved sheet")).toBe(x === 81);
      expect(html).toContain("Rack A3");
    }
  });

  it("leads with the send time and a hold on changed pieces, without a map or stale steps", async () => {
    const store = partsStore(join(dir, "hold"));
    const map = {w:100,h:100,x:0,y:0,pw:20,ph:50};
    for(const state of ["Failed", "Check piece", "Do not cut", "Reassigned", "Unknown status"]) {
      await store.send(job([part(1,{tag:"2b",state,map})], {book:book()}),new Date("2026-12-19T07:10:00Z"));
      const html = cardHtml((await store.find(code(1)))!);
      expect(html).toContain("Set this piece aside");
      expect(html.indexOf("Set this piece aside")).toBeLessThan(html.indexOf("Rack A3"));
      expect(html.indexOf("2026-12-19 07:10 UTC")).toBeGreaterThan(0);
      expect(html.indexOf("2026-12-19 07:10 UTC")).toBeLessThan(html.indexOf("Rack A3"));
      expect(html).not.toContain("<svg");
      expect(html).not.toContain("Set the shelf");
      expect(html).not.toContain('id="hardware"');
    }
  });

  it("shows each matching step side by side and keeps hardware reachable without scripts", async () => {
    const store = partsStore(join(dir, "steps"));
    const b = book();
    b.cabinets[0].steps[2].tags.push("2b");
    await store.send(job([part(1,{tag:"2b", state:"Planned"})], {book:b}));
    const html = cardHtml((await store.find(code(1)))!);
    expect(html.indexOf('<figure id="step-2">')).toBeGreaterThan(0);
    expect(html.indexOf('<figure id="step-3">')).toBeGreaterThan(html.indexOf('<figure id="step-2">'));
    expect(html).toContain('<details id="hardware">');
    expect(html).toContain("Planned");
    expect(html).not.toContain("<script");
    expect(html).not.toContain(code(1));
  });

  it("falls back to the part's cabinet when its label is in no step", async () => {
    const store = partsStore(join(dir, "card-none"));
    await store.send(job([part(1, { cab: "I2 · Double", tag: "7" })], { book: book() }));
    const html = cardHtml((await store.find(code(1)))!);
    expect(html).toContain("All 1 steps · I2 · Double");
    expect(html).toContain("Hang on the wall rail.");
    expect(html).toContain("No step names this piece");
    expect(html).toContain('<details id="assembly" open>');
    expect(html).not.toContain('class="this"');
    expect(html).not.toContain('class="rail"');
  });

  it("withholds assembly for conflicting labels, ambiguous names and quarantined pieces", async () => {
    const store = partsStore(join(dir, "conflicts"));
    const b = book();
    const hidden = async (extra: Record<string, unknown>) => {
      await store.send(job([part(1, {tag: "2b", ...extra})], {book: b}));
      expect(cardHtml((await store.find(code(1)))!)).not.toContain('id="assembly"');
    };
    await hidden({ cab: "I2 · Double" });
    for (const state of ["Failed", "Check piece", "Do not cut", "Reassigned"]) await hidden({ state });
    b.cabinets[1].steps[0].tags.push("2b");
    await hidden({});
    b.cabinets[1].cab = b.cabinets[0].cab;
    await hidden({ tag: "7" });
  });

  it("escapes step text", async () => {
    const b = book();
    b.cabinets[0].steps[1].text = "<script>alert(1)</script>";
    const store = partsStore(join(dir, "escape"));
    await store.send(job([part(1, { tag: "2b" })], { book: b }));
    const html = cardHtml((await store.find(code(1)))!);
    expect(html).not.toContain("<script");
    expect(html).toContain("&#60;script&#62;alert(1)&#60;/script&#62;");
  });

  it("restores the book, and refuses a stored book with a bad label", async () => {
    const data = join(dir, "book-restore");
    await partsStore(data).send(job([part(1, { tag: "2b" })], { book: book() }));
    expect((await partsStore(data).find(code(1)))?.book).toEqual(book());
    const path = join(data, "parts.json");
    const kept = JSON.parse(readFileSync(path, "utf8"));
    kept.jobs.Kitchen.book.cabinets[0].steps[1].tags = ["2a b"];
    writeFileSync(path, JSON.stringify(kept));
    await expect(partsStore(data).find(code(1))).rejects.toBeInstanceOf(StoreUnavailable);
  });
});

/** The book with pictures: a whole cabinet, one piece over it, and a picture for two of its steps. */
const drawn = () => {
  const b = book() as ReturnType<typeof book> & { cabinets: Record<string, unknown>[] };
  const [cab] = b.cabinets;
  cab.pics = [["aM10 10l100 0 0 100z"], ["eM10 10l50 0 0 50z"], ["bM0 0h9v9h-9z", "jM5 5L9 9", "kM1 1l4 0 0 4z"]];
  cab.whole = 0;
  cab.places = [{ tags: ["2b"], name: "Shelf 2", pic: 1, at: [40, 30], fit: { pic: 2, marks: [[90, 80, "front"]], says: "2 hinge plates", guides: ["runners"] } }];
  Object.assign(b.cabinets[0].steps[0], { pic: 2, marks: [[300, 200, "1a"]] });
  Object.assign(b.cabinets[0].steps[1], { pic: 2, guides: ["runners"] });
  return b;
};

describe("pictures", () => {
  it("come first: where the piece goes, then its steps, with its own label marked", async () => {
    const store = partsStore(join(dir, "pictures"));
    await store.send(job([part(1, { tag: "2b", size: "30 × 12" })], { book: drawn() }));
    const html = cardHtml((await store.find(code(1)))!);
    const rail = html.slice(html.indexOf('class="rail"'), html.indexOf("</section>"));
    expect(html).toContain("<h1>Shelf 2</h1>");
    expect(rail.indexOf('id="where"')).toBeGreaterThan(0);
    expect(rail.indexOf('id="where"')).toBeLessThan(rail.indexOf('id="step-2"'));
    expect(rail).toContain('<path class="a" d="M10 10l100 0 0 100z"/><g class="over"><path class="e" d="M10 10l50 0 0 50z"/></g><g class="mark mine">');
    expect(rail).toContain("<b>30 × 12</b>");
    // Drawn once for both shelves: their labels stand under the picture, this one dark.
    expect(rail).toContain('<span>2a</span><span class="me">2b</span>');
    expect(rail).toContain('<a href="#guide-runners">Drawer runners</a>');
    expect(html).toContain('<details id="guide-runners">');
    expect(html).not.toContain('id="hardware"');
    // Between the two: what goes on it.
    const fit = rail.slice(rail.indexOf('id="fit"'), rail.indexOf('id="step-2"'));
    expect(rail.indexOf('id="fit"')).toBeGreaterThan(rail.indexOf('id="where"'));
    expect(fit).toContain("<b>2 hinge plates</b>");
    expect(fit).toContain(">front</text>");
    expect(fit).toContain('href="#guide-runners"');
  });

  it("show a piece's banded edges and laminate between its place and its hardware, and refuse work with no name", async () => {
    const trimmed = (over: object = {}) => {
      const b = drawn();
      Object.assign((b.cabinets[0].places as Record<string, unknown>[])[0], { trim: { pic: 1, marks: [[20, 30, "front"]], says: ["Edge band on the front edge", "After assembly: laminate the <outer> face"], ...over } });
      return b;
    };
    const store = partsStore(join(dir, "trim"));
    await store.send(job([part(1, { tag: "2b" })], { book: trimmed() }));
    const html = cardHtml((await store.find(code(1)))!);
    expect([...html.matchAll(/<figure id="([^"]+)"/g)].map((m) => m[1])).toEqual(["where", "trim", "fit", "step-2"]);
    expect(html).toContain("<b>Edge band on the front edge</b><p>After assembly: laminate the &#60;outer&#62; face</p>");
    for (const says of [[], "x", [5], [""], Array(6).fill("a")]) expect(refusal(trimmed({ says })), JSON.stringify(says)).toThrow(/piece's edges/);
    expect(refusal(trimmed({ pic: 9 }))).toThrow(/names a picture that was not sent/);
  });

  /** The book with a drawing for its guide, on a piece nothing is drilled in. */
  const guided = (over: object = {}) => {
    const b = drawn();
    Object.assign(b.guides[0], { drawing: { pic: ["bM10 10h50v20h-50z", "mM5 5L9 9", "nM0 0h9v9h-9z"], marks: [[40, 30, "1"], [90, 80, "2"]], key: ["The rail: flat on the side", "Not this: never up into the <bottom>"], wrong: [2], ...over } });
    b.cabinets[0].places = [{ tags: ["2b"], name: "Shelf 2", pic: 1, at: [40, 30], how: ["runners"] }];
    return b;
  };

  it("show hardware nothing is drilled for by its guide's drawing, with what not to do in red", async () => {
    const store = partsStore(join(dir, "guide-drawing"));
    await store.send(job([part(1, { tag: "2b" })], { book: guided() }));
    const html = cardHtml((await store.find(code(1)))!);
    const figure = html.slice(html.indexOf('id="how-runners"'), html.indexOf('id="step-2"'));
    expect(html.indexOf('id="how-runners"')).toBeGreaterThan(html.indexOf('id="where"'));
    expect(figure).toContain('<path class="m" d="M5 5L9 9"/>');
    expect(figure).toMatch(/<g class="mark wrong">.*?>2<\/text>/);
    expect(figure).toContain("<span><b>1</b> The rail</span>");
    expect(figure).toContain('<span class="no"><b>2</b> Not this: never up into the &#60;bottom&#62;</span>');
    expect(figure).toContain('<a href="#guide-runners">How</a>');
    // It goes on the built piece: after a step that names no guide, before the first that does.
    const b = guided();
    Object.assign(b.cabinets[0].steps[0], { tags: ["2b"] });
    await store.send(job([part(1, { tag: "2b" })], { book: b }));
    expect([...cardHtml((await store.find(code(1)))!).matchAll(/<figure id="([^"]+)"/g)].map((m) => m[1])).toEqual(["where", "step-1", "how-runners", "step-2"]);
    // The guide itself opens with the drawing and every line of its key.
    const guide = html.slice(html.indexOf('<details id="guide-runners">'));
    expect(guide.indexOf("<svg")).toBeLessThan(guide.indexOf("<h3>Do</h3>"));
    expect(guide).toContain("<li>The rail: flat on the side</li>");
    // What to do comes before the folded "Have ready" list of tools and screws.
    expect(guide).toContain("<summary>Have ready</summary>");
    expect(guide.indexOf("<h3>Do</h3>")).toBeLessThan(guide.indexOf("<summary>Have ready</summary>"));
  });

  it("of a guide that are not a drawing, or mark a number without a line, are refused", () => {
    expect(() => sendable(job([part(1)], { book: guided() }))).not.toThrow();
    expect(refusal(guided({ pic: ['mM1 1"/><script>'] }))).toThrow(/A picture in the assembly is not a drawing/);
    expect(refusal(guided({ pic: "x" }))).toThrow(/A picture in the assembly is not a drawing/);
    expect(refusal(guided({ marks: [[1, 1]] }))).toThrow(/label has no place on it/);
    expect(refusal(guided({ key: [5] }))).toThrow(/line in a hardware guide's drawing/);
    for (const wrong of [[3], [0], [1.5], 2, undefined]) expect(refusal(guided({ wrong })), String(wrong)).toThrow(/marks a number it does not have/);
    const b = guided();
    (b.cabinets[0].places as Record<string, unknown>[])[0].how = ["pins"];
    expect(refusal(b)).toThrow(/names a hardware guide that was not sent/);
  });

  it("are kept apart from parts.json, once, and go when no job has them", async () => {
    const data = join(dir, "picture-files");
    const store = partsStore(data);
    await store.send(job([part(1, { tag: "2b" })], { book: drawn() }));
    await store.send(job([part(2, { tag: "2b" })], { job: "Bar", book: drawn() }));
    const files = () => readdirSync(join(data, "pictures"));
    expect(files()).toHaveLength(1);
    const kept = readFileSync(join(data, "parts.json"), "utf8");
    expect(kept).not.toContain("M10 10");
    expect(JSON.parse(kept).jobs.Kitchen.pictures + ".json.gz").toBe(files()[0]);
    // A box that restarts shows them again.
    expect((await partsStore(data).find(code(1)))?.pics).toEqual(sendable(job([part(1)], { book: drawn() })).book!.cabinets[0].pics);
    await store.send(job([part(1, { tag: "2b" })], { book: book() }));
    expect(files()).toHaveLength(1);
    await store.send(job([part(2, { tag: "2b" })], { job: "Bar" }));
    expect(files()).toHaveLength(0);
  });

  it("lost or damaged leave the steps in words", async () => {
    const data = join(dir, "picture-damage");
    const store = partsStore(data);
    await store.send(job([part(1, { tag: "2b" })], { book: drawn() }));
    const file = join(data, "pictures", readdirSync(join(data, "pictures"))[0]);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const bad of [Buffer.from("not gzip"), gzipSync(JSON.stringify([[['aM1 1"/><script>alert(1)</script>']]])), null]) {
      if (bad) writeFileSync(file, bad);
      else rmSync(file);
      const html = cardHtml((await partsStore(data).find(code(1)))!);
      expect(html).toContain("Slide the shelf in.");
      expect(html).not.toContain('class="pic"');
      expect(html).not.toContain("<script");
    }
    log.mockRestore();
  });

  it("that are not a drawing are refused, with one line", () => {
    const spoiled = (f: (cab: Record<string, unknown> & { steps: Record<string, unknown>[] }) => void) => { const b = drawn(); f(b.cabinets[0] as never); return refusal(b); };
    for (const shape of ['aM1 1"/><script>', "zM1 1l2 2 3 3z", "a1 1", "aM1 1url(x)", 5])
      expect(spoiled((c) => { c.pics = [[shape], [], []]; }), String(shape)).toThrow(/A picture in the assembly is not a drawing/);
    expect(spoiled((c) => { c.pics = "x"; })).toThrow(/pictures are not a list/);
    expect(spoiled((c) => { c.whole = 3; })).toThrow(/names a picture that was not sent/);
    expect(spoiled((c) => { c.steps[0].pic = -1; })).toThrow(/names a picture that was not sent/);
    expect(spoiled((c) => { c.steps[0].marks = [[9999, 1, "x"]]; })).toThrow(/label has no place on it/);
    expect(spoiled((c) => { c.steps[0].marks = [[1, 1, "a\nb"]]; })).toThrow(/picture's label/);
    expect(spoiled((c) => { c.steps[0].guides = ["pins"]; })).toThrow(/names a hardware guide that was not sent/);
    expect(spoiled((c) => { c.places = [{ tags: ["2b"], name: "Shelf", pic: 1, at: [1] }]; })).toThrow(/has no place in its cabinet's picture/);
    const fit = (over: object) => spoiled((c) => { c.places = [{ tags: ["2b"], name: "Shelf", pic: 1, at: [1, 1], fit: { pic: 1, marks: [], says: "1 pull", guides: [], ...over } }]; });
    expect(fit({ pic: 9 })).toThrow(/names a picture that was not sent/);
    expect(fit({ marks: [[1, 1]] })).toThrow(/label has no place on it/);
    expect(fit({ says: "" })).toThrow(/piece's hardware/);
    expect(fit({ guides: ["pins"] })).toThrow(/names a hardware guide that was not sent/);
    expect(spoiled((c) => { c.places = [{ tags: ["<b>"], name: "Shelf", pic: 1, at: [1, 1] }]; })).toThrow(/piece's label is not a label/);
  });

  it("never show for a piece set aside", async () => {
    const store = partsStore(join(dir, "picture-hold"));
    await store.send(job([part(1, { tag: "2b", state: "Planned" })], { book: drawn() }));
    const { sent } = (await store.find(code(1)))!;
    await store.report("Kitchen", code(1), sent, "", "Broken", "");
    expect(cardHtml((await store.find(code(1)))!, "edit")).not.toContain("<svg");
  });

  it("a status is one tap, and Enter in the note keeps the status there is", async () => {
    const store = partsStore(join(dir, "one-tap"));
    await store.send(job([part(1, { state: "Planned" })]));
    const { sent } = (await store.find(code(1)))!;
    const states = (html: string) => [...html.matchAll(/<button[^>]*name="state" value="([^"]+)"/g)].map((m) => m[1]);
    expect(states(cardHtml((await store.find(code(1)))!, "edit"))).toEqual(["Open", "Open", "Complete", "Broken", "Needs re-pass", "Open"]);
    await store.report("Kitchen", code(1), sent, "", "Broken", "torn");
    const html = cardHtml((await store.find(code(1)))!, "edit");
    // The first button of a form is the one Enter presses.
    expect(states(html)[0]).toBe("Broken");
    expect(html).toContain('value="Broken" aria-current="true"');
  });
});

describe("Home Assistant network settings", () => {
  it("defaults the private mapping but listens only after a hostname is entered", () => {
    const manifest = readFileSync("home-assistant/sawpeoko/config.yaml", "utf8");
    expect(manifest).toMatch(/^  8080\/tcp: 8765$/m);
    expect(manifest).toMatch(/^  phone_origin: ""$/m);
    expect(homeAssistantSettings(settings({}),{phone_origin:""})).toMatchObject({lan:0,phoneOrigin:null});
    expect(manifest).toMatch(/^  allow_direct_editor: false$/m);
    expect(manifest).toContain('watchdog: "tcp://[HOST]:8099"');
    const docker = readFileSync("home-assistant/sawpeoko/Dockerfile", "utf8");
    expect(docker).toContain('CMD [ "/command/with-contenv", "node", "/app/server.mjs" ]');
    expect(docker).toContain("ENV SAWPEOKO_PORT=0");
    expect(docker).toContain("ENV SAWPEOKO_HA_OPTIONS=/data/options.json");
  });

  it("only an explicit valid origin enables the listener", () => {
    const base = settings({});
    for (const phone_origin of [undefined, null, false, 8765, "", "http://public.example:8765", "http://user@shop.local",
      "ha.example/path","//ha.example","ha.example?x=1","user@ha.example","ha.example:65536",
      "ftp://ha.example","ha.example#card","https://ha.example/api/hassio_ingress/session/","http://shop.local:99999", "http://shop.local:0", "http://shop.local/p", "http://shop.local#part", "http://192.168.1.299"]) {
      expect(homeAssistantSettings(base, { phone_origin })).toMatchObject({ lan: 0, ingress: 8099, phoneOrigin: null });
    }
    for (const phone_origin of ["https://shop.example", "http://shop.local:8765", "http://192.168.1.20:8765"]) {
      expect(homeAssistantSettings(settings({ SAWPEOKO_PORT: "0" }), { phone_origin })).toMatchObject({ lan: 8080, phoneOrigin: phone_origin });
    }
  });

  it("uses the configured HTTPS hostname through a proxy and serves an anonymous read-only scan", async () => {
    const phoneOrigin = "https://ha.example";
    for (const phone_origin of ["ha.example", " HA.example/ ", "https://ha.example:443/", "ha.example:443"]) {
      expect(homeAssistantSettings(settings({}), {phone_origin})).toMatchObject({phoneOrigin, lan:8080, directEditor:false});
    }
    expect(homeAssistantSettings(settings({}), {phone_origin:"ha.example:8443"}).phoneOrigin).toBe("https://ha.example:8443");
    const parts = partsStore(join(dir,"proxy"));
    const sidebar = await serve(shopHandler(root,{parts,send:true,phoneOrigin}));
    const cards = await serve(shopHandler(root,{parts,phones:phoneAccess(),direct:true,phoneOrigin}));
    const body = JSON.stringify(job([part(1)],{phone:phoneOrigin}));
    expect((await call(sidebar,"PUT","/api/parts",body)).status).toBe(200);
    const path = "/P/"+code(1);
    const headers = {host:"ha.example"};
    const guest = await call(cards,"GET",path,undefined,headers);
    expect(guest.text).toContain("Read only");
    expect(guest.text).not.toContain("<form");
    expect(guest.headers["set-cookie"]).toBeUndefined();
    expect((await call(cards,"HEAD",path,undefined,headers)).headers["x-sawpeoko-card"]).toBe(code(1));
    for (const host of ["ha.example:8765","other.example"]) {
      expect((await call(cards,"HEAD",path,undefined,{host})).status).toBe(404);
    }
    for (const url of ["/","/api/projects","/api/shop","/P/"+code(2)]) {
      expect((await call(cards,"GET",url,undefined,headers)).status).toBe(404);
    }
  });

  it("requires a separate explicit opt-in to recover work at the old address", () => {
    const base = settings({});
    const phone_origin = "http://shop.local:8765";
    expect(homeAssistantSettings(base, { allow_direct_editor: true }).lan).toBe(0);
    for (const flag of ["true", 1, undefined, false, null, true]) {
      expect(homeAssistantSettings(base, { phone_origin, allow_direct_editor: flag }).directEditor).toBe(flag === true);
    }
  });

  it("ignores old destinations, pins sends and serves cards only at the configured host", async () => {
    const parts = partsStore(join(dir, "pinned"));
    const phoneOrigin = "http://shop.local:8765";
    const body = JSON.stringify(job([part(1)], { phone: phoneOrigin }));
    await parts.send(job([part(1)], { phone: "https://previous.example" }));
    const off = await serve(shopHandler(root, { parts, send: true, phoneOrigin: null }));
    expect(JSON.parse((await call(off, "GET", "/api/shop")).text)).toMatchObject({ send: false, fixed: true, phone: null });
    expect((await call(off, "PUT", "/api/parts", body)).status).toBe(403);
    const sidebar = await serve(shopHandler(root, { parts, send: true, phoneOrigin }));
    expect(JSON.parse((await call(sidebar, "GET", "/api/shop")).text)).toMatchObject({ send: true, fixed: true, phone: phoneOrigin });
    expect((await call(sidebar, "PUT", "/api/parts", JSON.stringify(job([part(1)])))).status).toBe(400);
    expect((await call(sidebar, "PUT", "/api/parts", body)).status).toBe(200);
    const editor = await serve(shopHandler(root, { parts, direct: true, directEditor: true, phoneOrigin }));
    const cards = await serve(shopHandler(root, { parts, direct: true, phoneOrigin }));
    const headers = { host: "SHOP.LOCAL:8765" };
    expect((await call(editor, "GET", "/", undefined, headers)).status).toBe(200);
    expect((await call(editor, "GET", "/")).status).toBe(404);
    expect((await call(editor, "GET", "/api/shop", undefined, headers)).status).toBe(404);
    expect((await call(editor, "PUT", "/api/parts", body, headers)).status).toBe(404);
    for (const path of ["/", "/index.html", "/api/shop", "/api/parts", "/P/other/more"]) {
      expect((await call(cards, "GET", path, undefined, headers)).status).toBe(404);
    }
    expect((await call(cards, "PUT", "/api/parts", body, headers)).status).toBe(404);
    expect((await call(cards, "GET", "/P/" + code(1))).status).toBe(404);
    expect((await call(cards, "GET", "/P/" + code(1), undefined, headers)).status).toBe(200);
  });
});

describe("phone reports", () => {
  it("requires a single-use sidebar code for this job and refuses a different origin or a revoked browser", async () => {
    const parts = partsStore(join(dir,"pair"));
    const phoneOrigin = "http://shop.local:8765";
    const phones = phoneAccess();
    const sidebar = await serve(shopHandler(root,{parts,phones,send:true,phoneOrigin}));
    const cards = await serve(shopHandler(root,{parts,phones,direct:true,phoneOrigin}));
    await parts.send(job([part(1,{state:"Planned"})],{phone:phoneOrigin}));
    await parts.send(job([part(2,{state:"Confirmed"})],{job:"Bath",phone:phoneOrigin}));
    const form = {host:"shop.local:8765",origin:phoneOrigin,"content-type":"application/x-www-form-urlencoded"};
    const admin = (action:string) => call(sidebar,"POST","/api/bench",JSON.stringify({action,job:"Kitchen"}));
    const path = "/P/"+code(1);
    expect((await call(cards,"POST","/api/bench",'{}',form)).status).toBe(404);
    expect((await call(cards,"GET",path,undefined,form)).text).not.toContain("<form");
    expect((await call(cards,"GET",path,undefined,form)).text).toContain("Report this piece");
    expect(JSON.parse((await call(sidebar,"GET","/api/shop")).text).bench).toBe(true);
    const recovery = await serve(shopHandler(root,{parts,send:true,phoneOrigin}));
    expect(JSON.parse((await call(recovery,"GET","/api/shop")).text).bench).toBeUndefined();
    const pin = JSON.parse((await admin("invite")).text).code;
    expect(pin).toMatch(/^[0-9]{8}$/);
    expect((await call(cards,"POST",path,"code="+pin,{...form,origin:"http://other.local"})).status).toBe(403);
    const paired = await call(cards,"POST",path,"code="+pin,form);
    expect(paired.status).toBe(303);
    const cookie = paired.headers["set-cookie"]![0].split(";")[0];
    const auth = {...form,cookie};
    expect((await call(cards,"POST",path,"code="+pin,form)).status).toBe(403);
    const sent = (await parts.find(code(1)))!.sent;
    const update = new URLSearchParams({sent,state:"Broken",note:"<torn>"}).toString();
    expect((await call(cards,"POST",path,update,form)).status).toBe(403);
    expect((await call(cards,"POST","/P/"+code(2),update,auth)).status).toBe(403);
    expect((await call(cards,"POST",path,update,auth)).status).toBe(303);
    expect((await call(cards,"GET",path,undefined,auth)).text).toContain("&#60;torn&#62;");
    expect((await call(cards,"GET",path,undefined,form)).text).not.toContain("torn");
    expect(JSON.parse((await admin("refresh")).text).reports[code(1)].state).toBe("Broken");
    await admin("revoke");
    expect((await call(cards,"POST",path,update,auth)).status).toBe(403);
  });

  it("clears a flag from the sidebar back to Open, keeping its note and the history, and refuses what is not flagged", async () => {
    const parts = partsStore(join(dir,"clear"));
    const phoneOrigin = "http://shop.local:8765";
    const phones = phoneAccess();
    const sidebar = await serve(shopHandler(root,{parts,phones,send:true,phoneOrigin}));
    const cards = await serve(shopHandler(root,{parts,phones,direct:true,phoneOrigin}));
    await parts.send(job([part(1,{state:"Planned"})],{phone:phoneOrigin}));
    await parts.send(job([part(2,{state:"Confirmed"})],{job:"Bath",phone:phoneOrigin}));
    await parts.report("Kitchen",code(1),(await parts.find(code(1)))!.sent,"","Broken","Chipped edge");
    const admin = (body: object) => call(sidebar,"POST","/api/bench",JSON.stringify(body));
    const cleared = await admin({action:"clear",job:"Kitchen",scan:code(1)});
    expect(cleared.status).toBe(200);
    expect(JSON.parse(cleared.text).reports[code(1)]).toMatchObject({state:"Open",note:"Chipped edge"});
    expect((await parts.find(code(1)))!.report!.state).toBe("Open");
    expect(JSON.parse((await admin({action:"history",job:"Kitchen"})).text).entries.map((e: { state: string }) => e.state)).toEqual(["Open","Broken"]);
    expect((await admin({action:"clear",job:"Bath",scan:code(1)})).status).toBe(409);
    expect((await admin({action:"clear",job:"Bath",scan:code(2)})).status).toBe(409);
    expect((await admin({action:"clear",job:"Kitchen",scan:"nope"})).status).toBe(409);
    expect((await admin({action:"clear",job:"Kitchen"})).status).toBe(409);
    expect((await call(cards,"POST","/api/bench",JSON.stringify({action:"clear",job:"Kitchen",scan:code(1)}))).status).toBe(404);
  });

  it("preserves exact-piece reports on resend, rejects stale forms and never transfers a report to a replacement", async () => {
    const data = join(dir,"reports");
    const store = partsStore(data);
    const batch = job([part(1,{state:"Confirmed"}),part(2,{state:"Failed"})]);
    await store.send(batch,new Date(1000));
    const sent = new Date(1000).toISOString();
    const mark = (n:number,state:string) => store.report("Kitchen",code(n),sent,"",state,"Edge");
    await expect(mark(2,"Complete")).rejects.toThrow(/held/);
    await expect(mark(1,"Cut")).rejects.toThrow(/listed/);
    const concurrent = await Promise.allSettled([mark(1,"Needs re-pass"), mark(1,"Complete")]);
    expect(concurrent.map(r=>r.status)).toEqual(["fulfilled","rejected"]);
    const saved = (await partsStore(data).find(code(1)))!.report!;
    expect(saved.state).toBe("Needs re-pass");
    await store.send(batch,new Date(2000));
    await expect(store.report("Kitchen",code(1),sent,saved.version,"Complete","")).rejects.toThrow(/changed/);
    expect((await store.find(code(1)))!.report).toEqual(saved);
    await store.send(job([part(3,{state:"Planned"})]));
    expect(await store.reports("Kitchen")).toEqual({});
  });

  it("recalls every change after restart, replacement and eviction without sharing with another job", async () => {
    const data = join(dir,"recall");
    const store = partsStore(data);
    const layout = {across:50,idFirst:true} as const;
    await store.saveLabel("Kitchen",layout);
    expect(await partsStore(data).label("Kitchen")).toEqual(layout);
    const label = job([part(1,{ref:"S2 #2",tag:"2b",state:"Confirmed"})], {book:book()});
    await store.send(label,new Date(1000));
    const sent = new Date(1000).toISOString();
    await store.report("Kitchen",code(1),sent,"","Broken","Corner");
    const first = (await store.find(code(1)))!.report!;
    const restarted = partsStore(data);
    await Promise.all([
      restarted.report("Kitchen",code(1),sent,first.version,"Complete","Fixed"),
      restarted.saveLabel("Kitchen",{across:40,idFirst:false}),
    ]);
    const again = partsStore(data);
    expect((await again.find(code(1)))?.book).toEqual(book());
    expect((await again.find(code(1)))?.report?.state).toBe("Complete");
    await again.send(job([part(2,{state:"Confirmed"})]),new Date(2000));
    expect((await again.find(code(2)))?.report).toBeUndefined();
    for (let i=0;i<MOST_JOBS;i++) await again.send(job([part(i+10)],{job:"Other"+i}),new Date(3000+i));
    const archive = partsStore(data);
    expect(await archive.find(code(2))).toBeNull();
    expect((await archive.history("Kitchen")).entries).toMatchObject([
      {state:"Complete",note:"Fixed",rack:"A3",ref:"S2 #2"}, {state:"Broken",note:"Corner"},
    ]);
    expect((await archive.history("Kitchen",1)).entries).toHaveLength(1);
    expect((await archive.history("Bath")).entries).toEqual([]);
    expect(await archive.label("Kitchen")).toEqual({across:40,idFirst:false});
    expect(await archive.label("Bath")).toBeNull();
    await archive.send(label);
    expect((await archive.find(code(1)))?.report?.state).toBe("Complete");
  });

  it("keeps records accessible with the phone port off and protects damaged history", async () => {
    const data = join(dir,"recall-off");
    const parts = partsStore(data);
    const sidebar = await serve(shopHandler(root,{parts,send:true,phoneOrigin:null}));
    const action = (input:object) => call(sidebar,"POST","/api/bench",JSON.stringify({job:"Kitchen",...input}));
    expect((await action({action:"invite"})).status).toBe(404);
    expect((await action({action:"history",before:-1})).status).toBe(400);
    expect((await action({action:"saveLabel",layout:{across:80,idFirst:false}})).status).toBe(400);
    await parts.send(job([part(1,{state:"Confirmed"})]));
    const sent = (await parts.find(code(1)))!.sent;
    await parts.report("Kitchen",code(1),sent,"","Complete","OK");
    expect(JSON.parse((await action({action:"history"})).text).entries[0].note).toBe("OK");
    const file = join(data,"parts.json");
    const raw = JSON.parse(readFileSync(file,"utf8"));
    raw.archive.Kitchen.entries[0].note = {};
    writeFileSync(file,JSON.stringify(raw));
    await expect(partsStore(data).send(job([part(3)]))).rejects.toThrow(StoreUnavailable);
    expect(JSON.parse(readFileSync(file,"utf8"))).toEqual(raw);
  });

  it("expires codes, limits guesses and ends grants after a shift", () => {
    vi.useFakeTimers();
    try {
      const access = phoneAccess();
      const first = access.invite("job");
      vi.advanceTimersByTime(300001);
      expect(access.pair("job",first)).toBeNull();
      const second = access.invite("job");
      for(let i=0;i<5;i++) access.pair("job","wrong");
      expect(access.pair("job",second)).toBeNull();
      const cookie = "sawbench="+access.pair("job",access.invite("job"));
      expect(access.mode("job",cookie)).toBe("edit");
      vi.advanceTimersByTime(8*3600000);
      expect(access.mode("job",cookie)).toBe("");
    } finally { vi.useRealTimers(); }
  });
});

describe("Home Assistant part lookup", () => {
  it("uses the current HA origin with no setting and confines status changes to the signed-in card", async () => {
    const origin = "http://ha.example:8123";
    const auto = homeAssistantSettings(settings({}),{phone_origin:""});
    expect(auto).toMatchObject({panel:true,lan:0,phoneOrigin:null});
    const parts = partsStore(join(dir,"ha-card"));
    const port = await serve(shopHandler(root,{parts,send:true,panel:auto.panel,phoneOrigin:auto.phoneOrigin}));
    expect(JSON.parse((await call(port,"GET","/api/shop")).text)).toMatchObject({panel:true,send:true,phone:null});
    const body = JSON.stringify(job([part(1,{state:"Planned"})],{phone:origin}));
    expect((await call(port,"PUT","/api/parts",body,{origin:"https://other.example"})).status).toBe(400);
    expect((await call(port,"PUT","/api/parts",body,{origin})).status).toBe(200);
    const path = "/P/" + code(1);
    const card = await call(port,"GET",path);
    expect(card.headers["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(card.headers["x-sawpeoko-card"]).toBe(code(1));
    const form = /name="form" value="([a-f0-9]+)"/.exec(card.text)?.[1];
    expect(form).toBeTruthy();
    const headers = {origin,"content-type":"application/x-www-form-urlencoded"};
    const change = new URLSearchParams({sent:(await parts.find(code(1)))!.sent,state:"Complete"});
    expect((await call(port,"POST",path,String(change),headers)).status).toBe(403);
    change.set("form",form!);
    const saved = await call(port,"POST",path,String(change),headers);
    expect(saved.status).toBe(303);
    expect(saved.headers.location).toBe("./"+code(1));
    expect((await call(port,"GET",path)).text).toContain("Bench · Complete");
    expect((await call(port,"POST",path,String(change),headers)).status).toBe(409);
  });
});
