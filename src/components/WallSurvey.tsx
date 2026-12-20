import { useState } from "react";
import { parseLength, type UnitSystem } from "../lib/units";
import { findRoom } from "../review/roomsummary";
import type { PacketDefinition, PacketNode } from "../review/cabinets";
import { readHeights, wallCount } from "../../plugins/room-layout/room.js";
import { bounds, elevation, issue, microwave, readSurvey, rebase, surveyFindings, type Feature, type Preview } from "../../plugins/room-layout/survey.js";
import "./WallSurvey.css";

export interface WallData {
  nodes: PacketNode[];
  definitions?: PacketDefinition[];
  cabinets?: unknown;
  voids?: unknown;
  rooms: unknown;
  project: unknown;
  raw: unknown;
  save: (value: unknown) => void;
}
const inch = 0.0254;
const names = { vent:"Round vent", outlet:"Outlet", box:"Rectangle", stud:"Stud" };
type Wall = ReturnType<typeof elevation>;

function Drawing({ wall:e, features, selected }: { wall:Wall; features:Feature[]; selected?:Feature }) {
  const p = selected?.preview ?? features.find(t=>t.preview)?.preview, r = e.ranges.find(x=>x.a.id===p?.range);
  const m = r && p && microwave(p,r);
  const mark = Math.min(e.len,e.h)/55;
  return <svg className="wall-drawing" role="img" aria-label="Wall facing you, from left corner and finished floor" viewBox={[-mark,-mark,e.len+2*mark,e.h+2*mark].join(" ")}>
    <g transform={`translate(0 ${e.h}) scale(1 -1)`} strokeWidth={mark/6} stroke="currentColor" fill="none">
      <rect width={e.len} height={e.h}/>
      {e.runs.map(run=><rect key={run.id} x={run.left} y={run.bottom} width={run.right-run.left} height={run.height} fill="currentColor" opacity=".18"/>)}
      {e.ranges.map(({a,center,left,cooktop})=><g key={a.id}>
        <rect x={left} y={a.bottom} width={a.width} height={a.height} fill="#8e9eab" fillOpacity=".45"/>
        <path strokeDasharray={mark} d={`M${center} ${cooktop}V${e.h}`}/>
      </g>)}
      {m && r && p && <g stroke="#26948c" fill="#26948c" fillOpacity=".28">
        <rect x={r.center-m.width/2} y={p.bottom} width={m.width} height={m.top-p.bottom}/>
        <rect x={m.left} y={m.low} width={Math.max(0,m.right-m.left)} height={p.bay}/>
        <rect x={r.center-m.opening/2} y={m.top} width={m.opening} height={Math.max(0,p.top-m.top)} fill="none"/>
      </g>}
      {features.map((f,i)=>{
        const b=bounds(f,e);
        return <g key={i} stroke={selected===f?"#ed762e":"#548dd1"} strokeWidth={mark/3} >
          <title>{f.label}</title>
          {f.kind==="stud" ? <rect x={b.left} y={0} width={f.width} height={e.h} fill={selected===f?"#ed762e":"#548dd1"} fillOpacity=".3"/>
            : f.kind==="vent" ? <circle cx={b.x} cy={b.y} r={f.width/2}/> : <rect x={b.left} y={b.bottom} width={f.width} height={f.height}/>}
          {f.kind!=="stud" && <path d={`M${b.x-mark} ${b.y}h${2*mark}M${b.x} ${b.y-mark}v${2*mark}`}/>}
        </g>;
      })}
    </g>
  </svg>;
}

