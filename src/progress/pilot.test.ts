import { expect, it } from "vitest";
import { importPilot } from "./pilot";
import { markCut, readLog, type CutLog } from "./record";
import { statusOf, type Want } from "./status";
import { ticket } from "./tickets";

const now = new Date();
const sample = (tag:string,no:number):CutLog => ({
  v:1,id:crypto.randomUUID(),rev:1,first:[],top:no,at:now.toISOString(),
  sheets:[{no,kind:"sheet",batch:crypto.randomUUID(),file:"original.c2d",material:null,stock:"Plain",size:[1800,121920,121920],
    parts:[{id:no+":"+tag,tag,cab:"I1",name:"Left side",material:"Birch",proof:"a".repeat(64),at:[100,100,40000,70000],
      shape:{s:[1800,40000,70000],h:[[900,3000,500,500]]}}]}],
});
const pilot=()=>markCut(sample("6",3),3,true,now);
it("retires whole uncut plans and credits only physical pilot pieces, preserving QR through relabelling",()=>{
  const src=pilot(),target=sample("340",49);
  const other={...target.sheets[0].parts[0],id:"49:341",tag:"341",name:"Right side"};
  target.sheets[0].parts.push(other);
  const result=readLog(importPilot(target,src,now))!;
  const wants=target.sheets[0].parts.map((p,i)=>({...p,item:{node:i}})) as Want[];
  const status=statusOf(result,wants);
  expect(status.done).toEqual([wants[0]]);
  expect(status.left).toEqual([{want:wants[1],sheet:null}]);
  expect(result.top).toBe(49);
  expect(result.sheets[0].file).toBeUndefined();
  expect(ticket(result.sheets[0],result.sheets[0].parts[0]).scan).toBe(ticket(src.sheets[0],src.sheets[0].parts[0]).scan);
  expect(()=>importPilot(result,src,now)).toThrow();
  const withdrawn=statusOf(markCut(result,3,false,now),wants);
  expect(withdrawn.ready).toEqual([]);
  expect(withdrawn.left).toHaveLength(2);
});
it("refuses unknown cuts, moved holes, failed stock, different hardware and unconfirmed work",()=>{
  for(const edit of [{bad:1},{proof:"b".repeat(64)},{material:"Blue"},{shape:{s:[1800,40000,70000],u:1}},
    {shape:{s:[1800,40000,70000],h:[[901,3000,500,500]]}}]){
    const src=pilot();
    Object.assign(src.sheets[0].parts[0],edit);
    expect(()=>importPilot(sample("340",49),src,now)).toThrow();
  }
  expect(()=>importPilot(sample("340",49),sample("6",3),now)).toThrow();
});
it("accepts a half-turn but rejects its mirror image",()=>{
  const src=pilot(), target=sample("340",49);
  const h=target.sheets[0].parts[0].shape.h![0];
  h[0]=70000-900;
  expect(()=>importPilot(target,src,now)).toThrow();
  h[1]=40000-3000;
  expect(importPilot(target,src,now).sheets[0].parts[0].originalTag).toBe("6");
});

import { readRemnants } from "./record";
import { candidate } from "./Remnants";
it("rejects unmeasured, duplicate or used remnants and checks grain when rotated",()=>{
  const r={id:"R1",location:"A",material:"Birch",note:"",size:[1800,70000,40000],grain:"width",used:false};
  const [stock]=readRemnants([r]);
  const part={...sample("1",1).sheets[0].parts[0],item:{node:5}};
  expect(candidate(stock,part,"length")).toBe(true);
  expect(candidate({...stock,used:true},part,"length")).toBe(false);
  expect(candidate(stock,part,"width")).toBe(false);
  expect(candidate(stock,{...part,material:"Blue"},"length")).toBe(false);
  expect(()=>readRemnants([r,{...r,id:"r1"}])).toThrow();
  expect(()=>readRemnants([{...r,size:[0,1,1]}])).toThrow();
});

import { recordPlan } from "./record";
it("preserves an interrupted sheet until review",()=>{
  expect(()=>recordPlan({...sample("1",1),interrupted:1},{} as never,{} as never)).toThrow(/interrupted/);
});
