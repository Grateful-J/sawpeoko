import {createHash} from "node:crypto";
import {expect,it} from "vitest";
import {roomItems} from "../../plugins/room-layout/items.js";
import {addAppliance} from "../../plugins/room-layout/appliances.js";
import {cornerIssue,defaults,emptyRoom,IDENTITY,readRoom,type Corner,type Cab} from "../../plugins/room-layout/room.js";
import {swingTrial,swingPlan} from "../../plugins/room-layout/upperswing.js";

const I=.0254;
function sample() {
  const r=emptyRoom(false);
  r.walls.pts=[[0,0],[128*I,0],[128*I,139*I]];
  r.runs=[{id:"A",wall:0,from:73.5*I,to:103.5*I,kind:"base",...defaults(false).base}];
  const x=addAppliance(r,[],"range","A",{at:0});
  if ("error" in x) throw Error(x.error);
  const {room,appliance}=x;
  appliance.hood={gap:30*I,width:29.53*I,depth:19.7*I,height:6.1*I,
    cabinet:{width:30*I,depth:12*I,stock:.752*I,top:93*I,route:"turn",zone:8*I,shelves:0,open:false}};
  const c:Corner={wall:0,other:1,right:false,bottom:55*I,height:38*I,depth:12.752*I,reach:22*I,
    wrap:{stock:.752*I,reach:46.75*I,levels:["shelf","glasses","shelf"]},shelves:2,open:false};
  room.corners=[c];
  return {room,c,appliance};
}

it("finds a folding leaf contact before the carrier even reaches square",()=>{
  const {room,c}=sample();
  const before=JSON.stringify(room);
  const trial=swingTrial(room,c,[],0,155,0)!;
  expect(trial.hit).toMatchObject({name:"hood envelope",leaf:"Folding leaf",folding:false});
  // Far back corner of the follower, in inches along the carrier wall.
  const tip=(deg:number)=>{
    const a=deg*Math.PI/180,f=a+Math.PI/3;
    return 22-9.248*Math.cos(a)+(9.248-.752/12)*Math.sin(f)-.752*Math.cos(f);
  };
  expect(tip(44)).toBeLessThan(24.5);
  expect(tip(45)).toBeGreaterThan(24.5);
  const a=Math.PI/4,f=a+Math.PI/3;
  const y=12.752+9.248*Math.sin(a)+(9.248-.752/12)*Math.cos(f)+.752*Math.sin(f);
  expect(y).toBeGreaterThan(12.752);
  expect(y).toBeLessThan(19.7);
  expect(Math.round(trial.theta)).toBe(45);
  expect(swingPlan(trial).marks?.shapes).toHaveLength(2);
  expect(JSON.stringify(room)).toEqual(before);
  c.open=true;
  expect(swingTrial(room,c,[],0,92,0)?.hit).toEqual(trial.hit);
  const other={...c,wall:1,other:0,right:true,reach:c.wrap!.reach,wrap:{...c.wrap!,reach:c.reach}};
  room.corners=[other];
  expect(swingTrial(room,other,[],1,155,0)?.hit).toEqual(trial.hit);
  room.walls.pts=room.walls.pts.map(([x,y])=>[.8*x-.6*y,.6*x+.8*y]);
  expect(swingTrial(room,other,[],1,155,0)?.hit).toEqual(trial.hit);
});

it("compares stops and screens the folding pull separately from the two fronts",()=>{
  const {room,c}=sample();
  const test=(limit:number,pull=0,start=0)=>swingTrial(room,c,[],1,limit,pull*I,start*I);
  expect(test(92)?.hit).toBeNull();
  expect(test(92)?.support).toBe(true);
  expect(test(155)?.hit?.name).toBe("return door");
  expect(Math.round(test(170)!.theta)).toBe(106);
  expect(test(110,1.25,3)?.hit).toMatchObject({leaf:"Pull allowance",name:"return door"});
  expect(test(92,1.25,3)?.hit).toBeNull();
  expect(test(92,1.25)?.hit).toMatchObject({folding:true,name:"carrier"});
  for (const trial of [test(200),test(155,NaN),test(155,-1),test(155,1,12)]) expect(trial).toBeNull();
});

it("checks real cabinet bounds only where heights coincide",()=>{
  const {room,c,appliance}=sample();
  delete appliance.hood;
  const cab:Cab={id:7,name:"Neighbor",min:[88*I,0,0],max:[103.5*I,20*I,54*I],world:IDENTITY};
  expect(swingTrial(room,c,[cab],0,92,0)?.hit).toBeNull();
  cab.max[2]=70*I;
  expect(swingTrial(room,c,[cab],0,92,0)?.hit?.name).toBe("Neighbor");
});

it("leaves the old upper byte identical and splits shelves around a full-height divider",()=>{
  const {room,c}=sample();
  const upper=()=>roomItems(room).filter(i=>i.name.startsWith("L-shaped"));
  expect(createHash("sha256").update(JSON.stringify(upper())).digest("hex"))
    .toBe("19e6edee9f64a7a9c81e9546335a5ec3587bc6914cbc672e86e3d4a6f3be2cdf");
  const w=c.wrap!;
  w.divider=true;
  expect(cornerIssue(room.walls,c)).toMatch(/glass rows/);
  w.rails=[null,{pitch:4.25*I,drop:8*I,arms:[{rows:0,start:0},{rows:3,start:0}]}];
  expect(cornerIssue(room.walls,c)).toMatch(/clear of the divider/);
  w.rails[1]!.arms[1].start=10*I;
  expect(cornerIssue(room.walls,c)).toBe("");
  expect(readRoom(JSON.parse(JSON.stringify(room)))?.corners).toEqual([c]);
  for(const divider of [false,0,"yes",null]) expect(readRoom({...room,corners:[{...c,wrap:{...w,divider}}]})?.corners).toBeUndefined();
  const parts=upper();
  const bounds=(name:string)=>parts.filter(p=>p.name.endsWith(name)).map(p=>p.positions.map(v=>Math.round(v[1]/I*1000)/1000));
  expect(bounds("Hinge divider")[0].sort()).toEqual([21.248,21.248,21.248,21.248,22,22,22,22]);
  const shelves=bounds("Shelf");
  expect(shelves).toHaveLength(4);
  expect(shelves.every(ys=>Math.max(...ys)<=21.248 || Math.min(...ys)>=22)).toBe(true);
  w.levels[0]="tray";
  expect(cornerIssue(room.walls,c)).toMatch(/tray/);
  w.levels[0]="susan";
  w.diameter=18*I;
  expect(cornerIssue(room.walls,c)).toBe("");
  w.diameter=18.5*I;
  expect(cornerIssue(room.walls,c)).toMatch(/smaller/);
});