export default function WallSurvey({data,units,back}:{data:WallData;units:UnitSystem;back:(saved:boolean)=>void}) {
  const [{room}] = useState(()=>findRoom(data.nodes,data.rooms));
  const [saved] = useState(()=>readSurvey(data.raw));
  const [items,setItems] = useState(saved ?? []);
  const [index,choose] = useState(0);
  const [error,setError] = useState("");
  const [invalid,setInvalid] = useState("");
  const [newWall,pick] = useState(0);
  const count=room ? wallCount(room.walls) : 0;
  const f:Feature|undefined = items[index];
  const wall=f && f.wall<count ? f.wall : newWall;
  const metric=["mm","cm","m"].includes(units), unit=metric?"mm":"in";
  const number=(v:number)=>String(+(v/(metric ? .001 : inch)).toFixed(5));
  const fmt=(v:number)=>number(v)+" "+unit;
  const cancel=()=>back(false);
  const close=<button className="btn" onClick={cancel}>Back to setup</button>;
  const header=<header><b>Wall measurements</b><small>Only in this model · {unit}</small></header>;
  const shell={className:"name-dialog stock-dialog cam-dialog project-dialog",role:"dialog","aria-label":"Wall measurements",
    onKeyDown:(event:React.KeyboardEvent)=>{event.stopPropagation();if(event.key==="Escape") cancel();}};
  if (!room || !count || !saved) return <section {...shell}>{header}
    <p>{!saved?"Couldn’t read these measurements. Reopen a known good copy.":"Draw the walls in Kitchen → Room layout first."}</p>{close}</section>;
  const e=elevation(room,wall), h=readHeights(data.project);
  const here=items.filter(t=>t.wall===wall);
  const invalidIndex=items.findIndex(t=>t.wall>=count || !readSurvey({v:1,features:[t]}) || issue(t,elevation(room,t.wall)));
  // A stud with no first edge has no place yet: its message is the required-dimensions one, not "keep it on the wall".
  const unplaced=(t:Feature)=>t.kind==="stud" && !Number.isFinite(t.x);
  const trouble=invalidIndex<0?"":items[invalidIndex].wall>=count?"Choose a wall that still exists.":
    (unplaced(items[invalidIndex]) ? "" : issue(items[invalidIndex],elevation(room,items[invalidIndex].wall))) || "Enter a name and all required dimensions. For an unknown outlet plate leave both sizes blank.";
  const update=(patch:Partial<Feature>)=>{setError("");setItems(old=>old.map((v,i)=>i===index?{...v,...patch}:v));};
  // A stud is stored from its smaller edge; with the second edge missing or equal, the width is 0 and it is not saved.
  const setStud=(first:number,second:number)=>{
    const both=Number.isFinite(first) && Number.isFinite(second);
    update({x:both?Math.min(first,second):first,width:both?Math.abs(second-first):0});
  };
  const add=(kind:Feature["kind"])=>{
    choose(items.length);
    setItems([...items,{kind,label:names[kind],wall,line:e.line,movable:false,width:0,height:0,
      x:NaN,y:kind==="stud"?0:NaN,right:false,ceiling:false,across:kind==="stud"?-1:0,up:kind==="vent"?-1:0}]);
  };
  const positions=(value:number,change:(n:number)=>void,label:string,labels:string[],locked=false)=>
    <label><span>{label}</span><select aria-label={label} value={value} disabled={locked || !!invalid} onChange={ev=>change(+ev.target.value)}>
      {labels.map((l,i)=><option key={i} value={i}>{l}</option>)}</select></label>;
  const length=(label:string,v:number,set:(n:number)=>void,size=false,off=false)=>{
    const shown=Number.isFinite(v) && (!size || v!==0)?number(v):"";
    return <label><span>{label}</span><input key={index+label+shown} aria-label={label} defaultValue={shown}
      aria-invalid={invalid===label} disabled={off || (!!invalid && invalid!==label)} placeholder={size && f?.kind==="outlet"?"Unknown":"Required"}
      onKeyDown={ev=>{if(ev.key==="Enter")ev.currentTarget.blur();}} onBlur={ev=>{
        const text=ev.currentTarget.value.trim();
        if(text===shown){setInvalid("");return;}
        if(!text && size){setInvalid("");set(0);return;}
        const result=parseLength(text,unit);
        if(!result.ok || !Number.isFinite(result.metres) || result.metres<0 || (size && !result.metres)) return setInvalid(label);
        setInvalid(""); set(result.metres);
      }}/></label>;
  };
  const p=f?.preview, range=e.ranges.find(v=>v.a.id===p?.range), m=p && range && microwave(p,range);
  const b=f && Number.isFinite(f.x+f.y)?bounds(f,e):null;
  const shown=here.filter(t=>!issue(t,e) && Number.isFinite(t.x+t.y));
  const lines=surveyFindings(room,[],{v:1,features:shown.filter(t=>!!readSurvey({v:1,features:[t]}))},fmt);
  const related=shown.filter(t=>t.kind==="outlet" && m && bounds(t,e).x>=m.left && bounds(t,e).x<=m.right);
  const switchRange=(i:number)=>{
    const {a}=e.ranges[i], c=a.hood?.cabinet;
    update({preview:{range:a.id,bottom:p?.bottom ?? h?.upperBottom ?? 0,stock:p?.stock ?? c?.stock ?? 0,
      top:p?.top ?? c?.top ?? h?.upperTop ?? 0,bay:p?.bay ?? (c?.route==="turn"?c.zone:0)}});
  };
  const previewLength=(label:string,key:Exclude<keyof Preview,"range">)=>p && length(label,p[key],v=>update({preview:{...p,[key]:v}}),true);
  const save=()=>{
    if (invalid || trouble) return;
    try {data.save(items.length?{v:1,features:items}:null);back(true);}
    catch {setError("Couldn’t store measurements. Check model storage and try again.");}
  };
  return <section {...shell}>{header}
    <div className="cam-panel wall-editor">
      <div className="wall-tools">
        {items.map((v,i)=><button key={i} className="btn" aria-pressed={index===i} disabled={!!invalid} onClick={()=>choose(i)}>{v.wall+1} · {v.label}</button>)}
        {(["vent","outlet","box","stud"] as const).map(k=><button key={k} className="btn" disabled={!!invalid} onClick={()=>add(k)}>+ {names[k]}</button>)}
      </div>
      <div className="wall-view">
        <Drawing wall={e} features={shown} selected={f}/>
        <div>
          {positions(f?.wall??wall,i=>{pick(i);if(f)update({wall:i,line:elevation(room,i).line,preview:undefined});},"Facing",Array.from({length:count},(_,i)=>"Wall "+(i+1)+" · "+fmt(elevation(room,i).len)))}
          <p>Floor to ceiling {fmt(e.h)}. Measure as you face the wall.</p>
          {m && <p>Teal shows the proposed microwave and service bay. The dashed line marks the range center.</p>}
          {b && f?.kind==="stud" && f.width>0 && <b>Center · {fmt(b.x)} from left · {fmt(f.width)} wide</b>}
          {b && f?.kind!=="stud" && <><b>Center · {fmt(b.x)} from left · {fmt(b.y)} up</b>
            {f?.width ? <p>Across {fmt(b.left)} – {fmt(b.right)}<br/>Height {fmt(b.bottom)} – {fmt(b.top)}</p> : <p>Center only. Check plate and plug access.</p>}</>}
          {!f && <p>Add a feature above to start.</p>}
        </div>
      </div>
      {f && <>
        <div className="cam-form">
          <label><span>Name</span><input key={"label"+index+f.label} aria-label="Name" defaultValue={f.label} maxLength={80} onBlur={ev=>update({label:ev.target.value})}/></label>
          {f.kind==="stud" ? <>
            {positions(+f.right,i=>update(rebase(f,e,{right:!!i,across:i?1:-1})),"Across from",["Left corner","Right corner"])}
            {length("First edge",f.x,first=>setStud(first,f.width?f.x+f.width:NaN))}
            {length("Second edge",f.width?f.x+f.width:NaN,second=>setStud(f.x,second),false,!Number.isFinite(f.x))}
          </> : f.kind==="vent"? length("Diameter",f.width,v=>update({width:v,height:v}),true) :
            <>{length("Width",f.width,width=>update(width?{width}:{width,across:0}),true)}{length("Height",f.height,height=>update(height?{height}:{height,up:0}),true)}</>}
        </div>
        {f.kind!=="stud" && <div className="cam-form">
          {length("Across",f.x,x=>update({x}))}
          {positions(+f.right,i=>update(rebase(f,e,{right:!!i})),"Across from",["Left corner","Right corner"])}
          {positions(f.across+1,i=>update(rebase(f,e,{across:i-1})),"Across to",["Left edge","Center","Right edge"],!f.width)}
          {length("Vertical",f.y,y=>update({y}))}
          {positions(+f.ceiling,i=>update(rebase(f,e,{ceiling:!!i})),"Vertical from",["Floor","Ceiling"])}
          {positions(f.up+1,i=>update(rebase(f,e,{up:i-1})),"Vertical to",["Bottom","Center","Top"],!f.height)}
        </div>}
        <div className="wall-actions">
          {f.kind!=="stud" && <label className="check"><input type="checkbox" checked={f.movable} onChange={ev=>update({movable:ev.target.checked})}/>Can be moved</label>}
          <button className="btn" onClick={()=>{choose(Math.max(0,index-1));setItems(items.filter((_,i)=>i!==index));setInvalid("");}}>Remove feature</button>
        </div>
        {f.wall===wall && !e.line.every((v,i)=>Math.abs(v-f.line[i])<1e-8) && <button className="btn" onClick={()=>update({line:e.line})}>Confirm this wall</button>}
        {f.kind==="vent" && (!!e.ranges.length || p) && <>
          <label className="check"><input type="checkbox" checked={!!p} onChange={ev=>ev.target.checked?switchRange(0):update({preview:undefined})}/>Preview Samsung ME19CB704112AA · top exhaust</label>
          {p && <>
            <div className="cam-form">
              {positions(e.ranges.findIndex(x=>x.a.id===p.range),switchRange,"Range",e.ranges.map(x=>x.r.id+" · "+fmt(x.center)+" from left"))}
              {previewLength("Microwave bottom","bottom")}{previewLength("Panel stock","stock")}{previewLength("Clear bay","bay")}{previewLength("Cabinet top","top")}
            </div>
            {h && <button className="btn" onClick={()=>update({preview:{...p,bottom:h.upperBottom}})}>Match upper bottoms · {fmt(h.upperBottom)}</button>}
            <small>Starting values from the saved room and project. Enter the finished dimensions. Verify the gas range clearance separately.</small>
            {m && range && <div className="wall-readout">
              <b>Above cooktop {fmt(m.gap)}{h && " · Above counter "+fmt(p.bottom-h.counter)}</b>
              <p>Cooktop to mounting cabinet {fmt(m.mount)} · Minimum {fmt(m.minMount)} · Maximum cabinet depth {fmt(m.maxDepth)}</p>
              <p>Microwave top {fmt(m.top)} · Clear bay {fmt(m.low)} – {fmt(m.high)} · Clear storage {fmt(m.storage)}</p>
              {b && b.bottom>=m.low && b.top<=m.high && <p>Opening clears the panel by {fmt(b.bottom-m.low)} and the divider by {fmt(m.high-b.top)}.</p>}
              {related.map((t,i)=><p key={i}>{t.label} · Center {fmt(bounds(t,e).y-m.low)} above the panel. {t.width?"Check plug depth.":"Measure the cover plate and plug."}</p>)}
              <details><summary>What still needs checking?</summary>
                Confirm the clear 30 in opening, range manual, mounting template and cabinet depth. Check the duct turn, damper and plug through a removable front. The drawing shows the opening only. Verify the assembly with the actual fittings.
              </details>
            </div>}
          </>}
        </>}
        {lines.map((line,i)=><p key={i}>{line.text}</p>)}
      </>}
      <small>Planning only. No appliances move and no holes are cut. Save the model after updating.</small>
    </div>
    {(error || invalid || trouble) && <div role="alert">{error || (invalid?"Check "+invalid+" and enter a length.":(items[invalidIndex]?.label+" · "+trouble))}</div>}
    <div className="btnrow">{close}<button className="btn primary" disabled={!!invalid || !!trouble || items===saved} onClick={save}>Update measurements</button></div>
  </section>;
}
