// Home Assistant serves www under /local without a session. The viewer is
// fixed code. A scan can retrieve only the named card, never a job index.
// Revalidate data on every open because HA caches static files for a month.
import { lstat, mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export const PANEL = /^\/(?:app\/|hassio\/ingress\/)?[a-z0-9]{1,64}_sawpeoko$/;
const viewer = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Sawpeoko part card</title>
<style>body{margin:0;display:flex;flex-direction:column;height:100vh;height:100dvh;background:#faf8f3;font:16px system-ui}
a,p{text-align:center;padding:14px}a{background:#10575a;color:white;font-weight:600}iframe{border:0;width:100%;flex:1}</style></head>
<body><p>Loading part…</p><a hidden>Edit in Home Assistant</a><iframe sandbox title="Read-only part"></iframe>
<script>
const scan = location.search.slice(1);
async function openCard() {
  if (!/^SHOP-[0-9A-F]{64}$/.test(scan)) throw Error();
  const response = await fetch(scan + ".json?t=" + Date.now(), {cache:"no-store", credentials:"omit", redirect:"error"});
  if (!response.ok) throw Error();
  const card = await response.json();
  if (card.scan !== scan || typeof card.panel !== "string" || !${PANEL}.test(card.panel) || typeof card.html !== "string") throw Error();
  const edit = document.querySelector("a");
  edit.href = card.panel + "/P/" + scan;
  edit.hidden = false;
  document.querySelector("iframe").srcdoc = card.html;
  document.querySelector("p").remove();
}
openCard().catch(() => document.querySelector("p").textContent =
  "Part unavailable. Check the connection or refresh this cut run in Shop Mode.");
</script></body></html>`;

/** @param {string} root */
async function directory(root) {
  for (const name of ["www","sawpeoko"]) {
    root = join(root, name);
    await mkdir(root).catch(e => { if (e.code !== "EEXIST") throw e; });
    if (!(await lstat(root)).isDirectory()) throw new Error("Invalid card directory");
  }
  return root;
}

/** @param {string} path @param {string} text */
async function replace(path, text) {
  const temp = path + "." + randomUUID() + ".tmp";
  await writeFile(temp, text, {flag:"wx",mode:0o644});
  try { await rename(temp, path); }
  catch (error) { await unlink(temp).catch(() => {}); throw error; }
}

/** @param {string} root */
export async function prepareCards(root) {
  const dir = await directory(root);
  await replace(join(dir,"card.html"),viewer);
  return {
    /** @param {string} scan @param {string} panel @param {string} html */
    async write(scan, panel, html) {
      if (!/^SHOP-[0-9A-F]{64}$/.test(scan) || !PANEL.test(panel)) throw new Error("Invalid card");
      await replace(join(dir, scan + ".json"), JSON.stringify({scan, panel, html}));
    },
    /** @param {string} scan */
    async remove(scan) {
      if (!/^SHOP-[0-9A-F]{64}$/.test(scan)) throw new Error("Invalid card");
      await unlink(join(dir, scan + ".json")).catch(e => { if (e.code !== "ENOENT") throw e; });
    },
  };
}

/** Clear only our own generated cards when the owner disables guest access.
 * @param {string} root */
export async function clearCards(root) {
  const www = join(root, "www");
  const dir = join(www, "sawpeoko");
  if (!(await lstat(www).catch(() => null))?.isDirectory() ||
      !(await lstat(dir).catch(() => null))?.isDirectory()) return;
  const page = join(dir, "card.html");
  if (!(await lstat(page).catch(() => null))?.isFile() || !(await readFile(page,"utf8")).includes("<title>Sawpeoko part card</title>")) return;
  for (const name of await readdir(dir)) {
    if (/^SHOP-[A-F0-9]{64}\.json$/.test(name)) await unlink(join(dir,name));
  }
  await unlink(page);
}
