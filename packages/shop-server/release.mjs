import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

/** The server's own files, as they are copied into the app and packed for a release. */
export const SERVER_FILES = ["card.mjs", "parts.mjs", "projects.mjs", "publicCards.mjs", "server.mjs"];

/** Package only the runtime, with stable order and no host file metadata. @param {string} out */
export function releaseArchive(out) {
  const names = ["LICENSE", ...SERVER_FILES];
  for (const file of readdirSync(join(out, "www"), { recursive: true, withFileTypes: true })) {
    if (file.name.startsWith(".")) throw new Error("Unexpected release file: " + file.name);
    if (file.isDirectory()) continue;
    if (!file.isFile()) throw new Error("Unexpected release file: " + file.name);
    names.push(relative(out, join(file.parentPath, file.name)).split(sep).join("/"));
  }
  if (!names.includes("www/index.html")) throw new Error("No index.html in the release.");
  const files = names.sort().map((name) => {
    const bytes = readFileSync(join(out, name));
    if (/\/Users\/|\/private\/tmp\/|\/home\/(?!runner\/)|[A-Za-z]:\\Users\\/i.test(bytes.toString("latin1")))
      throw new Error("Local path in " + name + ". Use the matching CI kernel.");
    return [name, bytes];
  });
  return zipSync(Object.fromEntries(files), { mtime: new Date(2000, 0, 1) });
}
