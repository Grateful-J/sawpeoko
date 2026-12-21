// The scripts in a Carbide Create sheet's folder (src/io/jobFolder.ts), for going through the job
// sheet by sheet with a double-click in Finder: Print labels, then cut, then Mark done. A .command
// runs in Terminal when double-clicked, if it may be run: a .zip keeps that (mode 0o755); a folder the
// browser writes cannot, and `chmod +x */*.command` in CNC/ makes them so. `bash "Mark done.command"`
// runs either way. macOS first, as the shop is; each says what to do by hand when it cannot.
import { DONE_PREFIX, type JobFile } from "./jobFolder";

/** The scripts' names in the sheet's folder. */
export const DONE_FILE = "Mark done.command";
export const LABELS_FILE = "Print labels.command";

// macOS marks every file of a downloaded .zip as from the internet, and will not run a marked
// script on a double-click until it is allowed once (System Settings > Privacy & Security > Open
// Anyway). The first script allowed takes the mark off the rest of this export's CNC folder, so
// the others then run on a double-click. Only there: the folder holding this sheet's folder, when
// it is the export's CNC folder.
const UNBLOCK = `cnc="$(dirname "$here")"
if [ "$(basename "$cnc")" = CNC ] && command -v xattr >/dev/null 2>&1; then
  xattr -dr com.apple.quarantine "$cnc" 2>/dev/null || true
fi`;

/** Renames the folder it is in to zDONE-<name> (Finder then lists it after the sheets still to cut).
 * Double-clicked in a folder already done, it asks before taking the mark off; `undo` takes it off.
 * Only in a folder with a .c2d, never over another folder. */
export const DONE_COMMAND = `#!/bin/bash
# Sawpeoko: marks this sheet done once it is cut. Double-click it in Finder. It puts ${DONE_PREFIX}
# in front of this folder's name, so Finder lists it after the sheets still to cut.
# Double-clicked again once done, it asks before taking the mark off.
# From Terminal: ./"${DONE_FILE}" to mark it, ./"${DONE_FILE}" undo to take the mark off.
set -eu
here="$(cd "$(dirname "$0")" && pwd -P)"
name="$(basename "$here")"
parent="$(dirname "$here")"
${UNBLOCK}
if ! ls "$here"/*.c2d >/dev/null 2>&1; then
  echo "No .c2d file here: this is not a sheet's folder. Nothing renamed." >&2
  exit 1
fi
how="\${1:-}"
case "$name" in
  ${DONE_PREFIX}*)
    if [ -z "$how" ]; then
      printf 'Already done: %s\\nTake the mark off? Type y, then Return: ' "$name"
      answer=""
      read -r answer || true
      case "$answer" in y|Y) how=undo ;; *) echo "Left as it is."; exit 0 ;; esac
    fi ;;
esac
case "$how" in
  "")
    to="${DONE_PREFIX}$name" ;;
  undo)
    case "$name" in ${DONE_PREFIX}*) ;; *) echo "Not marked done: $name"; exit 0 ;; esac
    to="\${name#${DONE_PREFIX}}" ;;
  *)
    echo 'Double-click it to mark this sheet done. From Terminal: ./"${DONE_FILE}", or ./"${DONE_FILE}" undo.' >&2
    exit 2 ;;
esac
if [ -e "$parent/$to" ]; then
  echo "Not renamed: $parent/$to is already there." >&2
  exit 1
fi
mv "$here" "$parent/$to"
echo "Now $to"
echo "You can close this window."
`;

/** The folder's Mark done.command, runnable from a .zip. */
export function doneScript(folder: string): JobFile {
  return { kind: "sheetDoc", folder, name: DONE_FILE, bytes: new TextEncoder().encode(DONE_COMMAND), mode: 0o755 };
}

/** Opens the folder's B1 Pro stickers (src/progress/sheetLabels.ts) in Chrome or Edge: Web Serial
 * and Web Bluetooth, which the page prints through, are theirs. */
export const LABELS_COMMAND = `#!/bin/bash
# Sawpeoko: opens this sheet's stickers for the NIIMBOT B1 Pro in Chrome or Edge. Double-click it in
# Finder. There: Connect USB (or Bluetooth), check the roll and the preview, then Print all.
set -eu
here="$(cd "$(dirname "$0")" && pwd -P)"
${UNBLOCK}
page="$here/Labels - B1 Pro.html"
if [ ! -f "$page" ]; then
  echo "No stickers here: Labels - B1 Pro.html is missing." >&2
  exit 1
fi
for app in "Google Chrome" "Microsoft Edge" "Chromium"; do
  if open -a "$app" "$page" 2>/dev/null; then
    echo "Opened in $app: Connect USB, then Print all."
    echo "You can close this window."
    exit 0
  fi
done
echo "Open it in Chrome or Edge: $page" >&2
exit 1
`;

/** The folder's Print labels.command, runnable from a .zip. */
export function labelsScript(folder: string): JobFile {
  return { kind: "sheetDoc", folder, name: LABELS_FILE, bytes: new TextEncoder().encode(LABELS_COMMAND), mode: 0o755 };
}
