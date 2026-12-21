import { labelQr } from "./labelQr";
import { getPrinterMetaByModel, PrinterModel } from "@mmote/niimbluelib";
import { batchCode } from "../io/batch";
import qr from "qrcode-generator";
import { exactU, type Units } from "../nesting/format";
import { phoneLink } from "./phones";
import { metres } from "./shape";
import type { Ticket } from "./tickets";

export const rolls = [{ across: 40, feed: 20 }, { across: 50, feed: 30 }] as const;
export type Roll = typeof rolls[number];

// Niimbell 6a9fbb2, RfidIdentifier.calculateLabelProps. B1 Pro feeds from the top.
// The roll can be wider than the head. Only full bytes fit across it.
export function raster(roll: Roll) {
  const head = getPrinterMetaByModel(PrinterModel.B1_PRO)!;
  const dots = head.dpi / 25.4;
  const across = Math.min(head.printheadPixels, roll.across * dots);
  return { width: Math.floor(across / 8) * 8, height: Math.floor(roll.feed * dots) };
}

/** The roll and layout the shop server keeps for a job (Shop Mode's Save roll and layout); with
 * `layout`, saves it first. Null: none saved. */
export async function readLayout(job:string, layout?:{across:number;idFirst:boolean}) {
  const response = await fetch(new URL("api/bench", document.baseURI), {
    method:"POST", mode:"same-origin", redirect:"error", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({job,action:layout?"saveLabel":"label",layout}), cache:"no-store",
  });
  if (!response.ok) throw new Error();
  const saved = (await response.json()).layout;
  if (saved === null) return null;
  const roll = rolls.find(r=>r.across===saved.across);
  if (!roll || typeof saved.idFirst!=="boolean") throw new Error();
  return {roll,idFirst:saved.idFirst as boolean};
}

const LAYOUT_KEY = "sawpeoko.labelLayout";

/** The roll and layout last saved or opened in Shop Mode on this computer: a job with none of its
 * own starts on it, and an export draws its stickers on it. Null: none kept, or not one made here. */
export function lastLayout(): { roll: Roll; idFirst: boolean } | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null");
    const o = kept && typeof kept === "object" ? (kept as Record<string, unknown>) : null;
    const roll = rolls.find((r) => r.across === o?.across);
    return roll && typeof o?.idFirst === "boolean" ? { roll, idFirst: o.idFirst } : null;
  } catch {
    return null;
  }
}

export function keepLayout(roll: Roll, idFirst: boolean) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ across: roll.across, idFirst }));
  } catch {
    // Storage off: the next job starts on the first roll, as before.
  }
}

export function sticker(t: Ticket, units: Units, phone: string | null) {
  if (!t.scan || t.p.bad || t.p.was) throw new Error("Select original, indexed pieces only.");
  const [thick, width, length] = t.p.shape.s.map(v => exactU(metres(v), units));
  return {
    role: t.role, name: t.p.name, cabinet: t.p.cab || "Loose", ref: t.ref,
    size: [length, width, thick].join(" × "), band: t.label?.band || "Check drawing",
    code: phone ? phoneLink(phone, t.scan) : t.scan,
  };
}

