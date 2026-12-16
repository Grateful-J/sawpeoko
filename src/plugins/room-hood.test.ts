import {createHash} from "node:crypto";
import {hoodSpace} from "../../plugins/room-layout/hoodstorage.js";
import type {Cab} from "../../plugins/room-layout/room.js";
import type {HoodCabinet} from "../../plugins/room-layout/appliancekinds.js";
import { describe, expect, it } from "vitest";
import { addAppliance, applianceForPart, applianceAction, applianceChange, applianceSection, changeAppliance, removeAppliance } from "../../plugins/room-layout/appliances.js";
import { readAppliance } from "../../plugins/room-layout/appliancekinds.js";
import { roomItems } from "../../plugins/room-layout/items.js";
import { applianceRunSpans, defaults, emptyRoom, hoodBox, IDENTITY, readRoom, uppersOver } from "../../plugins/room-layout/room.js";

const I = 0.0254;
const hood = { width: 36 * I, height: 24 * I, depth: 20 * I, gap: 30 * I };
function kitchen() {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [120 * I, 0]];
  r.runs = [{ id: "A", wall: 0, from: 0, to: 120 * I, kind: "base", ...defaults(false).base }];
  const x = addAppliance(r, [], "range", "A", { at: 25 * I });
  if ("error" in x) throw Error(x.error);
  return x;
}

describe("range hood", () => {
  it("follows the range center on a reversed wall, saves and removes with it", () => {
    const { room, appliance } = kitchen();
    const before = JSON.stringify(roomItems(room));
    const x = changeAppliance(room, [], appliance.id, { hood });
    if ("error" in x) throw Error(x.error);
    const saved = readRoom(JSON.parse(JSON.stringify(x.room)))!;
    expect(saved.appliances![0].hood).toEqual(hood);
    const b = hoodBox(saved, saved.appliances![0])!;
    expect(b.from / I).toBeCloseTo(62);
    expect(b.to / I).toBeCloseTo(98);
    expect(b.z0 / I).toBeCloseTo(66);
    expect(b.z1 / I).toBeCloseTo(90);
    const moved = changeAppliance(saved, [], appliance.id, { at: 35 * I });
    if ("error" in moved) throw Error(moved.error);
    expect(hoodBox(moved.room, moved.room.appliances![0])!.from / I).toBeCloseTo(52);
    const items = roomItems(saved).filter((i) => i.name.includes("hood"));
    expect(items.map((i) => i.tag)).toEqual(["appliances", "appliances", "appliances"]);
    expect(roomItems(removeAppliance(saved, appliance.id)).some((i) => i.name.includes("hood"))).toBe(false);
    const off = changeAppliance(saved, [], appliance.id, { hood: undefined });
    if ("error" in off) throw Error(off.error);
    expect(JSON.stringify(roomItems(off.room))).toBe(before);
    expect(JSON.stringify(off.room)).toBe(JSON.stringify(room));
  });
  it("keeps the hood clear when packing or adding uppers", () => {
    const { room, appliance } = kitchen();
    appliance.hood = hood;
    const wall = defaults(false).wall;
    expect(uppersOver(room, room.runs, wall).map((r) => [r.from, r.to].map((x) => Math.round(x / I)))).toEqual([[0, 62], [98, 120]]);
    const r = { ...room.runs[0], ...wall, id: "B", kind: "wall" as const };
    expect(applianceRunSpans(room, r)[0].map((n) => Math.round(n / I))).toEqual([22, 58]);
  });
  it("refuses conflicts and ignores incomplete saved hoods", () => {
    const { room, appliance } = kitchen();
    expect(readAppliance({ ...appliance, hood: { ...hood, gap: NaN } })).toEqual(appliance);
    expect(changeAppliance(room, [], appliance.id, { hood: { ...hood, width: -1 } })).toHaveProperty("error");
    expect(changeAppliance(room, [], appliance.id, { hood: { ...hood, height: 31 * I } })).toHaveProperty("error");
    expect(changeAppliance(room, [], appliance.id, { hood, at: 0 })).toHaveProperty("error");
    expect(changeAppliance(room, [{ id: 5, name: "Upper", min: [2, 0, 1.6], max: [2.5, 0.3, 2], world: IDENTITY }], appliance.id, { hood })).toHaveProperty("error", expect.stringContaining("Upper"));
    room.openings.push({ id: 2, wall: 0, kind: "window", from: 2, to: 3, sill: 1, head: 2 });
    expect(changeAppliance(room, [], appliance.id, { hood })).toHaveProperty("error", expect.stringContaining("window"));
  });
});

