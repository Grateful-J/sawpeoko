import { afterEach, describe, expect, it, vi } from "vitest";
import { bookFits, cardState, findShop, guessPhone, phoneAddress, phoneLink, phonePart, publishCards, PUBLIC_CARD, sendableBook, sendToPhones, sidebarLink, type Shop } from "./phones";
import type { Status } from "./status";
import type { BookTags, PhoneBook } from "../plans/phoneBook";
import { ticket } from "./tickets";
import type { CutLog, LogSheet } from "./record";

const sheet: LogSheet = { no: 3, batch: "11111111-2222-4333-8444-555555555555", kind: "sheet", material: "Birch", size: [1800, 100000, 120000], stock: "Stock",
  parts: [{ id: "3:6", tag: "6", cab: "I1 · Single", name: "Left side", material: "Birch", at: [1000, 2000, 20000, 50000], shape: { s: [1800, 20000, 50000] } }] };
const t = ticket(sheet, sheet.parts[0]);
const log: CutLog = { id: "job-1", v: 1, top: 3, rev: 1, first: [], at: new Date(0).toISOString(), sheets: [sheet], places: { [t.key]: "A3", [t.bag]: "Bin 4" } };
const base = "http://homeassistant.local:8765/";

afterEach(() => vi.unstubAllGlobals());

describe("phone address", () => {
  it("takes scheme, host and port only", () => {
    expect(phoneAddress(" http://HomeAssistant.local:8765/ ")).toBe("http://homeassistant.local:8765");
    expect(phoneAddress("http://192.168.1.20:8765")).toBe("http://192.168.1.20:8765");
    for (const bad of ["", "homeassistant.local:8765", "http://box:8765/p", "http://box?x=1", "javascript:alert(1)", "http://ho_me:1", "http://a b"]) expect(phoneAddress(bad), bad).toBeNull();
    expect(guessPhone("homeassistant.local")).toBe("http://homeassistant.local:8765");
    expect(guessPhone("")).toBe("");
  });

  it("makes an upper-case link, so the QR keeps to the small alphanumeric set", () => {
    const link = phoneLink("http://homeassistant.local:8765", t.scan);
    expect(link).toBe("HTTP://HOMEASSISTANT.LOCAL:8765/P/" + t.scan);
    expect(link).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
    expect(() => phoneLink("http://box/path", t.scan)).toThrow(/http:\/\/name:port/);
  });
});

describe("a part's card", () => {
  it("does not draw a router bed for lumber and saw-only pieces", () => {
    for (const s of [{ ...sheet, saw: 1 as const }, { ...sheet, kind: "board" as const }]) {
      const card = phonePart(ticket(s, s.parts[0]), log, "sixteenth", "Planned");
      expect(card.map).toBeUndefined();
      expect(card.tag).toBe("6");
    }
  });
  it("says what the label says, with its rack, bag and place on the sheet", () => {
    expect(phonePart(t, log, "sixteenth", "Planned")).toEqual({
      scan: t.scan, role: t.role, name: "Left side", cab: "I1 · Single", ref: t.ref, tag: "6", size: expect.stringContaining(" × "),
      stock: "Birch", face: "Check plan", band: "Check assembly drawing", grain: "check stock", rack: "A3", bag: "Bin 4", state: "Planned",
      map: { w: 120000, h: 100000, x: 1000, y: 2000, pw: 20000, ph: 50000 },
    });
    expect(phonePart(t, { ...log, places: {} }, "sixteenth", "Planned")).toMatchObject({ rack: undefined, bag: undefined });
  });
});

