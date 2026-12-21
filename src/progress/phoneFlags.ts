// What phones reported on a job's pieces (docs/HOME-ASSISTANT.md, "Report a piece from its sticker"), as the shop server keeps it.
export const STATES = ["Complete", "Open", "Broken", "Needs re-pass"] as const;
export type Flag = { state: (typeof STATES)[number]; note: string; at: string };
export type Flags = Map<string, Flag>;
const SCAN = /^SHOP-[0-9A-F]{64}$/;

/** The server's reports, checked: one it does not know refuses them all, never half read. */
export function readFlags(data: unknown): Flags {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("reports");
  const out: Flags = new Map();
  for (const [scan, r] of Object.entries(data as Record<string, { state?: unknown; note?: unknown; at?: unknown } | null>)) {
    if (!SCAN.test(scan) || !r || !(STATES as readonly unknown[]).includes(r.state) || typeof r.note !== "string" || r.note.length > 200 ||
        typeof r.at !== "string" || !Number.isFinite(Date.parse(r.at))) throw new Error("reports");
    out.set(scan, { state: r.state as Flag["state"], note: r.note, at: r.at });
  }
  return out;
}

/** A piece a phone set aside: someone has to look at it. */
export const needsLook = (f: Flag | undefined): f is Flag => f?.state === "Broken" || f?.state === "Needs re-pass";

/** How many of these labels a phone has flagged. */
export function flagged(flags: Flags | null | undefined, scans: Iterable<string>): number {
  if (!flags) return 0;
  let n = 0;
  for (const s of scans) if (needsLook(flags.get(s))) n++;
  return n;
}

/** One request to the sidebar's bench route. */
export function bench(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  return fetch(new URL("api/bench", document.baseURI), {
    method: "POST", mode: "same-origin", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal, cache: "no-store",
  });
}

/** The job's reports, or null when the server keeps none for it or cannot be reached. Never throws. */
export async function fetchFlags(job: string, signal?: AbortSignal): Promise<Flags | null> {
  try {
    const r = await bench({ job, action: "refresh" }, signal);
    if (!r.ok) return null;
    return readFlags(((await r.json()) as { reports?: unknown }).reports);
  } catch {
    return null;
  }
}

/** What can be done at the computer with a Broken report: its sheet is not confirmed cut yet, it is in the recut queue already, or it can go there. */
export type Recut = "confirm" | "queued" | "ready";

/** A label as these helpers need it (src/progress/tickets.ts gives more). */
export interface Flagged {
  scan: string;
  s: { cut?: string };
  p: { bad?: 1; was?: unknown };
}

/** Where a Broken piece stands. A piece taken for another part (`was`) is not this label's piece any more: nothing to recut. */
export function recutOf(t: Flagged): Recut | null {
  if (t.p.was) return null;
  if (t.p.bad) return "queued";
  return t.s.cut ? "ready" : "confirm";
}

/** How many of these labels still need someone to look: flagged by a phone and not in the recut queue already. */
export function toCheck(flags: Flags | null | undefined, tickets: Iterable<Flagged>): number {
  if (!flags) return 0;
  let n = 0;
  for (const t of tickets) if (t.scan && needsLook(flags.get(t.scan)) && !t.p.bad) n++;
  return n;
}
