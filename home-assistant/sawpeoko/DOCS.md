# Sawpeoko

Turn on **Show in sidebar**, then open **Sawpeoko** from Home Assistant over HTTPS. Keep **Protection mode** on. Leave the network port empty for normal use.

- In **Kitchen**, enable **Cabinet generator** to create cabinets or **Room layout** to draw walls.

## One project for the shop

Use the sidebar on each device. Everyone with access to this app can read and edit shared projects. Leave the network port closed for this workflow.

1. **Designer** — Open the model. Choose **File → Home Assistant projects…**, enter a name and select **Save to Home Assistant**. Existing browser projects stay local until you share them.
2. **Cutter** — Choose **File → Home Assistant projects… → Open**. Check the revision, machine setup and batch. Track the layout in **Cut list → Progress**, confirm cuts and **Save** before handing off. Keep CNC files separately. Unconfirmed unload checks stay on this device.
3. **Bench** — On your phone choose **File → Home Assistant projects… → Assemble**. Search for the cabinet or a full tag like `S3 #12a`. Expand **Assembly steps** for step links, **Hardware guides** and **Parts and racks**. **Save progress** includes typed notes on collapsed cabinets. Wait for **Saved** and the new revision.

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
2. From the sidebar, save CNC files with **Include batch index**. In **Shop Mode → Parts & labels**, check the address, select **Send to phones**.
3. Scan the on-screen test label on shop Wi-Fi, then choose **Print labels**. The base address returns 404 by design. Send again after edits or reopening the panel.

Check **Sent**, the rack and the batch on the card. Tap a numbered step for this piece or **Hardware** for the guides. **Cabinet overview only** means the steps have no direct match for this label. Set flagged pieces aside and check the signed-in project. Send again after changes and reload the card.

Sawpeoko keeps cards for the 50 most recent jobs. If two jobs share a label, correct the duplicate and send again.

**Turn cards off** by removing `phone_origin` and clearing **8080/tcp**. Save and restart.

## Recover a project from the old address

On an isolated network, set `phone_origin` and **8080/tcp** to match your old address and port. Temporarily enable `allow_direct_editor` and restart. Anyone on that network can now open the editor without signing in. Save the project from the original browser, disable the setting immediately and restart. Clear both phone settings too if you don’t use cards.
