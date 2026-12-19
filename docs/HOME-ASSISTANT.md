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

After a change, reopen the current project, resolve any failed or changed pieces and use **Shop Mode → Parts & labels → Send to phones** again. Check one label against its cabinet and rack. If a label or part no longer matches, the card can show the part without assembly steps. Use the signed-in project to record progress.

## Moving from a local install

The repository installs a separate app. In each original browser, save your projects from the old app or address first. Stop the old app, install the new one above and open your saved files. Confirm they work before removing the old app. Send phone cards again if needed. See [old address recovery](../home-assistant/sawpeoko/DOCS.md#recover-a-project-from-the-old-address).

<details>
<summary>Build a local copy on a Mac</summary>

[Prepare the browser build](../README.md#run-the-browser-build) through `npm run wasm`. Install [Samba share](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md) with a unique password, limited to `local_apps` and your Mac’s local IP. Start Samba, press **⌘K** in Finder and connect to `smb://homeassistant.local`. Mount **local_apps**. From the project folder run `npm run ha:app -- --to /Volumes/local_apps`. Eject the share and stop Samba if used only for transfers. Check for updates, then choose **Local apps → Sawpeoko → Install** or **Update**.

</details>
