import { expect, it } from "vitest";
import { roomItems } from "../../plugins/room-layout/items.js";
import { addAppliance, changeAppliance } from "../../plugins/room-layout/appliances.js";
import { cornerAt, cornerBox, cornerGaps, hoodSwing, hitsCorner, cornerProblem, defaults, emptyRoom, IDENTITY, readRoom, upperSpans, uppersOver, type Corner, type V2 } from "../../plugins/room-layout/room.js";
import { windowOnWall } from "../../plugins/room-layout/window.js";
import { removeWall, goesLine } from "../../plugins/room-layout/walledit.js";

const c: Corner = { wall: 0, other: 1, right: false, bottom: 1.4, height: 0.72, depth: 0.3, reach: 0.6, shelves: 2, open: false };
function kitchen() {
  const r = emptyRoom(false);
  r.walls.pts = [[0, 0], [3, 0], [3, 2], [0, 2]];
  r.walls.closed = true;
  r.corners = [c];
  return r;
}

it("finds both ends of every wall regardless of draw direction or rotation", () => {
  for (const reversed of [false, true]) {
    const { walls } = kitchen();
    walls.pts = walls.pts.map(([x,y]): V2 => [x*0.6-y*0.8, x*0.8+y*0.6]);
    if (reversed) walls.pts.reverse();
    for (let wall = 0; wall < 4; wall++) for (const right of [true, false]) {
      const at = cornerAt(walls, wall, right)!;
      const opposite = cornerAt(walls, at.other, !right)!;
      expect(opposite.other).toBe(wall);
      const b = cornerBox(walls, { ...c, wall, right, other: at.other })!;
      const fromOther = cornerBox(walls, { ...c, wall: at.other, right: !right, other: wall })!;
      expect(fromOther.poly[0]).toEqual(b.poly[0]);
      for (const [i, point] of b.poly.entries()) {
        const p = fromOther.poly[(5-i)%5];
        expect(p[0]).toBeCloseTo(point[0], 9);
        expect(p[1]).toBeCloseTo(point[1], 9);
      }
      const [a,b1] = b.poly.slice(2,4);
      expect(Math.hypot(a[0]-b1[0],a[1]-b1[1]) ** 2).toBeCloseTo(0.18, 9);
    }
  }
});

it("reserves the right lengths on both walls at upper height only", () => {
  const r = kitchen();
  expect(upperSpans(r, 0, 1.5, 2)).toEqual([[2.4,3]]);
  expect(upperSpans(r, 1, 1.5, 2)).toEqual([[0,0.6]]);
  expect(upperSpans(r, 0, 0, 1)).toEqual([]);
  r.runs = [{ id: "A", wall: 0, kind: "base", from: 0, to: 3, ...defaults(false).base }];
  expect(uppersOver(r, r.runs, defaults(false).wall)[0].to).toBeCloseTo(2.4);
  expect(cornerProblem(r, c, [])).toBe("");
  expect(cornerProblem(r, c, [{ id: 1, name: "Shelf", min: [2.5,0,1.5], max: [2.8,0.28,2], world: IDENTITY }])).toMatch(/Shelf/);
  const range = addAppliance(r, [], "range", "A", { at: 0.1 });
  if ("error" in range) throw Error(range.error);
  expect(changeAppliance(range.room, [], range.appliance.id, { hood: { gap: 0.76, width: 0.76, depth: 0.5, height: 0.6 } })).toHaveProperty("error", expect.stringMatching(/diagonal/));
  const m = { wall: 1, right: true, height: 1, width: 1, offset: 0.2, sill: 1 };
  expect(windowOnWall(r, m)).toHaveProperty("error", expect.stringMatching(/diagonal/));
  r.openings.push({ ...m, id: 2, kind: "window", from: 0.2, to: 1.2, head: 2 });
  expect(cornerProblem(r,c,[])).toMatch(/window/);
});

it("keeps the corner through save and wall renumbering, removes it with either wall", () => {
  const r = kitchen();
  const saved = readRoom(JSON.parse(JSON.stringify(r)))!;
  expect(saved.corners).toEqual([c]);
  expect(roomItems(saved).filter(i => i.name.startsWith("Diagonal upper"))).toHaveLength(9);
  const after = removeWall(saved, 2);
  expect(cornerBox(after.walls, after.corners![0])!.poly).toEqual(cornerBox(r.walls, c)!.poly);
  for (const i of [0,1]) {
    expect(goesLine(saved,i,true)).toContain("diagonal upper");
    expect(removeWall(saved,i).corners).toHaveLength(0);
  }
  delete r.corners;
  const original = JSON.stringify(roomItems(r));
  for (const patch of [{ reach: 2.1 }, { depth: 0.7 }, { height: Infinity }, { other: 3 }, { shelves: 999 }]) {
    const invalid = readRoom({ ...r, corners: [{...c, ...patch}] })!;
    expect(invalid.corners).toBeUndefined();
    expect(JSON.stringify(roomItems(invalid))).toBe(original);
  }
});

