# Sawpeoko in Home Assistant

Use [Home Assistant OS](https://www.home-assistant.io/apps/) on 64-bit ARM or x86. Home Assistant hosts the editor. You can turn your Mac off after installation.

## Install

1. [Add the Sawpeoko repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FGrateful-J%2Fsawpeoko). Confirm your Home Assistant address and choose **Add**.
2. Go to **Settings → Apps → Install app**. Find **Sawpeoko** under the Sawpeoko repository and choose **Install**. The first build can take a few minutes.
3. Keep **Protection mode** on and **Temporary editor recovery** off. See [Phone links on labels](#phone-links-on-labels) to use a different hostname for scans.
4. Enable **Start on boot** and **Show in sidebar**, then choose **Start**. Open **Sawpeoko** from the sidebar on your trusted network. Use HTTPS when available.

**Adding it manually?** Under **Install app → ⋮ → Repositories**, paste `https://github.com/Grateful-J/sawpeoko` and choose **Add**. Use **⋮ → Check for updates** and refresh if the app is missing. For a failed install, check **Settings → System → Logs → Supervisor** for `sawpeoko`.

## Use and update

- In **Kitchen**, enable **Cabinet generator** or **Room layout**.
- Save your projects and back up the app before choosing **Settings → Apps → Sawpeoko → Update**. Use [Check assembly](BUILD-CHECK.md), simulate the export in Carbide Create and test on scrap before cutting.

## One project for the shop

Use the sidebar on each device. Everyone with access to this app can read and edit shared projects. Sharing projects works with the phone port closed.

1. **Designer** — Open the model. Choose **File → Home Assistant projects…**, enter a name and select **Save to Home Assistant**. Existing browser projects stay local until you share them.
2. **Cutter** — Choose **File → Home Assistant projects… → Open**. Check the revision, machine setup and batch. Track the layout in **Cut list → Progress**, confirm cuts and **Save** before handing off. Keep CNC files separately. Unconfirmed unload checks stay on this device.
3. **Bench** — On your phone choose **File → Home Assistant projects… → Assemble**. Search for the cabinet or a full tag like `S3 #12a`. Expand **Assembly steps** for step links, **Hardware guides** and **Parts and racks**. **Save progress** includes typed notes on collapsed cabinets. Wait for **Saved** and the new revision.

### Print from another computer

1. On the design computer save the Carbide Create or CNC files. **Save labels and sheet order** is on by default. In **Nesting → B1 Pro & PDF labels**, use **Save to Home Assistant** for a local project or **Save project** for a shared one. Keep the exported folder on the cutting computer.
2. On the print computer open **File → Home Assistant projects → Shop Mode** beside that project. Check the revision and match the eight characters in **Export folder** to the end of the folder name.
3. Select the exact **Sheet or board** by step and filename. **Print all** sends the matching pieces on that sheet. Choose **Entire batch** for every eligible piece in the saved order. For a replacement, pick the tag under **Sticker to reprint** and use **Print this sticker**.
4. Match **White roll** to the loaded size. In desktop Chrome or Edge choose **Connect USB** and select the B1 Pro (on Mac it can appear as `usbmodem`). Close any other printer apps first. You can also use **Connect Bluetooth** when available.

**Using a local HTTP address?** Choose **Save B1 Pro print job** and open the downloaded `.html` file in desktop Chrome or Edge on the computer by the printer. Connect there. The same option appears if the sidebar blocks printer access. The file works offline and opens on the selected sticker. **Print all** includes every eligible piece in the saved selection. Check the batch and preview before printing.

Only open print files you saved from a trusted source. They contain the sticker images, including any phone links. Keep them private and discard outdated jobs after a recut. A saved file cannot check for project changes.

Shop sync is optional. Selections and unconfirmed checks stay on each computer. Save after confirming a sheet and reopen the latest revision before switching devices.

### Save or back up

| To do this | Choose |
|---|---|
| Update the open shared project, including confirmed marks and racks | **Save** |
| Download a saved revision without switching projects | **File → Home Assistant projects… → Back up** beside that revision |
| Keep unsaved edits in a separate local file and switch to it | **Save As** |

Check your downloads for the revision number in the `.shz` filename. To restore a copy, use **File → Open…**, check the model and marks, then share it under a new name. The app keeps only the latest shared revision (100 projects, 32 MiB each, 512 MiB total). Keep Home Assistant backups too.

### If the revision changes

- Choose **Refresh** to see the latest copy. Use **Find a project** to narrow the list.
- If Wi-Fi drops during a save, wait for the file check. Sawpeoko never resends automatically.
- If the save is unconfirmed or another device saved first, use **Save As** to keep your edits. Reopen the shared project and compare marks with the physical parts before continuing.

## Phone links on labels

From the Home Assistant sidebar, choose the saved cut run and sheet under **Shop Mode → Parts & labels**. Printing or saving labels automatically saves the part cards. So does saving **Carbide Create files** there with labels on: each sheet's folder in the .zip has its stickers, pointing at these cards, and **Print labels** to open them. Choose **Test phone link** on the sticker to save the cards and reveal the QR before printing. After an update, reopen Sawpeoko in the sidebar. A guest preview should open `/local/sawpeoko/card.html?SHOP-…`. Recreate old print jobs to change the destination.

For **read-only guest scans**, go to **Settings → Apps → Sawpeoko → Configuration → Home Assistant hostname for labels**. Enter only the domain you already use for Home Assistant. Save and restart Sawpeoko. HTTPS is automatic. For local HTTP include the scheme and port, such as `http://homeassistant.local:8123`. Leave ports and editor recovery alone. No proxy changes are needed.

Scan a new label. Anyone with the link can see that part, its rack, matching instructions and current status. Choose **Edit in Home Assistant** to sign in and update the part. The phone must be able to reach the address on the label. Use **Refresh phone cards** after project changes. Reprint earlier stickers to change their address.

Leaving the hostname blank uses your current Home Assistant address and requires sign-in. Clearing it and restarting Sawpeoko removes generated guest cards. Previously downloaded copies may remain on phones.

<details>
<summary>Where the cards are stored</summary>

Home Assistant serves the read-only pages from [its built-in /local/ path](https://www.home-assistant.io/integrations/http/#hosting-files). If Sawpeoko creates the first `www` folder, restart Home Assistant once so it picks it up. Check one preview before printing a batch.

Home Assistant provides a writable configuration mount. The packaged AppArmor policy limits access there to creating the web directory and managing card files under `www/sawpeoko`. Keep protection mode on. Project files, login details and private notes stay out of the public cards. Clear the hostname and restart Sawpeoko before uninstalling to remove guest files.

</details>

## Report a piece from its sticker

With matching assembly plans, the picture shows where the piece goes. Swipe for its steps. Tap **Complete**, **Broken**, **Needs re-pass** or **Open** to save. For a note, open **Note** first. If another phone saved first, scan again and check the newer report.

**Complete** means ready for assembly. **Broken** and **Needs re-pass** flag the piece for inspection and hide the steps until resolved. **Open** clears the bench flag after review. A project hold still takes priority. These reports never confirm sheet progress, mark a cabinet assembled or create a toolpath.

At the computer, Shop Mode shows **Phone reports · N to check** in its header on every tab while a piece is marked Broken or Needs re-pass. Press it for the list. The piece's row under **Parts & storage** carries the report and its note.

A Broken piece has **Recut** beside it once its sheet is confirmed cut: one press puts it in the recut queue in Progress, as marking it failed there does. Until the sheet is confirmed the line says which sheet to confirm in **Check parts**. Nothing is queued without the press.

Older direct LAN links such as `http://homeassistant.local:8765` still use **Phone updates → Pair a phone** for edits. Each paired browser can report on one job for eight hours. **Unpair all** revokes that job's codes and access. Restarting the server ends all pairings. Saved reports survive restarts. A replacement piece starts clean.

### Recall a job

1. Save the project with its indexed cut record using **File → Home Assistant projects…**. Open that same revision or a newer one with the same job on any signed-in device.
2. Open **Shop Mode → Parts & labels → Phone reports → Phone updates**. Current reports load automatically. **Refresh reports** checks for later changes. **Report history** shows every saved status, note, time, part reference and rack for the job, newest first. Use **Older reports** for the next 50. This works with the phone port off. **Clear flag** beside a broken piece or one that needs another pass puts it back to Open on every phone, with its note kept and the change in the history.
3. Under **NIIMBOT B1 Pro**, choose **Save roll and layout**. Reopening the printer loads these choices for this job. Check the physical roll and reconnect the printer.

The server keeps the 50 most recently sent jobs as active QR cards with their instructions. Use **Test phone link** on an older job to restore its cards. The same QR recalls its latest report. Old reports and printer choices survive card rotation. Copies of a project retaining the same job ID share its history and printer choices.

Include the Sawpeoko app data in Home Assistant backups. The app keeps cards, report history and label choices in `/data/parts.json`, and the cards' pictures in `/data/pictures`, separately from project revisions. Without its pictures a card shows its steps in words: refresh the phone cards to bring them back. A downloaded `.shz` alone cannot restore those records on a different server. If a save fails, check the server storage and refresh before continuing.

## Moving from a local install

The repository installs a separate app. In each original browser, save your projects from the old app or address first. Stop the old app, install the new one above and open your saved files. Confirm they work before removing the old app. Print a test sticker to refresh phone links if needed. See [old address recovery](../home-assistant/sawpeoko/DOCS.md#recover-a-project-from-the-old-address).

<details>
<summary>Build a local copy on a Mac</summary>

[Prepare the browser build](../README.md#run-the-browser-build) through `npm run wasm`. Install [Samba share](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md) with a unique password, limited to `local_apps` and your Mac’s local IP. Start Samba, press **⌘K** in Finder and connect to `smb://homeassistant.local`. Mount **local_apps**. From the project folder run `npm run ha:app -- --to /Volumes/local_apps`. Eject the share and stop Samba if used only for transfers. Check for updates, then choose **Local apps → Sawpeoko → Install** or **Update**.

</details>
