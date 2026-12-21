// The B1 Pro print page: its stickers, and the same stickers drawn for another roll, hidden until a
// printer reports that roll (localPrint.ts picks them).
import { expect, it, vi } from "vitest";
import { printFile } from "./printFile";

vi.mock("virtual:sawpeoko-printer", () => ({ default: { code: "", license: "MIT" } }));

/** A white sticker of this size, standing in for the drawn canvas (jsdom has no 2D canvas). */
const blank = (width: number, height: number) =>
  ({ width, height, getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(width * height * 4).fill(255) }) }) }) as unknown as HTMLCanvasElement;
const titles = ["4187E52E S24 #108b · C1 · Back", "4187E52E S24 #109 · C1 · Side"];
const on = (w: number, h: number) => (i: number) => ({ title: titles[i], canvas: blank(w, h) });
const text = (b: Uint8Array) => new TextDecoder().decode(b);
const read = (b: Uint8Array) => new DOMParser().parseFromString(text(b), "text/html");
/** The page without its random nonce. */
const steady = (b: Uint8Array) => text(b).replace(/nonce-[^']+'/g, "nonce'").replace(/nonce="[^"]+"/g, 'nonce=""');

it("adds the stickers drawn for the other roll, hidden, and leaves the rest of the page as it was", async () => {
  const one = await printFile({ across: 40, feed: 20 }, 2, on(472, 236), 1);
  const both = await printFile({ across: 40, feed: 20 }, 2, on(472, 236), 1, [{ roll: { across: 50, feed: 30 }, draw: on(560, 354) }]);
  // A page with one roll (Shop Mode's saved job) has no other list.
  expect(read(one).querySelectorAll("select")).toHaveLength(1);
  const doc = read(both);
  const [shown, other] = [...doc.querySelectorAll("select")];
  expect(doc.body.dataset.roll).toBe("40");
  expect(doc.querySelector("img")!.getAttribute("width")).toBe("472");
  expect(shown.hidden).toBe(false);
  expect(shown.dataset.roll).toBeUndefined();
  expect(other.hidden).toBe(true);
  expect({ ...other.dataset }).toEqual({ roll: "50", width: "560", height: "354" });
  expect(other.getAttribute("aria-label")).toBe("Sticker to print");
  // The same stickers, in the same order, the same one picked.
  expect([...other.options].map((o) => o.text)).toEqual(titles);
  expect(other.selectedIndex).toBe(1);
  expect([...other.options].map((o) => o.value)).not.toEqual([...shown.options].map((o) => o.value));
  // Take the other list out and it is the one-roll page.
  expect(steady(both).replace(other.outerHTML, "")).toBe(steady(one));
});
