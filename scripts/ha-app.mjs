// Makes the Home Assistant app (docs/HOME-ASSISTANT.md): the production build, the shop server
// and home-assistant/sawpeoko in one folder, with a new version so Home Assistant offers the update.
//
//   npm run ha:app -- --release                   package the repository version and pin its checksum
//   npm run ha:app                                build, then make dist-ha/sawpeoko
//   npm run ha:app -- --to /Volumes/local_apps    and copy it into Home Assistant's local apps share
//   npm run ha:app -- --no-build                  use the dist/ already built
import { releaseArchive } from "../packages/shop-server/release.mjs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SLUG = "sawpeoko";

/** One line, then out. @param {string} line @returns {never} */
function fail(line) {
  console.error(`ha:app: ${line}`);
  process.exit(1);
}

/** @param {string[]} argv */
function options(argv) {
  const o = { build: true, to: "", release: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--release") o.release = true;
    else if (argv[i] === "--no-build") o.build = false;
    else if (argv[i] === "--to" && argv[i + 1]) o.to = resolve(argv[++i]);
    else fail(`"${argv[i]}" is not an option: --to <folder>, --no-build, --release.`);
  }
  if (o.release && (o.to || !o.build)) fail("--release requires a fresh build and cannot copy to a share.");
  return o;
}

/** A version that only goes up, so Home Assistant always sees the new one: 2026.12.18.1532. @param {Date} d */
export function versionAt(d) {
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.${two(d.getHours())}${two(d.getMinutes())}`;
}

/** @param {string} cmd @param {string[]} args */
function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: repo, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) fail(`${cmd} ${args.join(" ")} failed: see above.`);
}

function main() {
  const o = options(process.argv.slice(2));
  const dist = join(repo, "dist");
  if (o.build) run("npm", ["run", "build"]);
  else run("node", ["scripts/check-test-hooks.mjs", "dist"]);
  const index = join(dist, "index.html");
  if (!existsSync(index)) fail("dist/index.html is missing: run without --no-build.");
  // Home Assistant's sidebar serves the app under a path that changes per install: every URL in
  // the page must be relative (the default build). A build for one fixed path would not load.
  if (/(src|href)="\/(?!\/)/.test(readFileSync(index, "utf8"))) fail("dist/ was built for one fixed path (VITE_BASE): build again without it.");

  const out = join(repo, "dist-ha", SLUG);
  rmSync(join(repo, "dist-ha"), { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const app = join(repo, "home-assistant", SLUG);
  const config = readFileSync(join(app, "config.yaml"), "utf8");
  const published = /^version: "(\d+\.\d+\.\d+(?:\.\d+)?)"$/m.exec(config)?.[1];
  if (!published) fail("Expected a numeric release version in config.yaml.");
  const version = o.release ? published : versionAt(new Date());
  writeFileSync(join(out, "config.yaml"), config.replace(/^version: .*$/m, `version: "${version}"`));
  cpSync(join(app, "translations"), join(out, "translations"), { recursive: true });
  for (const f of ["Dockerfile", "DOCS.md"]) cpSync(join(app, f), join(out, f));
  for (const f of ["server.mjs", "parts.mjs", "projects.mjs"]) cpSync(join(repo, "packages", "shop-server", f), join(out, f));
  cpSync(dist, join(out, "www"), { recursive: true });
  console.log(`ha:app: made dist-ha/${SLUG}, version ${version}`);

  if (o.release) {
    cpSync(join(repo, "LICENSE"), join(out, "LICENSE"));
    const name = `sawpeoko-${version}.zip`;
    const bytes = releaseArchive(out);
    writeFileSync(join(repo, "dist-ha", name), bytes);
    const digest = createHash("sha256").update(bytes).digest("hex");
    writeFileSync(join(app, "release.sha256"), `${digest}  ${name}\n`);
    console.log(`Keep dist-ha/${name} for release ha-${version}. Commit release.sha256 with config.yaml.`);
    return;
  }

  if (!o.to) {
    console.log("ha:app: to install it, mount the local_apps share and run npm run ha:app -- --to /Volumes/local_apps (docs/HOME-ASSISTANT.md).");
    return;
  }
  if (!existsSync(o.to) || !statSync(o.to).isDirectory())
    fail(`${o.to} is not there: in Finder, Go > Connect to Server, smb://homeassistant.local, and pick local_apps.`);
  const target = join(o.to, SLUG);
  // Only ever replaces this app's own folder, never something else of the same name.
  if (existsSync(target)) {
    const own = join(target, "config.yaml");
    if (!existsSync(own) || !new RegExp(`^slug: ${SLUG}$`, "m").test(readFileSync(own, "utf8")))
      fail(`${target} is there and is not Sawpeoko's: move it, then run again.`);
    rmSync(target, { recursive: true, force: true });
  }
  cpSync(out, target, { recursive: true });
  console.log(`ha:app: copied to ${target}. In Home Assistant: Settings > Apps > Sawpeoko > Update (first time: Install app > ⋮ > Check for updates > Local apps > Sawpeoko > Install).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
