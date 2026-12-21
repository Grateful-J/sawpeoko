// Part cards on phones (docs/HOME-ASSISTANT.md): the job's parts go to the shop server, and a
// label printed after that carries a link a phone camera opens. Only when the app itself is
// served by the shop server: anywhere else there is no box to send to and labels are as before.
import { haPanel } from "../haPanel";
import { exactU, type Units } from "../nesting/format";
import type { Want } from "./status";
import { metres, sameShape } from "./shape";
import type { BookTags, PhoneBook } from "../plans/phoneBook";
import type { CutLog } from "./record";
import type { Status } from "./status";
import type { Ticket } from "./tickets";

/** Scheme, host and port only, as the shop server takes it (packages/shop-server/parts.mjs). */
const PHONE = /^https?:\/\/[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;

export type Shop = { send: boolean; phone: string | null; fixed?: boolean; panel?: string; guest?: boolean; bench?: boolean; records?: boolean; parts: number };
/** Each cabinet's assembly for the phone cards, made from the model now (src/plans/phoneBook.ts); null with no model to make it from. */
export type MakeBook = () => Promise<{ book: PhoneBook; tags: BookTags } | null>;

/** The address phones open, cleaned up, or null when it is not one. */
export function phoneAddress(typed: string): string | null {
  const v = typed.trim().replace(/\/+$/, "");
  return PHONE.test(v) ? v.toLowerCase() : null;
}

/** A first guess at the address: this box by the name this computer uses, on the app's network port. */
export function guessPhone(hostname: string): string {
  return phoneAddress(`http://${hostname}:8765`) ?? "";
}

export const PUBLIC_CARD = "/local/sawpeoko/card.html?";

/** Where a sticker's QR points in a Home Assistant sidebar set to send cards: the part's card on
 * the server. Null anywhere else: Shop Mode links a label only after Send to phones. */
export function sidebarLink(shop: Shop | null | undefined): string | null {
  const automatic = shop?.fixed && shop.send ? shop.phone : null;
  return automatic && shop?.panel ? automatic + (shop.guest ? PUBLIC_CARD : shop.panel) : automatic;
}

/** A part's state on its card, from the record and what is left of it (status.ts). */
export function cardState(log: CutLog, status: Pick<Status, "stale" | "questions">): (t: Ticket) => string {
  const stale = new Set(status.stale.map((r) => r.sheet.no));
  const questions = new Set(status.questions.map((q) => q.part.id));
  return ({ s, p }) => (p.bad ? "Failed" : p.was ? "Reassigned" : questions.has(p.id) ? "Check piece" : log.interrupted || stale.has(s.no) ? "Do not cut" : s.cut ? "Confirmed" : "Planned");
}

/** Sends the record's labelled parts to the shop server, with each cabinet's assembly when the book
 * fits the record. Resolves to what to add to the message ("" when the steps went with pictures). */
export async function publishCards(o: { phone: string; log: CutLog; status: Status; tickets: Ticket[]; units: Units; book?: MakeBook; shop?: Shop | null; base?: string }): Promise<string> {
  const { log, status, tickets } = o;
  const address = phoneAddress(o.phone);
  if (!address) throw new Error("Check the phone address in Home Assistant.");
  const made = o.book ? await o.book().catch(() => null) : null;
  const fits = !!made?.book.cabinets.length && !log.interrupted && !status.stale.length && !status.questions.length && !status.failed.length &&
    bookFits(tickets, made.book, made.tags, [...status.done, ...status.left.map((l) => l.want)]);
  const ready = fits ? sendableBook(made!.book) : null;
  await sendToPhones(address, log, tickets, o.units, cardState(log, status), o.base ?? document.baseURI, ready?.book, o.shop?.guest ? o.shop.panel : undefined);
  return !ready ? " No matching assembly steps. Check the original project." : ready.pictures ? "" : " Steps are words only: too many pictures for one send.";
}

/** Only a validated HA panel can extend an origin. Keep legacy links compact. */
export function phoneLink(phone: string, scan: string): string {
  if (phone.endsWith(PUBLIC_CARD) && phoneAddress(phone.slice(0, -PUBLIC_CARD.length))) return phone + scan;
  const path = haPanel()?.path;
  if (path && phone.endsWith(path) && phoneAddress(phone.slice(0, -path.length))) return phone + "/P/" + scan;
  const base = phoneAddress(phone);
  if (!base) throw new Error("Give the phone address as http://name:port.");
  return `${base}/P/${scan}`.toUpperCase();
}

/** The shop server this page came from, or null. What it says is checked before it is used. */
export async function findShop(base = document.baseURI): Promise<Shop | null> {
  try {
    const r = await fetch(new URL("api/shop", base), { cache: "no-store", mode: "same-origin", redirect: "error" });
    if (!r.ok || !/^application\/json\b/.test(r.headers.get("content-type") ?? "")) return null;
    const v: unknown = await r.json();
    if (!v || typeof v !== "object") return null;
    const { send, phone, parts, fixed, bench, records, panel, guest, directCards } = v as Record<string, unknown>;
    if (typeof send !== "boolean" || !Number.isSafeInteger(parts)) return null;
    const route = panel === true && fixed === true && send ? haPanel()?.path : undefined;
    if (panel !== undefined && !route) return null;
    const address = route && phone === null ? phoneAddress(new URL(base).origin) : typeof phone === "string" ? phoneAddress(phone) : null;
    // Never infer a bare /P/ link from a hostname or an older server response.
    if (fixed && send && !route && (directCards !== true || !address?.startsWith("http://"))) return null;
    if (route && phone !== null && guest !== true) return null;
    if (guest !== undefined && (guest !== true || !route || !phone)) return null;
    if (fixed !== undefined && (fixed !== true || send !== !!address)) return null;
    return { send, phone: address, ...(route ? { panel: route } : {}), ...(guest ? {guest:true} : {}), parts: parts as number, ...(fixed ? { fixed: true } : {}), ...(fixed && records === true ? { records: true } : {}),
      ...(fixed && send && bench === true ? { bench: true } : {}) };
  } catch {
    return null;
  }
}

/** A part's card, from what its label says (ticketPdf.ts) and what Shop Mode knows. */
export function phonePart(t: Ticket, log: CutLog, units: Units, state: string) {
  const { s, p, label } = t;
  const [thick, w, l] = p.shape.s.map((a) => exactU(metres(a), units));
  const grain = label?.grain;
  const [, width, length] = s.size;
  const [x, y, pw, ph] = p.at;
  return {
    scan: t.scan, role: t.role, name: p.name, cab: p.cab ?? "Loose", ref: t.ref, tag: p.tag,
    size: [l, w, thick].join(" × "), stock: p.material ?? s.stock,
    face: label?.face || "Check plan", band: label?.band || "Check assembly drawing",
    grain: grain && grain !== "none" ? ((grain === "length") !== label!.turned ? "X" : "Y") : "check stock",
    rack: log.places?.[t.key] || undefined, bag: log.places?.[t.bag] || undefined, state,
    // The sheet as the label draws it, from the back: the front of the bed is at the bottom.
    ...(s.kind === "sheet" && !s.saw ? { map: { w: length, h: width, x, y, pw, ph } } : {}),
  };
}

/** A matching name and tag can survive a change of size, material or drilling. */
export function matchesTicket({ p }: Ticket, want: Want | undefined): boolean {
  return !!want && !p.bad && !p.was && p.tag === want.tag && p.name === want.name &&
    p.cab === want.cab && p.material === want.material && sameShape(p.shape, want.shape);
}

/** Check in both directions, including newly added parts of a labelled cabinet. */
export function bookFits(rows: readonly Ticket[], book: PhoneBook, tags: BookTags, wants?: readonly Want[]): boolean {
  const cabs = new Set(book.cabinets.map((c) => c.cab));
  if (cabs.size !== book.cabinets.length) return false;
  const byTag = wants && new Map(wants.map(w => [w.tag, w]));
  if (byTag && byTag.size !== wants?.length) return false;
  const seen = new Set<string>();
  const included = new Set<string>();
  for (const t of rows) {
    const { p } = t;
    if (!t.scan || p.was || p.bad) continue;
    const got = tags.get(p.tag);
    if (!got) {
      if (p.cab && cabs.has(p.cab)) return false;
      continue;
    }
    if (seen.has(p.tag) || got.cab !== p.cab || !(p.name === got.name || p.name.startsWith(`${got.name}, strip `))) return false;
    if (byTag && !matchesTicket(t, byTag.get(p.tag))) return false;
    seen.add(p.tag);
    included.add(got.cab);
  }
  for (const [tag, part] of tags) if (included.has(part.cab) && !seen.has(tag)) return false;
  return true;
}

/** Most of a book the box takes in one send, in characters of plain text: its limit is 4 MB, parts included (parts.mjs, MOST_BYTES). */
const MOST_BOOK = 3.5 * 1024 * 1024;

/** The book as it can be sent: whole, or with its steps in words alone when its pictures are too many for one send. */
export function sendableBook(book: PhoneBook, most = MOST_BOOK): { book: PhoneBook; pictures: boolean } {
  if (new Blob([JSON.stringify(book)]).size <= most) return { book, pictures: true };
  return {
    pictures: false,
    book: { ...book, cabinets: book.cabinets.map(({ cab, guides, steps }) => ({ cab, guides, steps: steps.map(({ title, text, tags, guides: how }) => ({ title, text, tags, ...(how ? { guides: how } : {}) })) })) },
  };
}

/** Sends the job's labelled parts to the box, with the assembly `book` when given. Resolves to how many it kept; a refusal is its one line. */
export async function sendToPhones(phone: string, log: CutLog, rows: Ticket[], units: Units, stateOf: (t: Ticket) => string, base = document.baseURI, book?: PhoneBook, panel?: string): Promise<number> {
  const address = phoneAddress(phone);
  if (!address) throw new Error("Give the phone address as http://name:port, like http://homeassistant.local:8765.");
  const parts = rows.filter((t) => t.scan).map((t) => phonePart(t, log, units, stateOf(t)));
  if (!parts.length) throw new Error("No labelled parts: export with Save labels and sheet order first.");
  let r: Response;
  try {
    r = await fetch(new URL("api/parts", base), {
      method: "PUT", mode: "same-origin", redirect: "error", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ v: 1, job: log.id, phone: address, parts, panel, ...(book ? { book } : {}) }),
    });
  } catch {
    throw new Error("The box did not answer. Check Sawpeoko is started in Home Assistant.");
  }
  if (!r.ok) throw new Error(((await r.text().catch(() => "")).trim().split("\n")[0] || `The box answered ${r.status}.`).slice(0, 200));
  const kept = ((await r.json().catch(() => null)) as { parts?: unknown } | null)?.parts;
  if (kept !== parts.length) throw new Error("The box gave an answer this app does not know: run npm run ha:app again.");
  // Check the saved card inside the same authenticated session. Never send
  // the session URL or a part lookup to the optional configured hostname.
  if (new URL(base).pathname.startsWith("/api/hassio_ingress/")) {
    const scan = parts[0].scan;
    const card = await fetch(new URL("P/" + scan, base).href, {
      method: "HEAD", mode: "same-origin", credentials: "same-origin", redirect: "error",
      referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!card?.ok || card.headers.get("X-Sawpeoko-Card") !== scan)
      throw new Error("Could not open the saved card. Reload Sawpeoko from the Home Assistant sidebar and retry.");
  }
  if (panel) {
    const scan = parts[0].scan;
    const check = async (path: string) => {
      const r = await fetch(new URL(path,base), { cache:"no-store", mode:"same-origin", credentials:"omit",
        redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error();
      return r;
    };
    try {
      const page = await check(PUBLIC_CARD + scan);
      if (!(await page.text()).includes("<title>Sawpeoko part card</title>")) throw new Error();
      const card = await (await check("/local/sawpeoko/" + scan + ".json")).json();
      if (card?.scan !== scan || card?.panel !== panel) throw new Error();
    } catch {
      throw new Error("Home Assistant could not open the read-only card. If this is the first use of www, restart Home Assistant once and try again.");
    }
  }
  return parts.length;
}