describe("under-cabinet hood", () => {
  const body = {width:29.53*I, depth:19.7*I, height:6.1*I, gap:30*I};
  const cabinet:HoodCabinet = {route:"rear",width:30*I,depth:12*I,top:93*I,stock:.752*I,zone:8*I,shelves:1,open:true};

  it("keeps the existing chimney room byte for byte", () => {
    const {room,appliance} = kitchen();
    appliance.hood=hood;
    // A range saved before its handle could be typed.
    delete appliance.reach;
    appliance.depth=25*I;
    const items=roomItems(room);
    const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
    // The detailed range added two grate pieces. Compare the full room with
    // dev and the chimney itself with the original hood fixture independently.
    expect(hash(items)).toBe("aca92976b379f033122802227d3839835459bd7f74be40c324e40db72daefda0");
    expect(hash(items.filter(i=>i.name.startsWith("Range hood"))))
      .toBe("0e3b72d79376b031e34cea6db2ca50d8790296416aadd5e865992cf75e4760d8");
  });

  for (const route of ["rear","turn","rise"] as const) it("reserves the complete "+route+" route and saves the shelves", () => {
    const {room,appliance} = kitchen();
    const c = {...cabinet,route,shelves:route==="turn" ? 0 : 1};
    const h = {...body,cabinet:c};
    const x = changeAppliance(room,[],appliance.id,{hood:h});
    if ("error" in x) throw Error(x.error);
    const restored = readRoom(JSON.parse(JSON.stringify(x.room)))!;
    const range = restored.appliances![0];
    expect(range.hood).toEqual(h);
    const size=hoodSpace(range,h,c);
    expect(size.error).toBe("");
    expect(size.depth/I).toBeCloseTo(11.248,7);
    expect(size.bottom/I).toBeCloseTo(72.1,7);
    expect(size.width/I).toBeCloseTo(route==="rise" ? 9.496 : 28.496,7);
    expect(size.high/I).toBeCloseTo(route==="turn" ? 11.396 : 9.322,7);
    const parts=roomItems(restored).filter(i=>i.name.startsWith("Range hood"));
    expect(parts.every(p=>p.tag==="appliances" && !p.name.includes("flue"))).toBe(true);
    expect(parts.filter(i=>i.name.includes("shelf"))).toHaveLength(route==="rise"?2:c.shelves);
    const zone=parts.find(i=>i.name.includes("reserved"));
    expect(!!zone).toBe(route!=="rear");
    const span=(n:number)=>zone!.positions.map(v=>v[n]/I);
    if (route==="rise") expect(Math.max(...span(0))-Math.min(...span(0))).toBeCloseTo(8,7);
    if (route==="turn") expect(Math.max(...span(2))).toBeCloseTo(80.1,7);
    const b=hoodBox(restored,range)!;
    expect(b.z1/I).toBeCloseTo(93);
    expect((b.to-b.from)/I).toBeCloseTo(30);
    const highCab:Cab={id:7,name:"Small upper",min:[2,.05,2.2],max:[2.2,.2,2.3],world:IDENTITY};
    expect(changeAppliance(room,[highCab],appliance.id,{hood:h})).toHaveProperty("error",expect.stringContaining("Small upper"));
    expect(JSON.stringify(roomItems(removeAppliance(restored,range.id)))).toBe(JSON.stringify(roomItems(removeAppliance(room,range.id))));
  });

  it("checks one upright item without changing the room or drafting a hood until requested", () => {
    const {room,appliance} = kitchen();
    appliance.hood={...body,cabinet:{...cabinet,shelves:3}};
    const before=JSON.stringify([room,roomItems(room)]);
    const edit=(id:string,v:string|boolean|number)=>applianceChange(room,[],id,v,typeof v==="number"?v:null);
    const field=(id:string)=>applianceSection(room,true).find(f=>f.id==="appHood"+id);
    try {
      edit("appEdit",String(appliance.id));
      expect(field("Reach").text).toContain("72.852 in from floor");
      expect(field("Reach").text).toContain("6.948 in past doors");
      edit("appHoodCheck",true);
      for(const v of [NaN,Infinity,-1,0]) {
        edit("appHoodItemWidth",v);
        expect(field("ItemWidth").value).toBe(0);
        expect(field("Fit").text).toContain("Enter all three");
      }
      edit("appHoodItemWidth",7*I);
      edit("appHoodItemDepth",16*I);
      edit("appHoodItemHeight",8*I);
      expect(field("Fit").text).toContain("Turn sideways");
      expect(field("Fewer").label).toBe("Try 1 shelf");
      expect(field("Apply")).toBeUndefined();
      expect(applianceAction(room,[],"appHoodFewer",null)).toEqual({});
      // Two 9.322 in openings plus three .752 panels fill the 20.9 in box.
      expect(field("Fit").text).toContain("12.496 in wide × 4.248 in deep × 1.322 in high");
      expect(field("Fewer")).toBeUndefined();
      expect(field("Apply")).toBeDefined();
      edit("appHoodItemHeight",9.322*I);
      expect(field("Fit").text).toContain("Too close");
      edit("appHoodItemHeight",9.3221*I);
      expect(field("Fit").text).toContain("short by under 0.001 in");
      edit("appHoodRoute","rise");
      expect(field("Fewer")).toBeUndefined();
      expect(field("Fit").text).toContain("Depth short by 4.752 in");
      edit("appHoodZone",30*I);
      expect(field("Fit")).toBeUndefined();
      applianceAction(room,[],"appHoodCancel",null);
      expect(field("Check").value).toBe(false);
      expect(JSON.stringify([room,roomItems(room)])).toBe(before);
    } finally { edit("appEdit",""); }
  });

  it("refuses a cabinet that cannot contain its storage and treats invalid saved options as untrusted", () => {
    const {room,appliance} = kitchen();
    for(const invalid of [{route:"attic"},{open:0},{zone:NaN},{stock:0},{shelves:1.2},{shelves:13}]) {
      expect(readAppliance({...appliance,hood:{...body,cabinet:{...cabinet,...invalid}}})).toEqual(appliance);
    }
    for(const patch of [{top:99*I},{width:27*I},{depth:20*I},{route:"turn" as const,zone:19*I},{route:"rise" as const,zone:27*I}]) {
      expect(changeAppliance(room,[],appliance.id,{hood:{...body,cabinet:{...cabinet,...patch}}})).toHaveProperty("error");
    }
  });
});

