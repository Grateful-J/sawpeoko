import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ticket, type Ticket } from "./tickets";
import B1Printer from "./B1Printer";

const jobs = vi.hoisted(() => [] as string[][]);
vi.mock("@mmote/niimbluelib", () => ({
  instantiateClient: () => ({ on: vi.fn(), off: vi.fn(), disconnect: async () => {} }),
}));
const layouts = vi.hoisted(() => ({ kept: null as null | { roll: { across: number; feed: number }; idFirst: boolean }, saved: [] as unknown[], server: null as null | { across: number; idFirst: boolean } }));
vi.mock("./b1Label", () => {
  const rolls = [{across:40,feed:20},{across:50,feed:30}];
  return {
    rolls,
    renderLabel: (t:Ticket) => ({ref:t.ref, toDataURL:()=>"data:,"}),
    lastLayout: () => layouts.kept,
    keepLayout: (roll: { across: number; feed: number }, idFirst: boolean) => { layouts.kept = { roll, idFirst }; },
    readLayout: async (_job: string, layout?: { across: number; idFirst: boolean }) => {
      if (layout) { layouts.saved.push(layout); layouts.server = layout; }
      const roll = rolls.find((r) => r.across === layouts.server?.across);
      return roll ? { roll, idFirst: layouts.server!.idFirst } : null;
    },
  };
});
vi.mock("./printRoll", () => ({
  connect: async () => {},
  printerMessage:(e:Error)=>e.message,
  printRoll: async (_client:unknown, _roll:unknown, count:number, draw:(i:number)=>{ref:string}) => {
    jobs.push(Array.from({length:count},(_,i)=>draw(i).ref));
  },
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); jobs.length=0; layouts.kept=null; layouts.saved=[]; layouts.server=null; });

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

it("opens a job with no roll of its own on the one last used here, and keeps what is saved", async () => {
  layouts.kept = { roll: { across: 50, feed: 30 }, idFirst: true };
  const part = { id: "3:6", tag: "6", cab: "A1", name: "Door", material: null, at: [0, 0, 1, 1] as [number, number, number, number], shape: { s: [1, 1, 1] as [number, number, number] } };
  const labels = [ticket({ no: 3, batch: "12345678-2222-4333-8444-555555555555", stock: "Birch", kind: "sheet", size: [1, 1, 1], material: null, parts: [part] }, part)];
  const props = { units: "sixteenth" as const, phone: null, wait: vi.fn(), busy: false, pdf: vi.fn(), labels };
  render(<B1Printer {...props} job="job-1"/>);
  await screen.findByRole("button", { name: "Save roll and layout" });
  expect(screen.getByLabelText("White roll")).toHaveProperty("value", "50");
  expect(screen.getByRole("combobox", { name: "Layout" })).toHaveProperty("value", "id");
  // Changed here, it is kept only once saved for the job.
  fireEvent.change(screen.getByLabelText("White roll"), { target: { value: "40" } });
  expect(layouts.kept).toEqual({ roll: { across: 50, feed: 30 }, idFirst: true });
  fireEvent.click(screen.getByRole("button", { name: "Save roll and layout" }));
  await screen.findByText("Roll and layout saved in Home Assistant for this job.");
  expect(layouts.saved).toEqual([{ across: 40, idFirst: true }]);
  expect(layouts.kept).toEqual({ roll: { across: 40, feed: 20 }, idFirst: true });
  cleanup();
  // A job with its own on the server opens on that, and it becomes the one kept.
  layouts.server = { across: 50, idFirst: false };
  render(<B1Printer {...props} job="job-2"/>);
  await waitFor(() => expect(screen.getByLabelText("White roll")).toHaveProperty("value", "50"));
  expect(screen.getByRole("combobox", { name: "Layout" })).toHaveProperty("value", "name");
  expect(layouts.kept).toEqual({ roll: { across: 50, feed: 30 }, idFirst: false });
  cleanup();
  // With no job to save to, a pick is kept as it is made.
  render(<B1Printer {...props}/>);
  fireEvent.change(screen.getByLabelText("White roll"), { target: { value: "40" } });
  expect(layouts.kept).toEqual({ roll: { across: 40, feed: 20 }, idFirst: false });
});
