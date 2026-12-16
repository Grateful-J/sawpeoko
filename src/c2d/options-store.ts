// The check settings kept on this device (localStorage). Blocked or damaged storage means the
// defaults; a write that fails lasts until the page closes.
import { readOptions, START_OPTIONS, type CheckOptions } from "./options";

export const OPTIONS_KEY = "sawhorse.c2d.check";

/** Kept with the settings since tabs became the start (2026-12-15). Before, "Not said" was saved for
 * anyone who had only changed another setting, so without this mark it is no answer: they get tabs. */
const SINCE_TABS = { tabsFirst: true };

/** The settings kept on this device, or the ones a person starts with. */
export function loadOptions(): CheckOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY);
    if (!raw) return { ...START_OPTIONS };
    const kept: unknown = JSON.parse(raw);
    const o = readOptions(kept);
    return o.hold === "unsaid" && (kept as Partial<typeof SINCE_TABS>).tabsFirst !== true ? { ...o, hold: START_OPTIONS.hold } : o;
  } catch {
    return { ...START_OPTIONS };
  }
}

const listeners = new Set<(o: CheckOptions) => void>();

export function onOptions(f: (o: CheckOptions) => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** Project setup needs to know when the exporter's settings could not be updated. */
export function saveOptions(o: CheckOptions): boolean {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify({ ...o, ...SINCE_TABS }));
  } catch {
    return false;
  }
  for (const f of listeners) f(o);
  return true;
}