export function renderLabel(t: Ticket, units: Units, phone: string | null, roll: Roll, idFirst = false) {
  const item = sticker(t, units, phone);
  const canvas = document.createElement("canvas");
  const { width, height } = raster(roll);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot draw a label. Try the PDF.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "black";

  const symbol = qr(0, "M");
  labelQr(symbol, item.code);
  const n = symbol.getModuleCount();
  const margin = 12;
  const inner = width - 2 * margin;
  const top = Math.round((height - 2 * margin) * 0.69);
  const side = Math.min(top + 2 * margin, Math.floor(width * 0.42));
  const pitch = Math.floor(side / (n + 8));
  if (pitch < 3) throw new Error("QR too dense. Use a shorter phone address or a larger roll.");
  const x = width - Math.ceil((side + n * pitch) / 2);
  const y = margin + Math.floor((top - n * pitch) / 2);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (symbol.isDark(r, c)) ctx.fillRect(x + c * pitch, y + r * pitch, pitch, pitch);
  }

  // Keep the complete batch, sheet and tag even when the names need shortening.
  const left = width - side - margin;
  ctx.textBaseline = "middle";
  const line = (text: string, center: number, max: number, size: number, bold = false, fallback?: string) => {
    let px = Math.round(size);
    do {
      ctx.font = (bold ? "bold " : "") + px + "px Arial, sans-serif";
    } while (ctx.measureText(text).width > max && px-- > 20);
    if (ctx.measureText(text).width > max) {
      if (!fallback) throw new Error("Label text too long. Check the part tag or use the PDF.");
      if (fallback === "…") {
        const chars = Array.from(text).slice(0, 64);
        while (chars.length && ctx.measureText(chars.join("") + "…").width > max) chars.pop();
        text = chars.join("") + "…";
      } else text = fallback;
    }
    ctx.fillText(text, margin, Math.round(center));
  };
  if (idFirst) {
    line(item.role, margin + top * .16, left, top * .31, true, "…");
    line(item.name, margin + top * .44, left, top * .21, true, "…");
    line(item.cabinet, margin + top * .65, left, top * .17, false, "…");
    line(item.ref, margin + top * .88, left, top * .2, true);
  } else {
    const place = (t.s.kind === "board" ? "Board " : "Sheet ") + t.s.no + " · #" + t.p.tag;
    line(item.name, margin + top * .16, left, top * .32, true, "…");
    line(item.cabinet, margin + top * .45, left, top * .23, false, "…");
    line(place, margin + top * .69, left, top * .19, true);
    line("Batch " + batchCode(t.s.batch!), margin + top * .9, left, top * .15);
  }
  const bottom = height - top - 2 * margin;
  line(item.size, margin + top + bottom * .28, inner, bottom * .4, true);
  line("Band · " + item.band, margin + top + bottom * .79, inner, bottom * .36, false, "Band · Check drawing");

  return monochrome(canvas,ctx);
}

// Independent of a project or batch. Never put an actual part ID on a test.
export function testSticker(roll: Roll) {
  const { width, height } = raster(roll);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot draw the test sticker.");
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,width,height);
  ctx.lineWidth = 3;
  ctx.strokeRect(20,20,width-40,height-40);
  ctx.fillStyle = "black";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 65px Arial, sans-serif";
  ctx.fillText("TEST",width/2,height*.39);
  ctx.font = "bold 28px Arial, sans-serif";
  ctx.fillText("B1 Pro  /  "+roll.across+" × "+roll.feed+" mm",width/2,height*.68);
  return monochrome(canvas,ctx);
}

function monochrome(canvas:HTMLCanvasElement, ctx:CanvasRenderingContext2D) {
  const {width,height}=canvas;
  // The single-color encoder treats any non-white pixel as black. Threshold the
  // antialiased type once so the preview, exported image and print agree.
  const pixels = ctx.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i+1] = data[i+2] = data[i] < 128 ? 0 : 255;
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

// Niimbell's ExportedLabelTemplate. A single image keeps the QR on integer dots
// and prevents project text from being interpreted as template variables.
export async function niimbellLabel(title: string, canvas: HTMLCanvasElement, compact: boolean) {
  const { width, height } = canvas;
  // Niimbell imports into browser storage. A kitchen's worth of ordinary
  // canvas PNGs exceeded that storage even in an empty browser.
  let src: string;
  if (compact) {
    const { bytesToBase64, encodeStickerPng } = await import("../render/png");
    const pixels = canvas.getContext("2d")!.getImageData(0,0,width,height);
    src = "data:image/png;base64," + bytesToBase64(await encodeStickerPng(width,height,pixels.data));
  } else src = canvas.toDataURL();
  return {
    title, label: { printDirection: "top", size: { width, height }, shape: "rect" },
    canvas: { version: "7.4.0", objects: [{
      type: "Image", originX: "left", originY: "top", left: 0, top: 0, width, height, src,
    }] },
  };
}
