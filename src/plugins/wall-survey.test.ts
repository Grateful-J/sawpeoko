import { expect, it } from "vitest";
import { bounds, elevation, issue, microwave, readSurvey, rebase, surveyFindings, type Feature } from "../../plugins/room-layout/survey.js";
import { reviewPacket } from "../review/packet";
import { IN, kitchen, room12x10, run, wallCab } from "../review/kitchen.testkit";

const room=room12x10();
room.walls.height=96*IN;
room.runs=[run("H",0,89.5,119.5)];
room.appliances=[{id:3,kind:"range",name:"Range",run:"H",at:0,width:30*IN,height:36*IN,depth:25*IN,
  bottom:0,clear:{left:0,right:0,above:0},counter:"stop",opens:"front"}];
const e=elevation(room,0);
const preview={range:3,bottom:55*IN,stock:.752*IN,bay:8*IN,top:93*IN};
const vent:Feature={kind:"vent",label:"Exhaust",wall:0,line:e.line,width:7.5*IN,height:7.5*IN,
  right:false,ceiling:false,x:36*IN,y:73.5*IN,across:0,up:-1,movable:false,preview};
const data={v:1,features:[vent]};
const fmt=(m:number)=>(m/IN).toFixed(4);
it("converts each axis independently, including both edges, with a reversed wall",()=>{
  const f=rebase(vent,e,{right:true,across:1});
  expect(f.x/IN).toBeCloseTo(104.25);
  expect(f.y).toBe(vent.y);
  const g=rebase(f,e,{ceiling:true,up:1});
  expect(g.y/IN).toBeCloseTo(15);
  for(const n of [vent,f,g]){
    const b=bounds(n,e);
    expect(b.left/IN).toBeCloseTo(32.25);
    expect(b.y/IN).toBeCloseTo(77.25);
    expect(b.top/IN).toBeCloseTo(81);
  }
});
it("checks the top bay against both edges, leaving the opening fixed as the range moves",()=>{
  const r=e.ranges[0], m=microwave(preview,r);
  expect(r.center/IN).toBeCloseTo(39.5);
  expect(m.gap/IN).toBeCloseTo(19);
  expect(m.mount/IN).toBeCloseTo(36.0625);
  expect(m.maxDepth/IN).toBeCloseTo(12);
  const tooLow={...vent,preview:{...preview,bottom:48*IN}};
  expect(surveyFindings(room,[],{v:1,features:[tooLow]},fmt).some(f=>f.text.includes("Raise the mounting cabinet"))).toBe(true);
  expect(m.low/IN).toBeCloseTo(72.8145);
  expect(m.storage/IN).toBeCloseTo(10.6815);
  expect(surveyFindings(room,[],data,fmt).map(x=>x.text).join(" ")).toMatch(/3.5000 left.*0.1855/);
  const moved={...room,runs:[run("H",0,88.5,118.5)]};
  expect(surveyFindings(moved,[],data,fmt)[0].text).toContain("4.5000 left");
  const tall=microwave({...preview,bay:10*IN},r);
  expect(tall.storage/IN).toBeCloseTo(93-3*.752-10-17.0625-55);
  expect(tall.high/IN).toBeCloseTo(82.8145);
});
it("rejects stale or malformed measurements and accepts a center-only outlet",()=>{
  const outlet={...vent,kind:"outlet",width:0,height:0,up:0,x:29*IN,y:75*IN,movable:true,preview:undefined};
  expect(readSurvey({v:1,features:[outlet]})).toEqual([outlet]);
  for(const patch of [{x:Infinity},{right:1},{width:0},{preview:{range:1}},{line:[]},{up:2},{y:-.5}])
    expect(readSurvey({v:1,features:[{...vent,...patch}]})).toBeNull();
  expect(issue({...vent,y:90*IN},e)).toContain("entire");
  expect(issue({...vent,wall:1},elevation(room,1))).toContain("changed");
});
it("does not change a room or a cabinet without measurements",()=>{
  const before=JSON.stringify(room);
  expect(surveyFindings(room,[],null,fmt)).toEqual([]);
  expect(surveyFindings(room,[],data,fmt)).toHaveLength(2);
  expect(JSON.stringify(room)).toBe(before);
});

it("checks the plate and a real upper against the measured envelope in the review",()=>{
  const upper=run("L",0,89.5,119.5,"wall");
  const outlet={...vent,kind:"outlet",label:"Power",width:3*IN,height:5*IN,x:29*IN,y:75*IN,up:0,movable:true,preview:undefined};
  const input=kitchen({...room,runs:[...room.runs,upper]},[{sizes:wallCab({name:"Doors"}),run:upper,t:0}]);
  const old=JSON.stringify(reviewPacket(input));
  const checked=reviewPacket({...input,wallSurvey:{v:1,features:[vent,outlet]}});
  expect(checked.fitCheck.room?.some(f=>f.text.includes("Review relocation"))).toBe(true);
  expect(checked.fitCheck.room?.some(f=>f.text.includes("Check access behind L1"))).toBe(true);
  expect(JSON.stringify(reviewPacket({...input,wallSurvey:null}))).toBe(old);
});
