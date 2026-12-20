import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ticket, type Ticket } from "./tickets";
import B1Printer from "./B1Printer";

const jobs = vi.hoisted(() => [] as string[][]);
vi.mock("@mmote/niimbluelib", () => ({
  instantiateClient: () => ({ on: vi.fn(), off: vi.fn(), disconnect: async () => {} }),
}));
vi.mock("./b1Label", () => ({
  rolls: [{across:40,feed:20}],
  renderLabel: (t:Ticket) => ({ref:t.ref, toDataURL:()=>"data:,"}),
}));
vi.mock("./printRoll", () => ({
  connect: async () => {},
  printerMessage:(e:Error)=>e.message,
  printRoll: async (_client:unknown, _roll:unknown, count:number, draw:(i:number)=>{ref:string}) => {
    jobs.push(Array.from({length:count},(_,i)=>draw(i).ref));
  },
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); jobs.length=0; });

it("prints a run in the supplied order and reprints just the selected copy without reconnecting", async () => {
  vi.stubGlobal("isSecureContext",true);
  vi.stubGlobal("navigator",{ serial:{} });
  const labels=[15,24,16].map(no=>{
    const part={id:no+":6",tag:"6",cab:"A1",name:"Door",material:null,at:[0,0,1,1] as [number,number,number,number],shape:{s:[1,1,1] as [number,number,number]}};
    return ticket({no,batch:"12345678-2222-4333-8444-555555555555",stock:"Birch",kind:"sheet",size:[1,1,1],material:null,parts:[part]},part);
  });
  const prepare=vi.fn(async()=>true).mockRejectedValueOnce(new Error("Phone cards unavailable"));
  const props={prepare,units:"sixteenth" as const,phone:null,wait:vi.fn(),busy:false,pdf:vi.fn()};
  const {rerender}=render(<B1Printer {...props} labels={labels}/>);
  fireEvent.click(screen.getByRole("button",{name:"Connect USB"}));
  fireEvent.change(screen.getByLabelText("Sticker to reprint"),{target:{value:labels[1].key}});
  fireEvent.click(await screen.findByRole("button",{name:"Print all (3)"}));
  await screen.findByText(/Phone cards unavailable/);
  expect(jobs).toHaveLength(0);
  fireEvent.click(screen.getByRole("button",{name:"Print all (3)"}));
  await screen.findByText(/reported completion .*3 labels/);
  fireEvent.click(screen.getByRole("button",{name:"Print this sticker"}));
  await screen.findByText(/reported completion .*S24/);
  rerender(<B1Printer {...props} labels={[labels[2]]}/>);
  fireEvent.click(screen.getByRole("button",{name:"Print this sticker"}));
  await waitFor(()=>expect(jobs).toEqual([labels.map(t=>t.ref),[labels[1].ref],[labels[2].ref]]));
});
