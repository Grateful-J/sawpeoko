// Browsers give `crypto.randomUUID` only to pages served over HTTPS or from this computer
// (localhost). The app opened from the shop server on the network, like
// http://homeassistant.local:8765 (docs/HOME-ASSISTANT.md), is neither, and the .c2d writer,
// the cut record and the shop marks each ask for one. This supplies the same thing, a random
// version 4 UUID (RFC 9562, section 5.4), from `crypto.getRandomValues`, which every page
// has. Where the browser has its own, it is left alone: nothing changes there.

type Uuid = `${string}-${string}-${string}-${string}-${string}`;

/** A version 4 UUID from 16 random bytes, lower-case, as `crypto.randomUUID` gives it. */
export function uuidV4(fill: (bytes: Uint8Array) => Uint8Array): Uuid {
  const b = fill(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Gives `c` a `randomUUID` when it has none. True when it did. */
export function provideRandomUUID(c: Crypto | undefined = globalThis.crypto): boolean {
  if (!c || typeof c.randomUUID === "function" || typeof c.getRandomValues !== "function") return false;
  Object.defineProperty(c, "randomUUID", {
    value: () => uuidV4((bytes) => c.getRandomValues(bytes)),
    configurable: true,
    writable: true,
  });
  return true;
}

provideRandomUUID();
