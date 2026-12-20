import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {check,emptyRoom,frameOnRun,runEnds,type Run,type V3,type Finding} from "../../plugins/room-layout/room.js";
import {planPicture} from "../../plugins/room-layout/plan.js";
import {problemAt,locate,overlapSize,shown} from "../../plugins/room-layout/inspect.js";

const u=.0254;
const fmt=(x:number)=>String(Math.round(x/u));

function kitchen(reverse=false) {
  const room=emptyRoom(false);
  room.walls.pts=[[0,0],[144*u,0],[144*u,120*u],[0,120*u]];
  if(reverse) room.walls.pts.reverse();
  room.walls.closed=true;
  const r:Run={id:"B",wall:0,kind:"wall",from:12*u,to:108*u,depth:12*u,height:30*u,bottom:54*u};
  room.runs=[r];
  const box={min:[0,0,0] as V3,max:[36*u,12*u,30*u] as V3};
  // Two same-named boxes. The first occupies [12,48] or [72,108] in wall coordinates.
  const cabs=[1,2].map((id,i)=>({id,name:"Identical",...box,world:frameOnRun(room,r,box,36*i*u,r.bottom)}));
  const left=runEnds(room,r).forward ? 19 : 77;
  room.openings=[{id:11,wall:0,from:left*u,to:(left+17)*u,sill:35*u,head:73*u,kind:"window"}];
  return {room,cabs};
}

describe("before cutting",()=>{
  it("keeps the original unmarked room plan byte for byte",()=>{
    const room=emptyRoom(false);
    room.walls.pts=[[0,0],[10,0],[10,4],[0,4]];
    room.walls.closed=true;
    room.runs=[{id:"A",kind:"base",wall:0,from:0,to:9,depth:24*u,bottom:0,height:34*u}];
    room.openings=[{id:1,wall:0,from:1,to:2,kind:"window",sill:.5,head:2}];
    const json=JSON.stringify(planPicture(room,276,360,String));
    // Hash from the same fixture on dev before inspection was added.
    expect(createHash("sha256").update(json).digest("hex")).toBe("6085d830e3fd0288e5552d3c2019ae45afde281b231291c794b1c40cad7ba5d2");
  });

  for(const reverse of [false,true]) it("finds the matching cabinet by id and shows the wall overlap, reverse="+reverse,()=>{
    const {room,cabs}=kitchen(reverse);
    const before=JSON.stringify({room,cabs});
    const issue=check(room,cabs,fmt).find(f=>f.text.includes("covers the window"))!;
    const focus=locate(room,cabs,issue);
    expect(focus.ids).toEqual([1]);
    expect(focus.against[0]).toHaveLength(2);
    const elevation=issue.spot!.elevation!;
    const size=overlapSize(elevation);
    expect(size.width/u).toBeCloseTo(17,8);
    expect(size.height/u).toBeCloseTo(19,8);
    const plan=planPicture(room,276,272,fmt,{...focus,elevation})!;
    expect(plan.marks!.shapes[0]).toHaveLength(4);
    expect(plan.marks!.against[0]).toHaveLength(2);
    expect(plan.height).toBeLessThanOrEqual(408);
    expect(planPicture(room,276,360,fmt)).not.toHaveProperty("marks");
    expect(JSON.stringify({room,cabs})).toBe(before);
  });

  it("selects the affected row, not a removed cabinet or its namesake",()=>{
    const {room,cabs}=kitchen();
    room.runs[0].to=room.runs[0].from+71.95*u;
    const issue=check(room,cabs,fmt).find(f=>f.text.includes("short:"))!;
    expect(locate(room,cabs,issue).ids).toEqual([1,2]);
    expect(locate(room,cabs.slice(1),{tone:"error",text:cabs[1].name,spot:{cabs:[1]}}).ids).toEqual([]);
    expect(locate(room,cabs,{tone:"error",text:"moved",fix:{kind:"place",cab:2}}).ids).toEqual([2]);
  });

  it("keeps fixes indexed to the original list even after the twelfth finding",()=>{
    const findings:Finding[]=Array.from({length:216},(_,i)=>({tone:i<14?"info":"error",text:String(i)}));
    expect(problemAt(findings,0)?.original).toBe(14);
    expect(problemAt(findings,201)?.issue.text).toBe("215");
    expect(problemAt(findings.slice(0,16),201)?.n).toBe(1);
    expect(problemAt(findings.slice(0,14),0)).toBeNull();
  });

  it("shows twelve lines as they come, and of more what is wrong first, each still named by its place",()=>{
    const list=(tones:Finding["tone"][]):Finding[]=>tones.map((tone,i)=>({tone,text:String(i)}));
    const few=shown(list([...Array<"info">(11).fill("info"),"error"]),false);
    expect(few.more).toBe(0);
    expect(few.lines.map(l=>l.k)).toEqual([0,1,2,3,4,5,6,7,8,9,10,11]);
    const findings=list([...Array<"info">(13).fill("info"),"warning","error","info","warning"]);
    const first=shown(findings,false);
    expect(first.more).toBe(5);
    expect(first.lines.map(l=>l.k)).toEqual([14,13,16,0,1,2,3,4,5,6,7,8]);
    expect(first.lines.every(l=>findings[l.k]===l.f)).toBe(true);
    const all=shown(findings,true);
    expect(all.more).toBe(5);
    expect(all.lines.map(l=>l.k)).toEqual([14,13,16,0,1,2,3,4,5,6,7,8,9,10,11,12,15]);
    expect(findings.map(f=>f.text)).toEqual(findings.map((_,i)=>String(i)));
  });
});
