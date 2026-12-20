# Sawpeoko in Home Assistant

Use [Home Assistant OS](https://www.home-assistant.io/apps/) on 64-bit ARM or x86. Home Assistant hosts the editor. You can turn your Mac off after installation.

## Install

1. [Add the Sawpeoko repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FGrateful-J%2Fsawpeoko). Confirm your Home Assistant address and choose **Add**.
2. Go to **Settings → Apps → Install app**. Find **Sawpeoko** under the Sawpeoko repository and choose **Install**. The first build can take a few minutes.
3. Keep **Protection mode** on. Leave **8080/tcp** blank, **phone_origin** empty and **allow_direct_editor** off. No router port forwarding is needed.
4. Enable **Start on boot** and **Show in sidebar**, then choose **Start**. Open **Sawpeoko** from the sidebar over HTTPS.

**Adding it manually?** Under **Install app → ⋮ → Repositories**, paste `https://github.com/Grateful-J/sawpeoko` and choose **Add**. Use **⋮ → Check for updates** and refresh if the app is missing. For a failed install, check **Settings → System → Logs → Supervisor** for `sawpeoko`.

## Use and update

- In **Kitchen**, enable **Cabinet generator** or **Room layout**.
- Optional [phone cards and QR labels](../home-assistant/sawpeoko/DOCS.md#phone-cards-optional) require a separate network port. Leave this off for sidebar use.
- Save your projects and back up the app before choosing **Settings → Apps → Sawpeoko → Update**. Use [Check assembly](BUILD-CHECK.md), simulate the export in Carbide Create and test on scrap before cutting.

## One project for the shop

Use the sidebar on each device. Everyone with access to this app can read and edit shared projects. Leave the network port closed for this workflow.

1. **Designer** — Open the model. Choose **File → Home Assistant projects…**, enter a name and select **Save to Home Assistant**. Existing browser projects stay local until you share them.
2. **Cutter** — Choose **File → Home Assistant projects… → Open**. Check the revision, machine setup and batch. Track the layout in **Cut list → Progress**, confirm cuts and **Save** before handing off. Keep CNC files separately. Unconfirmed unload checks stay on this device.
3. **Bench** — On your phone choose **File → Home Assistant projects… → Assemble**. Search for the cabinet or a full tag like `S3 #12a`. Expand **Assembly steps** for step links, **Hardware guides** and **Parts and racks**. **Save progress** includes typed notes on collapsed cabinets. Wait for **Saved** and the new revision.

### Print from another computer

1. On the design computer choose **Include batch index** before saving the Carbide Create or CNC files. In **Nesting → B1 Pro & PDF labels**, use **Save to Home Assistant** for a local project or **Save project** for a shared one. Keep the exported folder on the cutting computer.
2. On the print computer open **File → Home Assistant projects → Shop Mode** beside that project. Check the revision and match the eight characters in **Export folder** to the end of the folder name.
3. Select the exact **Sheet or board** by step and filename. **Print all** sends the matching pieces on that sheet. Choose **Entire batch** for every eligible piece in the saved order. For a replacement, pick the tag under **Sticker to reprint** and use **Print this sticker**.
4. Direct USB or Bluetooth needs a compatible browser with printer access. Use Chrome or Edge over HTTPS and connect on the computer by the printer. Test one sticker first. **Save for Niimbell** and **Save Letter PDF** are available without a connection.

Phone cards and Shop sync can stay off. Selections and unconfirmed checks stay on each computer. Save after confirming a sheet and reopen the latest revision before switching devices.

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

## QR cards are snapshots

After a change, reopen the current project, resolve any failed or changed pieces and use **Shop Mode → Parts & labels → Phone cards & reports → Send to phones** again. Check one label against its cabinet and rack. If a label or part no longer matches, the card can show the part without assembly steps. Use the signed-in project to record progress.

## Report a piece from its sticker

Cards are read-only until you pair a browser. Use a trusted shop network. Anyone with a label link on that network can see the card and its current status. HTTP carries pairing codes, cookies and notes without encryption. Prefer a trusted HTTPS address and keep the phone port off the internet.

1. In the signed-in sidebar, **Send to phones** from **Shop Mode → Parts & labels → Phone cards & reports**. Print a linked label or use the on-screen test label.
2. Choose **Phone updates → Pair a phone**. Scan a sticker or reload its card, then enter the eight digits from the sidebar. Each code works once, for five minutes and up to five attempts. Get a fresh code for another phone. Pairing is unavailable during direct editor recovery.
3. Tap a step to see where the part goes. **Update status** returns to the form. Choose the bench status, optionally add a short note, then **Save status**. Check the status and timestamp on the returned card. If another phone updated it first, scan again and review the newer report.
4. In **Phone updates**, choose **Refresh reports**. Issues appear first. **Show all reports** includes finished pieces. Select a part to find its exact tag. Notes are visible only in the sidebar and on paired browsers.

**Complete** means ready for assembly. **Broken** and **Needs re-pass** flag the piece for inspection and hide the steps until resolved. **Open** clears the bench flag after review. A project hold still takes priority. These reports never confirm sheet progress, mark a cabinet assembled or create a toolpath.

Each browser pairs with one job at a time for eight hours. **Unpair all** revokes that job's codes and access. Restarting the server ends all pairings. Saved reports survive restarts. A replacement piece starts clean.

### Recall a job

1. Save the project with its indexed cut record using **File → Home Assistant projects…**. Open that same revision or a newer one with the same job on any signed-in device.
2. Open **Progress → Shop Mode → Parts & labels → Phone cards & reports → Phone updates**. Current reports load automatically. **Refresh reports** checks for later changes. **Report history** shows every saved status, note, time, part reference and rack for the job, newest first. Use **Older reports** for the next 50. This works with the phone port off.
3. Under **NIIMBOT B1 Pro**, choose **Save roll and layout**. Reopening the printer loads these choices for this job. Check the physical roll and reconnect the printer. Use **Send to phones** before printing linked stickers again.

The server keeps the 50 most recently sent jobs as active QR cards with their instructions. Resend an older job from the current project to restore its cards. The same QR recalls its latest report. Old reports and printer choices survive card rotation. Copies of a project retaining the same job ID share its history and printer choices.

Include the Sawpeoko app data in Home Assistant backups. The app keeps cards, report history and label choices in `/data/parts.json`, separately from project revisions. A downloaded `.shz` alone cannot restore those records on a different server. If a save fails, check the server storage and refresh before continuing.

## Moving from a local install

The repository installs a separate app. In each original browser, save your projects from the old app or address first. Stop the old app, install the new one above and open your saved files. Confirm they work before removing the old app. Send phone cards again if needed. See [old address recovery](../home-assistant/sawpeoko/DOCS.md#recover-a-project-from-the-old-address).

<details>
<summary>Build a local copy on a Mac</summary>

[Prepare the browser build](../README.md#run-the-browser-build) through `npm run wasm`. Install [Samba share](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md) with a unique password, limited to `local_apps` and your Mac’s local IP. Start Samba, press **⌘K** in Finder and connect to `smb://homeassistant.local`. Mount **local_apps**. From the project folder run `npm run ha:app -- --to /Volumes/local_apps`. Eject the share and stop Samba if used only for transfers. Check for updates, then choose **Local apps → Sawpeoko → Install** or **Update**.

</details>