it("checks both arms of one cabinet and leaves the inside elbow free", () => {
  const room = kitchen();
  const l: Corner = { ...c, reach: 2.25, wrap: { reach: 1.2, levels: ["susan", "glasses", "tray"] } };
  room.corners = [l];
  expect(cornerProblem(room, l, [])).toBe("");
  expect(upperSpans(room, 0, 1.5, 2)).toEqual([[0.75, 3]]);
  expect(upperSpans(room, 1, 1.5, 2)).toEqual([[0, 1.2]]);
  const touches = (x: number, y: number) => hitsCorner(room, [[x,y],[x+.1,y],[x+.1,y+.1],[x,y+.1]], 1.6, 1.8);
  expect(touches(.8,.1)).toBe(true);
  expect(touches(2.8,1)).toBe(true);
  expect(touches(2.4,.4)).toBe(false);
  const items = roomItems(room).filter(i => i.name.startsWith("L-shaped upper"));
  const names = items.map(i => i.name).join(" ");
  for (const name of ["Lazy Susan", "Glass rail", "Pull-out tray", "Door"]) expect(names).toContain(name);
  for (const {positions} of items) for (const [x,y,z] of positions) {
    expect(x >= .75 && x <= 3 && y >= 0 && y <= 1.2 && (x >= 2.7 || y <= .3)).toBe(true);
    expect(z >= l.bottom && z <= l.bottom+l.height).toBe(true);
  }
  // Shoelace area against two rectangles minus their intersection.
  const pts = cornerBox(room.walls,l)!.poly;
  expect(Math.abs(pts.reduce((a,[x,y],i) => a+x*pts[(i+1)%6][1]-y*pts[(i+1)%6][0],0))/2).toBeCloseTo((2.25+1.2)*.3-.3**2,10);
  expect(readRoom(JSON.parse(JSON.stringify(room)))!.corners).toEqual([l]);
  for (const wrap of [null, {}, { reach: 1.2, levels: ["tray"] }, { reach: 1.2, levels: ["tray","shelf","bogus"] },
    { ...l.wrap, reach: "1" }, { ...l.wrap, reach: 2.5 }, { ...l.wrap, reach: .3 }]) {
    expect(readRoom({ ...room, corners: [{...l, wrap}] })!.corners).toBeUndefined();
  }
});

it("reports gaps from the end of the hood wall and start of the window wall", () => {
  const room = kitchen();
  const inch = .0254;
  room.walls.pts = [[0,0],[128*inch,0],[128*inch,139*inch]];
  room.walls.closed = false;
  const l: Corner = { ...c, bottom: 55*inch, height: 38*inch, depth: 12.75*inch, reach: 22.25*inch,
    wrap: { reach: 46.75*inch, levels: ["susan","shelf","shelf"] } };
  room.corners = [l];
  room.openings = [{ id: 1, kind: "window", wall: 1, from: 49*inch, to: 95*inch, sill: 42*inch, head: 88*inch }];
  room.runs = [{ id: "A", wall: 0, from: 73.5*inch, to: 103.5*inch, kind: "base", ...defaults(false).base }];
  const range = addAppliance(room, [], "range", "A", { at: 0 });
  if ("error" in range) throw Error(range.error);
  const hood = changeAppliance(range.room, [], range.appliance.id, { hood: { gap: 30*inch, width: 30*inch, depth: 20*inch, height: 24*inch } });
  if ("error" in hood) throw Error(hood.error);
  const gaps = cornerGaps(hood.room,l);
  expect(gaps.map(g => g.name)).toEqual(["hood","window"]);
  for (const g of gaps) expect(g.gap/inch).toBeCloseTo(2.25,9);
  const v = {...l, reach:22*inch, depth:12.752*inch};
  const contact = hoodSwing(hood.room,v)!;
  expect(contact.wall).toBe(0);
  // At 109° the first leaf grazes the front corner. A point 2.5 in past the hinge
  // lies just outside the hood at 108° and inside at 110°.
  expect(12.752+2.5/Math.tan(18*Math.PI/180)).toBeGreaterThan(20);
  expect(12.752+2.5/Math.tan(20*Math.PI/180)).toBeLessThan(20);
  expect(Math.round(contact.degrees)).toBe(109);
  expect(hoodSwing(hood.room,{...v,wall:1,other:0,right:true,reach:v.wrap!.reach,wrap:{...v.wrap!,reach:v.reach}})).toEqual(contact);
  expect(hoodSwing(hood.room,{...v,open:true})).toBeNull();
  expect(hoodSwing(hood.room,{...v,reach:17*inch})).toBeNull();
  expect(hoodSwing(hood.room,{...v,height:8*inch})).toBeNull();
  expect(hoodSwing(hood.room,{...v,depth:20*inch})).toBeNull();
  delete hood.room.corners;
  expect(cornerProblem(hood.room,{...l, reach: 25*inch},[])).toMatch(/hood/);
  expect(cornerProblem(hood.room,{...l, wrap: {...l.wrap!, reach: 50*inch}},[])).toMatch(/window/);
});