describe("the box", () => {
  const answer = (body: unknown, init: ResponseInit = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { headers: { "content-type": typeof body === "string" ? "text/plain" : "application/json" }, ...init });

  it("is found only when the page came from it and it answers as one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ send: true, phone: "http://HA.local:8765", parts: 4 })));
    expect(await findShop(base)).toEqual({ send: true, phone: "http://ha.local:8765", parts: 4 });
    for (const reply of [
      () => answer("<!doctype html>", { headers: { "content-type": "text/html" } }),
      () => answer({ send: "yes", parts: 1 }),
      () => answer({ send: true, phone: null, parts: 1.5 }),
      () => answer({}, { status: 404 }),
      () => { throw new TypeError("offline"); },
    ]) {
      vi.stubGlobal("fetch", vi.fn(async () => reply()));
      expect(await findShop(base)).toBeNull();
    }
  });

  it("honours only a consistent fixed address and requires all cards to be acknowledged", async () => {
    const fixed = { fixed: true, send: false, phone: null, parts: 0 };
    vi.stubGlobal("fetch", vi.fn(async () => answer(fixed)));
    expect(await findShop(base)).toEqual(fixed);
    vi.stubGlobal("fetch", vi.fn(async () => answer({ ...fixed, send: true })));
    expect(await findShop(base)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => answer({ parts: 0 })));
    await expect(sendToPhones(base, log, [t], "sixteenth", () => "Planned", base)).rejects.toThrow(/answer/);
  });

  it("checks the exact card in the authenticated sidebar and refuses a login page or the wrong card", async () => {
    const origin = "https://ha.example";
    const send = () => sendToPhones(origin,log,[t],"sixteenth",()=>"Planned",origin+"/api/hassio_ingress/test/");
    const fetch = vi.fn().mockResolvedValueOnce(answer({parts:1}))
      .mockResolvedValueOnce(new Response(null,{headers:{"X-Sawpeoko-Card":t.scan}}));
    vi.stubGlobal("fetch",fetch);
    expect(await send()).toBe(1);
    expect(fetch.mock.calls[1]).toEqual([origin+"/api/hassio_ingress/test/P/"+t.scan,expect.objectContaining({
      credentials:"same-origin",mode:"same-origin",redirect:"error",method:"HEAD",referrerPolicy:"no-referrer",
    })]);
    for (const res of [new Response("Sign in"),new Response(null,{headers:{"X-Sawpeoko-Card":"wrong"}}),new Response(null,{status:404})]) {
      fetch.mockResolvedValueOnce(answer({parts:1})).mockResolvedValueOnce(res);
      await expect(send()).rejects.toThrow(/sidebar/);
    }
    fetch.mockResolvedValueOnce(answer({parts:1})).mockRejectedValueOnce(new TypeError("Redirect"));
    await expect(send()).rejects.toThrow(/sidebar/);
    fetch.mockClear().mockResolvedValueOnce(answer({parts:1}));
    expect(await sendToPhones(origin,log,[t],"sixteenth",()=>"Planned",base)).toBe(1);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("is sent the job's labelled parts, and its refusal is shown as it says it", async () => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL, init: RequestInit) => {
      calls.push([String(url), init]);
      return answer({ parts: 1 });
    }));
    expect(await sendToPhones("http://homeassistant.local:8765", log, [t], "sixteenth", () => "Planned", base)).toBe(1);
    expect(calls[0][0]).toBe(base + "api/parts");
    expect(calls[0][1]).toMatchObject({ method: "PUT", mode: "same-origin", redirect: "error" });
    expect(JSON.parse(String(calls[0][1].body))).toMatchObject({ v: 1, job: "job-1", phone: "http://homeassistant.local:8765", parts: [{ scan: t.scan, rack: "A3" }] });
    vi.stubGlobal("fetch", vi.fn(async () => answer("Send from Sawpeoko in Home Assistant's sidebar.\n", { status: 403 })));
    await expect(sendToPhones("http://homeassistant.local:8765", log, [t], "sixteenth", () => "Planned", base)).rejects.toThrow("Send from Sawpeoko in Home Assistant's sidebar.");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(sendToPhones("http://homeassistant.local:8765", log, [t], "sixteenth", () => "Planned", base)).rejects.toThrow(/did not answer/);
    await expect(sendToPhones("box", log, [t], "sixteenth", () => "Planned", base)).rejects.toThrow(/http:\/\/name:port/);
    await expect(sendToPhones("http://box:1", log, [{ ...t, scan: "" }], "sixteenth", () => "Planned", base)).rejects.toThrow(/Save labels and sheet order/);
  });
});

describe("the assembly book", () => {
  const book: PhoneBook = { cabinets: [{ cab: "I1 · Single", steps: [{ title: "Left side", text: "Lay it on the bench.", tags: ["6"] }], guides: [] }], guides: [] };
  const tags: BookTags = new Map([["6", { cab: "I1 · Single", name: "Left side" }]]);
  const part = (over: Partial<LogSheet["parts"][number]>) => ticket(sheet, { ...sheet.parts[0], ...over });

  it("fits labels printed from the nest it was made from", () => {
    expect(bookFits([t], book, tags)).toBe(true);
    // A strip of a glue-up keeps its piece's name before ", strip".
    expect(bookFits([part({ name: "Left side, strip 1 of 2" })], book, tags)).toBe(true);
    // A part of a cabinet the book does not have (a base frame, a loose part) says nothing about it.
    expect(bookFits([part({ tag: "40", cab: "Base frame A1" }), part({ tag: "41", cab: null })], book, tags)).toBe(true);
  });

  it("does not fit when the nest changed since: a label that is another piece, another cabinet's, or missing", () => {
    expect(bookFits([part({ name: "Right side" })], book, tags)).toBe(false);
    expect(bookFits([part({ cab: "I2 · Double" })], book, tags)).toBe(false);
    expect(bookFits([part({ tag: "7" })], book, tags)).toBe(false);
  });

  it("rejects missing or duplicate tags, changed bores and changed stock even with matching names", () => {
    const want = { ...t.p, item: {node: 3} };
    expect(bookFits([t], book, tags, [want])).toBe(true);
    expect(bookFits([t,t], book, tags, [want])).toBe(false);
    expect(bookFits([t], book, new Map(tags).set("9", tags.get("6")!), [want])).toBe(false);
    expect(bookFits([t], book, tags, [{...want, material:"Other"}])).toBe(false);
    expect(bookFits([t], book, tags, [{...want, shape:{...want.shape,h:[[1000,1000,500,300]]}}])).toBe(false);
  });

  it("a reassigned or unlabelled part is not held against it", () => {
    expect(bookFits([part({ name: "Right side", was: { name: "Left side", cab: "I1 · Single", material: "Birch", shape: { s: [1800, 20000, 50000] }, how: "same" } as never })], book, tags)).toBe(true);
    expect(bookFits([{ ...part({ name: "Right side" }), scan: "" }], book, tags)).toBe(true);
  });

  it("goes with its pictures, or in words alone when they are too many for one send", () => {
    const drawn: PhoneBook = { guides: [], cabinets: [{ cab: "I1", guides: [], whole: 0, places: [{ tags: ["6"], name: "Left side", pic: 0, at: [1, 1] }], pics: [["aM1 1l2 2 3 3z"]],
      steps: [{ title: "Left side", text: "Lay it on the bench.", tags: ["6"], pic: 0, marks: [[1, 1, "6"]], guides: ["plates"] }] }] };
    expect(sendableBook(drawn)).toEqual({ book: drawn, pictures: true });
    expect(sendableBook(drawn, 100)).toEqual({ pictures: false, book: { guides: [], cabinets: [{ cab: "I1", guides: [], steps: [{ title: "Left side", text: "Lay it on the bench.", tags: ["6"], guides: ["plates"] }] }] } });
  });

  it("is sent beside the parts when given, and not at all when not", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ parts: 1 }), { headers: { "content-type": "application/json" } });
    }));
    await sendToPhones("http://homeassistant.local:8765", log, [t], "sixteenth", () => "Planned", base, book);
    await sendToPhones("http://homeassistant.local:8765", log, [t], "sixteenth", () => "Planned", base);
    expect(bodies[0]).toMatchObject({ book, parts: [{ tag: "6" }] });
    expect(bodies[1]).not.toHaveProperty("book");
  });
});

