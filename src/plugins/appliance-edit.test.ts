import { describe, expect, it } from "vitest";
import { addAppliance, applianceForPart, applianceSection, applianceState, removeAppliance } from "../../plugins/room-layout/appliances.js";
import { defaults, emptyRoom, readRoom } from "../../plugins/room-layout/room.js";
import { roomItems } from "../../plugins/room-layout/items.js";

function withRange() {
  const room = emptyRoom(false);
  room.walls.pts = [[0,0],[4,0]];
  room.runs = [{id:"A",wall:0,from:0,to:4,kind:"base",...defaults(false).base}];
  const result = addAppliance(room, [], "range","A",{at:0.2});
  if ("error" in result) throw Error(result.error);
  return result;
}

describe("existing room appliances", () => {
  it("matches legacy boxes, new parts and hoods independently of plan overlap", () => {
    const {room, appliance} = withRange();
    appliance.hood = {width: .76, depth:.5, height:.5, gap:.76};
    room.appliances!.push({...appliance, id:4, hood:undefined, name:"Microwave",kind:"microwave",bottom:1.5});
    const loaded = readRoom(room)!;
    for (const name of ["Range","Range, knob 1","Range hood · canopy","Range hood · lip"])
      expect(applianceForPart(loaded,name)?.id).toBe(appliance.id);
    expect(applianceForPart(loaded,"Microwave, door")?.id).toBe(4);
    expect(applianceForPart(loaded,"Range 2")).toBeNull();
    expect(applianceForPart(loaded,null)).toBeNull();
    loaded.appliances!.push({...appliance,id:12});
    expect(applianceForPart(loaded,"Range")).toBeNull();
  });

  it("keeps names distinct when deleting the first of several appliances", () => {
    const {room, appliance} = withRange();
    const second = addAppliance(room, [], "range","A",{at:1.2});
    if ("error" in second) throw Error(second.error);
    const next = addAppliance(removeAppliance(second.room, appliance.id), [], "range","A",{at:.1});
    if ("error" in next) throw Error(next.error);
    expect(next.appliance.name).not.toEqual(second.appliance.name);
    expect(applianceForPart(next.room,second.appliance.name)?.id).toBe(second.appliance.id);
  });

  it("puts editing first and leaves saved data and geometry unchanged on inspection", () => {
    const {room, appliance} = withRange();
    const before = JSON.stringify([room,roomItems(room)]);
    const prev = applianceState.edit;
    try {
      applianceState.edit = appliance.id;
      const ids = applianceSection(room,true).map(f=>f.id);
      expect(ids.slice(0,4)).toEqual(["appliances","appEdit","appMove","appHoodStart"]);
      expect(ids.indexOf("appWidth")).toBeLessThan(ids.indexOf("appKind"));
      expect(JSON.stringify([room,roomItems(room)])).toBe(before);
    } finally { applianceState.edit = prev; }
  });
});
