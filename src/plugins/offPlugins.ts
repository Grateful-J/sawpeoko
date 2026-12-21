// The plugins a file's own data names that are installed here but off. Their stores came with the file (plugin-data.json),
// so what they made (a kitchen's cabinets) is in the model but cannot be changed until they are on. The file is anyone's:
// nothing in it is trusted, and a plugin's name is taken from what is installed, never from the file.

/** Installed plugins, as the manager lists them. */
export interface Listed {
  id: string;
  name: string;
  enabled: boolean;
}

/** The installed plugins that are off and that `pluginData` (a file's plugin-data.json text) has something kept for, in the
 * order they are listed. None when the text is not that kind of file. */
export function offPluginsOf(pluginData: string | null | undefined, list: readonly Listed[]): { id: string; name: string }[] {
  if (typeof pluginData !== "string" || !pluginData) return [];
  let doc: unknown;
  try {
    doc = JSON.parse(pluginData);
  } catch {
    return [];
  }
  const stores = doc !== null && typeof doc === "object" && !Array.isArray(doc) ? (doc as { plugins?: unknown }).plugins : undefined;
  if (stores === null || typeof stores !== "object" || Array.isArray(stores)) return [];
  const kept = (id: string): boolean => {
    if (!Object.prototype.hasOwnProperty.call(stores, id)) return false;
    const store = (stores as Record<string, unknown>)[id];
    return store !== null && typeof store === "object" && !Array.isArray(store) && Object.keys(store).length > 0;
  };
  return list.filter((e) => !e.enabled && kept(e.id)).map((e) => ({ id: e.id, name: e.name }));
}

/** The status line for them: who is off, and what turning them on is for. */
export function offPluginsText(off: readonly { name: string }[]): string {
  const names = off.map((e) => e.name);
  const said = names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${said} made parts of this file and ${names.length === 1 ? "is" : "are"} off. Turn ${names.length === 1 ? "it" : "them"} on to change what ${names.length === 1 ? "it" : "they"} made.`;
}
