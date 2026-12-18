import { expect, it } from "vitest";
import { assignIds, findTickets, ticket } from "./tickets";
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
