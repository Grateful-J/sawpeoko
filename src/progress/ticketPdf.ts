import { labelQr } from "./labelQr";
import qr from "qrcode-generator";
import { fit, PdfDoc, type PdfPage } from "../cutlist/pdf";
import type { Ticket } from "./tickets";
import { exactU, type Units } from "../nesting/format";
import { metres } from "./shape";

function symbol(page:PdfPage, data:string, x:number, y:number) {
  const code=qr(0,"M");
  labelQr(code,data);
  const n=code.getModuleCount(), pitch=78/(n+8);
  for(let r=0;r<n;r++) for(let i=0;i<n;) {
    if(!code.isDark(r,i)) {i++;continue;}
    const start=i++;
    while(i<n && code.isDark(r,i)) i++;
    page.rect(x+(4+start)*pitch,y+(3+n-r)*pitch,(i-start)*pitch,pitch,{fill:0});
  }
}

// `link`: what the QR holds in place of the bare code, the part card's address (phones.ts).
export function ticketPdf(rows:Ticket[], units:Units, link?:(scan:string)=>string) {
  const doc=new PdfDoc({title:"Shop labels",creator:"Sawpeoko"});
  if(!rows.length || rows.some(t=>!t.scan || t.p.bad || t.p.was)) throw new Error("Select original, indexed pieces only.");
  rows.forEach(({p,s,role,ref,label,scan},i)=>{
    const page=i%10===0 ? doc.page() : doc.pages.at(-1)!;
    const x=18+i%2*288,y=18+Math.floor((9-i%10)/2)*151;
    page.rect(x,y,288,151,{stroke:.7});
    page.text(x+9,y+131,fit(role,14,175,true),14,{bold:true});
    page.text(x+9,y+115,fit(p.name,11,180,true),11,{bold:true});
    page.text(x+9,y+101,fit(p.cab ?? "Loose",9,180),9);
    page.text(x+9,y+88,fit(ref,10,180,true),10,{bold:true});
    const [t,w,l]=p.shape.s.map(a=>exactU(metres(a),units));
    page.text(x+9,y+74,fit([l,w,t].join(" × "),9,180),9);
    page.text(x+9,y+61,fit(p.material ?? s.stock,8,180),8);
    page.text(x+9,y+48,fit("Face up · "+(label?.face || "Check plan"),8,180),8);
    page.text(x+9,y+35,fit("Band · "+(label?.band || "Check assembly drawing"),8,180),8);
    const grain=label?.grain;
    const axis=grain && grain!=="none" ? (grain==="length")!==label!.turned?"X":"Y" : "check stock";
    page.text(x+9,y+20,"Grain on sheet · "+axis,9);
    if(p.shop) page.text(x+9,y+7,"Kit "+p.shop.kit.slice(0,8)+" / Part "+p.shop.part.slice(0,8),8);
    symbol(page,link ? link(scan) : scan,x+200,y+70);
    const [,width,length]=s.size;
    const scale=Math.min(78/length,48/width);
    const [a,b,c,d]=p.at;
    page.rect(x+200,y+18,length*scale,width*scale,{stroke:0});
    page.rect(x+200+a*scale,y+18+(width-b-d)*scale,c*scale,d*scale,{fill:0});
    page.text(x+200,y+7,"Front of bed",7);
  });
  return doc.bytes();
}
