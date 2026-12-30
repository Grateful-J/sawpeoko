import { formatFractionalInches, M_PER_IN } from "../lib/units";
import type { Member } from "./ladders";

// Only the shop mark changes. The original tag still identifies the nested part.
// laddersOf validates these generator roles before releasing a saw plan.
export const isStrut = (m: Member) => m.label.startsWith("Sleeper ");
export const shopMark = (m: Member) => "#" + m.tag + (isStrut(m) ? "-S" : "");

// A tilde calls for transferring the fit. Never feed a tape check back to crosscuts.
export function shopLength(m: number) {
  const inches = m / M_PER_IN;
  const [mark, rounded] = formatFractionalInches(inches, 16);
  return (rounded ? "~" : "") + mark + " in";
}

export function diagonal(m: number) {
  return "~" + formatFractionalInches(m / M_PER_IN, 16)[0] + " in";
}
