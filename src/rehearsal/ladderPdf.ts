import { fit, textWidth, PdfDoc, type RGB } from "../cutlist/pdf";
import { diagonal, isStrut, shopLength, shopMark } from "./ladderMarks";
import { crosscuts, type Ladders, type Member } from "./ladders";

const ink: RGB = [25, 52, 59],
  ocean: RGB = [11, 103, 105],
  sand: RGB = [251, 215, 152],
  mist: RGB = [192, 226, 221];
const color = (m: Member) => (isStrut(m) ? sand : mist);
const white: RGB = [255, 255, 255];

export function ladderPdf(l: Ladders, kerf: number | null, title: string) {
  const sticks = crosscuts(l, kerf);
  const pdf = new PdfDoc({ title: "Ladder saw plan" });
  let page = 0;
  function start(heading: string, sub: string) {
    const p = pdf.page();
    p.rectRGB(0, 710, 612, 82, { fill: ink });
    p.textRGB(32, 764, fit(title, 10, 382), 10, { rgb: white });
    p.textRGB(580, 764, "SHOP    /    " + String(++page).padStart(2, "0"), 10, { bold: true, rgb: white, align: "right" });
    p.textRGB(32, 730, heading, 22, { bold: true, rgb: white });
    p.text(32, 687, sub, 10, { bold: true });
    p.line(32, 47, 580, 47, 0.5, 0.6);
    p.text(32, 28, "Use a 1/16 in tape. For ~ marks, transfer the actual fit. Mark both ends. Fit -S struts between the two plain rails.", 9);
    return p;
  }
  const blade = kerf === null ? "" : +(kerf * 1000).toFixed(3) + " mm (calipers)";
  const planning = "PLANNING ONLY    /    Measure saw kerf first. Waste includes blade cuts.";
  let p = start("Ladders   /   Crosscuts", kerf === null ? planning : "SAW KERF    /    " + blade + "    ·    One cut per part, including the last.");
  function heading(y: number, name: string, sizes: string) {
    const size = Math.min(10, 420 / textWidth(sizes, 1, true));
    const room = 548 - textWidth(sizes, size, true) - 12;
    p.textRGB(32, y, fit(name, 14, room, true), 14, { bold: true, rgb: ocean });
    p.text(580, y, sizes, size, { bold: true, align: "right" });
  }
  let y = 660;
  const sub = "Square one end. Measure each part from a fresh end. Keep the blade on the waste side.";
  const continued = kerf === null ? planning : "Kerf " + blade + "    /    " + sub;
  for (const { stock: s, parts, left } of sticks) {
    if (y - 123 - 20 * Math.min(24, parts.length) < 54) {
      p = start("Ladders   /   Crosscuts", continued);
      y = 660;
    }
    heading(y, "B" + s.index + "    " + s.stock, "Stock  " + [s.thickness, s.width, s.length].map(shopLength).join("  ×  "));
    p.text(32, y - 18, "Reserve " + shopLength(s.trim) + " at each end.", 10);
    p.text(580, y - 18, kerf === null ? "Waste incl. cuts   " + shopLength(left) : "Kerf " + blade + "   /   usable rest " + shopLength(left), 10, { align: "right" });
    const scale = 548 / s.length;
    p.rect(32, y - 57, 548, 29, { fill: 0.92, stroke: 0.65 });
    parts.forEach((m, i) => {
      const x = 32 + m.start * scale,
        width = m.length * scale;
      p.rectRGB(x, y - 57, width, 29, { fill: color(m), stroke: ink, width: 0.6 });
      if (width > 17) p.text(x + width / 2, y - 46, String(i + 1), 10, { bold: true, align: "center" });
    });
    y -= 79;
    p.text(33, y, "CUT", 9).text(86, y, "TAG", 9).text(146, y, "FRAME  /  MEMBER", 9).text(580, y, "FINISHED LENGTH", 9, { align: "right" });
    for (const [i, m] of parts.entries()) {
      y -= 20;
      if (y < 80) {
        p = start("B" + s.index + "   /   Continued", continued);
        y = 650;
      }
      p.line(32, y + 14, 580, y + 14, 0.4, 0.8).rect(33, y, 9, 9, { stroke: 0.25 });
      p.text(52, y, String(i + 1), 10).text(86, y, shopMark(m), 10, { bold: true });
      p.text(146, y, fit(m.frame.replace(/^Base frame /, "") + "    /    " + m.label.replace(/^Sleeper /, "Strut "), 10, 232), 10);
      p.text(580, y, shopLength(m.length), 11, { bold: true, align: "right" });
    }
    y -= 20;
    p.text(
      32,
      y,
      kerf === null ? "Measure from each fresh end. Keep all " + parts.length + " blade cuts and any extra cleanup within the waste above." : sub,
      9,
      { gray: 0.27 },
    );
    y -= 38;
  }
  for (const a of l.ladders) {
    if (page === 1 || y < 344 || a === l.ladders[0]) {
      p = start("Ladders   /   Top view", "Front rail nearest you. Mark strut LEFT edges along both rails from the same left end.");
      y = 656;
    }
    const { front: f, back: b, sleepers } = a;
    const depth = b.y + b.d - f.y;
    heading(y, a.name, shopLength(f.w) + " wide  ×  " + shopLength(depth) + " deep  ×  " + shopLength(a.height) + " high");
    const scale = Math.min(278 / f.w, 182 / depth);
    const x = 32 + (278 - f.w * scale) / 2;
    const bottom = y - 213 + (182 - depth * scale) / 2;
    for (const m of [f, b, ...sleepers]) {
      const left = x + (m.x - f.x) * scale,
        low = bottom + (m.y - f.y) * scale;
      p.rectRGB(left, low, m.w * scale, m.d * scale, { stroke: ink, fill: color(m), width: 0.7 });
      if (m !== f && m !== b && m.w * scale > 5)
        p.text(left + (m.w * scale) / 2, low + (m.d * scale) / 2 - 3, String(sleepers.indexOf(m) + 1), 7, { align: "center", bold: true });
    }
    p.text(171, bottom + depth * scale + 6, "BACK   #" + b.tag, 9, { bold: true, align: "center" });
    p.text(171, bottom - 14, "FRONT   #" + f.tag, 9, { bold: true, align: "center" });
    p.text(328, y - 28, "Both rails    " + shopLength(f.length), 10, { bold: true });
    p.text(328, y - 45, "Struts    " + shopLength(sleepers[0].length), 10, { bold: true });
    p.text(328, y - 71, "NO.     TAG                  FROM LEFT END", 9, { gray: 0.28 });
    let line = y - 90;
    for (const [i, m] of sleepers.entries()) {
      if (line < y - 220) throw new Error("Too many sleepers to label clearly. Split the ladder.");
      p.text(328, line, String(i + 1), 10).text(357, line, shopMark(m), 10, { bold: true });
      p.text(580, line, shopLength(m.x - f.x), 10, { align: "right" });
      line -= 16;
    }
    p.text(32, y - 238, "Butt -S struts between rails on edge. Align left marks. Dry fit before fastening through the rails.", 9);
    p.text(32, y - 255, "Across outside corners    " + diagonal(Math.hypot(f.w, depth)) + "    ·    Compare both diagonals before fastening.", 10);
    p.line(32, y - 268, 580, y - 268, 0.6, 0.6);
    y -= 306;
  }
  return pdf.bytes();
}