it("fits the V12 turn circle and routes measured glass rows along just the window wall", () => {
  const r = kitchen(), inch = .0254;
  const rows = { pitch: 4.25*inch, drop: 8*inch, arms: [{ rows: 0, start: 0 }, { rows: 3, start: 10*inch }] };
  const v: Corner = { ...c, reach: 22*inch, depth: 12.752*inch, height: 38*inch,
    wrap: { reach: 46.75*inch, stock: .752*inch, diameter: 18*inch, levels: ["susan","glasses","shelf"], rails: [null,rows,null] } };
  r.corners = [v];
  expect(cornerProblem(r,v,[])).toBe("");
  expect(readRoom(JSON.parse(JSON.stringify(r)))!.corners).toEqual([v]);
  const parts = roomItems(r);
  const rails = parts.filter(p => p.name.endsWith("Glass rail"));
  expect(rails).toHaveLength(6);
  const points = rails.flatMap(p => p.positions);
  const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
  expect((Math.max(...xs)-Math.min(...xs))/inch).toBeCloseTo(9.0625,8);
  expect((Math.max(...ys)+Math.min(...ys))/2/inch).toBeCloseTo(12.752+10+3*4.25/2,8);
  const tray = parts.find(p=>p.name.endsWith("Lazy Susan"))!;
  const reach = Math.max(...tray.positions.map(p=>3-p[0]));
  expect((v.reach-v.wrap!.stock!-reach)/inch).toBeCloseTo(.248,8);
  for (const patch of [{stock:null},{stock:-1},{diameter:18.5*inch},{diameter:"18"},{rails:{}},
    {rails:[null,{}]}, {rails:[rows]}, ...[{pitch:4*inch},{drop:12*inch},{arms:[rows.arms[0],{rows:6,start:10*inch}]},
      {arms:[null,null]},{arms:[{rows:1.5,start:0},rows.arms[0]]}].map(p=>({rails:[null,{...rows,...p}]}))]) {
    expect(readRoom({...r,corners:[{...v,wrap:{...v.wrap,...patch}}]})!.corners).toBeUndefined();
  }
});

it("plans a lower pair with a continuous post and keeps the upper independent",()=>{
  const room=kitchen(), inch=.0254;
  const base:Corner={...c,reach:36*inch,depth:24*inch,bottom:3.5*inch,height:31*inch,shelves:1,
    wrap:{reach:36*inch,stock:.75*inch,levels:["susan","susan"]},
    turn:{diameter:28*inch,model:"6472",pivot:18*inch,rise:14*inch}};
  room.corners=[c,base];
  expect(cornerProblem(room,base,[])).toBe("");
  expect(readRoom(room)!.corners).toEqual([c,base]);
  const items=roomItems(room).filter(i=>i.name.startsWith("Lazy Susan base"));
  expect(items.filter(i=>i.name.endsWith("Post"))).toHaveLength(3);
  expect(items.filter(i=>i.name.endsWith("Shelf"))).toHaveLength(0);
  const trays=items.filter(i=>i.name.endsWith("tray"));
  expect(trays).toHaveLength(2);
  for (const tray of trays){
    const radius=Math.max(...tray.positions.map(([x,y])=>Math.hypot((3-x)/inch-18,y/inch-18)));
    expect(radius).toBeCloseTo(14,8);
    for(const [x,y] of tray.positions) expect(Math.min(3-x,y)/inch).toBeLessThan(23.25);
  }
  expect(Math.min(...trays[1].positions.map(p=>p[2]))/inch).toBeCloseTo(3.5+.75+14,8);
  expect(upperSpans(room,0,1.4,2.1)).toHaveLength(1);
  for (const patch of [{model:"bad"},{pivot:14.75*inch},{pivot:24*inch},{diameter:27*inch},{rise:0},{rise:1}]){
    const bad={...base,turn:{...base.turn,...patch}};
    expect(readRoom({...room,corners:[c,bad]})!.corners).toEqual([c]);
  }
  for(const height of [27.5,32.5]) expect(cornerProblem({...room,corners:[c]},{...base,height:height*inch},[])).toBe("");
  expect(cornerProblem(room,{...base,height:33*inch},[])).toMatch(/post/);
  expect(cornerProblem(room,{...base,bottom:1.1},[])).toMatch(/corner cabinet/);
});
