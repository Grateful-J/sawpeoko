import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { phoneLink } from "./phones";
import { assignIds, findTickets, labelName, ticket } from "./tickets";
import { ticketPdf } from "./ticketPdf";
import { readPdf } from "../cutlist/pdf";
import { readLog, type CutLog, type LogSheet } from "./record";
import type { Nesting } from "../kernel/types";

function sample(no=3, cab="I1 · Single") : LogSheet {
  return { no, batch:crypto.randomUUID(), kind:"sheet", material:"Birch", size:[1800,100000,100000],stock:"Stock",
    parts:[{id:no+":6",tag:"6",cab,name:"Left side",material:"Birch",at:[1000,1000,20000,50000],shape:{s:[1800,20000,50000]}}]};
}
const nest={pieces:[{placements:[{item:{node:5}}]}]} as unknown as Nesting;
it("preserves the shop role through rename and renesting while a replacement has a different QR and location",()=>{
  const a=sample(), b=sample(49,"I1 · Trash");
  const owner=()=>({id:1,name:"I1"});
  assignIds([a],[],nest,owner);
  assignIds([b],[a],nest,owner);
  const first=ticket(a,a.parts[0]), second=ticket(b,b.parts[0]);
  expect(b.parts[0].shop).toEqual(a.parts[0].shop);
  expect(first.role).toBe("I1-LS");
  expect(first.scan).not.toBe(second.scan);
  a.parts[0].bad=1;
  const log:CutLog={id:"log",v:1,top:49,rev:1,first:[],at:new Date().toISOString(),sheets:[a,b],places:{[first.key]:"Rack A"}};
  expect(findTickets(readLog(log)!,first.scan)).toHaveLength(1);
  expect(findTickets(log,"rack a")[0].p.bad).toBe(1);
  expect(findTickets(log,first.scan+"F")).toEqual([]);
  expect(readLog({...log,places:{malformed:24}})).toBeNull();
  expect(()=>ticketPdf([first],"sixteenth")).toThrow(/original/);
  const pdf=readPdf(ticketPdf([second],"sixteenth"));
  expect(pdf.text[0]).toContain("I1-LS");
  expect(pdf.text[0]).toContain(second.ref);
});
it("does not give duplicate names the same assembly ID",()=>{
  const sheets=[sample(),sample(4)];
  assignIds(sheets,[],{pieces:[...nest.pieces,...nest.pieces]} as Nesting,(()=>{let i=0;return ()=>({name:"same",id:++i});})());
  expect(sheets[0].parts[0].shop?.kit).not.toBe(sheets[1].parts[0].shop?.kit);
});
it("finds a piece from a scanned link, and prints the link only when asked, leaving plain labels as they were",()=>{
  const s:LogSheet={ no:3, batch:"11111111-2222-4333-8444-555555555555", kind:"sheet", material:"Birch", size:[1800,100000,120000], stock:"Stock",
    parts:[{ id:"3:6", tag:"6", cab:"I1 · Single", name:"Left side", material:"Birch", at:[1000,2000,20000,50000], shape:{ s:[1800,20000,50000] } }] };
  const t=ticket(s,s.parts[0]);
  const log:CutLog={id:"log",v:1,top:3,rev:1,first:[],at:new Date(0).toISOString(),sheets:[s]};
  const link=phoneLink("http://homeassistant.local:8765",t.scan);
  expect(findTickets(log,"Sheet 3 · #6")).toHaveLength(1);
  expect(findTickets(log,"sheet 3 #6")).toHaveLength(1);
  expect(findTickets(log,"Board 3 · #6")).toEqual([]);
  expect(findTickets(log,"Sheet 3 · #60")).toEqual([]);
  expect(findTickets(log,"Batch 11111111")).toHaveLength(1);
  expect(findTickets(log,link)).toHaveLength(1);
  expect(findTickets(log,link.toLowerCase())).toHaveLength(1);
  expect(findTickets(log,link+"F")).toEqual([]);
  expect(findTickets(log,"HTTP://BOX/X/"+t.scan)).toEqual([]);
  // Worked out before this change on the same piece: a plain label is the same file, byte for byte.
  expect(t.scan).toBe("SHOP-F6305EE812720F56F5B779721FBD0C3416E7356324DCDB8A6FD741EB143FA74B");
  const plain=ticketPdf([t],"sixteenth");
  expect(createHash("sha256").update(plain).digest("hex")).toBe("1a805769ce953c7a54b3b8fcce8968b169b3c140370087f4d8dd706ce53f332a");
  const seen:string[]=[];
  const linked=ticketPdf([t],"sixteenth",scan=>{seen.push(scan);return phoneLink("http://homeassistant.local:8765",scan);});
  expect(seen).toEqual([t.scan]);
  expect(Buffer.from(linked).equals(Buffer.from(plain))).toBe(false);
  expect(readPdf(linked).text[0]).toContain("I1-LS");
  for (const path of ["/local/sawpeoko/card.html?", "/app/local_sawpeoko/P/", "/abcdef12_sawpeoko/P/"]) {
    const url = "https://ha.example" + path + t.scan;
    expect(findTickets(log,url)).toEqual([t]);
    expect(findTickets(log,url+"F")).toEqual([]);
    expect(()=>ticketPdf([t],"sixteenth",()=>url)).not.toThrow();
  }
  // Unrecognized paths do not silently change QR encoding.
  expect(()=>ticketPdf([t],"sixteenth",scan=>"http://box/p/"+scan)).toThrow();
});

it("isolates an exact tag reprint and keeps the batch, saved step and sheet in downloaded names",()=>{
  const a=sample(15), b=sample(16);
  a.file="15 birch - 1 of 10.c2d";
  a.run={step:22,hash:null,grain:"none",labels:[],tools:[]};
  b.parts[0].tag="60";
  const log:CutLog={id:"r",v:1,top:16,rev:1,first:[],at:new Date().toISOString(),sheets:[a,b]};
  const one=findTickets(log,"#6");
  expect(one.map(t=>t.s.no)).toEqual([15]);
  expect(findTickets(log,a.file)).toEqual(one);
  expect(labelName(one)).toBe("Batch "+a.batch!.slice(0,8).toUpperCase()+" - Step 22 - Sheet 15 - Part 6 - 1 label");
  expect(labelName(findTickets(log,""))).toBe("Multiple batches - 2 labels");
});
