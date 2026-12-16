// @ts-check
// Temporary mock-up controls. They don't change the room, parts or toolpaths.
import { wallName } from "./room.js";
import { upperParts } from "./upperparts.js";
import { limits, swingPlan, swingTrial } from "./upperswing.js";
import { drawPlan } from "./planimage.js";
/** @typedef {import("./room.js").Corner} Corner */
/** @typedef {import("sawhorse").Field} Field */

export function newReview() {
  return {active:false,parts:false,limit:"155",arm:0,pull:0,offset:0};
}
/** @typedef {ReturnType<typeof newReview>} Review */
/** @param {Review} state @param {string} id @param {unknown} v */
export function setReview(state,id,v) {
  if (id==="diagonalReview") state.active=v===true;
  if (id==="diagonalParts") state.parts=v===true;
  if (id==="diagonalLimit" && typeof v==="string" && limits.some(o=>o.value===v)) state.limit=v;
  if (id==="diagonalCarrier" && (v==="0" || v==="1")) state.arm=Number(v);
  if (typeof v==="number" && Number.isFinite(v)) {
    if (id==="diagonalPull") state.pull=v;
    if (id==="diagonalOffset") state.offset=v;
  }
}

/** @param {Field[]} out @param {Corner} c @param {NonNullable<Corner["wrap"]>} w
 * @param {(n:number)=>string} fmt */
function parts(out,c,w,fmt) {
  const {arms:makeArms,t,pitch,front}=upperParts(c,w);
  const arms=makeArms();
  const high=fmt(c.height-2*t);
  const count=arms[0].doors.length+arms[1].doors.length;
  out.push({type:"note",id:"upperStructure",tone:"warning",
    text:(w.divider ? 7+2*c.shelves : 6+c.shelves)+" case panels · "+count+" fronts · mock-up only",
    more:"The dimensions follow the preview before joinery, edging and fit allowances. Confirm wall support, shelf loading and all fasteners. No cut parts or bores."});
  out.push({type:"note",id:"upperDeck",text:"Top + bottom · 2 L panels · "+fmt(c.reach)+" × "+fmt(w.reach),
    more:"Both legs are "+fmt(front)+" deep. The first dimension runs along wall "+wallName(c.wall)+". Fit the backs and ends between these panels."});
  out.push({type:"note",id:"upperUprights",text:"Backs · "+fmt(c.reach)+" and "+fmt(w.reach-t)+" × "+high+" high",
    more:"The first back runs through. The return butts into it. Both backs and ends have the same height."});
  out.push({type:"note",id:"upperEnds",text:"Ends · 2 × "+fmt(front-t)+" deep × "+high+" high"});
  if (w.divider) {
    const span=fmt(Math.min(c.reach,w.reach)-2*t);
    out.push({type:"note",id:"upperDivider",text:"Hinge divider · "+fmt(front-t)+" deep × "+high+" high",
      more:"Full height between top and bottom. Confirm the plate fits and the return doors have support before fixing shelves."});
    if (c.shelves) out.push({type:"note",id:"upperShelves",text:c.shelves+" split levels · L "+span+" × "+span+" + return "+fmt(Math.abs(c.reach-w.reach)-t)+" × "+fmt(front-t),
      more:"Leg depth "+fmt(front-t)+". Shelf tops from case bottom · "+Array.from({length:c.shelves},(_,i)=>fmt((i+1)*pitch+t)).join(", ")+". Check shelf pins against mounting plates."});
  } else if (c.shelves) out.push({type:"note",id:"upperShelves",text:c.shelves+" L "+(c.shelves===1?"shelf":"shelves")+" · "+fmt(c.reach-2*t)+" × "+fmt(w.reach-2*t),
    more:"Leg depth "+fmt(front-t)+". Clear level height before inserts "+fmt(pitch-t)+". Shelf tops from case bottom · "+Array.from({length:c.shelves},(_,i)=>fmt((i+1)*pitch+t)).join(", ")+". Check inserts before fixing shelves."});
  for (const side of arms) out.push({type:"note",id:"upperLeaf"+side.wall,
    text:"Wall "+wallName(side.wall)+" · "+side.doors.map(door=>fmt(door.width)).join(" + "),
    more:"Illustrative leaf widths from the elbow outward. Preview height "+fmt(c.height)+". Confirm overlays and reveals with the actual plates before sizing doors."});
}