describe("an export's stickers and cards, as Shop Mode makes them", () => {
  const fixed: Shop = { send: true, phone: "http://homeassistant.local:8765", fixed: true, parts: 0 };
  it("link to the server's card only in a sidebar set to send them", () => {
    expect(sidebarLink(null)).toBeNull();
    expect(sidebarLink({ ...fixed, fixed: undefined })).toBeNull();
    expect(sidebarLink({ ...fixed, send: false })).toBeNull();
    expect(sidebarLink(fixed)).toBe("http://homeassistant.local:8765");
    expect(sidebarLink({ ...fixed, panel: "/a1b2_sawpeoko" })).toBe("http://homeassistant.local:8765/a1b2_sawpeoko");
    expect(sidebarLink({ ...fixed, panel: "/a1b2_sawpeoko", guest: true })).toBe("http://homeassistant.local:8765" + PUBLIC_CARD);
  });

  const clean = { stale: [], questions: [], failed: [], done: [], left: [{ want: { ...t.p, item: { node: 3 } }, sheet: 3 }] } as unknown as Status;
  it("give each part the state its card shows", () => {
    expect(cardState(log, clean)(t)).toBe("Planned");
    expect(cardState({ ...log, sheets: [{ ...sheet, cut: "2026-12-21" }] }, clean)({ ...t, s: { ...sheet, cut: "2026-12-21" } })).toBe("Confirmed");
    expect(cardState(log, { ...clean, stale: [{ sheet }] } as unknown as Status)(t)).toBe("Do not cut");
    expect(cardState({ ...log, interrupted: 3 }, clean)(t)).toBe("Do not cut");
    expect(cardState(log, { ...clean, questions: [{ part: t.p }] } as unknown as Status)(t)).toBe("Check piece");
    expect(cardState(log, clean)({ ...t, p: { ...t.p, bad: 1 } })).toBe("Failed");
  });

  it("send the assembly with the parts only when it fits a clean record", async () => {
    const book: PhoneBook = { cabinets: [{ cab: "I1 · Single", steps: [{ title: "Left side", text: "Lay it on the bench.", tags: ["6"] }], guides: [] }], guides: [] };
    const tags: BookTags = new Map([["6", { cab: "I1 · Single", name: "Left side" }]]);
    const bodies: { book?: unknown; parts: { state: string }[] }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: URL, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ parts: 1 }), { headers: { "content-type": "application/json" } });
    }));
    const send = (status: Status, shop: Shop = fixed) => publishCards({ phone: fixed.phone!, log, status, tickets: [t], units: "sixteenth", book: async () => ({ book, tags }), shop, base });
    expect(await send(clean)).toBe("");
    expect(bodies[0]).toMatchObject({ book, parts: [{ state: "Planned" }] });
    for (const bad of [{ failed: [t.p] }, { questions: [{ part: t.p }] }, { stale: [{ sheet }] }]) {
      expect(await send({ ...clean, ...bad } as unknown as Status)).toBe(" No matching assembly steps. Check the original project.");
      expect(bodies.at(-1)).not.toHaveProperty("book");
    }
    await expect(publishCards({ phone: "box", log, status: clean, tickets: [t], units: "sixteenth", base })).rejects.toThrow("Check the phone address in Home Assistant.");
  });
});
