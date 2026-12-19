// Part cards on phones (docs/HOME-ASSISTANT.md): the job's parts go to the shop server, and a
// label printed after that carries a link a phone camera opens. Only when the app itself is
// served by the shop server: anywhere else there is no box to send to and labels are as before.
import { exactU, type Units } from "../nesting/format";
import { metres } from "./shape";
import type { BookTags, PhoneBook } from "../plans/phoneBook";
import type { CutLog } from "./record";
import type { Ticket } from "./tickets";

/** Scheme, host and port only, as the shop server takes it (packages/shop-server/parts.mjs). */
const PHONE = /^https?:\/\/[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;

export type Shop = { send: boolean; phone: string | null; fixed?: boolean; parts: number };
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

/**
 * The link a label's QR holds. Upper case on purpose: the QR stays in alphanumeric mode, as small
 * as the plain code, and names, schemes and the card's path do not care about case.
 */
export function phoneLink(phone: string, scan: string): string {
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
    const { send, phone, parts, fixed } = v as Record<string, unknown>;
    if (typeof send !== "boolean" || !Number.isSafeInteger(parts)) return null;
    const address = typeof phone === "string" ? phoneAddress(phone) : null;
    if (fixed !== undefined && (fixed !== true || send !== !!address)) return null;
    return { send, phone: address, parts: parts as number, ...(fixed ? { fixed: true } : {}) };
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
    map: { w: length, h: width, x, y, pw, ph },
  };
}

/**
 * Whether the assembly book was made from the nest these labels were printed from: every labelled part the book has a label
 * for is that piece of that cabinet, and no part of a cabinet in the book is missing from it. Else the nest changed since the
 * batch and the steps would point at the wrong pieces: they are not sent.
 */
export function bookFits(rows: readonly Ticket[], book: PhoneBook, tags: BookTags): boolean {
  const cabs = new Set(book.cabinets.map((c) => c.cab));
  return rows.filter((t) => t.scan && !t.p.was).every(({ p }) => {
    const got = tags.get(p.tag);
    if (!got) return !p.cab || !cabs.has(p.cab);
    return got.cab === p.cab && (p.name === got.name || p.name.startsWith(`${got.name}, strip `));
  });
}

/** Sends the job's labelled parts to the box, with the assembly `book` when given. Resolves to how many it kept; a refusal is its one line. */
export async function sendToPhones(phone: string, log: CutLog, rows: Ticket[], units: Units, stateOf: (t: Ticket) => string, base = document.baseURI, book?: PhoneBook): Promise<number> {
  const address = phoneAddress(phone);
  if (!address) throw new Error("Give the phone address as http://name:port, like http://homeassistant.local:8765.");
  const parts = rows.filter((t) => t.scan).map((t) => phonePart(t, log, units, stateOf(t)));
  if (!parts.length) throw new Error("No labelled parts: export with Include batch index first.");
  let r: Response;
  try {
    r = await fetch(new URL("api/parts", base), {
      method: "PUT", mode: "same-origin", redirect: "error", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ v: 1, job: log.id, phone: address, parts, ...(book ? { book } : {}) }),
    });
  } catch {
    throw new Error("The box did not answer. Check Sawpeoko is started in Home Assistant.");
  }
  if (!r.ok) throw new Error(((await r.text().catch(() => "")).trim().split("\n")[0] || `The box answered ${r.status}.`).slice(0, 200));
  const kept = ((await r.json().catch(() => null)) as { parts?: unknown } | null)?.parts;
  if (kept !== parts.length) throw new Error("The box gave an answer this app does not know: run npm run ha:app again.");
  return parts.length;
}
