# Sawpeoko

Turn on **Show in sidebar**, then open **Sawpeoko** from Home Assistant over HTTPS. Keep **Protection mode** on. Leave the network port empty for normal use.

- In **Kitchen**, enable **Cabinet generator** to create cabinets or **Room layout** to draw walls.

## One project for the shop

1. **Designer** — Open or create the model. Choose **File → Home Assistant projects…**, give it a name and select **Save to Home Assistant**. Everyone with access to the sidebar app can read and edit it.
2. **Cutter** — Sign in to Home Assistant and open Sawpeoko. In the same menu, choose **Open**. Check the machine setup and batch. Track the layout in **Cut list → Progress**, confirm cuts and choose **Save** before handing off. Keep CNC files separately.
3. **Bench** — On your phone, sign in and open **Sawpeoko → File → Home Assistant projects… → Assemble**. Search by cabinet or full tag such as `#12a` or `S3 #12a`. Open the result and **Assembly steps** for step links, **Hardware guides** and **Parts and racks**. **Save progress** sends checks and typed notes together, even for collapsed cabinets. Wait for **Saved** and the new revision before leaving. This works with the network port closed.

Use **Find a project** and check the revision before switching devices. **Save** updates the whole shared project, including confirmed marks and racks. Unconfirmed unload checks stay local.

- If **Open** says the copy changed, choose **Refresh** and select the latest revision.
- If Wi-Fi drops during a save, wait while Sawpeoko checks the stored file. It never resends automatically.
- If the save is unconfirmed or another device saved first, use **Save As** to keep your edits locally. Reopen the shared project and compare the marks with the parts. Future saves go to whichever copy is open.

The app keeps the latest shared version in its data folder (up to 100 projects, 32 MiB each, 512 MiB total). Back up the app and keep periodic local copies. Existing browser projects stay local until you share them.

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
