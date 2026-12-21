// The script inside a saved B1 Pro page: it prints on the roll the printer reports when the page has
// stickers drawn for it, and refuses any other roll before a sticker is sent.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { printFile } from "./printFile";

vi.mock("virtual:sawpeoko-printer", () => ({ default: { code: "", license: "MIT" } }));
const printer = vi.hoisted(() => ({ size: undefined as undefined | { across: number; feed: number }, rolls: [] as unknown[] }));
vi.mock("@mmote/niimbluelib", () => ({ instantiateClient: () => ({ on: vi.fn(), disconnect: async () => {} }) }));
vi.mock("./printRoll", () => ({
  connect: async () => printer.size,
  printerMessage: (e: Error) => e.message,
  printRoll: async (_client: unknown, roll: unknown) => { printer.rolls.push(roll); },
}));

const blank = (width: number, height: number) =>
  ({ width, height, getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(width * height * 4).fill(255) }) }) }) as unknown as HTMLCanvasElement;
const on = (w: number, h: number) => (i: number) => ({ title: `4187E52E S24 #10${i} · C1 · Back`, canvas: blank(w, h) });
const forty = { across: 40, feed: 20 } as const, fifty = { across: 50, feed: 30 } as const;

/** Opens the page as Chrome would from disk, then runs its script. */
async function open(page: Uint8Array) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(page), "text/html");
  document.body.replaceWith(document.importNode(doc.body, true));
  vi.resetModules();
  await import("./localPrint");
}
const q = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const status = () => q("p").textContent;
async function connectUsb() {
  q<HTMLButtonElement>("#usb").click();
  await vi.waitFor(() => expect(status()).not.toMatch(/^Choose/));
}

beforeEach(() => { vi.stubGlobal("navigator", { serial: {} }); });
afterEach(() => { vi.unstubAllGlobals(); printer.size = undefined; printer.rolls = []; });

it("prints on the 50 mm roll in the printer from a page drawn for 40 mm, on the sticker picked", async () => {
  await open(await printFile(forty, 2, on(472, 236), 0, [{ roll: fifty, draw: on(560, 354) }]));
  const [shown, other] = [...document.querySelectorAll("select")];
  shown.selectedIndex = 1;
  printer.size = fifty;
  await connectUsb();
  expect(status()).toBe("Connected. Stickers set for the 50 × 30 mm roll in the printer. Print all includes the selected sticker.");
  expect(shown.hidden).toBe(true);
  expect(other.hidden).toBe(false);
  expect(other.selectedIndex).toBe(1);
  expect(document.body.dataset.roll).toBe("50");
  expect([q("img").getAttribute("width"), q("img").getAttribute("height")]).toEqual(["560", "354"]);
  expect(q("img").getAttribute("src")).toBe(other.options[1].value);
  expect(q("strong").textContent).toBe("50 × 30 mm · 2 stickers");
  q<HTMLButtonElement>("#all").click();
  await vi.waitFor(() => expect(printer.rolls).toEqual([fifty]));
});

it("stays on the page's roll when the printer reports it, or reports none", async () => {
  for (const size of [forty, undefined]) {
    await open(await printFile(forty, 2, on(472, 236), 0, [{ roll: fifty, draw: on(560, 354) }]));
    printer.size = size;
    printer.rolls = [];
    await connectUsb();
    expect(status()).toBe("Connected. Check the roll and preview. Print all includes the selected sticker.");
    expect(document.querySelectorAll("select")[0].hidden).toBe(false);
    expect(q("img").getAttribute("width")).toBe("472");
    q<HTMLButtonElement>("#one").click();
    await vi.waitFor(() => expect(printer.rolls).toEqual([forty]));
  }
});

it("refuses a roll it has no stickers for, before anything is sent", async () => {
  await open(await printFile(forty, 2, on(472, 236), 0, [{ roll: fifty, draw: on(560, 354) }]));
  printer.size = { across: 62, feed: 29 };
  await connectUsb();
  expect(status()).toBe("The printer reports 62 × 29 mm. Load a 40 × 20 or 50 × 30 mm roll. Close other printer apps and reconnect.");
  expect(q<HTMLButtonElement>("#all").hidden).toBe(true);
  expect(q<HTMLButtonElement>("#usb").hidden).toBe(false);
  // A page with one roll, as Shop Mode saves it, says what it always said.
  await open(await printFile(forty, 2, on(472, 236), 0));
  printer.size = fifty;
  await connectUsb();
  expect(status()).toBe("The printer reports 50 × 30 mm. Load the size shown above or save this job again for the installed roll. Close other printer apps and reconnect.");
  expect(printer.rolls).toEqual([]);
});