describe("Bespoke over the range", () => {
  const cabinet:HoodCabinet = {route:"turn",width:30*I,depth:11.25*I,top:93*I,stock:.75*I,zone:8*I,shelves:1,open:false};
  const h = {microwave:"white" as const,width:29.875*I,depth:16.5*I,height:17.0625*I,gap:18*I,cabinet};

  it("uses the mounting panel, full clear bay and divider exactly once, with a separate access front", () => {
    const {room,appliance}=kitchen();
    const before=JSON.stringify([room,roomItems(room)]);
    const x=changeAppliance(room,[],appliance.id,{hood:h});
    if ("error" in x) throw Error(x.error);
    const saved=readRoom(JSON.parse(JSON.stringify(x.room)))!;
    const range=saved.appliances![0];
    expect(range.hood).toEqual(h);
    const size=hoodSpace(range,h,cabinet);
    expect(size.width/I).toBeCloseTo(28.5);
    expect(size.depth/I).toBeCloseTo(10.5);
    // Work down from the upper top to the mounting panel instead.
    expect(93-.75-2*size.high/I-.75-.75-8-.75).toBeCloseTo(71.0625,8);
    const pieces=roomItems(saved).filter(p=>p.name.includes("microwave"));
    expect(pieces.every(p=>p.tag==="appliances" && applianceForPart(saved,p.name)===range)).toBe(true);
    const span=(part:string,axis=2)=>{
      const values=pieces.find(p=>p.name.endsWith(part))!.positions.map(v=>v[axis]/I);
      return [Math.min(...values),Math.max(...values)].map(v=>Number(v.toFixed(6)));
    };
    expect(span("microwave")).toEqual([54,71.0625]);
    expect(span("microwave",0)).toEqual([65.0625,94.9375]);
    expect(span("microwave, door",1)[1]).toBe(16.5);
    expect(span("microwave, handle",1)[1]).toBeGreaterThan(16.5);
    expect(span("mounting panel")).toEqual([71.0625,71.8125]);
    expect(span("reserved turn")).toEqual([71.8125,79.8125]);
    expect(span("bottom")).toEqual([79.8125,80.5625]);
    expect(span("shelf 1")).toEqual([86.03125,86.78125]);
    expect(span("access panel")[1]).toBeLessThan(span("left door")[0]);
    expect(uppersOver(saved,saved.runs,defaults(false).wall).map(r=>[r.from,r.to].map(v=>Math.round(v/I)))).toEqual([[0,65],[95,120]]);
    const moved=changeAppliance(saved,[],range.id,{at:35*I});
    if ("error" in moved) throw Error(moved.error);
    expect(hoodBox(moved.room,moved.room.appliances![0])!.from/I).toBeCloseTo(55);
    const off=changeAppliance(x.room,[],range.id,{hood:undefined});
    if ("error" in off) throw Error(off.error);
    expect(JSON.stringify([off.room,roomItems(off.room)])).toBe(before);
  });

  it("replaces a hood only on Apply, saves customized sizes and finish, and cancels going back", () => {
    const {room,appliance}=kitchen();
    appliance.hood=hood;
    const edit=(id:string,v:string|boolean|number)=>applianceChange(room,[],id,v,typeof v==="number"?v:null);
    const press=(id:string)=>applianceAction(room,[],"appHood"+id,null);
    const field=(id:string)=>applianceSection(room,true).find(f=>f.id==="appHood"+id);
    try {
      edit("appEdit",String(appliance.id));
      press("Bespoke");
      expect(field("Model").text).toContain("ME19CB704112AA");
      expect(field("Gap").value/I).toBeCloseTo(18);
      expect(field("Height").value/I).toBeCloseTo(17.0625);
      expect(field("Route")).toBeUndefined();
      expect(field("Finished").text).toContain("12 in deep");
      expect(field("Clear").text).toContain("11.688 in high");
      press("Cancel");
      expect(field("Model")).toBeUndefined();
      press("Bespoke");
      edit("appHoodFinish","stainless");
      edit("appHoodHeight",16*I);
      edit("appHoodGap",19*I);
      edit("appHoodZone",6*I);
      edit("appHoodOpen",true);
      expect(field("Model").text).toContain("Custom");
      expect(field("Bay").text).toContain("71.75 in to 77.75 in");
      const result=press("Apply").room!;
      expect(appliance.hood).toEqual(hood);
      const saved=readRoom(JSON.parse(JSON.stringify(result)))!;
      expect(saved.appliances![0].hood).toEqual({...h,height:16*I,gap:19*I,microwave:"stainless",
        cabinet:{...cabinet,depth:12*I-.75*I,zone:6*I,open:true,shelves:0}});
      const parts=roomItems(saved);
      expect(parts.find(p=>p.name.endsWith("microwave, door"))?.mat).toBe("appliance_steel");
      expect(parts.some(p=>/access panel|left door|right door|hood ·/.test(p.name))).toBe(false);
      for (const id of ["Under","Chimney"]) {
        applianceAction(saved,[],"appHood"+id,null);
        applianceAction(saved,[],"appHoodCancel",null);
        expect(applianceSection(saved,true).find(f=>f.id==="appHoodFinish").value).toBe("stainless");
      }
    } finally { edit("appEdit",""); }
  });

  it("keeps the microwave, its cabinet and its space when the saved colour is one it does not know, drawn white", () => {
    const {room,appliance}=kitchen();
    const x=changeAppliance(room,[],appliance.id,{hood:h});
    if ("error" in x) throw Error(x.error);
    for (const microwave of ["blue",null]) {
      const raw=JSON.parse(JSON.stringify(x.room));
      raw.appliances[0].hood.microwave=microwave;
      const back=readRoom(raw)!;
      expect(back.appliances![0].hood).toEqual(h);
      expect(hoodBox(back,back.appliances![0])).toEqual(hoodBox(x.room,x.room.appliances![0]));
    }
  });

  it("refuses invalid data, missing storage, collisions and a gap below the range setting", () => {
    const {room,appliance}=kitchen();
    for (const patch of [{cabinet:undefined},{cabinet:{...cabinet,route:"rear"}}])
      expect(readAppliance({...appliance,hood:{...h,...patch}})).toEqual(appliance);
    for (const patch of [{width:29*I},{depth:16*I},{top:82.0625*I},{zone:NaN},{zone:0},{shelves:1.5}])
      expect(changeAppliance(room,[],appliance.id,{hood:{...h,cabinet:{...cabinet,...patch}}})).toHaveProperty("error");
    expect(changeAppliance(room,[],appliance.id,{hood:h,clear:{above:19*I}})).toHaveProperty("error",expect.stringContaining("microwave gap"));
    room.openings.push({id:1,wall:0,kind:"window",from:2,to:3,sill:90*I,head:94*I});
    expect(changeAppliance(room,[],appliance.id,{hood:h})).toHaveProperty("error",expect.stringContaining("window"));
  });
});
