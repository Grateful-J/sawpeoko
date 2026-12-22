// Each new sheet's stickers, for its folder in a Carbide Create export (src/io/jobFolder.ts): the
// stickers Shop Mode prints for that sheet, made from the record the export is about to write, as a
// B1 Pro print page that opens from disk (printFile.ts). In a Home Assistant sidebar set to send
// cards, each QR opens the part's card on that server. The roll and layout are the job's on the
// server, else the ones last used in Shop Mode here, which the export then saves for the job. Each
// page also carries the stickers drawn for the other roll, so the roll in the printer is the one used.
import type { Units } from "../nesting/format";
import { lastLayout, readLayout, renderLabel, rolls, type Roll } from "./b1Label";
import { findShop, sidebarLink, type Shop } from "./phones";
import { printFile } from "./printFile";
import type { CutLog } from "./record";
import { ticket, type Ticket } from "./tickets";

/** The page's name in the sheet's folder; Print labels.command opens it. */
export const LABELS_PAGE = "Labels - B1 Pro.html";

/** The stickers of each of this export's sheets with a file, by the sheet's number, in the order the
 * parts are on it: what Shop Mode would print for them (an original piece with a scan code). */
export function sheetTickets(plan: CutLog, batch: string): Map<number, Ticket[]> {
  const out = new Map<number, Ticket[]>();
  for (const s of plan.sheets) {
    if (s.batch !== batch || !s.file || s.cut) continue;
    const rows = s.parts.map((p) => ticket(s, p)).filter((t) => t.scan && !t.p.bad && !t.p.was);
    if (rows.length) out.set(s.no, rows);
  }
  return out;
}

export interface SheetLabels {
  /** Each sheet's print page, by its number. */
  pages: Map<number, Uint8Array>;
  /** A sheet whose stickers could not be drawn, and why: its folder has none. */
  missed: { no: number; why: string }[];
  /** Where the QRs point (the server's cards), or null: a plain scan code Shop Mode finds. */
  link: string | null;
  shop: Shop | null;
  roll: Roll;
  idFirst: boolean;
  /** The server holds this roll and layout for the job: nothing to save. */
  kept: boolean;
  /** The roll and layout were chosen (the server's or Shop Mode's here), not the first choice by default:
   * only a chosen one is saved for the job. */
  chosen: boolean;
}

/** Every page, drawn as Shop Mode draws them. Needs the page's canvas: the export runs in the app. */
export async function sheetLabels(plan: CutLog, batch: string, units: Units): Promise<SheetLabels> {
  const shop = await findShop();
  const link = sidebarLink(shop);
  // The roll and layout Shop Mode keeps for this job on the server; else the last used here, as
  // Shop Mode opens a job with none of its own; else its first choice.
  const saved = shop?.records ? await readLayout(plan.id).catch(() => null) : null;
  const layout = saved ?? lastLayout();
  const roll = layout?.roll ?? rolls[0];
  const idFirst = layout?.idFirst ?? false;
  const pages = new Map<number, Uint8Array>();
  const missed: SheetLabels["missed"] = [];
  for (const [no, rows] of sheetTickets(plan, batch)) {
    const on = (r: Roll) => (i: number) => ({ title: [rows[i].ref, rows[i].p.cab, rows[i].p.name].filter(Boolean).join(" · "), canvas: renderLabel(rows[i], units, link, r, idFirst) });
    const also = rolls.filter((r) => r.across !== roll.across).map((r) => ({ roll: r, draw: on(r) }));
    // One sticker that cannot be drawn leaves that sheet without its page, not the job without its files.
    try {
      pages.set(no, await printFile(roll, rows.length, on(roll), 0, also));
    } catch (e) {
      missed.push({ no, why: e instanceof Error ? e.message : String(e) });
    }
  }
  return { pages, missed, link, shop, roll, idFirst, kept: !!saved, chosen: !!layout };
}
