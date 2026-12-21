import printer from "virtual:sawpeoko-printer";
import type { Roll } from "./b1Label";
import { bytesToBase64, encodeStickerPng } from "../render/png";

type Draw = (index:number)=>{title:string; canvas:HTMLCanvasElement};

/** The stickers as a list to pick from, each a one-bit image, and the size they are drawn at. */
async function stickerList(count:number, draw:Draw, selected:number) {
  const select=document.createElement("select");
  select.setAttribute("aria-label","Sticker to print");
  let width=0, height=0;
  for (let i=0;i<count;i++) {
    const {title,canvas}=draw(i);
    width=canvas.width;
    height=canvas.height;
    const pixels=canvas.getContext("2d")!.getImageData(0,0,width,height);
    const png=await encodeStickerPng(width,height,pixels.data);
    select.add(new Option(title,"data:image/png;base64,"+bytesToBase64(png),i===selected,i===selected));
  }
  return { select, width, height };
}

// Only text and freshly encoded one-bit images cross into the print file. `also`: the same
// stickers drawn for other rolls, kept hidden until the printer reports one of them (localPrint.ts).
export async function printFile(roll:Roll, count:number, draw:Draw, selected:number, also:{roll:Roll; draw:Draw}[]=[]) {
  const { select, width, height } = await stickerList(count, draw, selected);
  let others="";
  for (const o of also) {
    const other = await stickerList(count, o.draw, selected);
    other.select.hidden=true;
    other.select.dataset.roll=String(o.roll.across);
    other.select.dataset.width=String(other.width);
    other.select.dataset.height=String(other.height);
    others+=other.select.outerHTML;
  }
  const nonce=bytesToBase64(crypto.getRandomValues(new Uint8Array(18)));
  const license=document.createElement("pre");
  license.textContent=printer.license;
  return new TextEncoder().encode(`<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; worker-src blob:; form-action 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sawpeoko · B1 Pro</title>
<style nonce="${nonce}">
body{margin:5vh auto;max-width:600px;padding:18px;font:17px/1.45 system-ui;color:#142828;background:#f2f4ef}
h1{font-size:26px;margin:0}button,select{font:inherit;border:1px solid #587676;border-radius:6px;padding:10px;margin:6px 0}
select{width:100%;background:white}button{background:#075955;color:white;cursor:pointer}button:disabled{opacity:.55}
img{display:block;max-width:100%;height:auto;border:1px solid #a8b4ab;border-radius:7px;margin:16px auto}
details{font-size:12px;margin-top:36px}pre{white-space:pre-wrap}
</style>
<body data-roll="${roll.across}">
<h1>Sawpeoko · B1 Pro</h1>
<strong>${roll.across} × ${roll.feed} mm · ${count} sticker${count===1?"":"s"}</strong>
${select.outerHTML}${others}
<img width="${width}" height="${height}" alt="Sticker preview">
<p role="status">Open this file in Chrome or Edge.</p>
<button hidden id="usb">Connect USB</button> <button hidden id="ble">Connect Bluetooth</button>
<button hidden id="one">Print this sticker</button> <button hidden id="all">Print all (${count})</button>
<button hidden id="stop">Stop sending</button> <button hidden id="disconnect">Disconnect</button>
<details><summary>Printer driver license</summary>${license.outerHTML}</details>
<script nonce="${nonce}">${printer.code}</script>`);
}
