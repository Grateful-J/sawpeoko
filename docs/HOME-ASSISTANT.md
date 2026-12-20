# Sawpeoko in Home Assistant

Use [Home Assistant OS](https://www.home-assistant.io/apps/) on 64-bit ARM or x86. Home Assistant hosts the editor. You can turn your Mac off after installation.

## Install

1. [Add the Sawpeoko repository](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FGrateful-J%2Fsawpeoko). Confirm your Home Assistant address and choose **Add**.
2. Go to **Settings → Apps → Install app**. Find **Sawpeoko** under the Sawpeoko repository and choose **Install**. The first build can take a few minutes.
3. Keep **Protection mode** on and **Temporary editor recovery** off. For camera scanning, set up [Phone links on labels](#phone-links-on-labels). Otherwise leave the hostname blank.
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

In **Settings → Apps → Sawpeoko → Configuration**, enter just your hostname under **Home Assistant hostname for labels** (`phone_origin`), for example `ha.example.org`. Save and restart Sawpeoko. HTTPS is automatic. Keep **Temporary editor recovery** off. Leave the hostname blank to keep the phone service off.

The default [network mapping](https://contributors.home-assistant.io/apps/reference/configuration/) is **8080/tcp → 8765**. If an upgrade kept a blank mapping, set it to 8765. The phone port serves cards only. Keep it private.

**One route on your reverse proxy** lets guests read a card without a Home Assistant login. On your existing HTTPS hostname, forward GET and HEAD for `/P/SHOP-…` to the Home Assistant machine over HTTP on port 8765. Keep the original Host header and path. Leave every other request on the normal Home Assistant route. Restrict card access to shop Wi-Fi. Anyone who can reach a full label link can read that card.

<details>
<summary>Example for NGINX</summary>

Within the existing HTTPS server, replace `homeassistant.local` with the internal Home Assistant host that your proxy can reach. Keep the existing shop network access rules. This read-only route excludes pairing and updates. See [NGINX proxy headers](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header).

```nginx
location ~ "^/P/SHOP-[A-F0-9]{64}$" {
    limit_except GET { deny all; }
    proxy_set_header Host $http_host;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_pass http://homeassistant.local:8765;
}
```

</details>

In the **Home Assistant sidebar**, printing or saving labels prepares the cards. With the same HTTPS address for the sidebar and labels, Sawpeoko checks a card without login cookies before printing. Choose **Test phone link** and scan the preview on the phone's Wi-Fi to confirm **Read only**. The base address alone does not open a card.

For direct local HTTP without a proxy, enter the full address such as `http://homeassistant.local:8765`. Use only on a trusted network. HTTP is unencrypted.

A card opens with the whole cabinet in grey and this piece in amber: where it ends up. Swipe sideways for the steps that use it, drawn as on the assembly sheets, its own label dark. Size, every step of the cabinet and the hardware are folded underneath.

Cards show a snapshot. After changes, open the latest project and print again or use **Test phone link** or **Refresh phone cards**. Check the time, batch and rack. An older plain part code still works in **Find a piece**. Reprint it for camera access.

To turn links off, clear the hostname and restart. Plain codes and printing still work.

## Report a piece from its sticker

Cards are read-only until you pair a browser. Use a trusted shop network. Anyone with a label link on that network can see the card and its current status. HTTP carries pairing codes, cookies and notes without encryption. Prefer a trusted HTTPS address and keep the phone port off the internet.

1. Print a linked label or choose **Test phone link** in the signed-in sidebar.
2. Choose **Phone reports → Phone updates → Pair a phone**. Scan a sticker or reload its card, then enter the eight digits from the sidebar. Each code works once, for five minutes and up to five attempts. Get a fresh code for another phone. Pairing is unavailable during direct editor recovery.
3. Tap **Complete**, **Broken**, **Needs re-pass** or **Open**. One tap saves it. For a note, open **Note**, type it, then tap a status or **Save note**. Check the status and time on the returned card. If another phone updated it first, scan again and review the newer report.
4. In **Phone updates**, choose **Refresh reports**. Issues appear first. **Show all reports** includes finished pieces. Select a part to find its exact tag. Notes are visible only in the sidebar and on paired browsers.

**Complete** means ready for assembly. **Broken** and **Needs re-pass** flag the piece for inspection and hide the steps until resolved. **Open** clears the bench flag after review. A project hold still takes priority. These reports never confirm sheet progress, mark a cabinet assembled or create a toolpath.

Each browser pairs with one job at a time for eight hours. **Unpair all** revokes that job's codes and access. Restarting the server ends all pairings. Saved reports survive restarts. A replacement piece starts clean.

### Recall a job

1. Save the project with its indexed cut record using **File → Home Assistant projects…**. Open that same revision or a newer one with the same job on any signed-in device.
2. Open **Shop Mode → Parts & labels → Phone reports → Phone updates**. Current reports load automatically. **Refresh reports** checks for later changes. **Report history** shows every saved status, note, time, part reference and rack for the job, newest first. Use **Older reports** for the next 50. This works with the phone port off.
3. Under **NIIMBOT B1 Pro**, choose **Save roll and layout**. Reopening the printer loads these choices for this job. Check the physical roll and reconnect the printer.

The server keeps the 50 most recently sent jobs as active QR cards with their instructions. Use **Test phone link** on an older job to restore its cards. The same QR recalls its latest report. Old reports and printer choices survive card rotation. Copies of a project retaining the same job ID share its history and printer choices.

Include the Sawpeoko app data in Home Assistant backups. The app keeps cards, report history and label choices in `/data/parts.json`, and the cards' pictures in `/data/pictures`, separately from project revisions. Without its pictures a card shows its steps in words: refresh the phone cards to bring them back. A downloaded `.shz` alone cannot restore those records on a different server. If a save fails, check the server storage and refresh before continuing.

## Moving from a local install

The repository installs a separate app. In each original browser, save your projects from the old app or address first. Stop the old app, install the new one above and open your saved files. Confirm they work before removing the old app. Print a test sticker to refresh phone links if needed. See [old address recovery](../home-assistant/sawpeoko/DOCS.md#recover-a-project-from-the-old-address).

<details>
<summary>Build a local copy on a Mac</summary>

[Prepare the browser build](../README.md#run-the-browser-build) through `npm run wasm`. Install [Samba share](https://github.com/home-assistant/addons/blob/master/samba/DOCS.md) with a unique password, limited to `local_apps` and your Mac’s local IP. Start Samba, press **⌘K** in Finder and connect to `smb://homeassistant.local`. Mount **local_apps**. From the project folder run `npm run ha:app -- --to /Volumes/local_apps`. Eject the share and stop Samba if used only for transfers. Check for updates, then choose **Local apps → Sawpeoko → Install** or **Update**.

</details>
