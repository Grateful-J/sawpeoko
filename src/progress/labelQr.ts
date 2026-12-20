import type qr from "qrcode-generator";

// HA's panel name is case sensitive. Keep the long part ID in compact
// alphanumeric mode so the printer can draw whole dots with a quiet zone.
export function labelQr(symbol: ReturnType<typeof qr>, data: string) {
  const split = data.includes("?SHOP-") ? data.indexOf("?") + 1 : data.lastIndexOf("/P/");
  if (split > 0 && /[a-z_]/.test(data.slice(0, split))) {
    symbol.addData(data.slice(0, split), "Byte");
    symbol.addData(data.slice(split), "Alphanumeric");
  } else symbol.addData(data, "Alphanumeric");
  symbol.make();
  return symbol;
}
