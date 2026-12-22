// Bundled as a standalone script for the saved job. No editor, project,
// server URL or network requests. Only the user can start a print.
import { instantiateClient, type NiimbotAbstractClient } from "@mmote/niimbluelib";
import { connect, printerMessage, printRoll } from "./printRoll";

const button = (id:string) => document.querySelector<HTMLButtonElement>("#"+id)!;
const preview = document.querySelector("img")!;
const info = document.querySelector("p")!;
const heading = document.querySelector("strong");
const usb = button("usb"), ble = button("ble"), one = button("one"), all = button("all");
const disconnect = button("disconnect"), stop = button("stop");
type Roll = {across:40;feed:20}|{across:50;feed:30};
const rollOf = (across?:string):Roll => across==="50" ? {across:50,feed:30} : {across:40,feed:20};
// A page can carry the same stickers drawn for each roll (sheetLabels.ts): the first is shown, a
// hidden one per other roll waits for a printer that reports that roll.
interface Stickers { select:HTMLSelectElement; roll:Roll; width:number; height:number }
const first = document.querySelector("select")!;
const sets:Stickers[] = [
  { select:first, roll:rollOf(document.body.dataset.roll), width:Number(preview.getAttribute("width")), height:Number(preview.getAttribute("height")) },
  ...[...document.querySelectorAll<HTMLSelectElement>("select[data-roll]")].filter(s=>s!==first)
    .map(select=>({ select, roll:rollOf(select.dataset.roll), width:Number(select.dataset.width), height:Number(select.dataset.height) })),
];
let set = sets[0];
let choice = set.select;
let roll = set.roll;
const count = choice.length;
const sizes = sets.map(s=>`${s.roll.across} × ${s.roll.feed}`).join(" or ");
/** Shows the stickers drawn for this roll, on the same sticker. */
function use(next:Stickers) {
  if (next===set) return;
  next.select.selectedIndex = choice.selectedIndex;
  choice.hidden = true;
  next.select.hidden = false;
  set = next; choice = next.select; roll = next.roll;
  document.body.dataset.roll = String(roll.across);
  preview.setAttribute("width", String(next.width));
  preview.setAttribute("height", String(next.height));
  if (heading) heading.textContent = heading.textContent!.replace(/^\d+ × \d+ mm/, `${roll.across} × ${roll.feed} mm`);
  show();
}
let client:NiimbotAbstractClient|undefined;
let printing:AbortController|undefined;
function controls(busy=false) {
  usb.hidden = !!client || !("serial" in navigator);
  ble.hidden = !!client || !("bluetooth" in navigator);
  usb.disabled = ble.disabled = disconnect.disabled = one.disabled = all.disabled = choice.disabled = busy;
  disconnect.hidden = one.hidden = !client;
  all.hidden = !client || count<2;
  stop.hidden = !printing;
}
function show() {
  preview.src = choice.value;
  preview.alt = choice.selectedOptions[0].text;
}
async function pair(type:"serial"|"bluetooth") {
  controls(true);
  info.textContent = type==="serial" ? "Choose B1 Pro or usbmodem in the port list." : "Choose B1 Pro.";
  const device = instantiateClient(type);
  try {
    const size = await connect(device);
    const fit = size && sets.find(s=>s.roll.across===size.across && s.roll.feed===size.feed);
    if (size && !fit)
      throw new Error(sets.length>1 ? `The printer reports ${size.across} × ${size.feed} mm. Load a ${sizes} mm roll.`
        : `The printer reports ${size.across} × ${size.feed} mm. Load the size shown above or save this job again for the installed roll.`);
    const moved = !!fit && fit!==set;
    if (fit) use(fit);
    client = device;
    device.on("disconnect",()=>{
      if (device !== client) return;
      client=undefined;
      printing?.abort();
      info.textContent="B1 Pro disconnected. Reconnect to print.";
      controls(!!printing);
    });
    info.textContent=(moved ? `Connected. Stickers set for the ${roll.across} × ${roll.feed} mm roll in the printer. ` : "Connected. Check the roll and preview. ")+"Print all includes the selected sticker.";
  } catch(e) {
    await device.disconnect().catch(()=>{});
    info.textContent=printerMessage(e)+" Close other printer apps and reconnect.";
  } finally { controls(); }
}

async function print(batch:boolean) {
  if (!client || printing) return;
  const n=batch ? count : 1;
  const start=batch ? 0 : choice.selectedIndex;
  printing=new AbortController();
  controls(true);
  try {
    info.textContent="Preparing stickers…";
    // Reuse the preview so a whole kitchen only needs one decoded sticker at a time.
    const width=Number(preview.getAttribute("width")), height=Number(preview.getAttribute("height"));
    const canvas=document.createElement("canvas");
    canvas.width=width;
    canvas.height=height;
    const ctx=canvas.getContext("2d")!;
    await printRoll(client,roll,n,async i=>{
      choice.selectedIndex=start+i;
      show();
      info.textContent=`Sending ${i+1} of ${n} · ${preview.alt}`;
      await preview.decode();
      if (preview.naturalWidth!==width || preview.naturalHeight!==height) throw new Error("Sticker size changed. Save the job again.");
      ctx.drawImage(preview,0,0);
      return canvas;
    },printing.signal);
    info.textContent=`B1 Pro reported completion · ${n} of ${n}.`;
  } catch(e) {
    info.textContent=(printing.signal.aborted ? "Stopped." : printerMessage(e))+" Check the last sticker before retrying.";
  } finally {
    printing=undefined;
    controls();
  }
}

for (const s of sets) s.select.onchange=show;
usb.onclick=()=>void pair("serial");
ble.onclick=()=>void pair("bluetooth");
disconnect.onclick=()=>void client?.disconnect();
stop.onclick=()=>printing?.abort();
one.onclick=()=>void print(false);
all.onclick=()=>void print(true);
window.addEventListener("pagehide",()=>{printing?.abort();void client?.disconnect();});
controls();
show();
info.textContent=usb.hidden && ble.hidden ? "Open this saved file in desktop Chrome or Edge to connect." :
  "Close other printer apps. For USB, choose B1 Pro or usbmodem in the port list.";
