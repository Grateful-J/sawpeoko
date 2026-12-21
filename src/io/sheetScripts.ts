// The scripts in a Carbide Create sheet's folder (src/io/jobFolder.ts), for going through the job
// sheet by sheet: labels.sh, then cut, then done.sh. A .zip keeps them runnable (mode 0o755); a folder the browser writes cannot, and
// `chmod +x */*.sh` in CNC/ makes them so. `sh done.sh` runs either way. macOS first, as the shop is;
// each says what to do by hand when it cannot.
import { DONE_PREFIX, type JobFile } from "./jobFolder";

/** Renames the folder it is in to zDONE-<name> (Finder then lists it after the sheets still to cut);
 * `./done.sh undo` takes the mark off. Only in a folder with a .c2d, never over another folder. */
export const DONE_SH = `#!/bin/bash
# Sawhorse: marks this sheet done once it is cut. It puts ${DONE_PREFIX} in front of this
# folder's name, so Finder lists it after the sheets still to cut.
#   ./done.sh        mark it done
#   ./done.sh undo   take the mark off
set -eu
here="$(cd "$(dirname "$0")" && pwd -P)"
name="$(basename "$here")"
parent="$(dirname "$here")"
if ! ls "$here"/*.c2d >/dev/null 2>&1; then
  echo "No .c2d file here: this is not a sheet's folder. Nothing renamed." >&2
  exit 1
fi
case "\${1:-}" in
  "")
    case "$name" in ${DONE_PREFIX}*) echo "Already done: $name"; exit 0 ;; esac
    to="${DONE_PREFIX}$name" ;;
  undo)
    case "$name" in ${DONE_PREFIX}*) ;; *) echo "Not marked done: $name"; exit 0 ;; esac
    to="\${name#${DONE_PREFIX}}" ;;
  *)
    echo "Use ./done.sh to mark this sheet done, or ./done.sh undo." >&2
    exit 2 ;;
esac
if [ -e "$parent/$to" ]; then
  echo "Not renamed: $parent/$to is already there." >&2
  exit 1
fi
mv "$here" "$parent/$to"
echo "Now $to"
`;

/** The folder's done.sh, runnable from a .zip. */
export function doneScript(folder: string): JobFile {
  return { kind: "sheetDoc", folder, name: "done.sh", bytes: new TextEncoder().encode(DONE_SH), mode: 0o755 };
}

/** Opens the folder's B1 Pro stickers (src/progress/sheetLabels.ts) in Chrome or Edge: Web Serial
 * and Web Bluetooth, which the page prints through, are theirs. */
export const LABELS_SH = `#!/bin/bash
# Sawhorse: opens this sheet's stickers for the NIIMBOT B1 Pro in Chrome or Edge.
# There: Connect USB (or Bluetooth), check the roll and the preview, then Print all.
set -eu
here="$(cd "$(dirname "$0")" && pwd -P)"
page="$here/Labels - B1 Pro.html"
if [ ! -f "$page" ]; then
  echo "No stickers here: Labels - B1 Pro.html is missing." >&2
  exit 1
fi
for app in "Google Chrome" "Microsoft Edge" "Chromium"; do
  if open -a "$app" "$page" 2>/dev/null; then
    echo "Opened in $app: Connect USB, then Print all."
    exit 0
  fi
done
echo "Open it in Chrome or Edge: $page" >&2
exit 1
`;

/** The folder's labels.sh, runnable from a .zip. */
export function labelsScript(folder: string): JobFile {
  return { kind: "sheetDoc", folder, name: "labels.sh", bytes: new TextEncoder().encode(LABELS_SH), mode: 0o755 };
}
