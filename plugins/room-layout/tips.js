// @ts-check
// Design tips for a room, each one line with the quote that backs it (tipswhy.js) and its source key, from
// docs/research/design-tips-sources.md. Opt in: the room's check list grows a group of notes only when the Tips switch is on,
// and nothing in the model, the findings or the files depends on any of it. Worked out once per check, never on a pointer
// move. Pure: a room, its cabinets and a length formatter in, notes out.
//
// Left out on purpose (the research file's tips 5, 6, 8 to 12 and 20): filler matching above and below, alignment at corners,
// drawer stack heights, shelf spans and aprons, a range opening's width, and doors against appliances. These are the cabinet
// plugin's business or already checked. The oven landing (Guideline 23) is left out too: the refrigerator's is the only one of 17.

import { context } from "./tipsctx.js";
import { dishwasherTips, fridgeTips } from "./tipsapp.js";
import { aisles } from "./tipsaisle.js";
import { cornerTips, wallEnds } from "./tipsends.js";
import { cooktopTips, sinkTips } from "./tipsland.js";
import { upperTips } from "./tipsupper.js";

/** @typedef {import("./room.js").Room} Room */
/** @typedef {import("./room.js").Cab} Cab */

/** The most tips the panel shows at once. */
export const MOST = 6;

/** Every tip for the room, with dishwasher access first so a crowded plan cannot bury it under filler tips.
 * All of them (the panel shows the first MOST). `project` is the app's project settings (unused: the tips quote standards, not
 * the project's own heights). `uppers` is the project's uppers, for the tip about a corner they stop short of: its `corner` is where one fits.
 * @param {Room} room @param {Cab[]} cabs @param {(m: number) => string} fmt @param {unknown} [project]
 * @param {import("./tipsupper.js").Uppers & { metric: boolean } | null} [uppers]
 * @returns {{ text: string, more: string, corner?: Pick<import("./room.js").Corner, "wall" | "other" | "right"> }[]} */
export function tips(room, cabs, fmt, project = null, uppers = null) {
  if (!room.runs.length) return [];
  const x = context(room, cabs, fmt);
  return [...dishwasherTips(x), ...wallEnds(x), ...cornerTips(x), ...(uppers ? upperTips(room, cabs, fmt, uppers, uppers.metric) : []), ...aisles(x), ...sinkTips(x), ...cooktopTips(x), ...fridgeTips(x)];
}
