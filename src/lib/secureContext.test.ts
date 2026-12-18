import { describe, expect, it } from "vitest";
import { provideRandomUUID, uuidV4 } from "./secureContext";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A page served over plain http on the network: getRandomValues, no randomUUID. */
function plainHttpCrypto() {
  return { getRandomValues: (a: Uint8Array) => globalThis.crypto.getRandomValues(a) } as unknown as Crypto;
}

describe("randomUUID over plain http", () => {
  it("is given where the browser has none, in the browser's own format", () => {
    const c = plainHttpCrypto();
    expect(provideRandomUUID(c)).toBe(true);
    const ids = Array.from({ length: 2000 }, () => c.randomUUID());
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("sets the version and variant bits and keeps every other bit", () => {
    expect(uuidV4((b) => b.fill(0xff))).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(uuidV4((b) => b.fill(0x00))).toBe("00000000-0000-4000-8000-000000000000");
    expect(uuidV4((b) => b.map((_, i) => i))).toBe("00010203-0405-4607-8809-0a0b0c0d0e0f");
  });

  it("leaves the browser's own alone", () => {
    const own = () => "own" as `${string}-${string}-${string}-${string}-${string}`;
    const c = { ...plainHttpCrypto(), randomUUID: own } as unknown as Crypto;
    expect(provideRandomUUID(c)).toBe(false);
    expect(c.randomUUID).toBe(own);
    expect(provideRandomUUID(undefined)).toBe(false);
  });
});
