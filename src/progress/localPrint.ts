// Bundled as a standalone script for the saved job. No editor, project,
// server URL or network requests. Only the user can start a print.
import { instantiateClient, type NiimbotAbstractClient } from "@mmote/niimbluelib";
import { connect, printerMessage, printRoll } from "./printRoll";

const button = (id:string) => document.querySelector<HTMLButtonElement>("#"+id)!;
const choice = document.querySelector("select")!;
const preview = document.querySelector("img")!;
const info = document.querySelector("p")!;
const usb = button("usb"), ble = button("ble"), one = button("one"), all = button("all");
const disconnect = button("disconnect"), stop = button("stop");
const roll = document.body.dataset.roll==="50" ? {across:50,feed:30} as const : {across:40,feed:20} as const;
const count = choice.length;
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
    if (size && (size.across!==roll.across || size.feed!==roll.feed))
      throw new Error(`The printer reports ${size.across} × ${size.feed} mm. Load the size shown above or save this job again for the installed roll.`);
    client = device;
    device.on("disconnect",()=>{
      if (device !== client) return;
      client=undefined;
      printing?.abort();
      info.textContent="B1 Pro disconnected. Reconnect to print.";
      controls(!!printing);
    });
    info.textContent="Connected. Check the roll and preview. Print all includes the selected sticker.";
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

choice.onchange=show;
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