/** @param {import("./room.js").Room} room @param {Corner} c @param {import("./room.js").Cab[]} cabs
 * @param {Review} state @param {(n:number)=>string} fmt @returns {Promise<Field[]>} */
export async function upperReview(room,c,cabs,state,fmt) {
  /** @type {Field[]} */
  const out=[];
  const w=c.wrap;
  if (!w || c.turn || !state.active) return out;
  const {arms:makeArms,t}=upperParts(c,w);
  const arms=makeArms();
  out.push({type:"select",id:"diagonalLimit",label:"Hinge and stop",options:limits,value:state.limit},
    {type:"select",id:"diagonalCarrier",label:"Draw carrier on",value:String(state.arm),
      options:arms.map((side,i)=>({value:String(i),label:"Wall "+wallName(side.wall)}))},
    {type:"number",unit:"length",id:"diagonalPull",label:"Folding pull projection",value:state.pull,min:0});
  if (state.pull>0) out.push({type:"number",unit:"length",id:"diagonalOffset",label:"Pull starts from fold edge",value:state.offset,min:0});
  const trial=arms.map((_,i)=>swingTrial(room,c,cabs,i,Number(state.limit),state.pull,state.offset));
  const selected=trial[state.arm];
  for (const [i,x] of trial.entries()) {
    const start="Wall "+wallName(arms[i].wall)+" · ";
    const hit=x?.hit;
    const result=!x ? "Reduce the pull projection or move its start onto the leaf." :
      hit ? hit.leaf+" may hit "+hit.name+" near "+Math.round(hit.angle)+"° "+(hit.folding?"of fold":"of swing") :
      "No contact predicted to "+state.limit+"°";
    out.push({type:"note",id:"upperSwing"+i,tone:!x || hit ? "warning":"info",text:start+result,
      more:"Fold the second door 60° first, then swing the pair about a fixed seam. Includes closed return doors, walls, cabinets and appliance envelopes at this height. The pull allowance extends to the free edge. Verify the moving hinge pivot, mutual clearance, other handles, trim and access with a mock-up."});
  }
  if (selected) {
    const src=await drawPlan(swingPlan(selected));
    if (src) out.push({type:"image",id:"upperDiagram",src,width:276,
      alt:"Plan with wall "+wallName(selected.wall)+" across the top. Dashed blue closed doors and solid orange folded pair at the first possible contact or travel limit."});
    out.push({type:"note",id:"upperPivot",tone:selected.support && !w.divider?"warning":"info",
      text:"Wall "+wallName(selected.wall)+" · hinge line "+fmt(selected.pivot)+" from corner"+(selected.support ? w.divider ? " · divider" : " · support needed" : " · end panel"),
      more:(src?"Top view with the carrier wall across the top. Dashed blue is closed. Orange shows the trial limit or first possible contact. ":"")+
        (selected.support && !w.divider?"This seam has no end panel. Design a support and recheck the trays and shelves. ":"")+"No pull is modeled at zero. This study is temporary, including the stop choice."});
  }
  const thickness=t<.015 || t>.023 ? "outside the 79T8500 range" : t>.019 ? "above the 19 mm planning example" : "confirm plate, gap and load";
  out.push({type:"note",id:"upperHardware",tone:"warning",text:(w.stock===undefined?"Starting stock · ":"")+Math.round(t*1e7)/1e4+" mm · "+thickness,
    more:"Blum 79T8500 joins the leaves. Both hinge cups belong on the carrier. Confirm plate spacing, screw depth, hinge count for the pair and stop compatibility. A stop can restrict tray access. No drilling pattern is inferred."});
  out.push({type:"checkbox",id:"diagonalParts",label:"Show assembly sizes",value:state.parts});
  if (state.parts) parts(out,c,w,fmt);
  return out;
}
