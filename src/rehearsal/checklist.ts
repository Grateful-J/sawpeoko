import { fit, PdfDoc, textWidth, type RGB } from "../cutlist/pdf";
import type { navigation } from "./navigation";
import type { Finding } from "./review";

const ink: RGB = [25, 52, 59],
  ocean: RGB = [11, 103, 105],
  white: RGB = [255, 255, 255];
const warning: RGB = [136, 62, 11];

type Job = { title: string; now: Date; layout: string; total: number; filter: string };

// Keep long unbroken labels intact across lines. A tag or a measurement can
// be the last thing in a line and still matters at the bench.
function lines(text: string, width: number, bold = false) {
  const result: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (textWidth(next, 10, bold) <= width) {
      line = next;
      continue;
    }
    if (line) result.push(line);
    line = "";
    for (const ch of word) {
      if (textWidth(line + ch, 10, bold) > width) {
        result.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) result.push(line);
  return result;
}

export function checklist(job: Job, groups: ReadonlyMap<string, Finding[]>, nav: ReturnType<typeof navigation>) {
  const count = [...groups.values()].reduce((n, r) => n + r.length, 0);
  if (!count || count > job.total) throw Error("Choose at least one item or show all checks.");
  const partial = !!job.filter.trim() || count !== job.total;
  const pdf = new PdfDoc({ title: "Assembly checklist" });
  const scope = (partial ? "FILTERED" : "WHOLE JOB") + "    /    " + count + " of " + job.total + " items";
  const stamp = job.now.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  let page = 0,
    y = 0;
  function start() {
    const p = pdf.page();
    p.rectRGB(0, 720, 612, 72, { fill: ink });
    p.textRGB(32, 766, fit(job.title, 10, 350), 10, { rgb: white });
    p.textRGB(580, 766, "SHOP    /    " + String(++page).padStart(2, "0"), 10, { bold: true, rgb: white, align: "right" });
    p.textRGB(32, 735, "Assembly checklist", 21, { rgb: white, bold: true });
    p.textRGB(580, 736, scope, 11, { rgb: white, bold: true, align: "right" });
    p.text(32, 700, fit(job.layout, 9, 390), 9);
    p.text(580, 700, stamp, 9, { align: "right" });
    if (partial)
      p.textRGB(32, 683, fit(job.total - count + " left off this print    /    Filter    " + job.filter.trim(), 10, 506, true), 10, {
        bold: true,
        rgb: warning,
      });
    p.line(32, 47, 580, 47, 0.5, 0.6);
    p.text(32, 30, "Review only. Check fit, hardware and stock in the shop. Simulate the final files in Carbide Create.", 9);
    y = partial ? 658 : 674;
    return p;
  }
  let p = start();
  for (const [kind, rows] of groups) {
    if (!rows.length) continue;
    const shared = rows.length > 1 && rows.every((r) => r.text === rows[0].text);
    const note = shared ? lines(rows[0].text, 505) : [];
    function section(continued: boolean) {
      p.rectRGB(32, y - 7, 548, 21, { fill: [228, 241, 239] });
      p.textRGB(40, y, kind + (continued ? "   /   continued" : "") + "    ·    " + rows.length, 11, { bold: true, rgb: ocean });
      y -= 23;
      for (const line of note) {
        p.text(40, y, line, 10);
        y -= 12;
      }
      if (note.length) y -= 6;
    }
    if (note.length > 18) throw Error("A group note is too long to print. Check it on screen.");
    const prepared = rows.map((row) => {
      const location = nav.stock(row.tag);
      const step = nav.target(row);
      const where = [location, step >= 0 ? "Step " + (step + 1) : ""].filter(Boolean).join("   /   ");
      const label = lines(row.item, where ? 345 : 465, true);
      const detail = shared ? [] : lines(row.text, 505);
      const height = 12 * (label.length + detail.length) + (shared ? 6 : 8);
      return { where, label, detail, height };
    });
    // Keep short groups on one page when possible, especially repetitive hand checks.
    const sectionHeight = 30 + note.length * 12 + prepared.reduce((sum, r) => sum + r.height, 0);
    if (sectionHeight <= (partial ? 606 : 622) && y - sectionHeight < 52) p = start();
    let first = true;
    for (const { where, label, detail, height } of prepared) {
      if (height + note.length * 12 > 535) throw Error("A finding is too long to print. Check it on screen.");
      if (y - height - (first ? 30 + note.length * 12 : 0) < 52) {
        p = start();
        section(!first);
      } else if (first) section(false);
      first = false;
      p.rect(34, y - 1, 9, 9, { stroke: 0.32 });
      if (where) p.textRGB(578, y, where, 9, { align: "right", bold: true, rgb: ocean });
      for (const line of label) {
        p.text(53, y, line, 10, { bold: true });
        y -= 12;
      }
      for (const line of detail) {
        p.text(53, y, line, 10);
        y -= 12;
      }
      y -= shared ? 6 : 8;
    }
    y -= 12;
  }
  return pdf.bytes();
}
