import {expect,it} from "vitest";
import {emptyRoom,runEnds,type Run} from "../../plugins/room-layout/room.js";
import {baseSpaces,spaceRows} from "../../plugins/room-layout/support.js";

it("sees an unused corner beyond shortened runs and separates it from filler room",()=>{
  const room=emptyRoom(false), u=.0254;
  room.walls.pts=[[0,0],[128*u,0],[128*u,120*u],[0,120*u]];
  room.walls.closed=true;
  const run=(id:string,wall:number,from:number,to:number):Run=>({id,wall,kind:"base",from:from*u,to:to*u,depth:24*u,height:34*u,bottom:0});
  const a=run("H",0,73.5,103.5), b=run("G",1,27.25,115);
  room.runs=[a,b];
  const rows=new Map([["H",[{t0:0,t1:30*u}]],["G",[{t0:0,t1:87.75*u}]]]);
  const initial=baseSpaces(room,rows);
  expect(initial.gaps).toEqual([]);
  expect(spaceRows(initial,v=>(v/u).toFixed(2))).toEqual([["Wall 1 at 2","24.50","Check support"],["Wall 2 at 1","27.25","Check support"]]);
  const forward=runEnds(room,b).forward;
  rows.set("G",[{t0:forward?0:2*u,t1:(forward?85.75:87.75)*u}]);
  const g=baseSpaces(room,rows);
  expect(g.gaps[0].width/u).toBeCloseTo(2,8);
  expect(g.corners[0].b/u).toBeCloseTo(27.25,8);
  room.openings=[{kind:"walkway",wall:1,id:1,from:0,to:24*u,sill:0,head:2}];
  expect(baseSpaces(room,rows).corners).toEqual([]);
});

it("counts an overlapping corner at the same height only",()=>{
  const room=emptyRoom(false);
  room.walls.pts=[[0,0],[3,0],[3,2],[0,2]];
  room.walls.closed=true;
  room.runs=[{id:"A",wall:0,kind:"base",from:0,to:3,depth:.6,height:.86,bottom:0}];
  room.corners=[{wall:0,other:1,right:false,reach:.9,depth:.6,bottom:.1,height:.75,shelves:1,open:true}];
  expect(baseSpaces(room,new Map()).gaps[0].width).toBeCloseTo(2.1,8);
  room.corners[0].bottom=1.4;
  expect(baseSpaces(room,new Map()).gaps).toEqual([]);
});
