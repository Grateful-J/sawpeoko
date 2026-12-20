import {
  ConnectResult, ImageEncoder, LabelType, PageColorType, PrinterModel, PrintError, PrinterErrorCode,
  type NiimbotAbstractClient,
} from "@mmote/niimbluelib";
import type { Roll } from "./b1Label";

function identify(client: NiimbotAbstractClient) {
  const model = client.getModelMetadata();
  const task = client.getPrintTaskType();
  if (!client.isConnected() || model?.model !== PrinterModel.B1_PRO || !task) {
    throw new Error("Choose a NIIMBOT B1 Pro and reconnect.");
  }
  return { model, task };
}

export function printerMessage(e: unknown) {
  if (e instanceof PrintError) {
    if (e.reasonId === PrinterErrorCode.CoverOpen) return "Close the B1 Pro lid until it clicks.";
    if (e.reasonId === PrinterErrorCode.LackPaper) return "Load the labels and close the B1 Pro lid.";
    if (e.reasonId === PrinterErrorCode.PrinterBusy) return "Wait for the B1 Pro to finish its current job.";
  }
  return e instanceof Error ? e.message : "Check the printer.";
}

export async function connect(client: NiimbotAbstractClient) {
  // No background polling. Read the roll again before each job.
  client.setHeartbeatAutoStart(false);
  client.setFetchRfidOnPrintEnd(false);
  const { result } = await client.connect();
  if (result === ConnectResult.Disconnect || result === ConnectResult.FirmwareErrors) {
    throw new Error("Check the B1 Pro and reconnect.");
  }
  identify(client);
  const paper = client.getRfidInfo().paperInfo;
  return paper?.valid ? { across:paper.paperWidth, feed:paper.paperHeight } : undefined;
}

export async function printRoll(client: NiimbotAbstractClient, roll: Roll, count: number,
  page: (index: number) => HTMLCanvasElement | Promise<HTMLCanvasElement>, signal: AbortSignal) {
  const { model, task } = identify(client);
  if (!Number.isInteger(count) || count < 1 || count > 65535) throw new Error("Select a smaller batch.");
  const status = await client.protocol.heartbeat();
  if (status.lidClosed === false) throw new Error("Close the B1 Pro lid until it clicks.");
  if (status.paperInserted === false) throw new Error("Load the labels and close the B1 Pro lid.");
  const { paperInfo: paper, labelRfidInfo: tag } = await client.fetchRfidInfo();
  if (paper?.valid && (paper.paperWidth !== roll.across || paper.paperHeight !== roll.feed)) {
    throw new Error(`Roll size differs. The B1 Pro reports ${paper.paperWidth} × ${paper.paperHeight} mm. Match the roll and preview.`);
  }
  const type = tag?.consumablesType || paper?.paperType || LabelType.WithGaps;
  if (type !== LabelType.WithGaps && type !== LabelType.Black) throw new Error("Load white gap or black-mark labels.");
  signal.throwIfAborted();

  // Niimbell PrintPreview uses one task per batch with a final status poll.
  const job = client.protocol.newPrintTask(task, {
    totalPages: count, density: model.densityDefault, labelType: type, speed: 1,
    pageColor: PageColorType.SingleColor, statusTimeoutMs: 8000, statusPollIntervalMs: 100,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await job.printInit();
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      const canvas = await page(i);
      signal.throwIfAborted();
      const encoded = ImageEncoder.encodeCanvas(canvas, PageColorType.SingleColor, model.printDirection);
      await job.printPage(encoded, 1);
      await job.waitForPageFinished();
    }
    signal.throwIfAborted();
    // The library times out individual packets, but a printer can keep reporting
    // the same page forever. Bound that wait and stop polling on cancellation.
    await Promise.race([job.waitForFinished(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Printer did not confirm completion.")), 60000);
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    })]);
  } finally {
    clearTimeout(timer);
    client.protocol.cancelStatusPoll();
    if (!client.isConnected() || !(await job.printEnd())) throw new Error("Printer did not confirm the end of the job.");
  }
}
