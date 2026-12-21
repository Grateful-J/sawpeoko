import { expect, it, vi } from "vitest";
import {
  ConnectResult, getPrinterMetaByModel, LabelType, NiimbotVirtualClient, PageColorType, PrinterModel,
} from "@mmote/niimbluelib";
import { keepLayout, lastLayout, raster, rolls, sticker } from "./b1Label";
import { connect, printRoll } from "./printRoll";
import { ticket } from "./tickets";
import type { LogSheet } from "./record";

it("uses the physical piece, selected units and only the current phone link", () => {
  const sheet: LogSheet = {
    no: 8, batch: "12345678-2222-4333-8444-555555555555", stock: "Birch", material: "Birch", size: [1800,100000,100000], kind: "sheet",
    run: { step: 1, hash: null, grain: "none", tools: [], labels: [{tag:"6",face:"",band:"Front",grain:"none",turned:false}] },
    parts: [{id:"8:6",tag:"6",cab:"A1 · Base",name:"Left side",material:null,at:[0,0,20000,50000],shape:{s:[1800,20000,50000]}}],
  };
  const t = ticket(sheet, sheet.parts[0]);
  expect(sticker(t, "half_mm", null)).toEqual({
    name:"Left side", role:"A1-LS", cabinet:"A1 · Base", ref:"12345678 S8 #6",
    size:"500 mm × 200 mm × 18 mm", band:"Front", code:t.scan,
  });
  expect(sticker(t, "sixteenth", "http://shop.local").code).toBe("HTTP://SHOP.LOCAL/P/" + t.scan);
  expect(() => sticker({...t, scan:""}, "half_mm", null)).toThrow(/indexed/);
  t.p.bad = 1;
  expect(() => sticker(t, "half_mm", null)).toThrow(/original/);
});

function printer() {
  const client = new NiimbotVirtualClient();
  vi.spyOn(client, "connect").mockResolvedValue({result: ConnectResult.ConnectedV3});
  vi.spyOn(client, "isConnected").mockReturnValue(true);
  vi.spyOn(client, "getModelMetadata").mockReturnValue(getPrinterMetaByModel(PrinterModel.B1_PRO));
  vi.spyOn(client.protocol, "heartbeat").mockResolvedValue({lidClosed:true,paperInserted:true});
  vi.spyOn(client, "fetchRfidInfo").mockResolvedValue({});
  const job = client.protocol.newPrintTask("D110M_V4", {});
  const create = vi.spyOn(client.protocol, "newPrintTask").mockReturnValue(job);
  vi.spyOn(job, "printInit").mockResolvedValue(undefined);
  const page = vi.spyOn(job, "printPage").mockResolvedValue(undefined);
  const done = vi.spyOn(job, "waitForFinished").mockResolvedValue(undefined);
  const end = vi.spyOn(job, "printEnd").mockResolvedValue(true);
  return { client, create, page, done, end };
}

// Exercise the driver's real monochrome encoder with an asymmetric mark.
function canvas() {
  const data = new Uint8ClampedArray(472 * 236 * 4).fill(255);
  data.fill(0, 0, 3);
  return { width:472, height:236, getContext: () => ({getImageData: () => ({width:472, height:236, data})}) } as unknown as HTMLCanvasElement;
}

it("fits full bytes across the 567-dot head and sends one top-fed page per match in a single job", async () => {
  expect(rolls.map(raster)).toEqual([{width:472,height:236},{width:560,height:354}]);
  const { client, create, page, done, end } = printer();
  await connect(client);
  const draw = vi.fn(canvas);
  await printRoll(client, rolls[0], 2, draw, new AbortController().signal);
  expect(create).toHaveBeenCalledWith("D110M_V4", expect.objectContaining({
    totalPages:2, labelType:LabelType.WithGaps, density:3, pageColor:PageColorType.SingleColor,
  }));
  expect(draw.mock.calls).toEqual([[0],[1]]);
  expect(page).toHaveBeenCalledTimes(2);
  expect(page).toHaveBeenCalledWith(expect.objectContaining({rows:236, cols:472}), 1);
  expect(page.mock.calls[0][0].rowsData[0].rowDataBlack?.[0]).toBe(128);
  expect(done).toHaveBeenCalledOnce();
  expect(end).toHaveBeenCalledOnce();
});

it("refuses another model or a mismatched roll before starting a print task", async () => {
  const { client, create } = printer();
  vi.mocked(client.getModelMetadata).mockReturnValueOnce(getPrinterMetaByModel(PrinterModel.B1));
  await expect(connect(client)).rejects.toThrow(/B1 Pro/);
  vi.mocked(client.fetchRfidInfo).mockResolvedValue({paperInfo:{valid:true, paperWidth:40, paperHeight:20}});
  await expect(printRoll(client, rolls[1], 1, canvas, new AbortController().signal)).rejects.toThrow(/Roll size/);
  expect(create).not.toHaveBeenCalled();
});

it("ends a failed or cancelled job without sending another sticker or retrying", async () => {
  for (const stop of [true, false]) {
    const { client, page, end, done } = printer();
    const abort = new AbortController();
    if (stop) page.mockImplementationOnce(async () => abort.abort());
    else page.mockRejectedValueOnce(new Error("Paper out"));
    await expect(printRoll(client, rolls[0], 2, canvas, abort.signal)).rejects.toThrow();
    expect(page).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
  }
});

it("uses the detected roll at connect and refuses an open lid or no paper before starting", async () => {
  const {client, create} = printer();
  vi.spyOn(client,"getRfidInfo").mockReturnValue({paperInfo:{valid:true,paperWidth:50,paperHeight:30}});
  expect(await connect(client)).toEqual(rolls[1]);
  vi.mocked(client.protocol.heartbeat).mockResolvedValueOnce({lidClosed:false}).mockResolvedValueOnce({paperInserted:false});
  await expect(printRoll(client,rolls[1],1,canvas,new AbortController().signal)).rejects.toThrow(/lid/);
  await expect(printRoll(client,rolls[1],1,canvas,new AbortController().signal)).rejects.toThrow(/Load/);
  expect(create).not.toHaveBeenCalled();
});

it("stops during image decoding without sending the pending sticker", async () => {
  const { client, page, end } = printer();
  const abort = new AbortController();
  await expect(printRoll(client, rolls[0], 2, async () => {
    abort.abort();
    return canvas();
  }, abort.signal)).rejects.toThrow();
  expect(page).not.toHaveBeenCalled();
  expect(end).toHaveBeenCalledOnce();
});

it("keeps the roll and layout last used, and ignores a kept one it did not make", () => {
  localStorage.removeItem("sawpeoko.labelLayout");
  expect(lastLayout()).toBeNull();
  keepLayout(rolls[1], true);
  expect(JSON.parse(localStorage.getItem("sawpeoko.labelLayout")!)).toEqual({ across: 50, idFirst: true });
  expect(lastLayout()).toEqual({ roll: rolls[1], idFirst: true });
  // Anything else in storage is read as nothing kept: the first roll, as before.
  for (const bad of ["{", "null", "7", '{"across":62,"idFirst":true}', '{"across":50,"idFirst":"yes"}', '{"across":"50","idFirst":true}']) {
    localStorage.setItem("sawpeoko.labelLayout", bad);
    expect(lastLayout(), bad).toBeNull();
  }
  localStorage.removeItem("sawpeoko.labelLayout");
});
