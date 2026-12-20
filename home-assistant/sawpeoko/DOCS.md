# Sawpeoko

Turn on **Show in sidebar**, then open **Sawpeoko** from Home Assistant over HTTPS. Keep **Protection mode** on. Leave the network port empty for normal use.

- In **Kitchen**, enable **Cabinet generator** to create cabinets or **Room layout** to draw walls.

## First pass after updating

1. Back up the app and save your current project before updating. Open **Sawpeoko** from the sidebar and use a copy of your test project. Keep your existing cut files separate.
2. Go to **File → Home Assistant projects…** and save the test project. Reopen it on a second device and check the project revision, sheet and rack.
3. For an indexed job, use **Cut list → Progress → Shop Mode → Parts & labels**. For optional camera links, configure phone cards below, open **Phone cards & reports** and choose **Send to phones**, then scan the on-screen QR. Check the part, rack and assembly step before printing.
4. Under **NIIMBOT B1 Pro**, match the white roll to **40 × 20 mm** or **50 × 30 mm**. Choose **Save roll and layout**. Test one sticker first. If the browser cannot connect to the printer, use **Save for Niimbell**.
5. Pair the phone as described below. On the test piece, save **Needs re-pass** with a note and check **Phone updates**. After inspecting the piece, use **Open** or **Complete** as appropriate. Reopen **Report history** and confirm both entries. Check that the cut record is unchanged.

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

## Phone cards (optional)

A keyboard scanner works with plain labels. For camera links, use a trusted network only. Anyone who can reach the port and has a label link can read that card. HTTP is unencrypted. Never forward this port to the internet.

1. In **Configuration**, set `phone_origin` to `http://homeassistant.local:8765` without a trailing slash. Under **Network**, set **8080/tcp** to `8765`. Leave `allow_direct_editor` off. Save and restart.
2. From the sidebar, save CNC files with **Include batch index**. In **Shop Mode → Parts & labels → Phone cards & reports**, check the address, select **Send to phones**.
3. Scan the on-screen test label on shop Wi-Fi, then choose **Print labels**. The base address returns 404 by design. Send again after edits or reopening the panel.

Check **Sent**, the rack and the batch on the card. Tap a numbered step for this piece or **Hardware** for the guides. **Cabinet overview only** means the steps have no direct match for this label. Set flagged pieces aside and check the signed-in project. Send again after changes and reload the card.

Sawpeoko keeps cards for the 50 most recent jobs. If two jobs share a label, correct the duplicate and send again.

**Turn cards off** by removing `phone_origin` and clearing **8080/tcp**. Save and restart.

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

## Recover a project from the old address

On an isolated network, set `phone_origin` and **8080/tcp** to match your old address and port. Temporarily enable `allow_direct_editor` and restart. Anyone on that network can now open the editor without signing in. Save the project from the original browser, disable the setting immediately and restart. Clear both phone settings too if you don’t use cards.
