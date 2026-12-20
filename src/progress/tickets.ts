import type { Item, Nesting } from "../kernel/types";
import type { Assembly } from "../lib/assembly";
import { itemKey } from "./nestLeft";
import { batchCode } from "../io/batch";
import { sha256Hex } from "../lib/sha256";
import type { CutLog, LogSheet, LogPart } from "./record";

// Shop names are search aids. Only the physical key identifies an exported copy.
const roles = new Map(Object.entries({
  "Left side":"LS", "Right side":"RS", "Bottom":"BOT", "Back":"BK", "Drawer front":"DF",
  "Front stretcher":"FS", "Rear stretcher":"REAR", "Base front rail":"FR", "Base back rail":"BR",
  "Base sleeper":"SL", "Shelf":"SH", "Left door":"LD", "Right door":"RD"
}));
const digest = (...fields:unknown[]) => sha256Hex(JSON.stringify(fields));
export function ticket(s:LogSheet, p:LogPart) {
  const name = p.was?.name ?? p.name;
  const cab = p.was ? p.was.cab : p.cab;
  const group = cab?.match(/^(?:Base frame )?([A-Z]+\d+)(?: ·|$)/)?.[1] ?? "CAB"+digest(cab).slice(0,6).toUpperCase();
  const role = roles.get(name) ?? (name.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,9) || "PART");
  const key = s.batch ? digest(s.batch,s.no,p.originalTag ?? p.tag) : "";
  const label = s.run?.labels.find(l=>l.tag===p.tag);
  return {s,p,key,label,role:group+"-"+role, bag:digest("hardware",p.shop?.kit ?? cab),
    scan:key ? "SHOP-"+key.toUpperCase() : "", ref:(s.batch ? batchCode(s.batch)+" " : "")+(s.kind==="board"?"B":"S")+s.no+" #"+p.tag};
}
export type Ticket = ReturnType<typeof ticket>;

export const ticketsOf = (sheets:LogSheet[]) => sheets.flatMap(s=>s.parts.map(p=>ticket(s,p)));

export function findTickets(log:CutLog, query:string, tickets=ticketsOf(log.sheets)) {
  const q=query.trim().toUpperCase();
  // A scanner may type a phone link (phones.ts) or a plain part code.
  const code=/^HTTPS?:\/\/[^/]+(?:\/LOCAL\/SAWPEOKO\/CARD\.HTML\?|(?:\/(?:APP\/|HASSIO\/INGRESS\/)?[A-Z0-9]+_SAWPEOKO)?\/P\/)(SHOP-[0-9A-F]+)$/.exec(q)?.[1] ?? (q.startsWith("SHOP-") ? q : "");
  const printed=/^(SHEET|BOARD)\s+(\d+)\s*·?\s*#(.+)$/.exec(q);
  const tag=/^#([0-9]+[A-Z]*)$/.exec(q);
  const batch=/^BATCH ([0-9A-F]{8})$/.exec(q);
  return tickets.filter(t=>{
    if(code) return t.scan===code;
    if(printed) return (t.s.kind==="board")===(printed[1]==="BOARD") && t.s.no===Number(printed[2]) && t.p.tag.toUpperCase()===printed[3];
    if(tag) return t.p.tag.toUpperCase()===tag[1];
    if(batch) return t.s.batch?.slice(0,8).toUpperCase()===batch[1];
    return [t.ref,t.role,t.s.file,t.p.shop?.part,t.p.shop?.kit,t.p.cab,t.p.name,t.s.stock,t.p.material,log.places?.[t.key],log.places?.[t.bag]]
      .some(v=>v?.toUpperCase().includes(q));
  });
}

// Names and node numbers can both be reused. Preserve a kit across a rename
// by its owner + member links, or across a rebuild by a unique cabinet name.
// Never use these identifiers to decide what can be machined or credited.
export function assignIds(sheets:LogSheet[], previous:LogSheet[], n:Nesting, owner:(i:Item)=>Assembly|null) {
  const old=previous.flatMap(s=>s.parts).filter(p=>p.shop);
  const members=new Map<number,{part:LogPart;link:string}[]>();
  for(const [i,s] of sheets.entries()) for(const [j,part] of s.parts.entries()) {
    const q=n.pieces[i].placements[j], kit=owner(q.item);
    if(!kit) continue;
    const linked=members.get(kit.id) ?? [];
    linked.push({part,link:[kit.id,itemKey(q.item),q.strip?.n ?? 0].join("/")});
    members.set(kit.id,linked);
  }
  const used=new Set<string>();
  for(const group of members.values()) {
    const name=group[0].part.cab;
    const links=new Set(group.map(r=>r.link));
    const exact=old.filter(p=>links.has(p.shop!.link));
    const candidates=new Set((exact.length ? exact : old.filter(p=>p.cab===name)).map(p=>p.shop!.kit));
    const prior=[...candidates][0];
    const kit=candidates.size===1 && !used.has(prior) ? prior : crypto.randomUUID();
    used.add(kit);
    const pool=old.filter(p=>p.shop!.kit===kit);
    for(const {part,link} of group) {
      const available=pool.filter(p=>p.name===part.name && !used.has(p.shop!.part));
      const found=available.find(p=>p.shop!.link===link) ?? (available.length===1 ? available[0] : undefined);
      const id=found?.shop?.part ?? crypto.randomUUID();
      used.add(id);
      part.shop={kit,part:id,link};
    }
  }
}

// Derive download names only from validated IDs and numbers. User-entered
// project, cabinet and file names need not be valid filesystem paths.
export function labelName(rows:Ticket[]) {
  const {s,p}=rows[0];
  const batch=s.batch && rows.every(t=>t.s.batch===s.batch) ? "Batch "+batchCode(s.batch) : "Multiple batches";
  const sheet=rows.every(t=>t.s===s) ? " - "+(s.run ? "Step "+s.run.step+" - " : "")+(s.kind==="board"?"Board ":"Sheet ")+s.no : "";
  const tag=rows.length===1 && /^[a-z0-9]+$/i.test(p.tag) ? " - Part "+p.tag : "";
  return batch+sheet+tag+" - "+rows.length+(rows.length===1?" label":" labels");
}
