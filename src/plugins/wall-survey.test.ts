import { expect, it } from "vitest";
import { bounds, elevation, issue, microwave, readSurvey, rebase, studFindings, surveyFindings, type Feature } from "../../plugins/room-layout/survey.js";
import { reviewPacket } from "../review/packet";
import { roomCabsOf } from "../review/cabinets";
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

const EXAMPLE_FINDINGS = [
  "Wall 1 · Exhaust · 3.5000 left of range center on H. Check the top transition.",
  "Wall 1 · Exhaust · Raise the service bay by at least 0.1855 to uncover the vent.",
];
// Studs: a stud is stored from its smaller edge, full height; centres are in inches from the left corner here.
const wallRoom = (pts?: [number, number][]) => {
  const r = room12x10();
  r.walls.height = 96 * IN;
  r.runs = [run("U", 0, 0, 144, "wall")];
  if (pts) r.walls.pts = pts.map(([x, y]) => [x * IN, y * IN] as [number, number]);
  return r;
};
const line0 = elevation(wallRoom(), 0).line, line1 = elevation(wallRoom(), 1).line;
const stud = (centre: number, over: Partial<Feature> = {}): Feature => {
  const wall = over.wall ?? 0;
  return { kind: "stud", label: "Stud", wall, line: wall ? line1 : line0, movable: false, width: 1.5 * IN, height: 0, x: centre * IN - 0.75 * IN, y: 0,
    right: false, ceiling: false, across: -1, up: 0, ...over };
};
// The same stud, its centre measured from the right corner.
const studFromRight = (centre: number): Feature => ({ ...stud(0), right: true, across: 1, x: centre * IN - 0.75 * IN });
// Cabinets on wall 0 at these left ends (inches), each 30 in wide.
const row = (lefts: number[], width = 30) => {
  const room = wallRoom();
  const input = kitchen(room, lefts.map((t, i) => ({ sizes: wallCab({ name: "Wall " + (i + 1), width: width * IN }), run: room.runs[0], t: t * IN })));
  return { room, cabs: roomCabsOf(input.nodes, input.definitions, 1) };
};
const texts = (list: { text: string }[]) => list.map((f) => f.text);

it("reads a stud and refuses one that breaks the rules for a stud", () => {
  const ok = stud(42), right = studFromRight(10);
  expect(readSurvey({ v: 1, features: [ok, right] })).toEqual([ok, right]);
  const preview = { range: 3, bottom: 1, stock: 1, bay: 1, top: 1 };
  for (const patch of [{ width: 0 }, { height: IN }, { y: IN }, { up: 1 }, { ceiling: true }, { movable: true }, { across: 1 }, { across: 0 }, { right: true }, { x: Infinity }, { preview }] as Partial<Feature>[])
    expect(readSurvey({ v: 1, features: [{ ...ok, ...patch }] }), JSON.stringify(patch)).toBeNull();
});

it("gives a stud the full height of its wall and keeps it on the wall", () => {
  const e = elevation(wallRoom(), 0);
  const b = bounds(stud(42), e);
  expect(b.bottom).toBe(0);
  expect(b.top).toBe(e.h);
  expect(b.y).toBe(e.h / 2);
  expect(b.left / IN).toBeCloseTo(41.25);
  expect(b.right / IN).toBeCloseTo(42.75);
  const c = bounds(studFromRight(10), e);
  expect(c.left / IN).toBeCloseTo(133.25);
  expect(c.right / IN).toBeCloseTo(134.75);
  expect(issue(stud(42), e)).toBe("");
  expect(issue(stud(0.5), e)).toContain("entire");
  const moved = rebase(stud(42), e, { right: true, across: 1 });
  expect(moved.y).toBe(0);
  expect(bounds(moved, e).left / IN).toBeCloseTo(41.25);
  expect(bounds(moved, e).right / IN).toBeCloseTo(42.75);
  expect(readSurvey({ v: 1, features: [moved] })).toEqual([moved]);
});

