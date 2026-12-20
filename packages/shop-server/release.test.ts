// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { expect, it } from "vitest";
import { releaseArchive } from "./release.mjs";

it("publishes the version Home Assistant installs, with the checksum checked before extraction", () => {
  const app = "home-assistant/sawpeoko/";
  expect(readFileSync("repository.yaml", "utf8")).toMatch(/^name: Sawpeoko$/m);
  const version = /^version: "([\d.]+)"$/m.exec(readFileSync(app + "config.yaml", "utf8"))?.[1];
  expect(version).toBeTruthy();
  const pin = readFileSync(app + "release.sha256", "utf8").trim().split(/\s+/);
  expect(pin).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/), `sawpeoko-${version}.zip`]);
  expect(readFileSync(app + "Dockerfile", "utf8")).toMatch(/set -eu;[^]*sha256sum -c release\.sha256;[^]*unzip -q/);
});

it("packages only the runtime and refuses private build paths", () => {
  const dir = mkdtempSync(join(tmpdir(), "ha-package-"));
  try {
    mkdirSync(join(dir, "www"));
    for (const name of ["LICENSE", "card.mjs", "parts.mjs", "projects.mjs", "publicCards.mjs", "server.mjs", "config.yaml", "www/index.html", "private.shz"])
      writeFileSync(join(dir, name), name);
    const bytes = releaseArchive(dir);
    expect(Object.keys(unzipSync(bytes))).toEqual(["LICENSE", "card.mjs", "parts.mjs", "projects.mjs", "publicCards.mjs", "server.mjs", "www/index.html"]);
    expect(releaseArchive(dir)).toEqual(bytes);
    for (const path of ["/Users/example/src", "/home/runner/src /home/example/src", "C:\\Users\\example"]) {
      writeFileSync(join(dir, "www/kernel.wasm"), path);
      expect(() => releaseArchive(dir)).toThrow(/Local path/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