it("counts a stud by its centre, at least 2 in inside each end of a cabinet", () => {
  const { room, cabs } = row([40]);
  const fmt = (m: number) => (m / IN).toFixed(4);
  expect(studFindings(room, cabs, [stud(42.01), stud(67.99)], fmt)).toEqual([]);
  expect(texts(studFindings(room, cabs, [stud(41.99), stud(67.99)], fmt))).toEqual(["U1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  expect(texts(studFindings(room, cabs, [stud(42.01), stud(68.01)], fmt))).toEqual(["U1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  expect(studFindings(room, cabs, [], fmt)).toEqual([]);
  expect(studFindings(room, cabs, [stud(50)], fmt)).toHaveLength(1);
});

it("counts wider framing where a screw goes at least 3/4 in inside its edges, and one stud by its centre as before", () => {
  const { room, cabs } = row([40]);
  // Framing from `a` to `b`, inches from the left corner. U1 is 40 to 70 in: its screws go from 42 to 68.
  const framing = (a: number, b: number): Feature => ({ ...stud(0), width: (b - a) * IN, x: a * IN });
  const one = "U1 catches 1 stud and needs 2. Add blocking in the wall behind it.";
  // 4 in wide, its middle past the last screw at both ends: 67.25 and 42.75 in are in it and in reach.
  expect(studFindings(room, cabs, [stud(50), framing(66.5, 70.5)], fmt)).toEqual([]);
  expect(studFindings(room, cabs, [stud(50), framing(39.5, 43.5)], fmt)).toEqual([]);
  // Its first place for a screw on the last one that is allowed, and 0.01 in past it.
  expect(studFindings(room, cabs, [stud(50), framing(67.25, 71.25)], fmt)).toEqual([]);
  expect(texts(studFindings(room, cabs, [stud(50), framing(67.26, 71.26)], fmt))).toEqual([one]);
  // Wide framing is one place to hang from, however wide; a stud narrower than 1 1/2 in is still its centre.
  expect(texts(studFindings(room, cabs, [framing(50, 56)], fmt))).toEqual([one]);
  expect(studFindings(room, cabs, [stud(50), framing(67.5, 68.5)], fmt)).toEqual([]);
  expect(texts(studFindings(room, cabs, [stud(50), framing(67.6, 68.6)], fmt))).toEqual([one]);
});

it("needs one stud in the middle of a run and two at an end", () => {
  const { room, cabs } = row([0, 30, 60, 90]);
  const fmt = (m: number) => (m / IN).toFixed(4);
  expect(texts(studFindings(room, cabs, [stud(45)], fmt))).toEqual([
    "U1 catches no stud and needs 2. Add blocking in the wall behind it.",
    "U3 catches no stud and needs 1. Add blocking in the wall behind it.",
    "U4 catches no stud and needs 2. Add blocking in the wall behind it.",
  ]);
  expect(studFindings(room, cabs, [stud(3), stud(27), stud(45), stud(75), stud(93), stud(117)], fmt)).toEqual([]);
});

it("treats a neighbour end within 1/2 in as the run, and a further one as the end", () => {
  const fmt = (m: number) => (m / IN).toFixed(4);
  const close = row([0, 30.4, 60.4, 90.4]);
  expect(texts(studFindings(close.room, close.cabs, [stud(45.4), stud(75.4)], fmt))).toEqual([
    "U1 catches no stud and needs 2. Add blocking in the wall behind it.",
    "U4 catches no stud and needs 2. Add blocking in the wall behind it.",
  ]);
  const apart = row([0, 30.6, 61.2, 91.8]);
  const found = studFindings(apart.room, apart.cabs, [stud(45.6)], fmt);
  expect(found.find(f => f.text.startsWith("U2 "))?.text).toBe("U2 catches 1 stud and needs 2. Add blocking in the wall behind it.");
});

it("says nothing for a wall with no stud marked", () => {
  const { room, cabs } = row([0, 30, 60, 90]);
  const fmt = (m: number) => (m / IN).toFixed(4);
  expect(studFindings(room, cabs, [], fmt)).toEqual([]);
  expect(studFindings(room, cabs, [stud(45, { wall: 1 })], fmt)).toEqual([]);
  expect(surveyFindings(room, cabs, { v: 1, features: [] }, fmt)).toEqual([]);
});

it("counts a thing hung on two walls over all its spans, and reports it only when both walls have studs", () => {
  const room = wallRoom();
  const fmt = (m: number) => (m / IN).toFixed(4);
  const more = [{ name: "Rail", spans: [{ wall: 0, from: 10 * IN, to: 40 * IN }, { wall: 1, from: 20 * IN, to: 50 * IN }] }];
  expect(studFindings(room, [], [stud(20), stud(30, { wall: 1 })], fmt, more)).toEqual([]);
  expect(texts(studFindings(room, [], [stud(20), stud(60, { wall: 1 })], fmt, more))).toEqual(["Rail catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  expect(studFindings(room, [], [stud(20)], fmt, more)).toEqual([]);
});

it("counts a span as a neighbour of a cabinet on its wall", () => {
  const { room, cabs } = row([0, 30, 60, 90]);
  const fmt = (m: number) => (m / IN).toFixed(4);
  // The last cabinet ends at 120 in; the hood's span starts 0.4 in on, so the cabinet is in the middle of a run.
  const more = [{ name: "Hood", spans: [{ wall: 0, from: 120.4 * IN, to: 140 * IN }] }];
  expect(texts(studFindings(room, cabs, [stud(45), stud(75), stud(105)], fmt, more))).toEqual([
    "U1 catches no stud and needs 2. Add blocking in the wall behind it.",
    "Hood catches no stud and needs 2. Add blocking in the wall behind it.",
  ]);
});

it("reads a reversed wall the same as a forward one", () => {
  const fmt = (m: number) => (m / IN).toFixed(4);
  const rev = wallRoom([[144, 0], [0, 0], [0, 120], [144, 120]]);
  const input = kitchen(rev, [{ sizes: wallCab({ name: "Wall 1", width: 30 * IN }), run: rev.runs[0], t: 40 * IN }]);
  const cabs = roomCabsOf(input.nodes, input.definitions, 1);
  // The stud's line is the reversed wall's line: a stud from the forward room would be refused as "Wall changed".
  const revLine = elevation(rev, 0).line;
  expect(studFindings(rev, cabs, [stud(42.01, { line: revLine }), stud(67.99, { line: revLine })], fmt)).toEqual([]);
  expect(texts(studFindings(rev, cabs, [stud(41.99, { line: revLine }), stud(67.99, { line: revLine })], fmt))).toEqual(["U1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  const right = row([40]);
  expect(studFindings(right.room, right.cabs, [studFromRight(144 - 42.01), studFromRight(144 - 67.99)], fmt)).toEqual([]);
});

it("does not give a check-access warning for a stud, and keeps the existing example's findings", () => {
  const cabinets = row([40]);
  const fmt = (m: number) => (m / IN).toFixed(4);
  const list = texts(surveyFindings(cabinets.room, cabinets.cabs, { v: 1, features: [stud(55)] }, fmt));
  expect(list.some(t => t.includes("Check access"))).toBe(false);
  expect(list).toEqual(["U1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  expect(texts(surveyFindings(cabinets.room, cabinets.cabs, { v: 1, features: [stud(41.99), stud(67.99)] }, fmt))).toEqual(["U1 catches 1 stud and needs 2. Add blocking in the wall behind it."]);
  // The example above has no studs: its findings are the same list as before studs existed.
  expect(texts(surveyFindings(room, [], data, fmt))).toEqual(EXAMPLE_FINDINGS);
});
